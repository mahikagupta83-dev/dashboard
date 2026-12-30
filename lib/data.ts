import { getSetting, setSetting, sql } from "@/lib/db";
import { addDays, todayISO, weekStart } from "@/lib/dates";
import { energyBudget } from "@/lib/food";
import { isRun, joinBackToBack } from "@/lib/runs";
import type { Area, Scores } from "@/lib/planner";
import { type BodyFacts, DEFAULT_SETS_PER_WEEK, type EnergyDay, weekEnergy, MUSCLES, PLAN_UPDATE, STARTER_EXERCISES, STARTER_PLAN } from "@/lib/fitness";

// Reading and writing the dashboard's own data (everything that isn't Google, Pinterest or Substack).

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
const iso = (d: unknown) => (d instanceof Date ? d.toISOString().slice(0, 10) : String(d ?? ""));

// ---------------------------------------------------------------- habits
export type Habit = { id: number; name: string; target_per_week: number; days: string[] };

export async function habitsWithLogs(fromDay: string, toDay: string): Promise<Habit[]> {
  const s = await sql();
  const habits = await s`select * from habits where not archived order by position, id`;
  const logs = await s`select habit_id, day from habit_logs where day between ${fromDay} and ${toDay}`;
  return habits.map((h) => ({
    id: h.id,
    name: h.name,
    target_per_week: h.target_per_week,
    days: logs.filter((l) => l.habit_id === h.id).map((l) => iso(l.day)),
  }));
}

export async function streak(habitId: number): Promise<number> {
  const s = await sql();
  const rows = await s`select day from habit_logs where habit_id = ${habitId} and day <= ${todayISO()} order by day desc limit 400`;
  const days = new Set(rows.map((r) => iso(r.day)));
  let d = todayISO();
  if (!days.has(d)) d = addDays(d, -1); // today not logged yet doesn't break a streak
  let n = 0;
  while (days.has(d)) {
    n++;
    d = addDays(d, -1);
  }
  return n;
}

// ---------------------------------------------------------------- goals
export type Goal = { id: number; title: string; area: string; target: number | null; current: number; unit: string; due: string | null; why: string; status: string; updated_at: Date; last_review: Date | null };

export async function goals(status = "active"): Promise<Goal[]> {
  const s = await sql();
  const rows = await s`select g.*, (select max(created_at) from goal_reviews r where r.goal_id = g.id) as last_review
                       from goals g where status = ${status} order by position, due nulls last, id`;
  return rows.map((g) => ({ ...g, target: num(g.target), current: Number(g.current), due: g.due ? iso(g.due) : null })) as Goal[];
}

// ---------------------------------------------------------------- books
export type Book = { id: number; title: string; author: string; cover_url: string | null; pages: number | null; current_page: number; status: string; rating: number | null; notes: string; finished_on: string | null };

export async function books(): Promise<Book[]> {
  const s = await sql();
  const rows = await s`select * from books order by case status when 'reading' then 0 when 'want' then 1 else 2 end, finished_on desc nulls last, id desc`;
  return rows.map((b) => ({ ...b, finished_on: b.finished_on ? iso(b.finished_on) : null })) as Book[];
}

// ---------------------------------------------------------------- inbox

export async function inbox(includeDone = false) {
  const s = await sql();
  const rows = includeDone
    ? await s`select * from inbox order by created_at desc limit 100`
    : await s`select * from inbox where not done order by created_at desc limit 100`;
  return rows as unknown as { id: number; source: string; body: string; kind: string; done: boolean; created_at: Date }[];
}

// ---------------------------------------------------------------- Substack ideas
export const SUBSTACK_STATUSES = ["idea", "drafting", "published"] as const;

const STARTER_IDEAS: [string, string][] = [
  ["The Overload Diaries", "A strength-training log for women: each week, the numbers, what moved and what didn't. Use the dashboard's charts as screenshots."],
  ["Quarterly Colour", "Each season: the mood board, the palette, what I'm reading and the goals for the quarter."],
  ["Tangled Thoughts", "A weekly round-up of the best bits from my notes: research rabbit holes, links, half-formed ideas."],
  ["Built, not bought", "Building my own tools (the finance app, this dashboard) as a non-coder."],
  ["London on a budget-ish", "A monthly look at where the money went, from the finance app's totals only."],
];

