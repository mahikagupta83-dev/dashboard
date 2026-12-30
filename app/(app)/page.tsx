import { auth } from "@/auth";
import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { QuickCalories } from "@/components/QuickCalories";
import { AddTaskForm } from "@/components/AddTaskForm";
import { getSetting, hasDatabase } from "@/lib/db";
import { addDays, greeting, londonMidnight, niceDate, timeOf, todayISO, WD, weekStart, weekday } from "@/lib/dates";
import { checkEmailIn } from "@/lib/emailin";
import { bodyweight, books, dayEnergy, goals, habitsWithLogs, inbox, plan, planNeedsSync, sessions, streak, watchWorkouts } from "@/lib/data";
import { rollingAverage } from "@/lib/fitness";
import { FINANCE_URL, financeSummary, gbp } from "@/lib/finance";
import { CALORIE_TARGET } from "@/lib/food";
import { listBirthdays, listEvents, listTasks, searchMail, tone, tryGoogle } from "@/lib/google";
import { nudges } from "@/lib/nudges";
import { listBoards, listPins, pinterestReady } from "@/lib/pinterest";
import { fmtPace, fmtTime, isCardio, paceSec } from "@/lib/runs";
import { KIND_LABELS, type Kind } from "@/lib/sorting";
import { latestPosts } from "@/lib/substack";
import { requireUser } from "@/lib/session";
import { addInboxNote, inboxDone, inboxToTask, logWeight, startSession, syncPlanToCalendar, toggleHabit, toggleTask } from "./actions";

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/** Two pins from your Pinterest boards. They change every hour, and the two are always different. */
async function pinsOfTheHour(today: string) {
  if (!(await pinterestReady())) return [];
  const boards = await listBoards();
  const pick = await getSetting<string[]>("rotation_boards", []);
  const use = boards.filter((b) => (pick.length ? pick.includes(b.id) : !/theme\W*q\d/i.test(b.name))).slice(0, 4);
  const pins = (await Promise.all(use.map((b) => listPins(b.id, 25).then((ps) => ps.map((p) => ({ ...p, board: b.name })))))).flat().filter((p) => p.image);
  if (!pins.length) return [];
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/London" }).format(new Date()));
  const n = (Number(today.replaceAll("-", "")) * 24 + hour) % pins.length;
  return pins.length > 1 ? [pins[n], pins[(n + Math.ceil(pins.length / 2)) % pins.length]] : [pins[0]];
}

function PinCard({ pin, className, label }: { pin?: { image?: string; title?: string; link?: string; board?: string }; className: string; label: string }) {
  return (
    <section className={`pin desk-only ${className}`} aria-label={label}>
      {pin?.image ? (
        <a href={pin.link} target="_blank" rel="noopener noreferrer">
          <img src={pin.image} alt={pin.title || "A pin from your board"} />
          {pin.board && <span className="pin-tag">{pin.board}</span>}
        </a>
      ) : (
        <a className="pin-empty" href="/settings#pinterest">
          <span className="serif">Your Pinterest pins rotate here</span>
          <span className="small">Add your board links in Settings</span>
        </a>
      )}
    </section>
  );
}

/** Today. On a computer: every tile (gym and body, to-dos, pins, the week, habits, notes and the rest).
 *  On the phone it stays short: gym and body, what's due, and today's habits (tiles marked desk-only hide). */
