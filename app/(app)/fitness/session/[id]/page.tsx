import { notFound } from "next/navigation";

import { MachinePhoto } from "@/components/MachinePhoto";
import { Stepper } from "@/components/Stepper";
import { niceDate, weekday } from "@/lib/dates";
import { exercises, lastTime, plan, runs, session as getSession, watchWorkouts } from "@/lib/data";
import { nextTarget, PLAN_UPDATE, SETS_TARGET } from "@/lib/fitness";
import { cardioRow, fmtPace, fmtTime, isCardio, kmh, matchesCardio, paceSec } from "@/lib/runs";
import { deleteSet, editSessionExercises, finishSession, logCardio, logSet } from "../../../actions";

/** The gym screen: one exercise at a time, big buttons, numbers filled in from last time. */
export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ i?: string; pick?: string }> }) {
  const { id } = await params;
  const { i, pick } = await searchParams;
  const s = await getSession(Number(id));
  if (!s) notFound();
  const [planDays, exs, watch, runList] = await Promise.all([plan(), exercises(), watchWorkouts(3), runs(180)]);
  // Sessions keep their own exercise list once chosen or edited; older ones fall back to the plan.
  const p = Array.isArray(s.exercises)
    ? null
    : planDays.find((d) => d.title === s.title && d.focus === s.focus) ??
      planDays.find((d) => d.weekday === weekday(s.day) && d.title === s.title) ??
      (s.sets.length ? undefined : planDays.find((d) => d.weekday === weekday(s.day)));
  const names = [...new Set([...(Array.isArray(s.exercises) ? s.exercises : p?.exercises ?? []), ...s.sets.map((x) => x.exercise)])];
  const listJson = JSON.stringify(names);
  const muscleOf = Object.fromEntries(exs.map((e) => [e.name, e.muscle]));
  const cardio = (n: string) => isCardio(n, muscleOf[n]);
  const doneToday = watch.filter((w) => w.day === s.day);
  const recordedFor = (n: string) => doneToday.filter((w) => matchesCardio(n, w.type));
  const setsOf = (n: string) => s.sets.filter((x) => x.exercise === n).length;
  const isDone = (n: string) => (cardio(n) ? recordedFor(n).length > 0 : setsOf(n) >= SETS_TARGET);

  // Which exercise is on screen: the one asked for, else the first not done yet.
  const asked = i !== undefined ? Number(i) : -1;
  const at = asked >= 0 && asked < names.length ? asked : Math.max(0, names.findIndex((n) => !isDone(n)));
  const n = names[at];
  const href = (k: number) => `/fitness/session/${s.id}?i=${k}`;
  const nextName = names[at + 1];

  const last = n ? (await lastTime([n], s.day))[n] : undefined;
  const target = last ? nextTarget(last, Math.max(...last.map((x) => x.reps))) : null;
  const mine = n ? s.sets.filter((x) => x.exercise === n) : [];
  const lastSet = mine[mine.length - 1];
  const weeksIn = Math.floor((Date.parse(s.day) - Date.parse(PLAN_UPDATE.version)) / (7 * 86400000));

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1 className="h1-small">{s.title}</h1>
          <p className="sub">{niceDate(s.day)}{s.finished ? ", finished" : ""}</p>
        </div>
        <div className="row">
          <a className="btn ghost small" href="/fitness/choose">Change workout</a>
          <a className="btn ghost small" href="/fitness">Back</a>
        </div>
      </header>

      {names.length > 1 && (
        <nav className="ex-tabs" aria-label="Exercises">
          {names.map((x, k) => (
            <a key={x} href={href(k)} className={`pill${isDone(x) ? " done-ex" : ""}`} aria-current={k === at ? "true" : undefined}>
              {isDone(x) ? "✓ " : ""}{x}{!cardio(x) && setsOf(x) > 0 && !isDone(x) ? ` (${setsOf(x)}/${SETS_TARGET})` : ""}
            </a>
          ))}
        </nav>
      )}

      {n && cardio(n) && (() => {
        const recorded = recordedFor(n);
        const tip = cardioRow(n, runList.find((r) => r.day < s.day) ?? null, weeksIn, s.title);
        return (
          <section className="card">
            <div className="card-head"><h2>{n}</h2>{recorded.length > 0 && <span className="chip">Done</span>}</div>
            {recorded.length > 0 ? (
              recorded.map((w) => {
                const pace = paceSec(w);
                return (
                  <div key={w.start} className="energy" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
                    {w.km ? <div><span className="small muted">Distance</span><b>{w.km} km</b></div> : null}
                    <div><span className="small muted">Time</span><b>{fmtTime(w.seconds)}</b></div>
                    {pace ? <div><span className="small muted">Pace</span><b>{fmtPace(pace)}</b></div> : null}
                    {kmh(w) ? <div><span className="small muted">Speed</span><b>{kmh(w)} km/h</b></div> : null}
                    {w.hr ? <div><span className="small muted">Heart rate</span><b>{w.hr} bpm</b></div> : null}
                    {w.kcal ? <div><span className="small muted">Burnt</span><b>{w.kcal} kcal</b></div> : null}
                  </div>
                );
              })
            ) : (
              <p className="small muted">{tip ? `Aim: ${tip.aim}. ` : ""}Your watch fills this in after the Health sync. Or type it:</p>
            )}
            {recorded.length === 0 && (
              <form action={logCardio} className="stack">
                <input type="hidden" name="exercise" value={n} />
                <input type="hidden" name="session" value={s.id} />
                <input type="hidden" name="day" value={s.day} />
                <div className="steppers">
                  <label className="field">Time (min:sec)<input name="time" placeholder="30:00" pattern="\d{1,3}(:\d{1,2}){0,2}" required /></label>
                  <label className="field">Distance (km, optional)<input name="km" type="number" inputMode="decimal" step="0.01" min="0" max="300" /></label>
                </div>
                <button type="submit" className="big-btn">Done</button>
              </form>
            )}
          </section>
        );
      })()}

      {n && !cardio(n) && (
        <section className="card">
          <div className="card-head"><h2>{n}</h2>{mine.length > 0 && <span className="chip">{mine.length} of {SETS_TARGET} sets</span>}</div>
          <p className="small muted">
            {last ? `Last time ${last.map((x) => `${x.kg}×${x.reps}`).join(", ")}. ${target?.note ?? ""}` : "First time: pick a weight you can do 8 to 10 good reps with."}
          </p>
          {mine.length > 0 && (
            <div className="sets-done">
              {mine.map((x) => (
                <form key={x.id} action={deleteSet}>
                  <input type="hidden" name="id" value={x.id} />
                  <input type="hidden" name="session" value={s.id} />
                  <span className="chip">{x.kg} kg × {x.reps}<button className="link" type="submit" aria-label={`Remove set ${x.set_no}`}>×</button></span>
                </form>
              ))}
            </div>
          )}
          <form action={logSet} className="stack">
            <input type="hidden" name="session" value={s.id} />
            <input type="hidden" name="exercise" value={n} />
            <input type="hidden" name="i" value={at} />
            <div className="steppers">
              <Stepper id="kg" name="kg" label="Weight" unit="kg" decimal step={2.5} defaultValue={lastSet?.kg ?? target?.kg ?? last?.[0]?.kg ?? ""} />
              <Stepper id="reps" name="reps" label="Reps" unit="reps" step={1} defaultValue={lastSet?.reps ?? last?.[0]?.reps ?? 10} />
            </div>
            <button type="submit" className={mine.length >= SETS_TARGET ? "ghost big-btn" : "big-btn"}>{mine.length >= SETS_TARGET ? `Extra set (${mine.length + 1})` : `Done set ${mine.length + 1} of ${SETS_TARGET}`}</button>
          </form>
        </section>
      )}

      <MachinePhoto session={s.id} list={listJson} current={n && setsOf(n) === 0 && !isDone(n) ? n : ""} />

      {n && !isDone(n) && (
        <form action={editSessionExercises} className="ex-skip">
          <input type="hidden" name="session" value={s.id} />
          <input type="hidden" name="list" value={listJson} />
          <input type="hidden" name="remove" value={n} />
          <button type="submit" className="link">Not doing {n} today: remove it</button>
        </form>
      )}

      {!n && <section className="card"><p>No exercises yet. Add the first one below, then keep adding as you go.</p></section>}

      <div className="session-foot row" style={{ flexWrap: "nowrap" }}>
        {nextName ? (
          <a className={`btn big-btn${n && isDone(n) ? "" : " ghost"}`} href={href(at + 1)} style={{ flex: 1, ...(n && isDone(n) ? {} : { background: "var(--card)" }) }}>Next: {nextName}</a>
        ) : null}
        <form action={finishSession} style={{ flex: 1 }}>
          <input type="hidden" name="session" value={s.id} />
          <button type="submit" className="big-btn">Finish</button>
        </form>
      </div>

      <details className="card" open={!n || pick === "1"}>
        <summary>Add an exercise</summary>
        <form action={editSessionExercises} className="add-ex-row" style={{ marginTop: 10 }}>
          <input type="hidden" name="session" value={s.id} />
          <input type="hidden" name="list" value={listJson} />
          <label className="sr" htmlFor="add">Exercise</label>
          <select id="add" name="add">
            {exs.filter((e) => !names.includes(e.name)).map((e) => <option key={e.id}>{e.name}</option>)}
          </select>
          <button type="submit">Add</button>
        </form>
        <p className="small muted">Not in the list? Add it on <a href="/fitness/plan#exercises">the gym schedule page</a>.</p>
      </details>
    </>
  );
}