export async function substackIdeas() {
  const s = await sql();
  if (!(await getSetting<boolean>("substack_seeded", false))) {
    await setSetting("substack_seeded", true);
    for (const [title, notes] of STARTER_IDEAS) await s`insert into substack_ideas (title, notes, source, updated_at) values (${title}, ${notes}, 'example', now() - interval '1 minute')`;
  }
  const rows = await s`select * from substack_ideas order by case status when 'drafting' then 0 when 'idea' then 1 else 2 end, position, updated_at desc`;
  return rows as unknown as { id: number; title: string; notes: string; status: string; link: string | null; source: string; updated_at: Date }[];
}

/** A note that starts with "Substack:" becomes a Substack idea: first line is the title, the rest are notes. */
export async function addSubstackIdea(text: string, source = "dashboard") {
  const clean = text.replace(/^\s*(substack|post idea)\b[\s:\-–]*/i, "").trim();
  if (!clean) return;
  const [title, ...rest] = clean.split("\n");
  const s = await sql();
  const [dupe] = await s`select id from substack_ideas where lower(title) = lower(${title.trim().slice(0, 200)}) limit 1`;
  if (dupe) return;
  await s`insert into substack_ideas (title, notes, source, position) values (${title.trim().slice(0, 200)}, ${rest.join("\n").trim().slice(0, 8000)}, ${source},
            (select coalesce(min(position), 0) - 1 from substack_ideas))`;
}

export async function addToInbox(source: string, body: string, kind = "note", externalId?: string) {
  const s = await sql();
  if (kind === "substack") {
    if (externalId) {
      // Remember the email was handled, so it isn't added again on the next check.
      const [seen] = await s`select id from inbox where external_id = ${externalId}`;
      if (seen) return;
      await s`insert into inbox (source, body, kind, external_id, done) values (${source}, ${body}, 'substack', ${externalId}, true)`;
    }
    return addSubstackIdea(body, source);
  }
  if (!externalId) {
    // The same note twice in a day is only kept once.
    const [dupe] = await s`select id from inbox where not done and lower(trim(body)) = lower(trim(${body})) and created_at > now() - interval '1 day' limit 1`;
    if (dupe) return;
  }
  await s`insert into inbox (source, body, kind, external_id) values (${source}, ${body}, ${kind}, ${externalId ?? null})
          on conflict (external_id) do nothing`;
}

// ---------------------------------------------------------------- fitness
export type Exercise = { id: number; name: string; muscle: string; secondary: string };
export type PlanDay = { weekday: number; title: string; focus: string; time: string; minutes: number; exercises: string[]; calendar_event_id: string | null };

/** Fills in a starter exercise list and weekly plan the first time, so the pages aren't empty. */
async function seedFitness() {
  const s = await sql();
  const [{ n }] = await s`select count(*)::int as n from exercises`;
  if (n > 0) return;
  for (const e of STARTER_EXERCISES) {
    await s`insert into exercises (name, muscle, secondary) values (${e.name}, ${e.muscle}, ${e.secondary ?? ""}) on conflict do nothing`;
  }
  for (const p of STARTER_PLAN) {
    await s`insert into plan_days (weekday, title, focus, time, exercises) values (${p.weekday}, ${p.title}, ${p.focus}, ${p.time}, ${s.json(p.exercises)})
            on conflict do nothing`;
  }
  for (const m of MUSCLES) {
    await s`insert into muscle_targets (muscle, sets_per_week) values (${m}, ${DEFAULT_SETS_PER_WEEK}) on conflict do nothing`;
  }
}

/** Puts in PLAN_UPDATE once. Each day's row is updated in place, so its Google Calendar event is
 *  updated (not duplicated) the next time the plan is synced. */
