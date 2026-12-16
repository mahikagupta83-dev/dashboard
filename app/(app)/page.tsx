import { auth } from "@/auth";
import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { getSetting, hasDatabase } from "@/lib/db";
import { addDays, greeting, londonMidnight, niceDate, timeOf, todayISO, WD, weekStart, weekday } from "@/lib/dates";
import { checkEmailIn } from "@/lib/emailin";
import { bodyweight, books, dayEnergy, foodLog, planNeedsSync, watchWorkouts, goals, habitsWithLogs, healthDays, inbox, journal, plan, sessions, streak } from "@/lib/data";
import { rollingAverage } from "@/lib/fitness";
import { FINANCE_URL, financeSummary, gbp } from "@/lib/finance";
import { listBirthdays, listEvents, listTasks, searchMail, tryGoogle } from "@/lib/google";
import { nudges } from "@/lib/nudges";
import { currentPalette } from "@/lib/palette";
import { listBoards, listPins, pinterestReady } from "@/lib/pinterest";
import { latestPosts } from "@/lib/substack";
import { addInboxNote, inboxDone, inboxToTask, logWeight, syncPlanToCalendar, toggleHabit, toggleTask } from "./actions";
import { AddTaskForm } from "@/components/AddTaskForm";
import { CALORIE_TARGET } from "@/lib/food";
import { KIND_LABELS, type Kind } from "@/lib/sorting";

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
    <section className={`pin ${className}`} aria-label={label}>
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

