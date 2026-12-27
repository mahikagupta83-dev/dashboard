"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";

import { addTypedEvent, savePlannerDay, toggleHabit } from "@/app/(app)/actions";
import { niceDate, timeOf, todayISO } from "@/lib/dates";
import { balance, habitScore, readEvent, SLEEP_MAX, sleepText, sleepWord, typedSleep, WATER_GOAL } from "@/lib/planner";

type HabitRow = { id: number; name: string; target_per_week: number; days: string[]; streak: number };
type Props = {
  day: string; week: string[]; sleep: number | null; water: number; habits: HabitRow[]; trained: boolean | null; gym: string;
  calendar: ReactNode; medals: ReactNode;
};
const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

/** The top of Your centre: the aura, and everything that feeds it. It lives in one place so the aura moves as you tap. */
export function Centre({ day, week, sleep: sleep0, water: water0, habits: habits0, trained, gym, calendar, medals }: Props) {
  const router = useRouter();
  const [sleep, setSleep] = useState(sleep0);
  const [water, setWater] = useState(water0);
  const [ticks, setTicks] = useState(() => new Set(habits0.flatMap((h) => h.days.map((d) => `${h.id}|${d}`))));
  const [problem, setProblem] = useState("");

  // Left open overnight, the page moves on to the new day when you come back to it.
  useEffect(() => {
    const check = () => { if (document.visibilityState === "visible" && todayISO() !== day) router.refresh(); };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [day, router]);

  const save = async (fn: () => Promise<unknown>, undo: () => void) => {
    setProblem("");
    try {
      if ((await fn()) === false) throw new Error("not saved");
    } catch {
      undo();
      setProblem("That didn’t save. Check your connection and try again.");
    }
  };
  const saveSleep = (h: number) => save(() => savePlannerDay(day, { sleep: h }), () => setSleep(sleep0));
  const pour = (n: number) => {
    const before = water;
    const to = Math.max(0, Math.min(20, water + n));
    if (to === before) return;
    setWater(to);
    void save(() => savePlannerDay(day, { water: to }), () => setWater(before));
  };
  const tick = (id: number, d: string) => {
    const key = `${id}|${d}`;
    const flip = () => setTicks((old) => { const s = new Set(old); if (!s.delete(key)) s.add(key); return s; });
    flip();
    const f = new FormData();
    f.set("id", String(id));
    f.set("day", d);
    void save(() => toggleHabit(f), flip);
  };

  const live = habits0.map((h) => ({ ...h, days: week.filter((d) => ticks.has(`${h.id}|${d}`)) }));
  const done = live.filter((h) => h.days.includes(day)).length;
  const score = habitScore(live, week);
  const pct = balance({ sleep, water, waterGoal: WATER_GOAL, habitsDone: done, habitsTotal: live.length, trained });
  const level = Math.min(water / WATER_GOAL, 1);

  return (
    <>
      <section className="c-aura" aria-label="Today’s balance">
        <div className="c-glow" aria-hidden="true" />
        <svg viewBox="0 0 200 200" role="img" aria-label={`Today’s balance is ${pct} percent`}>
          <circle cx="100" cy="100" r="76" className="c-track" />
          <circle cx="100" cy="100" r="76" className="c-ring" pathLength={100} strokeDasharray={`${pct} 100`} transform="rotate(-90 100 100)" style={pct ? undefined : { opacity: 0 }} />
        </svg>
        <div className="c-read">
          <b>{pct}<i>%</i></b>
          <span>today’s balance</span>
        </div>
        <p className="c-parts">{done} of {live.length} habits, {gym}</p>
      </section>

      <Sleep value={sleep} onChange={setSleep} onSave={saveSleep} />

      <section className="c-card c-water" aria-label="Water">
        <div className="c-head"><h2>Water</h2><span role="status">{water} of {WATER_GOAL}</span></div>
        <svg viewBox="0 0 120 96" aria-hidden="true">
          <defs><clipPath id="c-glass"><path d="M30 4H90L82 88Q81 92 77 92H43Q39 92 38 88Z" /></clipPath></defs>
          <g clipPath="url(#c-glass)">
            <rect x="24" y="0" width="72" height="96" className="c-air" />
            <g className="c-fill" style={{ transform: `translateY(${Math.round(94 - level * 82)}px)` }}>
              <path d="M-40 4Q-20 -3 0 4T40 4T80 4T120 4T160 4V110H-40Z" />
            </g>
          </g>
          <path d="M30 4H90L82 88Q81 92 77 92H43Q39 92 38 88Z" className="c-glass" />
        </svg>
        <div className="c-pour">
          <button type="button" className="c-soft" onClick={() => pour(-1)} aria-label="Take away a glass" disabled={water === 0}>−</button>
          <button type="button" onClick={() => pour(1)}>Add glass</button>
        </div>
      </section>

      {problem && <p className="c-problem" role="alert">{problem}</p>}

      <section className="c-card c-habits" aria-label="Habits this week">
        <div className="c-head"><h2>Habits this week</h2><span>{score.aim ? `${score.pct}% of your aim` : <a href="/habits">Add one</a>}</span></div>
        {live.length === 0 && <p>Add a habit and it will show here, ready to tick.</p>}
        {live.map((h) => (
          <div key={h.id} className="c-habit">
            <span className="c-name">{h.name}<small>{h.streak > 1 ? `${h.streak} day streak` : `${h.days.length} of ${h.target_per_week}`}</small></span>
            <span className="c-dots">
              {week.map((d, i) => {
                const on = h.days.includes(d);
                return (
                  <button key={d} type="button" className={`c-dot${on ? " on" : ""}${d === day ? " now" : ""}`} disabled={d > day} aria-pressed={on}
                    aria-label={`${h.name}, ${niceDate(d, { weekday: "long" })}`} onClick={() => tick(h.id, d)}><i>{LETTERS[i]}</i></button>
                );
              })}
            </span>
          </div>
        ))}
      </section>

      {calendar}
      {medals}
    </>
  );
}

/** The sleep dial: drag the knob, tap the arc, or use the arrow keys. It saves when you let go. */
function Sleep({ value, onChange, onSave }: { value: number | null; onChange: (h: number) => void; onSave: (h: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(value ?? 7.5);
  const [bad, setBad] = useState(false);
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shown = value ?? 7.5;
  const a = Math.PI * (1 - Math.min(shown / SLEEP_MAX, 1));
  const x = 100 + 78 * Math.cos(a), y = 92 - 78 * Math.sin(a);

  const point = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 200 - 100, py = 92 - ((e.clientY - r.top) / r.height) * 106;
    const angle = py <= 0 ? (px < 0 ? Math.PI : 0) : Math.atan2(py, px);
    latest.current = Math.round((1 - angle / Math.PI) * SLEEP_MAX * 4) / 4;
    onChange(latest.current);
  };
  const key = (e: KeyboardEvent) => {
    const step = { ArrowRight: 0.25, ArrowUp: 0.25, ArrowLeft: -0.25, ArrowDown: -0.25, PageUp: 1, PageDown: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    latest.current = Math.max(0, Math.min(SLEEP_MAX, shown + step));
    onChange(latest.current);
    clearTimeout(wait.current);
    wait.current = setTimeout(() => onSave(latest.current), 600);
  };

  return (
    <section className="c-card c-sleep" aria-label="Sleep">
      <div className="c-head"><h2>Sleep</h2><span>{sleepWord(value)}</span></div>
      <div className="c-dial" ref={box} onClick={(e) => { if (e.target instanceof SVGElement) { point(e as unknown as PointerEvent); onSave(latest.current); } }}>
        <svg viewBox="0 0 200 106" aria-hidden="true">
          <path d="M22 92A78 78 0 0 1 178 92" className="c-arc" />
          {value != null && <path d="M22 92A78 78 0 0 1 178 92" className="c-arc on" pathLength={100} strokeDasharray={`${Math.min(shown / SLEEP_MAX, 1) * 100} 200`} />}
          <text x="100" y="88" textAnchor="middle">{sleepText(value)}</text>
        </svg>
        <span className="c-knob" role="slider" tabIndex={0} aria-label="Hours slept" aria-valuemin={0} aria-valuemax={SLEEP_MAX} aria-valuenow={shown} aria-valuetext={value == null ? "Not set" : sleepText(value)}
          style={{ left: `${x / 2}%`, top: `${(y / 106) * 100}%` }} onKeyDown={key}
          onPointerDown={(e) => { e.preventDefault(); e.currentTarget.focus({ preventScroll: true }); e.currentTarget.setPointerCapture(e.pointerId); }}
          onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e); }}
          onPointerUp={(e) => { point(e); onSave(latest.current); }} />
      </div>
      <form
        className="c-typed"
        noValidate
        onSubmit={(e) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); }}
        onBlur={(e) => {
          // Moving from hours to minutes isn't finished yet; leaving both boxes is.
          if (e.currentTarget.contains(e.relatedTarget)) return;
          const boxes = e.currentTarget.elements as unknown as { hours: HTMLInputElement; minutes: HTMLInputElement };
          if (!boxes.hours.value && !boxes.minutes.value && value == null) return setBad(false);
          const h = typedSleep(boxes.hours.value, boxes.minutes.value);
          setBad(h === null);
          if (h === null || (value != null && Math.round(h * 60) === Math.round(value * 60))) return;
          latest.current = h;
          onChange(h);
          onSave(h);
        }}
      >
        <input key={`h${value}`} name="hours" id="c-hours" type="number" inputMode="numeric" min="0" max="16" aria-label="Hours slept" placeholder="7" defaultValue={value == null ? "" : Math.floor(Math.round(value * 60) / 60)} />
        <label htmlFor="c-hours">h</label>
        <input key={`m${value}`} name="minutes" id="c-minutes" type="number" inputMode="numeric" min="0" max="59" aria-label="Minutes slept" placeholder="30" defaultValue={value == null ? "" : Math.round(value * 60) % 60} />
        <label htmlFor="c-minutes">m</label>
        <button type="submit" className="sr" tabIndex={-1}>Save sleep</button>
      </form>
      <p role="status">{bad ? "Use up to 16 hours, and minutes up to 59" : value == null ? "Drag the dot or type it" : ""}</p>
    </section>
  );
}

