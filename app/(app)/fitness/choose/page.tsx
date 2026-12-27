import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { todayISO, weekday } from "@/lib/dates";
import { plan, sessions } from "@/lib/data";
import { workoutChoices } from "@/lib/fitness";
import { requireUser } from "@/lib/session";
import { startSession } from "../../actions";

/** "What are you doing today?": one tap starts any session, so the plan never gets in the way. */
export default async function ChooseWorkout() {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const today = todayISO();
  const [planDays, recent] = await Promise.all([plan(), sessions(10)]);
  const choices = workoutChoices(planDays, weekday(today));
  const current = recent.find((s) => s.day === today && !s.finished);
  const groups: [string, typeof choices][] = [
    ["Planned for today", choices.filter((c) => c.kind === "today")],
    ["By muscle group", choices.filter((c) => c.kind === "quick")],
    ["From your weekly plan", choices.filter((c) => c.kind === "plan")],
    ["Something else", choices.filter((c) => c.kind === "own")],
  ];
  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1 className="h1-small">What are you doing today?</h1>
          <p className="sub">Tap one to start. You can skip or add exercises once you're in.</p>
        </div>
        <a className="btn ghost small" href="/fitness">Back</a>
      </header>
      {groups.filter(([, list]) => list.length).map(([label, list]) => (
        <section key={label} className="stack choose-group" aria-label={label}>
          <div className="label">{label}</div>
          {list.map((c) => (
            <form key={c.title} action={startSession}>
              <input type="hidden" name="choice" value={c.title} />
              <button type="submit" className={`choice${c.kind === "today" ? " today-choice" : ""}`}>
                <span className="choice-title">{c.kind === "own" ? "Build my own" : c.title}{current?.title === c.title ? " (in progress)" : ""}</span>
                <span className="choice-sub">{c.exercises.length ? c.exercises.join(", ") : c.focus}</span>
              </button>
            </form>
          ))}
        </section>
      ))}
    </>
  );
}
