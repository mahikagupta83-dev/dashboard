import { MoveButtons } from "@/components/MoveButtons";
import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { hasDatabase, sql } from "@/lib/db";
import { niceDate } from "@/lib/dates";
import { goals } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { addGoal, reviewGoal, setGoalStatus, updateGoalProgress } from "../actions";

const PROMPTS = ["What moved this forward lately?", "What’s getting in the way?", "Is the target still right?", "What’s the next small step?"];

export default async function Goals() {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const [active, paused] = await Promise.all([goals("active"), goals("paused")]);
  const s = await sql();
  const reviews = await s`select * from goal_reviews order by created_at desc limit 200`;
  const areas = [...new Set(active.map((g) => g.area))];
  return (
    <>
      <header>
        <h1>Where you’re heading</h1>
      </header>
      <p className="muted">Check in on a goal any time. You’ll also be nudged each quarter, and when a goal hasn’t moved for two weeks. Use the arrows to put them in your own order.</p>

      {areas.map((a) => (
        <section key={a} className="stack">
          <h2>{a}</h2>
          <div className="grid">
            {active.filter((g) => g.area === a).map((g, i, inArea) => {
              const mine = reviews.filter((r) => r.goal_id === g.id);
              const prompt = PROMPTS[(g.id + mine.length) % PROMPTS.length];
              return (
                <article key={g.id} id={`goal-${g.id}`} className="card s6">
                  <div className="card-head"><h3>{g.title}</h3><span className="row">{g.due && <span className="small muted">by {niceDate(g.due, { day: "numeric", month: "short", year: "numeric" })}</span>}<MoveButtons list="goals" id={g.id} name={g.title} first={i === 0} last={i === inArea.length - 1} /></span></div>
                  {g.why && <p className="small muted">{g.why}</p>}
                  {g.target ? (
                    <>
                      <Progress value={g.current} max={g.target} label={g.title} />
                      <form className="inline" action={updateGoalProgress}>
                        <input type="hidden" name="id" value={g.id} />
                        <label className="sr" htmlFor={`cur-${g.id}`}>Progress</label>
                        <input id={`cur-${g.id}`} name="current" inputMode="decimal" defaultValue={g.current} style={{ maxWidth: 110 }} />
                        <span className="small muted">of {g.target} {g.unit}</span>
                        <button className="ghost small" type="submit">Update</button>
                      </form>
                    </>
                  ) : null}
                  <details>
                    <summary>Check in{mine.length ? ` (${mine.length} so far)` : ""}</summary>
                    <form className="stack" action={reviewGoal} style={{ marginTop: 8 }}>
                      <input type="hidden" name="id" value={g.id} />
                      <input type="hidden" name="prompt" value={prompt} />
                      <label className="field">{prompt}<textarea name="answer" /></label>
                      <button type="submit">Save check-in</button>
                    </form>
                    {mine.slice(0, 3).map((r) => (
                      <p key={r.id} className="small" style={{ marginTop: 8 }}><span className="muted">{new Date(r.created_at).toLocaleDateString("en-GB")} · {r.prompt}</span><br />{r.answer}</p>
                    ))}
                  </details>
                  <div className="row">
                    <form action={setGoalStatus}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="status" value="done" /><button className="ghost small" type="submit">Achieved</button></form>
                    <form action={setGoalStatus}><input type="hidden" name="id" value={g.id} /><input type="hidden" name="status" value="paused" /><button className="ghost small" type="submit">Pause</button></form>
                  </div>
                  <span hidden>{i}</span>
                </article>
              );
            })}
          </div>
        </section>
      ))}

      <section className="card">
        <h3>New goal</h3>
        <form className="stack" action={addGoal}>
          <div className="row">
            <label className="field" style={{ flex: 3 }}>Goal<input name="title" placeholder="e.g. Run a half marathon" /></label>
            <label className="field" style={{ flex: 1 }}>Area<input name="area" placeholder="Health, Career…" list="areas" /></label>
            <datalist id="areas">{["Health", "Fitness", "Career", "Study", "Money", "Creative", "Relationships", "Life"].map((a) => <option key={a} value={a} />)}</datalist>
          </div>
          <div className="row">
            <label className="field" style={{ flex: 1 }}>Target number (optional)<input name="target" inputMode="decimal" placeholder="e.g. 24" /></label>
            <label className="field" style={{ flex: 1 }}>Unit<input name="unit" placeholder="books, kg, £…" /></label>
            <label className="field" style={{ flex: 1 }}>By when<input name="due" type="date" /></label>
          </div>
          <label className="field">Why it matters<input name="why" placeholder="The reason you’ll remember on hard days" /></label>
          <button type="submit">Add goal</button>
        </form>
      </section>

      {paused.length > 0 && (
        <section className="card">
          <h3>Paused</h3>
          {paused.map((g) => (
            <form key={g.id} action={setGoalStatus} className="between">
              <input type="hidden" name="id" value={g.id} /><input type="hidden" name="status" value="active" />
              <span>{g.title}</span><button className="ghost small" type="submit">Resume</button>
            </form>
          ))}
        </section>
      )}
    </>
  );
}
