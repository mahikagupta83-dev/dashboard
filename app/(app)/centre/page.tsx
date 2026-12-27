import { Doto, Outfit, Playfair_Display } from "next/font/google";

import { Centre, CopyReview, TypeEvent } from "@/components/Centre";
import { NotReady } from "@/components/NotReady";
import { addDays, londonMidnight, niceDate, timeOf, todayISO, weekday, weekStart } from "@/lib/dates";
import { books, goals, habitsWithLogs, lifeScores, plan, plannerDays, sessions, streak, watchWorkouts } from "@/lib/data";
import { getSetting, hasDatabase } from "@/lib/db";
import { listEvents, tryGoogle } from "@/lib/google";
import { listBoards, listPins, pinterestReady } from "@/lib/pinterest";
import { AREAS, focusArea, habitScore, medals, reviewText, WATER_GOAL, type Scores } from "@/lib/planner";
import { requireUser } from "@/lib/session";
import { saveLifeScores, setVisionBoard, updateBook } from "../actions";

// This page's own faces, after the two planners the owner liked: an elegant serif for titles,
// a soft rounded sans for text, and dotted figures for the key numbers.
const title = Playfair_Display({ subsets: ["latin"], variable: "--c-title", display: "swap" });
const text = Outfit({ subsets: ["latin"], variable: "--c-text", display: "swap" });
const dots = Doto({ subsets: ["latin"], variable: "--c-dots", display: "swap" });

/** The boards to choose from and six pins from the chosen one (or one named like "Vision" or "2027"). */
async function vision() {
  if (!(await pinterestReady())) return null;
  const all = (await listBoards()).filter((b) => !/theme\W*q\d/i.test(b.name));
  const chosen = await getSetting<string>("vision_board", "");
  const board = all.find((b) => b.id === chosen) ?? all.find((b) => /vision|goal|2027/i.test(b.name)) ?? all[0];
  if (!board) return null;
  return { all, board, pins: (await listPins(board.id, 25)).filter((p) => p.image).slice(0, 6) };
}

