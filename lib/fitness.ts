// Fitness maths, kept free of database code so it can be tested on its own.

export type SetRow = { day: string; exercise: string; set_no: number; kg: number; reps: number };

export const MUSCLES = ["Quads", "Glutes", "Hamstrings", "Calves", "Chest", "Back", "Shoulders", "Biceps", "Triceps", "Core"] as const;

/** Starting exercise list. You can add your own on the Fitness page. */
export const STARTER_EXERCISES: { name: string; muscle: string; secondary?: string }[] = [
  { name: "Back squat", muscle: "Quads", secondary: "Glutes" },
  { name: "Front squat", muscle: "Quads", secondary: "Core" },
  { name: "Leg press", muscle: "Quads", secondary: "Glutes" },
  { name: "Bulgarian split squat", muscle: "Quads", secondary: "Glutes" },
  { name: "Leg extension", muscle: "Quads" },
  { name: "Walking lunge", muscle: "Quads", secondary: "Glutes" },
  { name: "Hip thrust", muscle: "Glutes", secondary: "Hamstrings" },
  { name: "Romanian deadlift", muscle: "Hamstrings", secondary: "Glutes" },
  { name: "Lying leg curl", muscle: "Hamstrings" },
  { name: "Cable kickback", muscle: "Glutes" },
  { name: "Standing calf raise", muscle: "Calves" },
  { name: "Bench press", muscle: "Chest", secondary: "Triceps" },
  { name: "Incline dumbbell press", muscle: "Chest", secondary: "Shoulders" },
  { name: "Shoulder press", muscle: "Shoulders", secondary: "Triceps" },
  { name: "Lateral raise", muscle: "Shoulders" },
  { name: "Lat pulldown", muscle: "Back", secondary: "Biceps" },
  { name: "Seated cable row", muscle: "Back", secondary: "Biceps" },
  { name: "Assisted pull-up", muscle: "Back", secondary: "Biceps" },
  { name: "Bicep curl", muscle: "Biceps" },
  { name: "Tricep pushdown", muscle: "Triceps" },
  { name: "Plank", muscle: "Core" },
  { name: "Cable crunch", muscle: "Core" },
];

export const STARTER_PLAN: { weekday: number; title: string; focus: string; time: string; exercises: string[] }[] = [
  { weekday: 0, title: "Legs", focus: "Quads", time: "18:00", exercises: ["Back squat", "Leg press", "Bulgarian split squat", "Leg extension", "Standing calf raise"] },
  { weekday: 1, title: "Upper", focus: "Push", time: "18:00", exercises: ["Bench press", "Shoulder press", "Incline dumbbell press", "Lateral raise", "Tricep pushdown"] },
  { weekday: 3, title: "Legs", focus: "Glutes and hamstrings", time: "18:00", exercises: ["Hip thrust", "Romanian deadlift", "Lying leg curl", "Cable kickback", "Walking lunge"] },
  { weekday: 4, title: "Upper", focus: "Pull", time: "18:00", exercises: ["Lat pulldown", "Seated cable row", "Assisted pull-up", "Bicep curl", "Plank"] },
];

/** The weekly plan the owner emailed in on 16 Dec 2026 (one session a day, max 45 minutes).
 *  Put in once, replacing the old plan; times already set for a day are kept. */
export const PLAN_UPDATE = {
  version: "2026-12-16",
  exercises: [
    { name: "Dumbbell bench press", muscle: "Chest", secondary: "Triceps" },
    { name: "Cable fly", muscle: "Chest" },
    { name: "Face pull", muscle: "Shoulders", secondary: "Back" },
    { name: "Single-arm dumbbell row", muscle: "Back", secondary: "Biceps" },
    { name: "Hammer curl", muscle: "Biceps" },
    { name: "Goblet squat", muscle: "Quads", secondary: "Glutes" },
    { name: "Core circuit", muscle: "Core" },
    { name: "Stairmaster", muscle: "Cardio" },
    { name: "Run", muscle: "Cardio" },
    { name: "Spin", muscle: "Cardio" },
  ],
  days: [
    { weekday: 0, title: "Push", focus: "AM flat run 25-30 min", exercises: ["Run", "Dumbbell bench press", "Shoulder press", "Incline dumbbell press", "Lateral raise", "Cable fly", "Tricep pushdown"] },
    { weekday: 1, title: "Stairmaster intervals", focus: "30 min + 10 min core", exercises: ["Stairmaster", "Core circuit"] },
    { weekday: 2, title: "Indoor 5k", focus: "Easy pace, 30-35 min", exercises: ["Run"] },
    { weekday: 3, title: "Pull", focus: "Spin if there's an off-peak slot", exercises: ["Lat pulldown", "Face pull", "Seated cable row", "Single-arm dumbbell row", "Bicep curl", "Hammer curl", "Spin"] },
    { weekday: 4, title: "Lower body", focus: "Quads, hamstrings, glutes, calves", exercises: ["Leg press", "Lying leg curl", "Romanian deadlift", "Standing calf raise", "Bulgarian split squat", "Hip thrust", "Leg extension"] },
    { weekday: 5, title: "Shoulders, arms and abs", focus: "", exercises: ["Lateral raise", "Bicep curl", "Tricep pushdown", "Core circuit"] },
    { weekday: 6, title: "Stairmaster", focus: "30 min steady, or a walk", exercises: ["Stairmaster"] },
  ],
  minutes: 45,
};

