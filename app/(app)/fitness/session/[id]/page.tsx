import { notFound } from "next/navigation";

import { niceDate, weekday } from "@/lib/dates";
import { exercises, lastTime, plan, runs, session as getSession, setsForExercise, watchWorkouts } from "@/lib/data";
import { e1rm, nextTarget, PLAN_UPDATE, progressByDay } from "@/lib/fitness";
import { cardioRow, fmtPace, fmtTime, isCardio, kmh, matchesCardio, paceSec } from "@/lib/runs";
import { deleteSet, finishSession, logCardio, logSet } from "../../../actions";

export default async function SessionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ add?: string }> }) {
  const { id } = await params;
  const { add } = await searchParams;
  const s = await getSession(Number(id));
  if (!s) notFound();
  const [planDays, exs] = await Promise.all([plan(), exercises()]);
  const p =
    planDays.find((d) => d.title === s.title && d.focus === s.focus) ??
    planDays.find((d) => d.weekday === weekday(s.day) && d.title === s.title) ??
    (s.sets.length ? undefined : planDays.find((d) => d.weekday === weekday(s.day)));
  const names = [...new Set([...(p?.exercises ?? []), ...s.sets.map((x) => x.exercise), ...(add ? [add] : [])])];
  const muscleOf = Object.fromEntries(exs.map((e) => [e.name, e.muscle]));
  const cardio = (n: string) => isCardio(n, muscleOf[n]);
  const [watch, runList] = await Promise.all([watchWorkouts(3), runs(180)]);
  const doneToday = watch.filter((w) => w.day === s.day);
  const weeksIn = Math.floor((Date.parse(s.day) - Date.parse(PLAN_UPDATE.version)) / (7 * 86400000));
  const last = await lastTime(names, s.day);
  const bests = Object.fromEntries(
    await Promise.all(names.map(async (n) => [n, Math.max(0, ...progressByDay(await setsForExercise(n)).filter((pt) => pt.day < s.day).map((pt) => pt.e1rm))] as const)),
  );

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <div className="label">{niceDate(s.day)}{s.finished ? " · finished" : ""}</div>
          <h1>{s.title}{s.focus ? ` · ${s.focus}` : ""}</h1>
        </div>
        <a className="btn ghost" href="/fitness">Back to Fitness</a>
      </header>

      {names.filter(cardio).map((n) => {
        const recorded = doneToday.filter((w) => matchesCardio(n, w.type));
        const earlierRun = runList.find((r) => r.day < s.day) ?? null;
        const tip = cardioRow(n, earlierRun, weeksIn, s.title);
        return (
          <section key={n} className="card">
            <div className="card-head"><h2>{n}</h2>{recorded.length > 0 && <span className="chip">Done</span>}</div>
            {tip && <p className="small muted">Last time: {tip.last}. Aim: {tip.aim}.</p>}
            {recorded.length > 0 ? (
              <>
                <p className="small">From your watch, already counted. Nothing to type:</p>
                <ul className="list">
                  {recorded.map((w) => {
                    const pace = paceSec(w);
                    return (
                      <li key={w.start} className="between small">
                        <span>{w.type}{(w.parts ?? 1) > 1 ? ` · ${w.parts} recordings joined` : ""}</span>
                        <span>{[w.km ? `${w.km} km` : "", fmtTime(w.seconds), pace ? fmtPace(pace) : "", kmh(w) ? `${kmh(w)} km/h` : "", w.hr ? `${w.hr} bpm` : ""].filter(Boolean).join(" · ")}</span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="small muted">If you wore your watch, this fills in by itself after the Health sync. Otherwise type it here:</p>
            )}
            <details open={recorded.length === 0}>
              <summary>{recorded.length ? "Add another by hand" : "Log it yourself"}</summary>
              <form action={logCardio} className="food-manual" style={{ gridTemplateColumns: "1fr 1fr 1fr auto" }}>
                <input type="hidden" name="exercise" value={n} />
                <input type="hidden" name="session" value={s.id} />
                <input type="hidden" name="day" value={s.day} />
                <label className="field">Time (min:sec)<input name="time" placeholder="38:04" pattern="\d{1,3}(:\d{1,2}){0,2}" required /></label>
                <label className="field">Distance (km)<input name="km" type="number" inputMode="decimal" step="0.01" min="0" max="300" placeholder="optional" /></label>
                <label className="field">Avg heart rate<input name="hr" type="number" inputMode="numeric" min="40" max="240" placeholder="optional" /></label>
                <button type="submit">Save</button>
              </form>
            </details>
          </section>
        );
      })}

      {names.filter((n) => !cardio(n)).map((n) => {
        const mine = s.sets.filter((x) => x.exercise === n);
        const l = last[n];
        const next = l ? nextTarget(l, Math.max(...l.map((x) => x.reps))) : null;
        const lastSet = mine[mine.length - 1];
        const newBest = mine.some((x) => bests[n] > 0 && e1rm(x.kg, x.reps) > bests[n]);
        return (
          <section key={n} className="card">
            <div className="card-head">
              <h2>{n}</h2>
              {newBest && <span className="chip">New best</span>}
            </div>
            <p className="small muted">
              {l ? `Last time: ${l.map((x) => `${x.kg}×${x.reps}`).join(", ")}. ${next?.note ?? ""}` : "First time logging this one."}
            </p>
            {mine.length > 0 && (
              <table className="t">
                <thead><tr><th scope="col" style={{ width: "20%" }}>Set</th><th scope="col" style={{ width: "30%" }}>kg</th><th scope="col" style={{ width: "30%" }}>Reps</th><th scope="col" style={{ width: "20%" }}><span className="sr">Remove</span></th></tr></thead>
                <tbody>
                  {mine.map((x) => (
                    <tr key={x.id}>
                      <th scope="row">{x.set_no}</th>
                      <td>{x.kg}</td>
                      <td>{x.reps}</td>
                      <td>
                        <form action={deleteSet}>
                          <input type="hidden" name="id" value={x.id} />
                          <input type="hidden" name="session" value={s.id} />
                          <button className="link" type="submit" aria-label={`Remove set ${x.set_no}`}>Remove</button>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <form className="inline" action={logSet}>
              <input type="hidden" name="session" value={s.id} />
              <input type="hidden" name="exercise" value={n} />
              <label className="sr" htmlFor={`kg-${n}`}>{n} weight in kg</label>
              <input id={`kg-${n}`} name="kg" inputMode="decimal" placeholder="kg" defaultValue={lastSet?.kg ?? next?.kg ?? ""} style={{ maxWidth: 110 }} />
              <label className="sr" htmlFor={`reps-${n}`}>{n} reps</label>
              <input id={`reps-${n}`} name="reps" inputMode="numeric" placeholder="reps" defaultValue={lastSet?.reps ?? l?.[0]?.reps ?? ""} style={{ maxWidth: 110 }} />
              <button type="submit">Done set {mine.length + 1}</button>
            </form>
          </section>
        );
      })}

      <details className="card">
        <summary>Add another exercise</summary>
        <form className="inline" action={`/fitness/session/${s.id}`}>
          <label className="sr" htmlFor="add">Exercise</label>
          <select id="add" name="add">
            {exs.filter((e) => !names.includes(e.name)).map((e) => <option key={e.id}>{e.name}</option>)}
          </select>
          <button className="ghost" type="submit">Add</button>
        </form>
        <p className="small muted">Not in the list? Add it on <a href="/fitness/plan#exercises">the gym schedule page</a>.</p>
      </details>

      <section className="card">
        <form className="stack" action={finishSession}>
          <input type="hidden" name="session" value={s.id} />
          <label className="field">How did it feel? (optional)
            <textarea name="notes" defaultValue={s.notes} placeholder="Energy, form, anything to remember next time" />
          </label>
          <button type="submit">Finish session</button>
        </form>
      </section>
    </>
  );
}