async function applyPlanUpdate() {
  if ((await getSetting<string>("plan_version", "")) === PLAN_UPDATE.version) return;
  const s = await sql();
  for (const e of PLAN_UPDATE.exercises) {
    await s`insert into exercises (name, muscle, secondary) values (${e.name}, ${e.muscle}, ${e.secondary ?? ""}) on conflict do nothing`;
  }
  for (const d of PLAN_UPDATE.days) {
    await s`insert into plan_days (weekday, title, focus, minutes, exercises)
            values (${d.weekday}, ${d.title}, ${d.focus}, ${PLAN_UPDATE.minutes}, ${s.json(d.exercises)})
            on conflict (weekday) do update set title = excluded.title, focus = excluded.focus, minutes = excluded.minutes, exercises = excluded.exercises`;
  }
  await setSetting("plan_version", PLAN_UPDATE.version);
  await setSetting("plan_needs_sync", true);
}

/** True until the new plan has been put in Google Calendar. */
export async function planNeedsSync() {
  return getSetting<boolean>("plan_needs_sync", false);
}

export async function exercises(): Promise<Exercise[]> {
  await seedFitness();
  const s = await sql();
  return (await s`select * from exercises order by muscle, name`) as unknown as Exercise[];
}

export async function plan(): Promise<PlanDay[]> {
  await seedFitness();
  await applyPlanUpdate();
  const s = await sql();
  const rows = await s`select * from plan_days order by weekday`;
  return rows.map((r) => ({ ...r, exercises: r.exercises as string[] })) as PlanDay[];
}

export async function muscleTargets(): Promise<Record<string, number>> {
  await seedFitness();
  const s = await sql();
  const rows = await s`select * from muscle_targets`;
  return Object.fromEntries(rows.map((r) => [r.muscle, r.sets_per_week]));
}

export type Session = { id: number; day: string; title: string; focus: string; notes: string; finished: boolean; exercises: string[] | null };

export async function sessions(limit = 30): Promise<Session[]> {
  const s = await sql();
  const rows = await s`select * from sessions order by day desc, id desc limit ${limit}`;
  return rows.map((r) => ({ ...r, day: iso(r.day) })) as Session[];
}

export async function session(id: number) {
  const s = await sql();
  const [row] = await s`select * from sessions where id = ${id}`;
  if (!row) return null;
  const sets = await s`select * from sets where session_id = ${id} order by exercise, set_no`;
  return {
    ...(row as unknown as Session),
    day: iso(row.day),
    sets: sets.map((x) => ({ id: x.id, exercise: x.exercise, set_no: x.set_no, kg: Number(x.kg), reps: x.reps })),
  };
}

export async function setsBetween(fromDay: string, toDay: string) {
  const s = await sql();
  const rows = await s`select x.exercise, x.set_no, x.kg, x.reps, ss.day from sets x join sessions ss on ss.id = x.session_id
                       where ss.day between ${fromDay} and ${toDay} order by ss.day, x.set_no`;
  return rows.map((r) => ({ exercise: r.exercise, set_no: r.set_no, kg: Number(r.kg), reps: r.reps, day: iso(r.day) }));
}

export async function setsForExercise(name: string) {
  const s = await sql();
  const rows = await s`select x.exercise, x.set_no, x.kg, x.reps, ss.day from sets x join sessions ss on ss.id = x.session_id
                       where x.exercise = ${name} order by ss.day, x.set_no`;
  return rows.map((r) => ({ exercise: r.exercise, set_no: r.set_no, kg: Number(r.kg), reps: r.reps, day: iso(r.day) }));
}

/** The last time each exercise was done, before a given day: its sets. */
export async function lastTime(names: string[], beforeDay: string) {
  const out: Record<string, { kg: number; reps: number }[]> = {};
  if (!names.length) return out;
  const s = await sql();
  const rows = await s`select x.exercise, x.kg, x.reps, ss.day from sets x join sessions ss on ss.id = x.session_id
                       where x.exercise in ${s(names)} and ss.day < ${beforeDay} order by ss.day desc, x.set_no`;
  for (const n of names) {
    const mine = rows.filter((r) => r.exercise === n);
    if (!mine.length) continue;
    const day = iso(mine[0].day);
    out[n] = mine.filter((r) => iso(r.day) === day).map((r) => ({ kg: Number(r.kg), reps: r.reps }));
  }
  return out;
}

