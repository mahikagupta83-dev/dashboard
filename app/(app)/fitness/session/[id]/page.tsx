import { notFound } from "next/navigation";

import { RestTimer } from "@/components/RestTimer";
import { niceDate, weekday } from "@/lib/dates";
import { exercises, lastTime, plan, session as getSession, setsForExercise } from "@/lib/data";
import { e1rm, nextTarget, progressByDay } from "@/lib/fitness";
import { deleteSet, finishSession, logSet } from "../../../actions";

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

      <RestTimer />

      {names.map((n) => {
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
              <input id={`reps-${n}`} name="reps" inputMode="numeric" placeholder="reps" defaultValue={lastSet?.reps ?? ""} style={{ maxWidth: 110 }} />
              <button type="submit">Log set {mine.length + 1}</button>
            </form>
          </section>
        );
      })}

      <section className="card">
        <h3>Add another exercise</h3>
        <form className="inline" action={`/fitness/session/${s.id}`}>
          <label className="sr" htmlFor="add">Exercise</label>
          <select id="add" name="add">
            {exs.filter((e) => !names.includes(e.name)).map((e) => <option key={e.id}>{e.name}</option>)}
          </select>
          <button className="ghost" type="submit">Add</button>
        </form>
        <p className="small muted">Not in the list? Add it on <a href="/fitness/plan#exercises">the gym schedule page</a>.</p>
      </section>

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