export const DEFAULT_SETS_PER_WEEK = 10;

/** Estimated one-rep max (Epley). Used to compare sets with different reps fairly. */
export function e1rm(kg: number, reps: number): number {
  if (kg <= 0 || reps <= 0) return 0;
  if (reps === 1) return kg;
  return Math.round(kg * (1 + reps / 30) * 10) / 10;
}

export type SessionPoint = { day: string; topKg: number; topReps: number; e1rm: number; volume: number };

/** One point per day: heaviest set, best estimated 1RM, and total volume (kg × reps). */
export function progressByDay(sets: SetRow[]): SessionPoint[] {
  const byDay = new Map<string, SetRow[]>();
  for (const s of sets) byDay.set(s.day, [...(byDay.get(s.day) ?? []), s]);
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, rows]) => {
      const top = rows.reduce((best, r) => (r.kg > best.kg || (r.kg === best.kg && r.reps > best.reps) ? r : best), rows[0]);
      return {
        day,
        topKg: top.kg,
        topReps: top.reps,
        e1rm: Math.max(...rows.map((r) => e1rm(r.kg, r.reps))),
        volume: rows.reduce((t, r) => t + r.kg * r.reps, 0),
      };
    });
}

/** What to aim for next time: add weight once every set hit the target reps. */
export function nextTarget(last: { kg: number; reps: number }[], targetReps: number, step = 2.5): { kg: number; note: string } | null {
  if (!last.length) return null;
  const kg = Math.max(...last.map((s) => s.kg));
  const allHit = last.every((s) => s.reps >= targetReps);
  return allHit
    ? { kg: kg + step, note: `All sets hit ${targetReps}: try ${kg + step} kg` }
    : { kg, note: `Stay at ${kg} kg until every set hits ${targetReps}` };
}

/** Hard sets per muscle this week: a set counts fully for the main muscle and half for the second. */
export function setsPerMuscle(sets: { exercise: string }[], exercises: { name: string; muscle: string; secondary: string }[]): Record<string, number> {
  const info = new Map(exercises.map((e) => [e.name, e]));
  const out: Record<string, number> = {};
  for (const s of sets) {
    const e = info.get(s.exercise);
    if (!e) continue;
    out[e.muscle] = (out[e.muscle] ?? 0) + 1;
    for (const m of e.secondary.split(",").map((x) => x.trim()).filter(Boolean)) out[m] = (out[m] ?? 0) + 0.5;
  }
  return out;
}

/** Seven-day rolling average, for smoothing daily bodyweight. */
export function rollingAverage(values: { day: string; kg: number }[], days = 7): { day: string; avg: number }[] {
  return values.map((v, i) => {
    const window = values.slice(Math.max(0, i - days + 1), i + 1);
    return { day: v.day, avg: Math.round((window.reduce((t, w) => t + w.kg, 0) / window.length) * 10) / 10 };
  });
}

/** Is this the best ever for the exercise? */
export function isPersonalBest(point: SessionPoint, history: SessionPoint[]): boolean {
  const before = history.filter((h) => h.day < point.day);
  return before.length > 0 && point.e1rm > Math.max(...before.map((h) => h.e1rm));
}

/** Ready-made sessions for days you fancy something else. Exercise names match the exercise list. */
export const QUICK_SESSIONS: { title: string; focus: string; exercises: string[] }[] = [
  { title: "Glutes", focus: "Glutes and hamstrings", exercises: ["Hip thrust", "Romanian deadlift", "Bulgarian split squat", "Cable kickback", "Walking lunge"] },
  { title: "Quads", focus: "Front of the legs", exercises: ["Back squat", "Leg press", "Goblet squat", "Leg extension", "Standing calf raise"] },
  { title: "Back", focus: "Back and biceps", exercises: ["Lat pulldown", "Seated cable row", "Single-arm dumbbell row", "Assisted pull-up", "Face pull"] },
  { title: "Full body", focus: "A bit of everything", exercises: ["Goblet squat", "Dumbbell bench press", "Lat pulldown", "Hip thrust", "Plank"] },
  { title: "Cardio", focus: "Do one, remove the others", exercises: ["Run", "Stairmaster", "Spin"] },
];
export const BUILD_OWN = "My workout";