/** Type an event the way you'd say it. It shows how it was read before anything is added. */
export function TypeEvent({ today }: { today: string }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const read = text.trim() ? readEvent(text, today, timeOf(new Date().toISOString())) : null;
  const days = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
  const when = read && (read.repeat.length === 7 ? "every day" : read.repeat.length ? read.repeat.map((d) => days[d]).join(" and ") : niceDate(read.day, { weekday: "short", day: "numeric", month: "short" }));
  return (
    <form
      className="c-type"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        const r = await addTypedEvent(text).catch(() => ({ ok: false, message: "That didn’t save. Check your connection and try again." }));
        setBusy(false);
        setSaid(r);
        if (r.ok) setText("");
      }}
    >
      <label className="sr" htmlFor="c-event">Add to your calendar</label>
      <input id="c-event" value={text} maxLength={200} autoComplete="off" placeholder="dentist Tue 4pm" onChange={(e) => { setText(e.target.value); setSaid(null); }} />
      <button type="submit" disabled={busy}>{busy ? "Adding" : "Add"}</button>
      <p role="status">{said ? said.message : read ? `${read.title}, ${when}, ${read.time ?? "all day"}` : text.trim() ? "Add a day or a time" : "Goes into Google Calendar"}</p>
    </form>
  );
}

/** Copies the month's progress, ready to paste into a new Claude chat. */
export function CopyReview({ text }: { text: string }) {
  const [state, setState] = useState<"" | "copied" | "failed">("");
  return (
    <>
      <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => setState("copied"), () => setState("failed"))}>Copy my month</button>
      <p role="status">{state === "copied" ? "Copied. Paste it into a new Claude chat." : state === "failed" ? "Your browser blocked copying. Open the text below and copy it yourself." : "Your progress as text, to talk through with Claude."}</p>
      <details><summary>See what’s in it</summary><textarea readOnly rows={10} value={text} aria-label="Your month as text" /></details>
    </>
  );
}
