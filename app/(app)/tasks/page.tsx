import { niceDate, todayISO } from "@/lib/dates";
import { listTasks, tryGoogle } from "@/lib/google";
import { AddTaskForm } from "@/components/AddTaskForm";
import { findCopies } from "@/lib/taskcopies";
import { requireUser } from "@/lib/session";
import { removeTaskCopies, toggleTask } from "../actions";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  await requireUser();
  const showDone = (await searchParams).done === "1";
  const today = todayISO();
  const tasks = await tryGoogle(() => listTasks({ showCompleted: showDone }));
  const copies = showDone ? [] : findCopies(tasks.data ?? []);
  const lists = [...new Set((tasks.data ?? []).map((t) => t.listName))];
  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1>To-dos and reminders</h1>
          <p className="sub">From Google Tasks</p>
        </div>
        <a className="pill" href={showDone ? "/tasks" : "/tasks?done=1"}>{showDone ? "Hide done" : "Show done"}</a>
      </header>
      <p className="muted small">These are your Google Tasks, so they’re the same on your iPhone (Google Tasks app), on Windows at work (Gmail or Google Calendar side panel) and here. Tasks with a date remind you on your phone.</p>
      <section className="card">
        <AddTaskForm id="t-title" placeholder="New to-do or reminder" withDue />
      </section>
      {tasks.error && <p className="error">{tasks.error}</p>}
      {copies.length > 0 && (
        <section className="card soft">
          <p style={{ margin: "0 0 10px" }}>
            Some to-dos are in more than once:{" "}
            {copies.map((c) => `“${c.title}” ×${c.copies.length + 1}`).join(", ")}.
          </p>
          <form action={removeTaskCopies}>
            <button type="submit">Remove the extra copies</button>
          </form>
          <p className="small muted">Keeps one of each. The extra copies are deleted from Google Tasks.</p>
        </section>
      )}
      {lists.map((l) => (
        <section key={l} className="card">
          <h3>{l}</h3>
          {(tasks.data ?? []).filter((t) => t.listName === l).map((t) => {
            const overdue = !t.done && t.due && t.due.slice(0, 10) < today;
            return (
              <form key={t.id} action={toggleTask} className="check">
                <input type="hidden" name="list" value={t.list} />
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="done" value={t.done ? "0" : "1"} />
                <button type="submit" className={`hbtn${t.done ? " on" : ""}`} aria-pressed={t.done} aria-label={`${t.done ? "Undo" : "Done"}: ${t.title}`}>{t.done ? "✓" : ""}</button>
                <span style={{ textDecoration: t.done ? "line-through" : undefined }}>{t.title}</span>
                {t.due && <span className={`small ${overdue ? "error" : "muted"}`}>{niceDate(t.due.slice(0, 10), { weekday: "short", day: "numeric", month: "short" })}</span>}
              </form>
            );
          })}
        </section>
      ))}
    </>
  );
}