export type WorkoutChoice = { title: string; focus: string; exercises: string[]; kind: "today" | "plan" | "quick" | "own" };

/** What you can do today: today's plan first, then the muscle-group sessions, then your other planned sessions, then "build my own".
 *  Same-named sessions appear once. Pure, so it's tested. */
export function workoutChoices(planDays: { weekday: number; title: string; focus: string; exercises: string[] }[], todayWeekday: number): WorkoutChoice[] {
  const out: WorkoutChoice[] = [];
  const seen = new Set<string>();
  const add = (c: WorkoutChoice) => {
    const key = c.title.trim().toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push(c);
  };
  const today = planDays.find((d) => d.weekday === todayWeekday);
  const short = (list: string[]) => list.slice(0, MAX_EXERCISES);
  if (today) add({ title: today.title, focus: today.focus, exercises: short(today.exercises), kind: "today" });
  for (const q of QUICK_SESSIONS) add({ ...q, exercises: short(q.exercises), kind: "quick" });
  for (let k = 1; k <= 7; k++) {
    const d = planDays.find((x) => x.weekday === (todayWeekday + k) % 7);
    if (d) add({ title: d.title, focus: d.focus, exercises: short(d.exercises), kind: "plan" });
  }
  add({ title: BUILD_OWN, focus: "Pick your own exercises", exercises: [], kind: "own" });
  return out;
}

/** A session's exercise list after skipping or adding one: no blanks, no repeats, at most 30. */
export function editExerciseList(list: unknown, change: { remove?: string; add?: string }): string[] {
  const base = (Array.isArray(list) ? list : []).filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, 60)).filter(Boolean);
  let out = [...new Set(base)];
  if (change.remove) out = out.filter((x) => x !== change.remove);
  const a = change.add?.trim().slice(0, 60);
  if (a && !out.includes(a)) out.push(a);
  return out.slice(0, 30);
}

/** Sessions are kept short: at most this many exercises when one is started. */
export const MAX_EXERCISES = 5;
/** Sets to do of each lifting exercise before it counts as done. */
export const SETS_TARGET = 3;

const PHOTO_MUSCLES: string[] = [...MUSCLES, "Cardio"];

/** Reads Claude's answer about a gym machine photo: {"name": "...", "muscle": "...", "known": true}.
 *  Prefers an exercise you already have (so progress carries on); otherwise a tidy new name. */
export function parseMachineGuess(text: string | null, known: { name: string; muscle: string }[]): { name: string; muscle: string; isNew: boolean } | null {
  if (!text) return null;
  const json = text.match(/\{[\s\S]*\}/)?.[0];
  let o: any;
  try { o = json ? JSON.parse(json) : null; } catch { o = null; }
  const raw = typeof o?.name === "string" ? o.name.replace(/\s+/g, " ").trim().slice(0, 50) : "";
  if (!raw || /^(unknown|none|not sure)$/i.test(raw)) return null;
  const match = known.find((k) => k.name.toLowerCase() === raw.toLowerCase());
  if (match) return { name: match.name, muscle: match.muscle, isNew: false };
  const muscle = PHOTO_MUSCLES.find((m) => m.toLowerCase() === String(o?.muscle ?? "").toLowerCase()) ?? "Core";
  const name = raw.charAt(0).toUpperCase() + raw.slice(1);
  return { name, muscle, isNew: true };
}

/** Starting weight (first day you did it) and best weight so far, from earlier days only. */
export function startAndBest(sets: SetRow[], beforeDay: string): { start: number; startDay: string; best: number; bestDay: string } | null {
  const days = progressByDay(sets.filter((s) => s.day < beforeDay && s.kg > 0));
  if (!days.length) return null;
  const best = days.reduce((b, d) => (d.topKg > b.topKg ? d : b), days[0]);
  return { start: days[0].topKg, startDay: days[0].day, best: best.topKg, bestDay: best.day };
}

/** Move one exercise up or down in a session's list (to jump to whichever machine is free). */
export function moveExercise(list: string[], name: string, dir: "up" | "down"): string[] {
  const out = [...list];
  const i = out.indexOf(name);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
