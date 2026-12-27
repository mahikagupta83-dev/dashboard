import { notFound } from "next/navigation";

import { MachinePhoto } from "@/components/MachinePhoto";
import { Stepper } from "@/components/Stepper";
import { niceDate, weekday } from "@/lib/dates";
import { exercises, lastTime, plan, runs, session as getSession, setsForExercise, watchWorkouts } from "@/lib/data";
import { nextTarget, PLAN_UPDATE, SETS_TARGET, startAndBest } from "@/lib/fitness";
import { cardioRow, fmtPace, fmtTime, isCardio, kmh, matchesCardio, paceSec } from "@/lib/runs";
import { requireUser } from "@/lib/session";
import { deleteSet, editSessionExercises, finishSession, logCardio, logSet } from "../../../actions";

const short = (iso: string) => niceDate(iso, { day: "numeric", month: "short" });

/** The gym screen: every exercise on one scrolling page, in the order you choose.
 *  Each shows your starting and best weight, last time, and big buttons to log a set. */
export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pick?: string }> }) {
  await requireUser();
  const { id } = await params;
  const { pick } = await searchParams;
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
  const setsOf = (n: string) => s.sets.filter((x) => x.exercise === n);
  const isDone = (n: string) => (cardio(n) ? recordedFor(n).length > 0 : setsOf(n).length >= SETS_TARGET);
  const doneCount = names.filter(isDone).length;

  const lifts = names.filter((n) => !cardio(n));
  const [last, history] = await Promise.all([
    lastTime(lifts, s.day),
    Promise.all(lifts.map(async (n) => [n, startAndBest(await setsForExercise(n), s.day)] as const)).then((e) => Object.fromEntries(e)),
  ]);
  const weeksIn = Math.floor((Date.parse(s.day) - Date.parse(PLAN_UPDATE.version)) / (7 * 86400000));

  const Move = ({ n, k }: { n: string; k: number }) => (
    <div className="ex-move">
      {(["up", "down"] as const).map((dir) => (
        <form key={dir} action={editSessionExercises}>
          <input type="hidden" name="session" value={s.id} />
          <input type="hidden" name="list" value={listJson} />
          <input type="hidden" name="move" value={n} />
          <input type="hidden" name="dir" value={dir} />
          <button type="submit" className="ghost move-btn" disabled={dir === "up" ? k === 0 : k === names.length - 1} aria-label={`Move ${n} ${dir}`}>
            {dir === "up" ? "↑" : "↓"}
          </button>
        </form>
      ))}
    </div>
  );

  const Remove = ({ n }: { n: string }) => (
    <form action={editSessionExercises}>
      <input type="hidden" name="session" value={s.id} />
      <input type="hidden" name="list" value={listJson} />
      <input type="hidden" name="remove" value={n} />
      <button type="submit" className="link small">Not doing this today: remove</button>
    </form>
  );

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1 className="h1-small">{s.title}</h1>
          <p className="sub">{niceDate(s.day)}{s.finished ? ", finished" : ""}. {doneCount} of {names.length} done.</p>
        </div>
        <div className="row">
          <a className="btn ghost small" href="/fitness/choose">Change workout</a>
          <a className="btn ghost small" href="/fitness">Back</a>
        </div>
      </header>
      {names.length > 1 && <p className="small muted">Machine busy? Use the arrows to move an exercise up or down and do whichever is free.</p>}

      {names.length === 0 && <section className="card"><p>No exercises yet. Add the first one below, then keep adding as you go.</p></section>}

      {names.map((n, k) => {
        if (cardio(n)) {
          const recorded = recordedFor(n);
          const tip = cardioRow(n, runList.find((r) => r.day < s.day) ?? null, weeksIn, s.title);
          return (
            <section key={n} id={`ex-${k}`} className={`card ex-card${recorded.length ? " ex-done" : ""}`}>
              <div className="card-head"><h2>{recorded.length ? "✓ " : ""}{n}</h2><Move n={n} k={k} /></div>
              {recorded.length > 0 ? (
                recorded.map((w) => {
                  const pace = paceSec(w);
                  return (
                    <div key={w.start} className="energy" style={{ gridTemplateColumns: "repeat(2, 1fr)" }}>
                      {w.km ? <div><span className="small muted">Distance</span><b>{w.km} km</b></div> : null}
                      <div><span className="small muted">Time</span><b>{fmtTime(w.seconds)}</b></div>
                      {pace ? <div><span className="small muted">Pace</span><b>{fmtPace(pace)}</b></div> : null}
                      {kmh(w) ? <div><span className="small muted">Speed</span><b>{kmh(w)} km/h</b></div> : null}
                    </div>
                  );
                })
              ) : (
                <>
                  <p className="small muted">{tip ? `Last time: ${tip.last}. Aim: ${tip.aim}.` : "Type your time once you're done."}</p>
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
                  <Remove n={n} />
                </>
              )}
            </section>
          );
        }
        const mine = setsOf(n);
        const l = last[n];
        const target = l ? nextTarget(l, Math.max(...l.map((x) => x.reps))) : null;
        const h = history[n] ?? null;
        const lastSet = mine[mine.length - 1];
        const done = mine.length >= SETS_TARGET;
        return (
          <section key={n} id={`ex-${k}`} className={`card ex-card${done ? " ex-done" : ""}`}>
            <div className="card-head">
              <h2>{done ? "✓ " : ""}{n}</h2>
              <Move n={n} k={k} />
            </div>
            {h ? (
              <div className="ex-stats">
                <div><span className="small muted">Started at</span><b>{h.start} kg</b><span className="small muted">{short(h.startDay)}</span></div>
                <div><span className="small muted">Best</span><b>{h.best} kg</b><span className="small muted">{short(h.bestDay)}</span></div>
                <div><span className="small muted">Last time</span><b>{l ? `${Math.max(...l.map((x) => x.kg))} kg` : "–"}</b><span className="small muted">{l ? `${l.length} sets` : ""}</span></div>
              </div>
            ) : (
              <p className="small muted">First time: pick a weight you can do 8 to 10 good reps with.</p>
            )}
            {h && target?.note && <p className="small">{target.note}</p>}
            {mine.length > 0 && (
              <div className="sets-done">
                {mine.map((x) => (
                  <form key={x.id} action={deleteSet}>
                    <input type="hidden" name="id" value={x.id} />
                    <input type="hidden" name="session" value={s.id} />
                    <span className="chip">{x.kg} kg × {x.reps}<button className="link" type="submit" aria-label={`Remove set ${x.set_no} of ${n}`}>×</button></span>
                  </form>
                ))}
              </div>
            )}
            <form action={logSet} className="stack">
              <input type="hidden" name="session" value={s.id} />
              <input type="hidden" name="exercise" value={n} />
              <div className="steppers">
                <Stepper id={`kg-${k}`} name="kg" label="Weight" unit="kg" decimal step={2.5} defaultValue={lastSet?.kg ?? target?.kg ?? l?.[0]?.kg ?? ""} />
                <Stepper id={`reps-${k}`} name="reps" label="Reps" unit="reps" step={1} defaultValue={lastSet?.reps ?? l?.[0]?.reps ?? 10} />
              </div>
              <button type="submit" className={done ? "ghost big-btn" : "big-btn"}>{done ? `Extra set (${mine.length + 1})` : `Done set ${mine.length + 1} of ${SETS_TARGET}`}</button>
            </form>
            {mine.length === 0 && <Remove n={n} />}
          </section>
        );
      })}

      <section className="card stack">
        <MachinePhoto session={s.id} list={listJson} current="" />
        <details open={names.length === 0 || pick === "1"}>
          <summary>Add an exercise from the list</summary>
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
      </section>

      <form action={finishSession} className="session-foot">
        <input type="hidden" name="session" value={s.id} />
        <button type="submit" className="big-btn">Finish workout</button>
      </form>
    </>
  );
}
