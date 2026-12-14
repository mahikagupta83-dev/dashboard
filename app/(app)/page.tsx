import { auth } from "@/auth";
import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { getSetting, hasDatabase } from "@/lib/db";
import { addDays, greeting, londonMidnight, niceDate, timeOf, todayISO, weekStart, weekday } from "@/lib/dates";
import { checkEmailIn } from "@/lib/emailin";
import { bodyweight, books, goals, habitsWithLogs, inbox, journal, plan, streak } from "@/lib/data";
import { FINANCE_URL, financeSummary, gbp } from "@/lib/finance";
import { listBirthdays, listEvents, listTasks, searchMail, tryGoogle } from "@/lib/google";
import { nudges } from "@/lib/nudges";
import { currentPalette } from "@/lib/palette";
import { listBoards, listPins, pinterestConnected } from "@/lib/pinterest";
import { latestPosts } from "@/lib/substack";
import { inboxDone, quickAddTask, toggleHabit, toggleTask } from "./actions";
import { KIND_LABELS, type Kind } from "@/lib/sorting";

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/** A photo for today: rotates through your Pinterest pins, a new one each day. */
async function photoOfTheDay(today: string) {
  if (!pinterestConnected()) return null;
  const boards = await listBoards();
  const pick = await getSetting<string[]>("rotation_boards", []);
  const use = boards.filter((b) => (pick.length ? pick.includes(b.id) : !/theme\W*q\d/i.test(b.name))).slice(0, 4);
  const pins = (await Promise.all(use.map((b) => listPins(b.id, 25).then((ps) => ps.map((p) => ({ ...p, board: b.name })))))).flat().filter((p) => p.image);
  if (!pins.length) return null;
  const n = Number(today.replaceAll("-", "")) % pins.length;
  return pins[n];
}

