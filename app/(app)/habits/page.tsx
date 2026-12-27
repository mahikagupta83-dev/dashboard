import { MoveButtons } from "@/components/MoveButtons";
import { NotReady } from "@/components/NotReady";
import { getSetting, hasDatabase } from "@/lib/db";
import { addDays, niceDate, todayISO, WD, weekStart } from "@/lib/dates";
import { habitsWithLogs, streak } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { addHabit, archiveHabit, editHabit, setHabitView, toggleHabit } from "../actions";

const VIEWS = [
  ["ticks", "Checklist"],
  ["dots", "Dots"],
  ["squares", "Heatmap"],
  ["bars", "Bars"],
] as const;

export default async function Habits({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const saved = await getSetting<string>("habit_view", "ticks");
  const view = (await searchParams).view ?? saved;
  const today = todayISO();
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const heatStart = addDays(ws, -7 * 11);
  const habits = await habitsWithLogs(heatStart, addDays(ws, 6));
  const streaks = await Promise.all(habits.map((h) => streak(h.id)));

  const Toggle = ({ id, day, on, name }: { id: number; day: string; on: boolean; name: string }) => (
    <form action={toggleHabit} style={{ display: "inline" }}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="day" value={day} />
      <button type="submit" className={view === "dots" ? `dot${on ? " on" : ""}` : `hbtn${on ? " on" : ""}`} style={view === "dots" ? { padding: 0, width: 26, height: 26 } : undefined}
        aria-pressed={on} aria-label={`${name}, ${niceDate(day, { weekday: "long" })}`}>
        {view === "dots" ? "" : on ? "✓" : ""}
      </button>
    </form>
  );

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1>Little rituals</h1>
          <p className="sub">Week of {niceDate(ws, { day: "numeric", month: "long" })}</p>
        </div>
        <div className="row">
          {VIEWS.map(([k, l]) => <a key={k} className="pill" aria-current={view === k ? "true" : undefined} href={`/habits?view=${k}`}>{l}</a>)}
          {view !== saved && (
            <form action={setHabitView}><input type="hidden" name="view" value={view} /><button className="ghost small" type="submit">Make this my default</button></form>
          )}
        </div>
      </header>

      <section className="card">
        {habits.length === 0 && <p className="muted">No habits yet. Add one below.</p>}

        {(view === "ticks" || view === "dots") && habits.length > 0 && (
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th scope="col" style={{ width: "30%" }}>Habit</th>{week.map((d, i) => <th key={d} scope="col" style={{ width: "8%", textAlign: "center" }}>{WD[i]}</th>)}<th scope="col" style={{ width: "14%" }}>Streak</th></tr></thead>
              <tbody>
                {habits.map((h, i) => (
                  <tr key={h.id}>
                    <th scope="row" style={{ fontWeight: 500 }}>{h.name}</th>
                    {week.map((d) => <td key={d} style={{ textAlign: "center" }}>{d <= today ? <Toggle id={h.id} day={d} on={h.days.includes(d)} name={h.name} /> : <span className="muted">·</span>}</td>)}
                    <td className="small muted">{streaks[i] > 0 ? `${streaks[i]} days` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {view === "squares" && habits.map((h) => (
          <div key={h.id} className="stack" style={{ gap: 6 }}>
            <div className="between"><b>{h.name}</b><span className="small muted">last 12 weeks</span></div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(12, 16px)", gridTemplateRows: "repeat(7, 16px)", gridAutoFlow: "column", gap: 3 }} role="img"
              aria-label={`${h.name}: done ${h.days.length} days in the last 12 weeks`}>
              {Array.from({ length: 84 }, (_, i) => addDays(heatStart, i)).map((d) => (
                <span key={d} className={`sq${h.days.includes(d) ? " on" : ""}`} title={d} style={{ opacity: d > today ? 0.3 : 1 }} />
              ))}
            </div>
          </div>
        ))}

        {view === "bars" && habits.map((h) => {
          const n = h.days.filter((d) => d >= ws).length;
          return (
            <div key={h.id} className="stack" style={{ gap: 5 }}>
              <div className="between"><span>{h.name}</span><span className="small muted">{n} / {h.target_per_week} this week</span></div>
              <div className="bar" style={{ height: 12 }}><span style={{ width: `${Math.min(100, (n / h.target_per_week) * 100)}%` }} /></div>
            </div>
          );
        })}
      </section>

      <div className="grid">
        <section className="card s6">
          <h3>Add a habit</h3>
          <form className="inline" action={addHabit}>
            <label className="sr" htmlFor="h-name">Habit</label>
            <input id="h-name" name="name" placeholder="e.g. Morning pages" />
            <label className="sr" htmlFor="h-t">Days per week</label>
            <input id="h-t" name="target" inputMode="numeric" placeholder="days/week" style={{ maxWidth: 110 }} />
            <button type="submit">Add</button>
          </form>
        </section>
        <section className="card s6">
          <h3>Edit your habits</h3>
          <p className="small muted">Change the words or the days per week, or use the arrows to reorder. Removing keeps its history, it just stops showing.</p>
          {habits.length === 0 && <p className="muted">Nothing to edit yet.</p>}
          <ul className="list">
            {habits.map((h, n) => (
              <li key={h.id} className="habit-edit">
                <MoveButtons list="habits" id={h.id} name={h.name} first={n === 0} last={n === habits.length - 1} />
                <form className="inline" action={editHabit}>
                  <input type="hidden" name="id" value={h.id} />
                  <label className="sr" htmlFor={`hn-${h.id}`}>Habit name</label>
                  <input id={`hn-${h.id}`} name="name" defaultValue={h.name} required maxLength={80} />
                  <label className="sr" htmlFor={`ht-${h.id}`}>Days per week</label>
                  <input id={`ht-${h.id}`} name="target" type="number" min="1" max="7" inputMode="numeric" defaultValue={h.target_per_week} className="days" />
                  <button type="submit" className="small">Save</button>
                </form>
                <form action={archiveHabit}><input type="hidden" name="id" value={h.id} /><button className="ghost small" type="submit" aria-label={`Remove ${h.name}`}>Remove</button></form>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