/** Your centre: the calm planner. Key things first (aura, sleep, water, habits, calendar); goals and the review sit lower. */
export default async function YourCentre() {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const today = todayISO();
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const gridStart = addDays(ws, -7 * 11);
  const monthStart = `${today.slice(0, 7)}-01`;

  const [habits, days, scores, goalList, bookList, planDays, gym, watch, events, board] = await Promise.all([
    habitsWithLogs(gridStart, addDays(ws, 6)),
    plannerDays(monthStart < ws ? monthStart : ws, today),
    lifeScores(),
    goals(),
    books(),
    plan(),
    sessions(60),
    watchWorkouts(35),
    tryGoogle(() => listEvents(londonMidnight(today), londonMidnight(addDays(today, 2)))),
    vision().catch(() => null),
  ]);
  const streaks = await Promise.all(habits.map((h) => streak(h.id)));

  const trainedDays = [...new Set([...gym, ...watch].map((x) => x.day))];
  const gymToday = planDays.find((p) => p.weekday === weekday(today));
  const trainedToday = trainedDays.includes(today);
  const now = days.find((d) => d.day === today);
  const thisWeek = days.filter((d) => d.day >= ws);
  const won = medals({
    sleepNights: thisWeek.filter((d) => (d.sleep ?? 0) >= 7).length,
    waterDays: thisWeek.filter((d) => d.water >= WATER_GOAL).length,
    sessions: trainedDays.filter((d) => d >= ws && d <= today).length,
    habitPct: habitScore(habits, week).pct,
    bestStreak: Math.max(0, ...streaks),
  });
  const focus = focusArea(scores);
  const reading = bookList.find((b) => b.status === "reading");
  const month = days.filter((d) => d.day >= monthStart);
  const slept = month.filter((d) => d.sleep != null);
  const review = reviewText({
    month: niceDate(today, { month: "long", year: "numeric" }),
    daysSoFar: Number(today.slice(8)),
    goals: goalList,
    habits: habits.map((h) => ({ name: h.name, target_per_week: h.target_per_week, days: h.days.filter((d) => d >= monthStart && d <= today).length })),
    sleepAvg: slept.length ? slept.reduce((n, d) => n + d.sleep!, 0) / slept.length : null,
    waterDays: month.filter((d) => d.water >= WATER_GOAL).length,
    sessions: trainedDays.filter((d) => d >= monthStart && d <= today).length,
    scores,
  });
  const upcoming = (events.data ?? []).slice(0, 6);

  return (
    <div className={`centre ${title.variable} ${text.variable} ${dots.variable}`}>
      <header>
        <h1>Your centre</h1>
        <p>{niceDate(today)}</p>
      </header>

      <div className="c-grid">
        <Centre
          key={today}
          day={today}
          week={week}
          sleep={now?.sleep ?? null}
          water={now?.water ?? 0}
          habits={habits.map((h, i) => ({ ...h, streak: streaks[i] }))}
          trained={trainedToday ? true : gymToday ? false : null}
          gym={trainedToday ? "trained" : gymToday ? `${gymToday.title} to do` : "rest day"}
          calendar={
            <section className="c-card c-cal" aria-label="Calendar">
              <div className="c-head"><h2>Coming up</h2><a href="/calendar?view=week">Calendar</a></div>
              <TypeEvent today={today} />
              {events.error && <p>{events.error}</p>}
              {!events.error && upcoming.length === 0 && <p>Nothing today or tomorrow.</p>}
              <ul>
                {upcoming.map((e) => {
                  const day = e.allDay ? e.start : todayISO(new Date(e.start));
                  return <li key={e.id + e.start}><span>{day <= today ? "Today" : "Tomorrow"}{e.allDay ? "" : ` ${timeOf(e.start)}`}</span><b>{e.title}</b></li>;
                })}
              </ul>
            </section>
          }
          medals={
            <section className="c-card c-medals" aria-label="Medals this week">
              <div className="c-head"><h2>Medals this week</h2><span>{won.filter((m) => m.got).length} of {won.length}</span></div>
              <ul>
                {won.map((m) => (
                  <li key={m.name} className={m.got ? "got" : ""}>
                    <svg viewBox="0 0 48 48" aria-hidden="true">
                      <circle cx="24" cy="24" r="20" className="m-track" />
                      <circle cx="24" cy="24" r="20" className="m-ring" pathLength={100} strokeDasharray={`${Math.min(100, (m.now / m.need) * 100)} 100`} transform="rotate(-90 24 24)" style={m.now ? undefined : { opacity: 0 }} />
                      <path d="M24 13l3.2 7 7.6.8-5.7 5.1 1.6 7.5-6.7-3.8-6.7 3.8 1.6-7.5-5.7-5.1 7.6-.8z" />
                    </svg>
                    <span><b>{m.name}</b><small>{m.got ? "Earned" : m.how}</small></span>
                  </li>
                ))}
              </ul>
            </section>
          }
        />

        <section className="c-card c-wheel" aria-label="Life wheel">
          <div className="c-head"><h2>Life wheel</h2><span>{focus ? `Focus: ${focus.toLowerCase()}` : "Not scored yet"}</span></div>
          <Wheel scores={scores} focus={focus} />
          <details open={!focus}>
            <summary>{focus ? "Score again" : "Score each area out of 10"}</summary>
            <form action={saveLifeScores}>
              {AREAS.map((a) => (
                <label key={a}>{a}<input key={scores[a] ?? "none"} type="number" inputMode="numeric" name={a} min="1" max="10" step="1" defaultValue={scores[a] ?? ""} placeholder="–" /></label>
              ))}
              <button type="submit">Save scores</button>
            </form>
          </details>
        </section>

        <section className="c-card c-vision" aria-label="Vision board">
          <div className="c-head"><h2>Vision board</h2>{board && <a href={`/boards?b=${encodeURIComponent(board.board.id)}`}>{board.board.name}</a>}</div>
          {board && board.pins.length > 0 ? (
            <div className="c-pins">{board.pins.map((p) => <a key={p.id} href={p.link} target="_blank" rel="noopener noreferrer"><img src={p.image} alt={p.title || "A pin from your board"} loading="lazy" /></a>)}</div>
          ) : (
            <a className="c-nopins" href="/settings#pinterest">Add a Pinterest board in Settings and it will fill this space</a>
          )}
          {board && board.all.length > 1 && (
            <form action={setVisionBoard} className="c-pick">
              <label className="sr" htmlFor="c-board">Which board</label>
              <select id="c-board" name="board" defaultValue={board.board.id}>{board.all.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>
              <button type="submit" className="c-soft">Use this board</button>
            </form>
          )}
        </section>

        <section className="c-card c-steady" aria-label="Last 12 weeks">
          <div className="c-head"><h2>Last 12 weeks</h2><span>Habits done each day</span></div>
          <div className="c-squares" role="img" aria-label="One square for each day; the darker the square, the more habits were done">
            {Array.from({ length: 84 }, (_, i) => {
              const d = addDays(gridStart, i);
              const share = habits.length ? habits.filter((h) => h.days.includes(d)).length / habits.length : 0;
              return <i key={d} className={d > today ? "later" : ""} data-l={share === 0 ? 0 : Math.max(1, Math.ceil(share * 4))} title={niceDate(d, { day: "numeric", month: "short" })} />;
            })}
          </div>
        </section>

        <section className="c-card c-book" aria-label="Reading">
          <div className="c-head"><h2>Reading</h2><a href="/books">Books</a></div>
          {reading ? (
            <>
              <b>{reading.title}</b>
              {reading.pages ? <Bar now={reading.current_page} of={reading.pages} label={reading.title} /> : null}
              <form action={updateBook} className="c-pick">
                <input type="hidden" name="id" value={reading.id} />
                <label htmlFor="c-page">Page</label>
                <input id="c-page" key={reading.current_page} name="page" type="number" inputMode="numeric" min="0" max={reading.pages ?? undefined} defaultValue={reading.current_page} />
                {reading.pages ? <span>of {reading.pages}</span> : null}
                <button type="submit" className="c-soft">Save</button>
              </form>
            </>
          ) : <p><a href="/books">Add the book you’re reading</a></p>}
        </section>

        <section className="c-card c-goals" aria-label="Goals">
          <div className="c-head"><h2>2027 goals</h2><a href="/goals">{goalList.length ? "Edit goals" : "Add goals"}</a></div>
          {goalList.length === 0 && <p>Your goals will sit here. Add them on the Goals page and they show in both places.</p>}
          <ul>
            {goalList.map((g) => (
              <li key={g.id}>
                <span><b>{g.title}</b><small>{g.area}{g.due ? `, by ${niceDate(g.due, { day: "numeric", month: "short", year: "numeric" })}` : ""}</small></span>
                {g.target ? <><Bar now={g.current} of={g.target} label={g.title} /><small>{g.current} of {g.target} {g.unit}</small></> : null}
              </li>
            ))}
          </ul>
        </section>

        <section className="c-card c-review" aria-label="Review my month">
          <div className="c-head"><h2>Review my month</h2></div>
          <CopyReview text={review} />
        </section>
      </div>
    </div>
  );
}

function Bar({ now, of, label }: { now: number; of: number; label: string }) {
  return <span className="c-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={of} aria-valuenow={now}><i style={{ width: `${Math.max(0, Math.min(100, (now / of) * 100))}%` }} /></span>;
}

function Wheel({ scores, focus }: { scores: Scores; focus: string | null }) {
  const at = (r: number, a: number) => `${(150 + r * Math.cos(a)).toFixed(1)} ${(100 + r * Math.sin(a)).toFixed(1)}`;
  const slice = (r: number, a: number) => `M150 100L${at(r, a)}A${r} ${r} 0 0 1 ${at(r, a + Math.PI / 4)}Z`;
  return (
    <svg viewBox="26 10 252 182" role="img" aria-label={focus ? `Life wheel: ${AREAS.filter((a) => scores[a] != null).map((a) => `${a} ${scores[a]}`).join(", ")}, out of 10` : "Life wheel, not scored yet"}>
      {AREAS.map((name, i) => {
        const a = (i / 8 - 0.25) * Math.PI * 2, mid = a + Math.PI / 8, v = scores[name] ?? 0;
        return (
          <g key={name}>
            <path d={slice(80, a)} className="w-back" />
            {v > 0 && <path d={slice(v * 8, a)} className={name === focus ? "w-focus" : i % 2 ? "w-lilac" : "w-pink"} />}
            <text x={(150 + 88 * Math.cos(mid)).toFixed(1)} y={(104 + 88 * Math.sin(mid)).toFixed(1)} textAnchor={Math.cos(mid) > 0 ? "start" : "end"}>{name}</text>
          </g>
        );
      })}
    </svg>
  );
}