export default async function Today() {
  if (!hasDatabase()) return <NotReady />;
  const firstName = ((await auth())?.user?.name ?? "").split(" ")[0];
  const today = todayISO();
  const from = londonMidnight(today);
  const to = londonMidnight(addDays(today, 1));
  const ws = weekStart(today);
  await safe(() => checkEmailIn(), 0); // picks up anything you emailed in (at most every 10 minutes)

  const [events, tasks, mail, birthdays, habits, goalList, bookList, planDays, weights, notes, journalRows, finance, photo, palette, posts, themeSeen] =
    await Promise.all([
      tryGoogle(() => listEvents(from, to)),
      tryGoogle(() => listTasks()),
      tryGoogle(() => searchMail("is:unread in:inbox category:primary", 4)),
      tryGoogle(() => listBirthdays(from, londonMidnight(addDays(today, 21)))),
      safe(() => habitsWithLogs(ws, addDays(ws, 6)), []),
      safe(() => goals(), []),
      safe(() => books(), []),
      safe(() => plan(), []),
      safe(() => bodyweight(30), []),
      safe(() => inbox(), []),
      safe(() => journal(60), []),
      financeSummary(),
      safe(() => photoOfTheDay(today), null),
      currentPalette(),
      safe(async () => latestPosts((await getSetting<string[]>("substack", [])).slice(0, 8), 1), []),
      safe(() => getSetting<string | null>("quarter_seen", null), null),
    ]);

  const todayPlan = planDays.find((p) => p.weekday === weekday(today));
  const reading = bookList.find((b) => b.status === "reading");
  const lastWeight = weights[weights.length - 1];
  const openTasks = (tasks.data ?? []).filter((t) => !t.done);
  const dueAll = openTasks.filter((t) => !t.due || t.due.slice(0, 10) <= today);
  const dueTasks = dueAll.slice(0, 10);
  const laterTasks = openTasks.length - dueTasks.length;
  const streaks = await Promise.all(habits.map((h) => safe(() => streak(h.id), 0)));
  const nudgeList = nudges({
    today,
    goals: goalList.map((g) => ({ id: g.id, title: g.title, updated: new Date(g.updated_at).toISOString(), lastReview: g.last_review ? new Date(g.last_review).toISOString() : null })),
    journalKinds: journalRows.map((j) => ({ kind: j.kind, day: j.day })),
    lastWeighIn: lastWeight?.day ?? null,
    quarterThemeSeen: themeSeen,
  }).slice(0, 3);

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <div className="label">{niceDate(today)} · {palette.name}</div>
          <h1>{greeting()}{firstName ? `, ${firstName}` : ""}.</h1>
        </div>
      </header>

      {nudgeList.length > 0 && (
        <section className="stack" aria-label="Nudges">
          {nudgeList.map((n) => (
            <div key={n.key} className="card soft" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", padding: "12px 18px" }}>
              <div><b>{n.title}</b> <span className="muted">{n.body}</span></div>
              <a className="btn dark small" href={n.href}>{n.action}</a>
            </div>
          ))}
        </section>
      )}

      <div className="grid">
        <section className="hero s7" aria-label="Photo of the day">
          {photo?.image && <img src={photo.image} alt={photo.title || "A pin from your mood board"} />}
          <div className="quote">
            <div className="serif" style={{ fontSize: 20 }}>“{palette.quote}”</div>
            <div className="small" style={{ opacity: 0.85 }}>
              {photo ? <>From your board <a href={photo.link} style={{ color: "inherit" }}>{(photo as { board?: string }).board}</a></> : <a href="/boards" style={{ color: "inherit" }}>Connect Pinterest to rotate your pins here</a>}
            </div>
          </div>
        </section>

        <section className="card s5">
          <div className="card-head"><span className="label">Today · Google Calendar</span><a href="/calendar?view=week">This week</a></div>
          {events.error && <p className="small muted">{events.error}</p>}
          {(events.data ?? []).length === 0 && !events.error && <p className="muted">Nothing in your calendar today.</p>}
          {(events.data ?? []).slice(0, 6).map((e) => (
            <a key={e.id + e.start} className="event" href={e.link} style={{ textDecoration: "none", color: "inherit" }}>
              <time>{e.allDay ? "All day" : timeOf(e.start)}</time>
              <span>{e.title}</span>
            </a>
          ))}
          {(birthdays.data ?? []).slice(0, 2).map((b) => (
            <div key={b.id} className="small">Birthday: <b>{b.title.replace(/'s birthday|’s birthday/i, "")}</b> · {niceDate(b.start.slice(0, 10), { weekday: "short", day: "numeric", month: "short" })}</div>
          ))}
        </section>

        <section className="card s12 first-on-phone" aria-label="To-dos and tangled thoughts">
          <div className="split">
            <div className="stack">
              <div className="card-head"><span className="label">To-dos · Google Tasks</span><a href="/tasks">All to-dos</a></div>
              <form className="inline" action={quickAddTask}>
                <label className="sr" htmlFor="new-task">New to-do</label>
                <input id="new-task" name="title" placeholder="Add a to-do" />
                <button type="submit" className="small">Add</button>
              </form>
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
            </div>
            <div className="stack">
              <div className="card-head"><span className="label">Tangled thoughts</span><a href="/inbox">All notes</a></div>
              {notes.length === 0 && <p className="muted small">Tap the round + button (bottom right) to jot something down. Anything you email or text in lands here too.</p>}
              <ul className="list">
                {notes.slice(0, 8).map((n) => (
                  <li key={n.id} className="between" style={{ alignItems: "flex-start" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <span className="chip">{KIND_LABELS[n.kind as Kind] ?? n.kind}</span>{" "}
                      <span style={{ overflowWrap: "anywhere" }}>{n.body.split("\n")[0].slice(0, 140)}</span>
                    </div>
                    <form action={inboxDone}><input type="hidden" name="id" value={n.id} /><button className="ghost small" type="submit">Done</button></form>
                  </li>
                ))}
              </ul>
              {notes.length > 8 && <a className="small" href="/inbox">{notes.length - 8} more</a>}
            </div>
          </div>
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Fitness</span><a href="/fitness">Open</a></div>
          <h3>{todayPlan ? `${todayPlan.title}${todayPlan.focus ? ` · ${todayPlan.focus}` : ""}` : "Rest day"}</h3>
          {todayPlan && <p className="small muted">{todayPlan.time} · {todayPlan.exercises.slice(0, 3).join(", ")}{todayPlan.exercises.length > 3 ? "…" : ""}</p>}
          <div className="between small"><span>Bodyweight</span><span>{lastWeight ? `${lastWeight.kg} kg · ${niceDate(lastWeight.day, { day: "numeric", month: "short" })}` : <a href="/fitness#weight">Log today</a>}</span></div>
          <a className="btn" href="/fitness">{todayPlan ? "Start session" : "See progress"}</a>
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Habits today</span><a href="/habits">Week</a></div>
          {habits.length === 0 && <p className="muted"><a href="/habits">Add your first habit</a></p>}
          {habits.map((h, i) => {
            const on = h.days.includes(today);
            return (
              <form key={h.id} action={toggleHabit} className="between">
                <input type="hidden" name="id" value={h.id} />
                <input type="hidden" name="day" value={today} />
                <span>{h.name} <span className="small muted">{streaks[i] > 1 ? `${streaks[i]} day streak` : ""}</span></span>
                <button type="submit" className={`hbtn${on ? " on" : ""}`} aria-pressed={on} aria-label={`${h.name} done today`}>{on ? "✓" : ""}</button>
              </form>
            );
          })}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Goals</span><a href="/goals">All goals</a></div>
          {goalList.length === 0 && <p className="muted"><a href="/goals">Set your first goal</a></p>}
          {goalList.slice(0, 3).map((g) => (
            <div key={g.id} className="stack" style={{ gap: 5 }}>
              <div className="between small"><span>{g.title}</span><span className="muted">{g.target ? `${g.current} / ${g.target}${g.unit ? ` ${g.unit}` : ""}` : ""}</span></div>
              {g.target ? <Progress value={g.current} max={g.target} label={g.title} /> : null}
            </div>
          ))}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Inbox · Gmail</span><a href="https://mail.google.com">Open Gmail</a></div>
          {mail.error && <p className="small muted">{mail.error}</p>}
          {(mail.data ?? []).length === 0 && !mail.error && <p className="muted">No unread emails in Primary.</p>}
          {(mail.data ?? []).map((m) => (
            <a key={m.id} href={m.link} className="small" style={{ color: "inherit", textDecoration: "none", borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
              <b>{m.from}</b>
              <div className="muted">{m.subject}</div>
            </a>
          ))}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Money · finance app</span><a href={FINANCE_URL}>Open</a></div>
          {finance ? (
            <>
              <div className="small muted">Left to spend in {finance.month}</div>
              <div className="serif" style={{ fontSize: 32 }}>{gbp(finance.left_to_spend)}</div>
              <Progress value={finance.spent} max={finance.budget} label="Spent of budget" />
              <div className="between small"><span>Spent {gbp(finance.spent)}</span><span>of {gbp(finance.budget)} budget</span></div>
              {finance.to_check > 0 && <a className="small" href={`${FINANCE_URL}/check`}>{finance.to_check} things to check</a>}
            </>
          ) : (
            <p className="muted small">Your finance app will show “left to spend” here once the two apps are linked (see Settings). Until then this opens it.</p>
          )}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Reading</span><a href="/books">Books</a></div>
          {reading ? (
            <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              {reading.cover_url && <img src={reading.cover_url} alt="" style={{ width: 56, borderRadius: 6 }} />}
              <div className="stack" style={{ gap: 4, flex: 1 }}>
                <b className="serif" style={{ fontSize: 17 }}>{reading.title}</b>
                <span className="small muted">{reading.author}{reading.pages ? ` · p. ${reading.current_page} of ${reading.pages}` : ""}</span>
                {reading.pages ? <Progress value={reading.current_page} max={reading.pages} label="Reading progress" /> : null}
              </div>
            </div>
          ) : (
            <p className="muted"><a href="/books">Add the book you're reading</a></p>
          )}
          {posts.slice(0, 2).map((p) => (
            <a key={p.link} href={p.link} className="small" style={{ color: "inherit" }}>{p.title} <span className="muted">· {p.publication}</span></a>
          ))}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Reflect</span><a href="/journal">Journal</a></div>
          <p className="serif" style={{ fontSize: 19 }}>{["What made today feel like you?", "Three good things today", "What would make tomorrow great?"][Number(today.slice(8)) % 3]}</p>
          <a className="btn ghost" href="/journal">Write</a>
        </section>
      </div>
    </>
  );
}
