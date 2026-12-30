import { LineChart, TargetBars } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { countedText, WeekTotals } from "@/components/WeekEnergy";
import { hasDatabase } from "@/lib/db";
import { addDays, niceDate, todayISO, WD, weekStart, weekday } from "@/lib/dates";
import { bodyweight, exercises, healthDays, runs, watchWorkouts, lastTime, muscleTargets, plan, planNeedsSync, sessions, setsForExercise, thisWeeksSets, weeksOfEnergy } from "@/lib/data";
import { isPersonalBest, kgChange, nextTarget, PLAN_UPDATE, progressByDay, rollingAverage, setsPerMuscle } from "@/lib/fitness";
import { cardioRow, fmtPace, fmtTime, isCardio, kmh, paceSec, runAdvice } from "@/lib/runs";
import { requireUser } from "@/lib/session";
import { logRun, logWeight, deleteWeight, markDayDone, startSession, syncPlanToCalendar } from "../actions";

export default async function Fitness({ searchParams }: { searchParams: Promise<{ ex?: string; metric?: string }> }) {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const { ex, metric = "top" } = await searchParams;
  const today = todayISO();
  const [planDays, recent, exs, targets, weekSets, weights, health, watch] = await Promise.all([
    plan(), sessions(40), exercises(), muscleTargets(), thisWeeksSets(), bodyweight(60), healthDays(7), watchWorkouts(14),
  ]);
  const start = weekStart(today);
  const todayPlan = planDays.find((p) => p.weekday === weekday(today));
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  // Which exercise to chart: the one asked for, else the first of today's plan, else the last one logged.
  const loggedNames = [...new Set(weekSets.map((s) => s.exercise))];
  const muscleOf = Object.fromEntries(exs.map((e) => [e.name, e.muscle]));
  const lift = (n: string) => !isCardio(n, muscleOf[n]);
  const lifts = exs.filter((e) => lift(e.name));
  const chosen = ex ?? todayPlan?.exercises.find(lift) ?? loggedNames.find(lift) ?? lifts[0]?.name ?? "Back squat";
  const history = progressByDay(await setsForExercise(chosen));
  const lastPoint = history[history.length - 1];
  const best = lastPoint && isPersonalBest(lastPoint, history);
  const chartPoints = history.slice(-16).map((p) => ({
    label: niceDate(p.day, { day: "numeric", month: "short" }),
    value: metric === "e1rm" ? p.e1rm : metric === "volume" ? p.volume : p.topKg,
  }));
  const muscles = setsPerMuscle(weekSets, exs);
  const muscleRows = Object.entries(targets)
    .map(([m, t]) => ({ label: m, value: muscles[m] ?? 0, target: t }))
    .filter((r) => r.value > 0 || ["Quads", "Glutes", "Hamstrings", "Back", "Chest", "Shoulders"].includes(r.label));
  const behind = muscleRows.filter((r) => r.value < r.target).sort((a, b) => a.value / a.target - b.value / b.target)[0];
  const last = await lastTime(todayPlan?.exercises ?? [], today);
  const avg = rollingAverage(weights);
  const latest = weights[weights.length - 1];
  const h = health[health.length - 1];
  const quickPicks = [...new Set([...(todayPlan?.exercises ?? []), ...loggedNames, "Back squat", "Hip thrust", "Bench press", "Lat pulldown"])].filter(lift).slice(0, 8);

  const needsSync = await planNeedsSync();
  const calories = (await weeksOfEnergy(weekStart(addDays(today, -1)))).weeks[0];
  const runList = await runs(180);
  const timedRuns = runList.filter((r) => paceSec(r) != null);
  const doneToday = watch.filter((w) => w.day === today);
  const openToday = recent.find((s) => s.day === today && !s.finished);
  const finishedToday = recent.some((s) => s.day === today && s.finished);
  // If you picked something else today, that's what this card is about.
  const chosenToday = recent.find((s) => s.day === today && s.title !== todayPlan?.title);
  const weeksIn = Math.floor((Date.parse(todayISO()) - Date.parse(PLAN_UPDATE.version)) / (7 * 86400000));
  const advice = runAdvice(runList, weeksIn);
  const bestRun = timedRuns.reduce<null | (typeof timedRuns)[number]>((b, r) => (!b || paceSec(r)! < paceSec(b)! ? r : b), null);
  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1>{todayPlan ? `${todayPlan.title} day${todayPlan.focus ? `. ${todayPlan.focus} first.` : "."}` : "Rest day. Recover well."}</h1>
          <p className="sub">{niceDate(today)}</p>
        </div>
        <div className="row">
          <a className="btn ghost" href="/fitness/plan">Edit gym schedule</a>
        </div>
      </header>
      {needsSync && (
        <section className="card soft between" style={{ flexWrap: "wrap", gap: 12 }}>
          <p style={{ margin: 0 }}><b>Your new gym plan is in.</b> One tap puts it in Google Calendar.</p>
          <form action={syncPlanToCalendar}><button type="submit">Add to Google Calendar</button></form>
        </section>
      )}

      <section className="card" aria-label="Today's workout">
        <div className="card-head">
          <span className="label">{chosenToday ? `Today: ${chosenToday.title}` : todayPlan ? `Today: ${todayPlan.title}${todayPlan.focus ? `, ${todayPlan.focus}` : ""}` : "Today"}</span>
          <a className="small" href="/fitness/choose">Do something else</a>
        </div>
        {chosenToday && todayPlan && <p className="small muted">Instead of {todayPlan.title}. <a href={`/fitness/session/${chosenToday.id}`}>Open it</a></p>}
        {chosenToday ? null : todayPlan ? (
          <div className="scroll-x">
            <table className="t">
              <thead><tr><th scope="col" style={{ width: "40%" }}>Exercise</th><th scope="col" style={{ width: "25%" }}>Last time</th><th scope="col" style={{ width: "35%" }}>Aim for</th></tr></thead>
              <tbody>
                {todayPlan.exercises.map((n) => {
                  const cardio = cardioRow(n, runList[0] ?? null, weeksIn, todayPlan.title);
                  if (cardio) {
                    return (
                      <tr key={n}>
                        <th scope="row">{/run/i.test(n) ? <a href="#runs">{n}</a> : n}</th>
                        <td className="muted">{cardio.last}</td>
                        <td>{cardio.aim}</td>
                      </tr>
                    );
                  }
                  const l = last[n];
                  const next = l ? nextTarget(l, Math.max(...l.map((x) => x.reps))) : null;
                  return (
                    <tr key={n}>
                      <th scope="row"><a href={`/fitness?ex=${encodeURIComponent(n)}`}>{n}</a></th>
                      <td className="muted">{l ? `${l.length} × ${Math.max(...l.map((x) => x.kg))} kg` : "First time"}</td>
                      <td>{next ? next.note : "Find a weight you can do for 8 to 10 good reps"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">No session planned today. Start one anyway if you feel like it.</p>
        )}
        {doneToday.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <div className="label">Done today</div>
            {doneToday.map((w) => {
              const pace = paceSec(w);
              return (
                <div key={w.start} className="energy" style={{ margin: 0 }}>
                  <div><span className="small muted">{w.type.replace(" (logged here)", "")}</span><b>{w.km ? `${w.km} km` : fmtTime(w.seconds)}</b></div>
                  {w.km ? <div><span className="small muted">Time</span><b>{fmtTime(w.seconds)}</b></div> : null}
                  {pace ? <div><span className="small muted">Pace</span><b>{fmtPace(pace)}</b></div> : null}
                  {w.hr ? <div><span className="small muted">Heart rate</span><b>{w.hr} bpm</b></div> : w.kcal ? <div><span className="small muted">Burnt</span><b>{w.kcal} kcal</b></div> : null}
                </div>
              );
            })}
          </div>
        )}
        {finishedToday ? (
          <p className="small marked"><b>Marked as done.</b></p>
        ) : todayPlan || openToday ? (
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <form action={startSession} style={{ flex: 1 }}>{openToday && <input type="hidden" name="choice" value={openToday.title} />}<button type="submit" className="big-btn">{openToday ? "Carry on" : "Start"}</button></form>
            <form action={markDayDone} className="mark-done" style={{ flex: 1 }}><button type="submit" className="ghost big-btn">Mark as done</button></form>
          </div>
        ) : (
          <a className="btn big-btn" href="/fitness/choose">Pick a workout</a>
        )}
      </section>

      <section aria-label="This week's gym schedule" className="week">
        {weekDays.map((d, i) => {
          const p = planDays.find((x) => x.weekday === i);
          const did = recent.find((s) => s.day === d);
          const cls = d === today ? "today" : did ? "done" : "";
          return (
            <a key={d} className={cls} href={did ? `/fitness/session/${did.id}` : "/fitness/plan"}>
              <div style={{ fontSize: 11, fontWeight: 600, opacity: 0.8 }}>{WD[i]}{d === today ? " · today" : did ? " · done" : ""}</div>
              <div>{did ? did.title : p ? `${p.title}${p.focus ? ` · ${p.focus}` : ""}` : "Rest"}</div>
            </a>
          );
        })}
      </section>

      <section className="card" id="calories">
        <div className="card-head"><span className="label">{calories.finished ? "Calories last week" : "Calories this week"}</span><a href="/fitness/week">See the week</a></div>
        {calories.counted > 0 ? (
          <>
            <WeekTotals w={calories} />
            <p className="small muted">{countedText(calories)}{calories.actualKg != null && ` The scales say ${kgChange(calories.actualKg)} than the week before.`.replace("about the same than", "about the same as")}</p>
          </>
        ) : (
          <p className="small muted">Your burnt, eaten and deficit for the week show here after one full day with food and a weight logged.</p>
        )}
      </section>

      <div className="grid">
        <section className="card s7">
          <div className="card-head">
            <span className="label">Progressive overload: {chosen}</span>
            <div className="row">
              {[["top", "Top set"], ["e1rm", "Est. 1RM"], ["volume", "Volume"]].map(([k, l]) => (
                <a key={k} className="pill" aria-current={metric === k ? "true" : undefined} href={`/fitness?ex=${encodeURIComponent(chosen)}&metric=${k}`}>{l}</a>
              ))}
            </div>
          </div>
          <div className="row">
            {quickPicks.map((n) => (
              <a key={n} className="pill" aria-current={n === chosen ? "true" : undefined} href={`/fitness?ex=${encodeURIComponent(n)}&metric=${metric}`}>{n}</a>
            ))}
          </div>
          <div className="row">
            <form className="inline" action="/fitness" style={{ flex: 1, minWidth: 200 }}>
              <label className="sr" htmlFor="ex-pick">Any exercise</label>
              <select id="ex-pick" name="ex" defaultValue={chosen}>
                {lifts.map((e) => <option key={e.id}>{e.name}</option>)}
              </select>
              <input type="hidden" name="metric" value={metric} />
              <button className="ghost small" type="submit">Show</button>
            </form>
          </div>
          <LineChart
            points={chartPoints}
            unit={metric === "volume" ? " kg total" : " kg"}
            ariaLabel={`${chosen}: ${metric === "e1rm" ? "estimated one-rep max" : metric === "volume" ? "volume" : "top set weight"} per session`}
            highlightLast={best ? "new best" : undefined}
          />
          {lastPoint && (
            <p className="small muted">
              Last time {niceDate(lastPoint.day, { day: "numeric", month: "short" })}: {lastPoint.topKg} kg × {lastPoint.topReps}.
              {history.length > 1 && ` ${lastPoint.topKg - history[0].topKg >= 0 ? "+" : ""}${Math.round((lastPoint.topKg - history[0].topKg) * 10) / 10} kg since ${niceDate(history[0].day, { day: "numeric", month: "short" })}.`}
            </p>
          )}
        </section>

        <section className="card s5">
          <div className="card-head"><span className="label">Sets per muscle this week</span><a href="/fitness/plan#targets">Targets</a></div>
          <TargetBars rows={muscleRows} />
          {behind && <p className="small muted">{behind.label} is behind this week ({behind.value} of {behind.target} sets).</p>}
        </section>

        <section className="card s5" id="weight">
          <div className="card-head"><span className="label">Bodyweight, 60 days</span><span className="small muted">Syncs with Apple Health</span></div>
          {latest ? (
            <div className="row" style={{ alignItems: "baseline" }}>
              <span className="serif" style={{ fontSize: 30 }}>{latest.kg} kg</span>
              <span className="small muted">7-day average {avg[avg.length - 1].avg} kg</span>
            </div>
          ) : (
            <p className="muted small">No weigh-ins yet. Log one here, or let your iPhone Shortcut send them from Apple Health.</p>
          )}
          <LineChart
            points={weights.map((w) => ({ label: niceDate(w.day, { day: "numeric", month: "short" }), value: w.kg }))}
            smooth={avg.map((a) => ({ label: a.day, value: a.avg }))}
            unit=" kg"
            height={200}
            width={440}
            ariaLabel="Daily bodyweight with a 7-day average line"
          />
          <form className="inline" action={logWeight}>
            <label className="sr" htmlFor="kg-day">Day you weighed in</label>
            <input id="kg-day" name="day" type="date" defaultValue={todayISO()} max={todayISO()} required />
            <label className="sr" htmlFor="kg">Weight in kg</label>
            <input id="kg" name="kg" inputMode="decimal" placeholder="Weight (kg)" required />
            <button type="submit" className="dark">Save</button>
          </form>
          <p className="small muted">Missed a day? Change the date. Saving a day that already has a weight replaces it. Past days are saved here only, not in Apple Health.</p>
          {weights.length > 0 && (
            <details>
              <summary>Weigh-ins, last 60 days (fix or delete one)</summary>
              <ul className="list" style={{ marginTop: 6 }}>
                {[...weights].reverse().map((w) => (
                  <li key={w.day} className="between small">
                    <span>{niceDate(w.day, { weekday: "short", day: "numeric", month: "short" })} · <b>{w.kg} kg</b> <span className="muted">· {w.source === "site" ? "typed here" : "Apple Health"}</span></span>
                    <form action={deleteWeight}><input type="hidden" name="day" value={w.day} /><button type="submit" className="ghost small" aria-label={`Delete ${w.kg} kg on ${w.day}`}>Delete</button></form>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {h && (
            <p className="small muted">
              From Apple Health, {niceDate(h.day, { weekday: "short", day: "numeric", month: "short" })}:{" "}
              {[h.calories != null && `${h.calories} kcal eaten`, h.protein != null && `${h.protein} g protein`, h.steps != null && `${h.steps.toLocaleString("en-GB")} steps`,
                h.active_kcal != null && `${h.active_kcal} kcal burnt moving`].filter(Boolean).join(" · ") || "it checked in, but sent no numbers yet"}
            </p>
          )}
        </section>

        <section className="card s12">
          <div className="card-head"><span className="label">Recent sessions</span></div>
          {recent.length ? (
            <ul className="list">
              {recent.slice(0, 10).map((s) => (
                <li key={s.id} className="between">
                  <a href={`/fitness/session/${s.id}`}>{s.title}{s.focus ? ` · ${s.focus}` : ""}</a>
                  <span className="small muted">{niceDate(s.day, { weekday: "short", day: "numeric", month: "short" })}{s.finished ? "" : " · in progress"}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Your sessions will appear here once you log one.</p>
          )}
        </section>
      </div>
      <section className="card" id="runs">
        <div className="card-head"><span className="label">Runs: pace and speed</span>{bestRun && <span className="small">Best pace {fmtPace(paceSec(bestRun))}</span>}</div>
        {timedRuns.length > 1 && (
          <LineChart
            points={[...timedRuns].reverse().map((r) => ({ label: niceDate(r.day, { day: "numeric", month: "short" }), value: kmh(r)! }))}
            unit=" km/h" height={180} ariaLabel="Running speed over time (higher is faster)" />
        )}
        <ul className="list" style={{ marginTop: 6 }}>
          {advice.map((a) => <li key={a} className="small">{a}</li>)}
        </ul>
        {runList.length > 0 && (
          <div style={{ overflowX: "auto" }}><table className="t" style={{ marginTop: 10 }}>
            <thead><tr><th>Day</th><th>Distance</th><th>Time</th><th>Pace</th><th>Speed</th><th>Heart</th></tr></thead>
            <tbody>
              {runList.slice(0, 12).map((r) => (
                <tr key={r.start}>
                  <td>{niceDate(r.day, { day: "numeric", month: "short" })}</td>
                  <td>{r.km ? `${r.km} km` : "–"}</td>
                  <td>{fmtTime(r.seconds)}</td>
                  <td>{fmtPace(paceSec(r))}</td>
                  <td>{kmh(r) ? `${kmh(r)} km/h` : "–"}</td>
                  <td>{r.hr ? `${r.hr} bpm` : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
        <details style={{ marginTop: 10 }}>
          <summary>Log a run yourself</summary>
          <form action={logRun} className="food-manual" style={{ gridTemplateColumns: "1fr 1fr 1fr 1fr auto" }}>
            <label className="field">Day<input name="day" type="date" defaultValue={todayISO()} /></label>
            <label className="field">Distance (km)<input name="km" type="number" inputMode="decimal" step="0.01" min="0.1" max="100" required /></label>
            <label className="field">Time (min:sec)<input name="time" placeholder="38:04" pattern="\d{1,3}(:\d{1,2})?" required /></label>
            <label className="field">Avg heart rate<input name="hr" type="number" inputMode="numeric" min="40" max="240" /></label>
            <button type="submit">Add run</button>
          </form>
        </details>
      </section>
      <section className="card">
        <div className="card-head"><span className="label">From your watch, last 2 weeks</span></div>
        {watch.length === 0 ? (
          <p className="muted small">Workouts you record on your Apple Watch appear here once your Health Shortcut sends them.</p>
        ) : (
          <ul className="list">
            {watch.map((w) => (
              <li key={`${w.start}-${w.type}`} className="between">
                <span><b>{w.type}</b> <span className="small muted">{niceDate(w.day, { weekday: "short", day: "numeric", month: "short" })}</span></span>
                <span className="small">{[w.km ? `${w.km} km` : "", w.minutes ? `${w.minutes} min` : "", w.kcal ? `${w.kcal} kcal` : "", (w.parts ?? 1) > 1 ? `${w.parts} recordings joined` : ""].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}