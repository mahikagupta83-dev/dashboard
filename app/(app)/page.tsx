import { auth } from "@/auth";
import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { AddTaskForm } from "@/components/AddTaskForm";
import { hasDatabase } from "@/lib/db";
import { addDays, greeting, niceDate, todayISO, weekStart, weekday } from "@/lib/dates";
import { checkEmailIn } from "@/lib/emailin";
import { bodyweight, dayEnergy, habitsWithLogs, plan, planNeedsSync, sessions, watchWorkouts } from "@/lib/data";
import { CALORIE_TARGET } from "@/lib/food";
import { listTasks, tryGoogle } from "@/lib/google";
import { fmtPace, fmtTime, isCardio, paceSec } from "@/lib/runs";
import { logWeight, startSession, syncPlanToCalendar, toggleHabit, toggleTask } from "./actions";

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/** Today, kept short on purpose: your workout, your body numbers, what's due, and today's habits.
 *  Everything else (calendar, pins, goals, money, reading, notes) lives under More. */
export default async function Today() {
  if (!hasDatabase()) return <NotReady />;
  const firstName = ((await auth())?.user?.name ?? "").split(" ")[0];
  const today = todayISO();
  const ws = weekStart(today);
  await safe(() => checkEmailIn(), 0); // picks up anything you emailed in (at most every 10 minutes)

  const [tasks, habits, planDays, weights, recent, watch, energy, needsSync] = await Promise.all([
    tryGoogle(() => listTasks()),
    safe(() => habitsWithLogs(today, today), []),
    safe(() => plan(), []),
    safe(() => bodyweight(30), []),
    safe(() => sessions(14), []),
    safe(() => watchWorkouts(8), []),
    safe(() => dayEnergy(today), null),
    safe(() => planNeedsSync(), false),
  ]);

  const todayPlan = planDays.find((p) => p.weekday === weekday(today));
  const lastWeight = weights[weights.length - 1];
  const eaten = energy?.eaten ?? 0;
  const goal = energy?.goal ?? CALORIE_TARGET;
  const left = goal - eaten;
  const trainedToday = [...recent, ...watch].some((x) => x.day === today);
  const openToday = recent.find((s) => s.day === today && !s.finished);
  const trainedThisWeek = new Set([...recent, ...watch].filter((x) => x.day >= ws && x.day <= addDays(ws, 6)).map((x) => x.day)).size;
  const openTasks = (tasks.data ?? []).filter((t) => !t.done);
  const dueTasks = openTasks.filter((t) => !t.due || t.due.slice(0, 10) <= today).slice(0, 6);
  const laterTasks = openTasks.length - dueTasks.length;
  const cardioDay = todayPlan ? todayPlan.exercises.every((x) => isCardio(x)) : false;

  return (
    <>
      <a className="body-strip" href="/food">
        <span className="bs-row">
          <span><b>{eaten.toLocaleString("en-GB")}</b> / {goal.toLocaleString("en-GB")} kcal</span>
          {energy?.protein ? <span><b>{energy.protein}</b> g protein</span> : null}
          {lastWeight && <span><b>{lastWeight.kg}</b> kg</span>}
          <span className="go">Log food</span>
        </span>
        <Progress value={eaten} max={goal} label={`Calories: ${eaten} eaten of ${goal}`} />
      </a>
      <header>
        <div className="label">{niceDate(today)}</div>
        <h1>{greeting()}{firstName ? `, ${firstName}` : ""}.</h1>
      </header>
      {needsSync && (
        <section className="card soft between" style={{ flexWrap: "wrap", gap: 12 }}>
          <p style={{ margin: 0 }}><b>Your new gym plan is in.</b> One tap puts it in Google Calendar.</p>
          <form action={syncPlanToCalendar}><button type="submit">Add to Google Calendar</button></form>
        </section>
      )}

      <div className="today-simple">
        <section className="card lace t-gym" aria-label="Gym">
          <div className="card-head"><span className="label">Gym today</span><a href="/fitness">Progress</a></div>
          <h2>{todayPlan ? todayPlan.title : "Rest day"}</h2>
          {todayPlan?.focus && <div className="chip" style={{ alignSelf: "flex-start" }}>{todayPlan.focus}</div>}
          {todayPlan && <div className="small muted">{todayPlan.exercises.join(" · ")}</div>}
          {watch.filter((w) => w.day === today).map((w) => (
            <div key={w.start} className="between small"><span>Done: {w.type.replace(" (logged here)", "")}</span>
              <b>{[w.km ? `${w.km} km` : "", fmtTime(w.seconds), paceSec(w) ? fmtPace(paceSec(w)!) : ""].filter(Boolean).join(" · ")}</b></div>
          ))}
          {trainedToday && !openToday ? (
            <p className="small"><b>Done today.</b> {trainedThisWeek} {trainedThisWeek === 1 ? "session" : "sessions"} this week.</p>
          ) : todayPlan ? (
            <form action={startSession}>
              <button type="submit" style={{ width: "100%" }}>{openToday ? "Carry on" : cardioDay ? "Start" : "Start session"}</button>
            </form>
          ) : (
            <p className="small muted">{trainedThisWeek} {trainedThisWeek === 1 ? "session" : "sessions"} this week.</p>
          )}

          <div className="label" style={{ marginTop: 10 }}>Body</div>
          <div className="between"><span>Calories {left >= 0 ? "left" : "over"}</span><b>{Math.abs(left).toLocaleString("en-GB")} kcal</b></div>
          <Progress value={eaten} max={goal} label="Calories eaten today" />
          <div className="small muted">{eaten.toLocaleString("en-GB")} eaten of {goal.toLocaleString("en-GB")}{energy?.burnt ? `, goal includes ${energy.burnt} burnt moving` : ""}{energy?.protein ? ` · ${energy.protein} g protein` : ""}</div>
          <div className="between" style={{ marginTop: 6 }}><span>Weight{lastWeight && lastWeight.day !== today ? `, ${niceDate(lastWeight.day, { day: "numeric", month: "short" })}` : ""}</span><b>{lastWeight ? `${lastWeight.kg} kg` : "not logged"}</b></div>
          <form className="inline" action={logWeight}>
            <label className="sr" htmlFor="kg-today">Today's weight in kg</label>
            <input id="kg-today" name="kg" inputMode="decimal" placeholder="Today's weight (kg)" />
            <button type="submit">Save</button>
          </form>
        </section>

        <section className="card t-todo">
          <div className="card-head"><span className="label">To-dos</span><a href="/tasks">All</a></div>
          <AddTaskForm id="new-task" placeholder="Add a to-do" small />
          {tasks.error && <p className="small muted">{tasks.error}</p>}
          {dueTasks.length === 0 && !tasks.error && <p className="muted">Nothing due. Lovely.</p>}
          {dueTasks.map((t) => (
            <form key={t.id} action={toggleTask} className="check">
              <input type="hidden" name="list" value={t.list} />
              <input type="hidden" name="id" value={t.id} />
              <input type="hidden" name="done" value="1" />
              <button type="submit" className="hbtn" aria-label={`Mark ${t.title} done`} />
              <span>{t.title}{t.due && t.due.slice(0, 10) < today ? <span className="small muted"> · overdue</span> : null}</span>
            </form>
          ))}
          {laterTasks > 0 && <a className="small" href="/tasks">{laterTasks} more coming up</a>}
        </section>

        <section className="card t-habits" aria-label="Habits today">
          <div className="card-head"><span className="label">Habits today</span><a href="/habits">Week view</a></div>
          {habits.length === 0 && <p className="muted"><a href="/habits">Add your first habit</a></p>}
          {habits.map((h) => {
            const on = h.days.includes(today);
            return (
              <form key={h.id} action={toggleHabit} className="check">
                <input type="hidden" name="id" value={h.id} />
                <input type="hidden" name="day" value={today} />
                <button type="submit" className={`hbtn${on ? " on" : ""}`} aria-pressed={on} aria-label={`${h.name} today`}>{on ? "✓" : ""}</button>
                <span>{h.name}</span>
              </form>
            );
          })}
        </section>
      </div>
    </>
  );
}