export default async function Today() {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const firstName = ((await auth())?.user?.name ?? "").split(" ")[0];
  const today = todayISO();
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  await safe(() => checkEmailIn(), 0); // picks up anything you emailed in (at most every 10 minutes)

  const [events, tasks, mail, birthdays, habits, goalList, bookList, planDays, weights, notes, finance, pins, posts, themeSeen, recent, watch, energy, needsSync] =
    await Promise.all([
      tryGoogle(() => listEvents(londonMidnight(ws), londonMidnight(addDays(ws, 7)))),
      tryGoogle(() => listTasks()),
      tryGoogle(() => searchMail("is:unread in:inbox category:primary", 4)),
      tryGoogle(() => listBirthdays(londonMidnight(today), londonMidnight(addDays(today, 21)))),
      safe(() => habitsWithLogs(ws, addDays(ws, 6)), []),
      safe(() => goals(), []),
      safe(() => books(), []),
      safe(() => plan(), []),
      safe(() => bodyweight(30), []),
      safe(() => inbox(), []),
      financeSummary(),
      safe(() => pinsOfTheHour(today), []),
      safe(async () => latestPosts((await getSetting<string[]>("substack", [])).slice(0, 8), 1), []),
      safe(() => getSetting<string | null>("quarter_seen", null), null),
      safe(() => sessions(14), []),
      safe(() => watchWorkouts(8), []),
      safe(() => dayEnergy(today), null),
      safe(() => planNeedsSync(), false),
    ]);

  const todayPlan = planDays.find((p) => p.weekday === weekday(today));
  const reading = bookList.find((b) => b.status === "reading");
  const lastWeight = weights[weights.length - 1];
  const avg = rollingAverage(weights).at(-1);
  const eaten = energy?.eaten ?? 0;
  const goal = energy?.goal ?? CALORIE_TARGET;
  const left = goal - eaten;
  const trained = new Set([...recent, ...watch].filter((x) => x.day >= ws && x.day <= addDays(ws, 6)).map((x) => x.day));
  const trainedToday = trained.has(today);
  const openToday = recent.find((s) => s.day === today && !s.finished);
  const chosenToday = recent.find((s) => s.day === today && s.title !== todayPlan?.title);
  const trainedThisWeek = trained.size;
  const openTasks = (tasks.data ?? []).filter((t) => !t.done);
  const dueTasks = openTasks.filter((t) => !t.due || t.due.slice(0, 10) <= today).slice(0, 8);
  const laterTasks = openTasks.length - dueTasks.length;
  const cardioDay = todayPlan ? todayPlan.exercises.every((x) => isCardio(x)) : false;
  const streaks = await Promise.all(habits.map((h) => safe(() => streak(h.id), 0)));
  const list = events.data ?? [];
  const eventsOn = (d: string) => list.filter((e) => (e.allDay ? e.start <= d && d < e.end : londonDay(e.start) === d));
  const nudgeList = nudges({
    today,
    goals: goalList.map((g) => ({ id: g.id, title: g.title, updated: new Date(g.updated_at).toISOString(), lastReview: g.last_review ? new Date(g.last_review).toISOString() : null })),
    lastWeighIn: lastWeight?.day ?? null,
    quarterThemeSeen: themeSeen,
  }).slice(0, 2);

  return (
    <>
      <a className="body-strip" href="/food">
        <span className="bs-row">
          <span><b>{left >= 0 ? left.toLocaleString("en-GB") : `${Math.abs(left).toLocaleString("en-GB")} over`}</b> kcal left</span>
          {energy?.protein ? <span><b>{energy.protein}</b> g protein</span> : null}
          {lastWeight && <span><b>{lastWeight.kg}</b> kg</span>}
          <span className="go">Log food</span>
        </span>
        <Progress value={eaten} max={goal} label={`Calories: ${eaten} eaten of ${goal}`} />
      </a>
      <header className="page-head">
        <h1>{greeting()}{firstName ? <>, {firstName}</> : ""}.</h1>
        <p className="sub">{niceDate(today)}</p>
      </header>
      {needsSync && (
        <section className="card soft between" style={{ flexWrap: "wrap", gap: 12 }}>
          <p style={{ margin: 0 }}><b>Your new gym plan is in.</b> One tap puts it in Google Calendar.</p>
          <form action={syncPlanToCalendar}><button type="submit">Add to Google Calendar</button></form>
        </section>
      )}

      {nudgeList.length > 0 && (
        <section className="stack desk-only" aria-label="Nudges">
          {nudgeList.map((n) => (
            <div key={n.key} className="card soft nudge">
              <div><b>{n.title}</b> <span className="muted">{n.body}</span></div>
              <a className="btn dark small" href={n.href}>{n.action}</a>
            </div>
          ))}
        </section>
      )}

      <div className="today">
        <section className="card t-quick desk-only" aria-label="Tangled thoughts">
          <form className="inline" action={addInboxNote}>
            <label className="label" htmlFor="quick" style={{ flex: "0 0 auto" }}>Tangled thoughts</label>
            <input id="quick" name="body" placeholder="Jot it down: to-dos go to Google Tasks, the rest waits below" />
            <button type="submit">Add</button>
          </form>
        </section>

        <section className="card t-gym" aria-label="Gym">
          <div className="card-head"><span className="label">Gym today</span><a href="/fitness">Progress</a></div>
          <h2>{chosenToday ? chosenToday.title : todayPlan ? todayPlan.title : "Rest day"}</h2>
          {chosenToday && todayPlan && <div className="small muted">Instead of {todayPlan.title}</div>}
          {todayPlan?.focus && !chosenToday && <div className="chip" style={{ alignSelf: "flex-start" }}>{todayPlan.focus}</div>}
          {todayPlan && <div className="small muted desk-only">{todayPlan.time}, {todayPlan.minutes} min</div>}
          {todayPlan && !chosenToday && <div className="small muted phone-only">{todayPlan.exercises.join(", ")}</div>}
          {todayPlan && !chosenToday && <ol className="gym-list desk-only">{todayPlan.exercises.map((x) => <li key={x}>{x}</li>)}</ol>}
          {watch.filter((w) => w.day === today).map((w) => (
            <div key={w.start} className="between small"><span>Done: {w.type.replace(" (logged here)", "")}</span>
              <b>{[w.km ? `${w.km} km` : "", fmtTime(w.seconds), paceSec(w) ? fmtPace(paceSec(w)!) : ""].filter(Boolean).join(", ")}</b></div>
          ))}
          {trainedToday && !openToday ? (
            <p className="small"><b>Done today.</b> {trainedThisWeek} {trainedThisWeek === 1 ? "session" : "sessions"} this week.</p>
          ) : todayPlan ? (
            <form action={startSession}>
              {openToday && <input type="hidden" name="choice" value={openToday.title} />}
              <button type="submit" className="primary" style={{ width: "100%" }}>{openToday ? "Carry on" : cardioDay ? "Start" : "Start session"}</button>
            </form>
          ) : (
            <p className="small muted">{trainedThisWeek} {trainedThisWeek === 1 ? "session" : "sessions"} this week.</p>
          )}
          <a className="small" href="/fitness/choose">{todayPlan ? "Do something else today" : "Pick a workout"}</a>

          <div className="desk-only stack">
            <div className="label">This week</div>
            <div className="gym-week">
              {week.map((d, i) => {
                const p = planDays.find((x) => x.weekday === i);
                return (
                  <div key={d} className={`${trained.has(d) ? "done" : ""} ${d === today ? "now" : ""}`} title={p ? `${WD[i]}: ${p.title}` : `${WD[i]}: rest`}>
                    <b>{WD[i].slice(0, 1)}</b>
                    <span>{trained.has(d) ? "✓" : p ? p.title.slice(0, 5) : "Rest"}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="label" style={{ marginTop: 10 }}>Body</div>
          <div className="between"><span>Calories {left >= 0 ? "left" : "over"}</span><b>{Math.abs(left).toLocaleString("en-GB")} kcal</b></div>
          <Progress value={eaten} max={goal} label="Calories eaten today" />
          <QuickCalories />
          <div className="small muted">{eaten.toLocaleString("en-GB")} eaten of {goal.toLocaleString("en-GB")}{energy?.burnt ? `, goal includes ${energy.burnt} burnt moving` : ""}{energy?.protein ? `, ${energy.protein} g protein` : ""}</div>
          <div className="between" style={{ marginTop: 6 }}><span>Weight{lastWeight && lastWeight.day !== today ? `, ${niceDate(lastWeight.day, { day: "numeric", month: "short" })}` : ""}</span><b>{lastWeight ? `${lastWeight.kg} kg` : "not logged"}</b></div>
          <form className="inline" action={logWeight}>
            <label className="sr" htmlFor="kg-today">Today’s weight in kg</label>
            <input id="kg-today" name="kg" inputMode="decimal" placeholder="Today’s weight (kg)" />
            <button type="submit">Save</button>
          </form>
          <a className="small" href="/fitness#weight" style={{ display: "inline-flex", alignItems: "center", minHeight: 44 }}>Add a past day’s weight</a>
          {avg && <div className="between small desk-only"><span>7-day average</span><span>{avg.avg} kg</span></div>}
          <div className="row desk-only">
            <a className="btn ghost small" href="/food">Log food</a>
            <a className="btn ghost small" href="/fitness/plan">Gym schedule</a>
          </div>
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
              <span>{t.title}{t.due && t.due.slice(0, 10) < today ? <span className="small muted">, overdue</span> : null}</span>
            </form>
          ))}
          {laterTasks > 0 && <a className="small" href="/tasks">{laterTasks} more coming up</a>}
        </section>

        <section className="card t-habits phone-only" aria-label="Habits today">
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

        <PinCard pin={pins[0]} className="t-pin1" label="Pin of the hour" />
        <PinCard pin={pins[1] ?? pins[0]} className="t-pin2" label="Another pin" />

        <section className="card t-week desk-only" aria-label="This week">
          <div className="card-head"><span className="label">This week</span><a href="/calendar?view=week">Open calendar</a></div>
          {events.error && <p className="small muted">{events.error}</p>}
          <div className="mini-week">
            {week.map((d) => (
              <div key={d} className={d === today ? "now" : ""}>
                <a href={`/calendar?view=day&d=${d}`} className="mw-day">{niceDate(d, { weekday: "short" })} <b>{Number(d.slice(8))}</b></a>
                {eventsOn(d).slice(0, 4).map((e) => (
                  <a key={e.id + d} className={`ev${tone(e)}`} href={e.link}>{e.allDay ? "" : `${timeOf(e.start)} `}{e.title}</a>
                ))}
                {eventsOn(d).length > 4 && <span className="small muted">and {eventsOn(d).length - 4} more</span>}
              </div>
            ))}
          </div>
          {(birthdays.data ?? []).slice(0, 2).map((b) => (
            <div key={b.id} className="small">Birthday: <b>{b.title.replace(/'s birthday|’s birthday/i, "")}</b>, {niceDate(b.start.slice(0, 10), { weekday: "short", day: "numeric", month: "short" })}</div>
          ))}
        </section>
      </div>

      <section className="card habits-wide desk-only" aria-label="Habits this week">
        <div className="card-head"><span className="label">Habits this week</span><a href="/habits">Change views</a></div>
        {habits.length === 0 ? (
          <p className="muted"><a href="/habits">Add your first habit</a></p>
        ) : (
          <div className="scroll-x">
            <table>
              <thead>
                <tr><th scope="col" style={{ textAlign: "left" }}>Habit</th>{week.map((d, i) => <th key={d} scope="col" className={d === today ? "now" : ""}>{WD[i]}</th>)}<th scope="col">Streak</th></tr>
              </thead>
              <tbody>
                {habits.map((h, hi) => (
                  <tr key={h.id}>
                    <td className="name">{h.name}</td>
                    {week.map((d) => {
                      const on = h.days.includes(d);
                      return (
                        <td key={d}>
                          {d <= today ? (
                            <form action={toggleHabit}>
                              <input type="hidden" name="id" value={h.id} />
                              <input type="hidden" name="day" value={d} />
                              <button type="submit" className={`hbtn${on ? " on" : ""}`} aria-pressed={on} aria-label={`${h.name} on ${niceDate(d)}`}>{on ? "✓" : ""}</button>
                            </form>
                          ) : <span className="sr">Later this week</span>}
                        </td>
                      );
                    })}
                    <td className="small">{streaks[hi] > 0 ? `${streaks[hi]} days` : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card tangled desk-only" aria-label="Tangled thoughts">
        <div className="card-head"><span className="label">Tangled thoughts</span><a href="/inbox">Sort them all</a></div>
        <p className="small muted">Everything you jot, email or text lands here. To-dos and reminders go straight into Google Tasks; the rest waits here until you sort it.</p>
        {notes.length === 0 && <p className="muted">Empty sink. Lovely.</p>}
        <ul className="list">
          {notes.slice(0, 10).map((n) => (
            <li key={n.id} className="between" style={{ alignItems: "flex-start" }}>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}><span className="chip">{KIND_LABELS[n.kind as Kind] ?? n.kind}</span> {n.body.split("\n")[0].slice(0, 160)}</span>
              <div className="row">
                <form action={inboxToTask}><input type="hidden" name="id" value={n.id} /><button className="ghost small" type="submit">To Google Tasks</button></form>
                <form action={inboxDone}><input type="hidden" name="id" value={n.id} /><button className="ghost small" type="submit">Done</button></form>
              </div>
            </li>
          ))}
        </ul>
        {notes.length > 10 && <a className="small" href="/inbox">{notes.length - 10} more</a>}
      </section>

      <h2 className="section-title desk-only">Everything else</h2>
      <div className="grid rest desk-only">
        <section className="card s4">
          <div className="card-head"><span className="label">Money</span><a href={FINANCE_URL}>Open</a></div>
          {finance ? (
            <>
              <div className="small muted">Left to spend</div>
              <div className="serif figure">{gbp(finance.left_to_spend)}</div>
              <Progress value={finance.spent} max={finance.budget} label="Spent of budget" />
              <div className="small">Spent {gbp(finance.spent)} of {gbp(finance.budget)}</div>
              {finance.to_check > 0 && <a className="small" href={`${FINANCE_URL}/check`}>{finance.to_check} things to check</a>}
            </>
          ) : (
            <p className="muted small">Opens your finance app.</p>
          )}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Goals</span><a href="/goals">All</a></div>
          {goalList.length === 0 && <p className="muted small"><a href="/goals">Set your first goal</a></p>}
          {goalList.slice(0, 3).map((g) => (
            <div key={g.id} className="stack" style={{ gap: 4 }}>
              <div className="between small"><span>{g.title}</span><span className="muted">{g.target ? `${g.current}/${g.target}` : ""}</span></div>
              {g.target ? <Progress value={g.current} max={g.target} label={g.title} /> : null}
            </div>
          ))}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Gmail</span><a href="https://mail.google.com">Open</a></div>
          {mail.error && <p className="small muted">{mail.error}</p>}
          {(mail.data ?? []).length === 0 && !mail.error && <p className="muted small">No unread emails in Primary.</p>}
          {(mail.data ?? []).slice(0, 3).map((m) => (
            <a key={m.id} href={m.link} className="small mail-row"><b>{m.from}</b><div className="muted">{m.subject}</div></a>
          ))}
        </section>

        <section className="card s4">
          <div className="card-head"><span className="label">Reading</span><a href="/books">Books</a></div>
          {reading ? (
            <div className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              {reading.cover_url && <img src={reading.cover_url} alt="" style={{ width: 44, borderRadius: 6 }} />}
              <div className="stack" style={{ gap: 4, flex: 1 }}>
                <b className="small">{reading.title}</b>
                {reading.pages ? <Progress value={reading.current_page} max={reading.pages} label="Reading progress" /> : null}
              </div>
            </div>
          ) : (
            <p className="muted small"><a href="/books">Add the book you’re reading</a></p>
          )}
          {posts.slice(0, 1).map((p) => <a key={p.link} href={p.link} className="small mail-row">{p.title}</a>)}
        </section>


        <section className="card s4">
          <div className="card-head"><span className="label">More</span></div>
          <div className="row">
            {[["/substack-ideas", "Substack ideas"], ["/boards", "Mood boards"], ["/study", "Study"], ["/reading", "Reading and music"]].map(([h, l]) => <a key={h} className="pill" href={h}>{l}</a>)}
          </div>
        </section>
      </div>
    </>
  );
}

function londonDay(isoDateTime: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(isoDateTime));
}