export default async function Today() {
  if (!hasDatabase()) return <NotReady />;
  const firstName = ((await auth())?.user?.name ?? "").split(" ")[0];
  const today = todayISO();
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  await safe(() => checkEmailIn(), 0); // picks up anything you emailed in (at most every 10 minutes)

  const [events, tasks, mail, birthdays, habits, goalList, bookList, planDays, weights, notes, journalRows, finance, pins, palette, posts, themeSeen, recent, health, foodToday, watch] =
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
      safe(() => journal(60), []),
      financeSummary(),
      safe(() => pinsOfTheHour(today), []),
      currentPalette(),
      safe(async () => latestPosts((await getSetting<string[]>("substack", [])).slice(0, 8), 1), []),
      safe(() => getSetting<string | null>("quarter_seen", null), null),
      safe(() => sessions(14), []),
      safe(() => healthDays(3), []),
      safe(() => foodLog(todayISO()), []),
      safe(() => watchWorkouts(8), []),
    ]);

  const todayPlan = planDays.find((p) => p.weekday === weekday(today));
  const reading = bookList.find((b) => b.status === "reading");
  const lastWeight = weights[weights.length - 1];
  const avg = rollingAverage(weights).at(-1);
  const todayHealth = health.find((h) => h.day === today);
  const foodKcal = foodToday.reduce((t, e) => t + e.kcal, 0);
  const foodProtein = foodToday.reduce((t, e) => t + (e.protein ?? 0), 0);
  const needsSync = await safe(() => planNeedsSync(), false);
  const energy = await safe(() => dayEnergy(today), null);
  const kcalToday = energy?.eaten ?? (todayHealth?.calories ?? 0) + foodKcal;
  const goal = energy?.goal ?? CALORIE_TARGET;
  const burnt = energy?.burnt ?? 0;
  const trained = new Set([...recent, ...watch].filter((x) => x.day >= ws).map((x) => x.day));
  const openTasks = (tasks.data ?? []).filter((t) => !t.done);
  const dueTasks = openTasks.filter((t) => !t.due || t.due.slice(0, 10) <= today).slice(0, 8);
  const laterTasks = openTasks.length - dueTasks.length;
  const streaks = await Promise.all(habits.map((h) => safe(() => streak(h.id), 0)));
  const list = events.data ?? [];
  const eventsOn = (d: string) => list.filter((e) => (e.allDay ? e.start <= d && d < e.end : londonDay(e.start) === d));
  const nudgeList = nudges({
    today,
    goals: goalList.map((g) => ({ id: g.id, title: g.title, updated: new Date(g.updated_at).toISOString(), lastReview: g.last_review ? new Date(g.last_review).toISOString() : null })),
    journalKinds: journalRows.map((j) => ({ kind: j.kind, day: j.day })),
    lastWeighIn: lastWeight?.day ?? null,
    quarterThemeSeen: themeSeen,
  }).slice(0, 2);

  return (
    <>
      <a className="body-strip" href="/food">
        <span className="bs-row">
          <span><b>{kcalToday.toLocaleString("en-GB")}</b> / {goal.toLocaleString("en-GB")} kcal</span>
          {burnt > 0 && <span><b>{burnt.toLocaleString("en-GB")}</b> burnt</span>}
          <span><b>{energy?.protein ?? Math.round((todayHealth?.protein ?? 0) + foodProtein)}</b> g protein</span>
          {lastWeight && <span><b>{lastWeight.kg}</b> kg</span>}
          {todayHealth?.steps ? <span><b>{todayHealth.steps.toLocaleString("en-GB")}</b> steps</span> : null}
          <span className="go">Log food</span>
        </span>
        <Progress value={kcalToday} max={goal} label={`Calories: ${kcalToday} eaten of ${goal}`} />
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

      <div className="today">
        <section className="card t-quick" aria-label="Quick thoughts">
          <form className="inline" action={addInboxNote}>
            <label className="label" htmlFor="quick" style={{ flex: "0 0 auto" }}>Quick thoughts</label>
            <input id="quick" name="body" placeholder="Jot it down: to-dos go to Google Tasks, the rest to Tangled thoughts" />
            <button type="submit">Add</button>
          </form>
        </section>

        <section className="card t-todo">
          <div className="card-head"><span className="label">To-dos · Google Tasks</span><a href="/tasks">All</a></div>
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

        <PinCard pin={pins[0]} className="t-pin1" label="Pin of the hour" />

        <section className="card lace t-gym" aria-label="Gym">
          <div className="card-head"><span className="label">Gym</span><a href="/fitness">Progress</a></div>
          <div className="small muted">Today</div>
          <h2>{todayPlan ? todayPlan.title : "Rest day"}</h2>
          {todayPlan?.focus && <div className="chip" style={{ alignSelf: "flex-start" }}>{todayPlan.focus}</div>}
          {todayPlan && (
            <>
              <div className="small muted">{todayPlan.time} · {todayPlan.minutes} min</div>
              <ol className="gym-list">{todayPlan.exercises.map((x) => <li key={x}>{x}</li>)}</ol>
            </>
          )}
          <a className="btn" href="/fitness">{todayPlan ? "Start session" : "See progress"}</a>

          <div className="label" style={{ marginTop: 6 }}>This week</div>
          <div className="gym-week">
            {week.map((d, i) => {
              const p = planDays.find((x) => x.weekday === i);
              return (
                <div key={d} className={`${trained.has(d) ? "done" : ""} ${d === today ? "now" : ""}`} title={p ? `${WD[i]}: ${p.title}` : `${WD[i]}: rest`}>
                  <b>{WD[i].slice(0, 1)}</b>
                  <span>{trained.has(d) ? "✓" : p ? p.title.slice(0, 5) : "–"}</span>
                </div>
              );
            })}
          </div>

          <div className="label" style={{ marginTop: 6 }}>Body</div>
          <div className="between small"><span>Weight{lastWeight && lastWeight.day !== today ? `, ${niceDate(lastWeight.day, { day: "numeric", month: "short" })}` : ""}</span><b>{lastWeight ? `${lastWeight.kg} kg` : "not logged"}</b></div>
          <form className="inline" action={logWeight}>
            <label className="sr" htmlFor="kg-today">Today's weight in kg</label>
            <input id="kg-today" name="kg" inputMode="decimal" placeholder="Today's weight (kg)" />
            <button type="submit" className="dark">Save</button>
          </form>
          {avg && <div className="between small"><span>7-day average</span><span>{avg.avg} kg</span></div>}
          <div className="between small"><span>Eaten</span><span>{kcalToday.toLocaleString("en-GB")} of {goal.toLocaleString("en-GB")} kcal</span></div>
          <Progress value={kcalToday} max={goal} label="Calories eaten today" />
          <div className="between small"><span>Burnt moving</span><span>{burnt ? `${burnt.toLocaleString("en-GB")} kcal` : "from Apple Health"}</span></div>
          <div className="between small"><span>{goal - kcalToday >= 0 ? "Left today" : "Over today"}</span><b>{Math.abs(goal - kcalToday).toLocaleString("en-GB")} kcal</b></div>
          <a className="small" href="/food">Search and log food</a>
          {todayHealth?.protein ? <div className="between small"><span>Protein</span><span>{todayHealth.protein} g</span></div> : null}
          <a className="btn ghost small" href="/fitness/plan">Gym schedule</a>
        </section>

        <PinCard pin={pins[1] ?? pins[0]} className="t-pin2" label="Another pin" />

        <section className="card t-week" aria-label="This week">
          <div className="card-head"><span className="label">This week · Google Calendar</span><a href="/calendar?view=week">Open</a></div>
          {events.error && <p className="small muted">{events.error}</p>}
          <div className="mini-week">
            {week.map((d) => (
              <div key={d} className={d === today ? "now" : ""}>
                <a href={`/calendar?view=day&d=${d}`} className="mw-day">{niceDate(d, { weekday: "short" })} <b>{Number(d.slice(8))}</b></a>
                {eventsOn(d).slice(0, 4).map((e) => (
                  <a key={e.id + d} className="ev" href={e.link}>{e.allDay ? "" : `${timeOf(e.start)} `}{e.title}</a>
                ))}
                {eventsOn(d).length > 4 && <span className="small muted">+{eventsOn(d).length - 4}</span>}
              </div>
            ))}
          </div>
          {(birthdays.data ?? []).slice(0, 2).map((b) => (
            <div key={b.id} className="small">Birthday: <b>{b.title.replace(/'s birthday|’s birthday/i, "")}</b> · {niceDate(b.start.slice(0, 10), { weekday: "short", day: "numeric", month: "short" })}</div>
          ))}
        </section>
      </div>

      <section className="card lace habits-wide" aria-label="Habits this week">
        <div className="card-head"><span className="label">Habits · this week</span><a href="/habits">Change views</a></div>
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
                          ) : <span className="muted">·</span>}
                        </td>
                      );
                    })}
                    <td className="small">{streaks[hi] > 0 ? `${streaks[hi]} days` : "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card lace tangled" aria-label="Tangled thoughts">
        <div className="card-head"><span className="label">Tangled thoughts · the kitchen sink</span><a href="/inbox">Sort them all</a></div>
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

      <div className="label" style={{ marginTop: 8 }}>Everything else</div>
      <div className="grid rest">
        <section className="card s3">
          <div className="card-head"><span className="label">Money</span><a href={FINANCE_URL}>Open</a></div>
          {finance ? (
            <>
              <div className="small muted">Left to spend</div>
              <div className="serif" style={{ fontSize: 30 }}>{gbp(finance.left_to_spend)}</div>
              <Progress value={finance.spent} max={finance.budget} label="Spent of budget" />
              <div className="small">Spent {gbp(finance.spent)} of {gbp(finance.budget)}</div>
              {finance.to_check > 0 && <a className="small" href={`${FINANCE_URL}/check`}>{finance.to_check} things to check</a>}
            </>
          ) : (
            <p className="muted small">Opens your finance app.</p>
          )}
        </section>

        <section className="card s3">
          <div className="card-head"><span className="label">Goals</span><a href="/goals">All</a></div>
          {goalList.length === 0 && <p className="muted small"><a href="/goals">Set your first goal</a></p>}
          {goalList.slice(0, 3).map((g) => (
            <div key={g.id} className="stack" style={{ gap: 4 }}>
              <div className="between small"><span>{g.title}</span><span className="muted">{g.target ? `${g.current}/${g.target}` : ""}</span></div>
              {g.target ? <Progress value={g.current} max={g.target} label={g.title} /> : null}
            </div>
          ))}
        </section>

        <section className="card s3">
          <div className="card-head"><span className="label">Gmail</span><a href="https://mail.google.com">Open</a></div>
          {mail.error && <p className="small muted">{mail.error}</p>}
          {(mail.data ?? []).length === 0 && !mail.error && <p className="muted small">No unread emails in Primary.</p>}
          {(mail.data ?? []).slice(0, 3).map((m) => (
            <a key={m.id} href={m.link} className="small" style={{ color: "inherit", textDecoration: "none" }}><b>{m.from}</b><div className="muted">{m.subject}</div></a>
          ))}
        </section>

        <section className="card s3">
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
            <p className="muted small"><a href="/books">Add the book you're reading</a></p>
          )}
          {posts.slice(0, 1).map((p) => <a key={p.link} href={p.link} className="small" style={{ color: "inherit" }}>{p.title}</a>)}
        </section>

        <section className="card s3">
          <div className="card-head"><span className="label">Reflect</span><a href="/journal">Journal</a></div>
          <p className="serif" style={{ fontSize: 18 }}>{["What made today feel like you?", "Three good things today", "What would make tomorrow great?"][Number(today.slice(8)) % 3]}</p>
          <a className="btn ghost small" href="/journal">Write</a>
        </section>

        <section className="card s3">
          <div className="card-head"><span className="label">More</span></div>
          <div className="row">
            {[["/substack-ideas", "Substack ideas"], ["/boards", "Mood boards"], ["/study", "Study"], ["/reading", "Reading & music"]].map(([h, l]) => <a key={h} className="pill" href={h}>{l}</a>)}
          </div>
        </section>
      </div>
    </>
  );
}

function londonDay(isoDateTime: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(isoDateTime));
}
