import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { WEEKDAYS } from "@/lib/dates";
import { exercises, muscleTargets, plan, planNeedsSync } from "@/lib/data";
import { MUSCLES } from "@/lib/fitness";
import { requireUser } from "@/lib/session";
import { addExercise, savePlanDay, setMuscleTarget, syncPlanToCalendar } from "../../actions";

export default async function Plan() {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const [days, exs, targets] = await Promise.all([plan(), exercises(), muscleTargets()]);
  const synced = days.some((d) => d.calendar_event_id);
  const needsSync = await planNeedsSync();
  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1>Gym schedule</h1>
        </div>
        <div className="row">
          <a className="btn ghost" href="/fitness">Back to Fitness</a>
          <form action={syncPlanToCalendar}>
            <button className="ghost" type="submit">{synced ? "Sync all again" : "Add all to Google Calendar"}</button>
          </form>
        </div>
      </header>
      {needsSync && (
        <section className="card soft between" style={{ flexWrap: "wrap", gap: 12 }}>
          <p style={{ margin: 0 }}><b>Your new gym plan is in.</b> One tap puts it in Google Calendar.</p>
          <form action={syncPlanToCalendar}><button type="submit">Add to Google Calendar</button></form>
        </section>
      )}
      <p className="muted">Saving a day puts it in Google Calendar as a weekly repeating event, and updates it when you change it. Leave a day's name empty to make it a rest day (its calendar event is removed).</p>

      <div className="grid">
        {WEEKDAYS.map((name, i) => {
          const d = days.find((x) => x.weekday === i);
          return (
            <form key={name} className="card s6" action={savePlanDay}>
              <input type="hidden" name="weekday" value={i} />
              <div className="card-head"><h3>{name}</h3>{d?.calendar_event_id && <span className="chip">In calendar</span>}</div>
              <div className="row">
                <label className="field" style={{ flex: 1 }}>Session<input name="title" defaultValue={d?.title ?? ""} placeholder="e.g. Legs (empty = rest)" /></label>
                <label className="field" style={{ flex: 1 }}>Focus<input name="focus" defaultValue={d?.focus ?? ""} placeholder="e.g. Quads" /></label>
              </div>
              <div className="when small muted">
                <label htmlFor={`time-${i}`}>At</label>
                <input id={`time-${i}`} name="time" type="time" defaultValue={d?.time ?? "18:00"} />
                <label htmlFor={`mins-${i}`}>for</label>
                <input id={`mins-${i}`} name="minutes" inputMode="numeric" defaultValue={d?.minutes ?? 60} aria-label={`${name} minutes`} />
                <span>min</span>
              </div>
              <details>
                <summary>Exercises ({d?.exercises.length ?? 0})</summary>
                <div className="stack" style={{ marginTop: 8 }}>
                  {[0, 1, 2, 3, 4, 5, 6].map((k) => (
                    <select key={k} name="exercises" defaultValue={d?.exercises[k] ?? ""} aria-label={`${name} exercise ${k + 1}`}>
                      <option value="">(none)</option>
                      {exs.map((e) => <option key={e.id} value={e.name}>{e.name} · {e.muscle}</option>)}
                    </select>
                  ))}
                </div>
              </details>
              <button className="ghost" type="submit">Save {name}</button>
            </form>
          );
        })}
      </div>

      <div className="grid">
        <section className="card s6" id="exercises">
          <h3>Add an exercise</h3>
          <form className="stack" action={addExercise}>
            <label className="field">Name<input name="name" placeholder="e.g. Hack squat" /></label>
            <div className="row">
              <label className="field" style={{ flex: 1 }}>Main muscle
                <select name="muscle">{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
              </label>
              <label className="field" style={{ flex: 1 }}>Also works (optional)
                <select name="secondary"><option value="">(none)</option>{MUSCLES.map((m) => <option key={m}>{m}</option>)}</select>
              </label>
            </div>
            <button type="submit">Add exercise</button>
          </form>
          <p className="small muted">{exs.length} exercises in your list.</p>
        </section>
        <section className="card s6" id="targets">
          <h3>Weekly sets per muscle</h3>
          <p className="small muted">How many hard sets you aim for each week. 10 is a common starting point.</p>
          {MUSCLES.map((m) => (
            <form key={m} className="inline" action={setMuscleTarget}>
              <input type="hidden" name="muscle" value={m} />
              <span style={{ width: 110 }}>{m}</span>
              <label className="sr" htmlFor={`t-${m}`}>{m} sets per week</label>
              <input id={`t-${m}`} name="sets" inputMode="numeric" defaultValue={targets[m] ?? 10} style={{ maxWidth: 90 }} />
              <button className="ghost small" type="submit">Save</button>
            </form>
          ))}
        </section>
      </div>
    </>
  );
}