export async function thisWeeksSets() {
  const start = weekStart(todayISO());
  return setsBetween(start, addDays(start, 6));
}

// ---------------------------------------------------------------- body & health
export async function bodyweight(days = 90) {
  const s = await sql();
  const rows = await s`select day, kg, source from bodyweight where day > ${addDays(todayISO(), -days)} order by day`;
  return rows.map((r) => ({ day: iso(r.day), kg: Number(r.kg), source: r.source as string }));
}

export type FoodEntry = { id: number; day: string; name: string; brand: string; grams: number; kcal: number; protein: number | null; kcal100: number; protein100: number | null; portion: boolean; sentToHealthAt: string | null };
const foodRow = (r: any): FoodEntry => ({ id: r.id, day: iso(r.day), name: r.name, brand: r.brand, grams: Number(r.grams), kcal: r.kcal,
  protein: r.protein == null ? null : Number(r.protein), kcal100: r.kcal100, protein100: r.protein100 == null ? null : Number(r.protein100), portion: Boolean(r.portion), sentToHealthAt: r.sent_to_health_at ? new Date(r.sent_to_health_at).toISOString() : null });

/** What was logged on the Food page on one day. */
export async function foodLog(day: string): Promise<FoodEntry[]> {
  const s = await sql();
  return (await s`select * from food_log where day = ${day} order by created_at`).map(foodRow);
}

/** The last foods logged (one of each), for adding again in one tap. */
export async function recentFoods(limit = 8): Promise<FoodEntry[]> {
  const s = await sql();
  const rows = await s`select distinct on (lower(name), lower(brand)) * from food_log order by lower(name), lower(brand), created_at desc`;
  return rows.map(foodRow).sort((a, b) => b.id - a.id).slice(0, limit);
}

/** Workouts from Apple Watch / Apple Health, newest first. */
export async function watchWorkouts(days = 14) {
  const s = await sql();
  const rows = await s`select * from watch_workouts where day > ${addDays(todayISO(), -days)} order by start desc`;
  const list = rows.map((r) => ({
    type: r.type as string, day: iso(r.day), start: new Date(r.start).toISOString(),
    seconds: r.seconds ?? (r.minutes != null ? r.minutes * 60 : null), km: r.km == null ? null : Number(r.km),
    kcal: r.kcal as number | null, hr: r.hr as number | null,
  }));
  // A run stopped and restarted on the watch shows as one session.
  return joinBackToBack(list).map((w) => ({ ...w, minutes: w.seconds == null ? null : Math.round(w.seconds / 60) }));
}

/** Runs (watch or logged here) for the last `days`, back-to-back recordings joined, newest first. */
export async function runs(days = 180) {
  return (await watchWorkouts(days)).filter((w) => isRun(w.type));
}

/** A run typed in by hand (e.g. the watch wasn't on). */
export async function addManualRun(day: string, km: number, seconds: number, hr: number | null) {
  await addManualCardio(day, "Run", km, seconds, hr);
}

/** Cardio typed on the site (Run, Stairmaster, Spin…). Stored with watch workouts so it shows in the same places. */
export async function addManualCardio(day: string, kind: string, km: number | null, seconds: number, hr: number | null) {
  const s = await sql();
  await s`insert into watch_workouts (start, type, day, minutes, seconds, km, hr)
          values (${`${day}T12:00:00Z`}, ${`${kind} (logged here)`}, ${day}, ${Math.round(seconds / 60)}, ${seconds}, ${km}, ${hr})
          on conflict (start, type) do update set seconds = excluded.seconds, minutes = excluded.minutes, km = excluded.km, hr = excluded.hr`;
}

