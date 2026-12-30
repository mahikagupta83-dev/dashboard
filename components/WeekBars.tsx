"use client";

import { useState } from "react";

import { saveDayCalories } from "@/app/(app)/actions";
import { niceDate, WD } from "@/lib/dates";
import type { WeekDay, WeekEnergy } from "@/lib/fitness";

const n = (v: number) => Math.round(v).toLocaleString("en-GB");
const NOTE = { counted: "", today: "so far", future: "", empty: "no food", part: "part logged" } as const;
const WHY = {
  counted: "", future: "", today: "Today isn’t over, so it isn’t in the week’s total yet.",
  empty: "No food logged, so this day isn’t in the week’s total.", part: "Only part of the food is logged, so this day isn’t in the week’s total.",
} as const;

/** The tapped day's numbers, shown above the bars, with a way to correct a finished day. */
function DayNumbers({ d }: { d: WeekDay }) {
  const [saved, setSaved] = useState(false);
  const gap = d.burnt == null ? null : d.burnt - d.eaten;
  return (
    <div className="wpick">
      <div role="status">
        <b>{niceDate(d.day)}</b>
        <div className="energy">
          <div><span className="label">Burnt</span><b>{d.burnt == null ? "–" : n(d.burnt)}</b><span className="small muted">{d.moved == null ? "kcal" : `kcal, ${n(d.moved)} moving`}</span></div>
          <div><span className="label">Eaten</span><b>{d.eaten ? n(d.eaten) : "–"}</b><span className="small muted">kcal</span></div>
          <div className="key"><span className="label">{gap != null && gap < 0 ? "Over" : "Under"}</span><b>{gap == null || !d.eaten ? "–" : n(Math.abs(gap))}</b><span className="small muted">kcal</span></div>
        </div>
        {WHY[d.status] && <p className="small muted">{WHY[d.status]}</p>}
      </div>
      {d.status !== "today" && (
        <details>
          <summary>Edit this day’s calories</summary>
          <form action={async (f) => {
            await saveDayCalories(f);
            setSaved(true);
          }} onChange={() => setSaved(false)}>
            <input type="hidden" name="day" value={d.day} />
            <label className="field">Eaten (kcal)<input key={`e${d.fix?.eaten}`} name="eaten" type="number" inputMode="numeric" min="0" max="15000" defaultValue={d.fix?.eaten ?? ""} placeholder={String(d.eaten)} /></label>
            <label className="field">Burnt: Move<input key={`m${d.fix?.moved}`} name="moved" type="number" inputMode="numeric" min="0" max="10000" defaultValue={d.fix?.moved ?? ""} placeholder={d.moved == null ? "" : String(d.moved)} /></label>
            <label className="field">Burnt: Total<input key={`t${d.fix?.total}`} name="total" type="number" inputMode="numeric" min="500" max="15000" defaultValue={d.fix?.total ?? ""} placeholder={d.burnt == null ? "" : String(d.burnt)} /></label>
            <button type="submit">Save</button>
          </form>
          <p className="small muted" role="status">{saved ? "Saved." : "Eaten is the whole day’s total and replaces what’s logged. For burnt, copy Move and Total from the Fitness app. Leave a box blank to keep the synced figure."}</p>
        </details>
      )}
    </div>
  );
}

/** Burnt and eaten side by side for each day. Tap a day for its numbers. Days left out of the totals are drawn faint. */
export function WeekBars({ w }: { w: WeekEnergy }) {
  const open = w.days.filter((d) => d.status !== "future");
  const [day, setDay] = useState((open.findLast((d) => d.status === "counted") ?? open.at(-1))?.day);
  const picked = open.find((d) => d.day === day);
  const max = Math.max(1, ...w.days.flatMap((d) => [d.burnt ?? 0, d.eaten]));
  return (
    <figure className="wbars">
      {picked && <DayNumbers key={picked.day} d={picked} />}
      <figcaption className="small"><span><i className="burnt" />Burnt</span><span><i className="eaten" />Eaten</span><span className="muted">− under, + over. Tap a day for its numbers.</span></figcaption>
      <ol>
        {w.days.map((d, i) => (
          <li key={d.day} className={d.status === "counted" ? "" : "faint"}>
            <button type="button" className="day" disabled={d.status === "future"} aria-pressed={d.day === day} onClick={() => setDay(d.day)} aria-label={niceDate(d.day)}>
              <span className="cols" aria-hidden="true">
                <i className="burnt" style={{ height: `${((d.burnt ?? 0) / max) * 100}%` }} />
                <i className="eaten" style={{ height: `${(d.eaten / max) * 100}%` }} />
              </span>
              <b>{WD[i]}</b>
              <span className="small muted">{d.deficit != null ? `${d.deficit < 0 ? "+" : "−"}${n(Math.abs(d.deficit))}` : NOTE[d.status]}</span>
            </button>
          </li>
        ))}
      </ol>
    </figure>
  );
}