export async function healthDays(days = 14) {
  const s = await sql();
  const rows = await s`select * from health_days where day > ${addDays(todayISO(), -days)} order by day`;
  return rows.map((r) => ({ day: iso(r.day), calories: num(r.calories), protein: num(r.protein), steps: num(r.steps), active_kcal: num(r.active_kcal), updated_at: r.updated_at ? new Date(r.updated_at).toISOString() : null }));
}

/** Today's eaten / burnt / goal, from Apple Health plus food logged here (see energyBudget). */
export async function dayEnergy(day: string) {
  const [health, foods] = await Promise.all([healthDays(3), foodLog(day)]);
  const h = health.find((x) => x.day === day);
  const budget = energyBudget({ healthEaten: h?.calories ?? null, healthReadAt: h?.updated_at ?? null, foods, active: h?.active_kcal ?? null });
  return {
    ...budget,
    // Same rule as calories: food already counted in Health's figure isn't added twice.
    protein: Math.round((h?.protein ?? 0) + budget.siteProtein),
    steps: h?.steps ?? null,
  };
}

/** Eaten and burnt moving for each day in a range, by the same rules as dayEnergy. Days with nothing are left out. */
async function energyDays(fromDay: string, toDay: string): Promise<EnergyDay[]> {
  const s = await sql();
  const [health, foods, fixes] = await Promise.all([
    s`select day, calories, active_kcal, updated_at from health_days where day between ${fromDay} and ${toDay}`,
    s`select * from food_log where day between ${fromDay} and ${toDay}`.then((r) => r.map(foodRow)),
    s`select day, moved, total, eaten from burn_fixes where day between ${fromDay} and ${toDay}`,
  ]);
  const days = new Set([...health.map((h) => iso(h.day)), ...fixes.map((x) => iso(x.day)), ...foods.map((f) => f.day)]);
  return [...days].map((day) => {
    const h = health.find((x) => iso(x.day) === day);
    const b = energyBudget({
      healthEaten: num(h?.calories), healthReadAt: h?.updated_at ? new Date(h.updated_at).toISOString() : null,
      foods: foods.filter((f) => f.day === day), active: num(h?.active_kcal),
    });
    const fix = fixes.find((x) => iso(x.day) === day);
    return {
      day, eaten: num(fix?.eaten) ?? b.eaten, moved: num(fix?.moved) ?? num(h?.active_kcal),
      fix: fix ? { moved: num(fix.moved), total: num(fix.total), eaten: num(fix.eaten) } : null,
    };
  });
}

/** Weeks of calories against weight, newest first: the week starting `start` and the ones before it. */
export async function weeksOfEnergy(start: string, count = 1) {
  const first = addDays(start, -7 * (count - 1));
  const s = await sql();
  const [rows, weightRows, facts] = await Promise.all([
    energyDays(first, addDays(start, 6)),
    // Further back than the weeks shown, so an older weigh-in can still be used to work out the burn.
    s`select day, kg from bodyweight where day between ${addDays(first, -90)} and ${addDays(start, 6)} order by day`,
    getSetting<BodyFacts | null>("body_facts", null),
  ]);
  const weights = weightRows.map((r) => ({ day: iso(r.day), kg: Number(r.kg) }));
  const today = todayISO();
  return { facts, weeks: Array.from({ length: count }, (_, i) => weekEnergy(addDays(start, -7 * i), today, rows, weights, facts)) };
}

// ---------------------------------------------------------------- Your centre
export type PlannerDay = { day: string; sleep: number | null; water: number };

export async function plannerDays(fromDay: string, toDay: string): Promise<PlannerDay[]> {
  const s = await sql();
  const rows = await s`select day, sleep, water from planner_days where day between ${fromDay} and ${toDay} order by day`;
  return rows.map((r) => ({ day: iso(r.day), sleep: num(r.sleep), water: Number(r.water) }));
}

/** The latest life wheel score for each area. */
export async function lifeScores(): Promise<Scores> {
  const s = await sql();
  const rows = await s`select distinct on (area) area, score from life_scores order by area, day desc`;
  return Object.fromEntries(rows.map((r) => [r.area as Area, Number(r.score)])) as Scores;
}
