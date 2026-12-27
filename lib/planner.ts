import { addDays, weekday } from "./dates.ts";

// The sums behind "Your centre" (the calm planner page). Pure logic, no database, tested.

export const SLEEP_MAX = 12; // the dial
export const SLEEP_TYPED_MAX = 16; // what can be typed
export const WATER_GOAL = 6; // glasses of 250 ml, so 1.5 litres
export const AREAS = ["Career", "Health", "Money", "Love", "Friends", "Study", "Rest", "Creative"] as const;
export type Area = (typeof AREAS)[number];
export type Scores = Partial<Record<Area, number>>;

export function sleepWord(h: number | null): string {
  if (h == null) return "Not set";
  if (h < 5) return "Low";
  if (h < 7) return "Fair";
  return h <= 9 ? "Good" : "Long";
}

/** Hours and minutes typed into the two boxes, as hours. Null if they can't be a night's sleep. */
export function typedSleep(hours: string, minutes: string): number | null {
  const h = hours.trim() === "" ? 0 : Number(hours), m = minutes.trim() === "" ? 0 : Number(minutes);
  if ((!hours.trim() && !minutes.trim()) || !Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || m > 59) return null;
  const all = h + m / 60;
  return all <= SLEEP_TYPED_MAX ? all : null;
}

export function sleepText(h: number | null): string {
  if (h == null) return "–";
  const all = Math.round(h * 60), m = all % 60;
  return `${Math.floor(all / 60)}h${m ? ` ${m}m` : ""}`;
}

/** Today's balance, 0 to 100: sleep, water, habits and (on a gym day) training count equally.
 *  Anything that doesn't apply today, like training on a rest day, is left out rather than marked down. */
export function balance(d: { sleep: number | null; water: number; waterGoal: number; habitsDone: number; habitsTotal: number; trained: boolean | null }): number {
  const parts = [Math.min((d.sleep ?? 0) / 7, 1), Math.min(d.water / d.waterGoal, 1)];
  if (d.habitsTotal > 0) parts.push(d.habitsDone / d.habitsTotal);
  if (d.trained !== null) parts.push(d.trained ? 1 : 0);
  return Math.round((parts.reduce((a, b) => a + b, 0) / parts.length) * 100);
}

/** This week's habit score: ticks against each habit's own days-per-week aim (extra days don't count twice). */
export function habitScore(habits: { target_per_week: number; days: string[] }[], week: string[]): { done: number; aim: number; pct: number } {
  let done = 0, aim = 0;
  for (const h of habits) {
    aim += h.target_per_week;
    done += Math.min(h.target_per_week, h.days.filter((d) => week.includes(d)).length);
  }
  return { done, aim, pct: aim ? Math.round((done / aim) * 100) : 0 };
}

/** The lowest-scored area of life: the one to focus on. Null until something is scored. */
export function focusArea(scores: Scores): Area | null {
  const rated = AREAS.filter((a) => scores[a] != null);
  return rated.length ? rated.reduce((lo, a) => (scores[a]! < scores[lo]! ? a : lo)) : null;
}

export function medals(d: { sleepNights: number; waterDays: number; sessions: number; habitPct: number; bestStreak: number }) {
  return [
    { name: "Rested", how: "7 hours' sleep on 4 nights", now: d.sleepNights, need: 4 },
    { name: "Hydrated", how: "All your water on 4 days", now: d.waterDays, need: 4 },
    { name: "Strong", how: "3 workouts", now: d.sessions, need: 3 },
    { name: "Steady", how: "80% of your habits", now: d.habitPct, need: 80 },
    { name: "On a roll", how: "A 7-day streak", now: d.bestStreak, need: 7 },
  ].map((m) => ({ ...m, got: m.now >= m.need }));
}

// ---------------------------------------------------------------- typing an event
export type TypedEvent = { title: string; day: string; time: string | null; minutes: number; repeat: number[] };

const DAYS = "mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const dayNo = (w: string) => ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].indexOf(w.toLowerCase().slice(0, 3));
const pad = (n: number) => String(n).padStart(2, "0");

/** Reads "dentist Tue 4pm", "pilates every mon wed 8am" or "Mum's birthday 20 Dec".
 *  No time means an all-day event. Null when there's no name, or the date or time can't be real. */
export function readEvent(text: string, today: string, now = "00:00"): TypedEvent | null {
  let t = ` ${text.replace(/\s+/g, " ").trim()} `;
  let time = null as string | null;
  let minutes = 60;
  const cut = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = t.match(re);
    if (m) {
      fn(m);
      t = t.replace(m[0], " ");
    }
    return Boolean(m);
  };

  cut(/ for (\d+(?:\.\d+)?) ?(hours?|hrs?|h|minutes?|mins?|m) /i, (m) => { minutes = Math.round(Number(m[1]) * (/^h/i.test(m[2]) ? 60 : 1)); });
  if (minutes < 5 || minutes > 24 * 60) return null;

  let bad = false;
  const setTime = (h: number, m: number, ap?: string) => {
    if (m > 59 || (ap ? h < 1 || h > 12 : h > 23)) return void (bad = true);
    if (ap) h = (h % 12) + (/^p/i.test(ap) ? 12 : 0);
    time = `${pad(h)}:${pad(m)}`;
  };
  cut(/ (?:at |@ ?)?(\d{1,2})(?:[:.](\d{2}))? ?(am|pm) /i, (m) => setTime(Number(m[1]), Number(m[2] ?? 0), m[3])) ||
    cut(/ (?:at |@ ?)?(\d{1,2}):(\d{2}) /, (m) => setTime(Number(m[1]), Number(m[2]))) ||
    // "at 4" with no am or pm: 1 to 7 is read as the afternoon.
    cut(/ (?:at |@ ?)(\d{1,2}) /i, (m) => setTime(Number(m[1]) + (Number(m[1]) >= 1 && Number(m[1]) <= 7 ? 12 : 0), 0));
  if (bad) return null;

  let day = null as string | null;
  let repeat: number[] = [];
  const passed = time !== null && time <= now;
  const next = (wd: number) => {
    const ahead = (wd - weekday(today) + 7) % 7;
    return addDays(today, ahead === 0 && passed ? 7 : ahead);
  };
  const setDate = (d: number, mon: string, y?: string) => {
    const mo = MONTHS.indexOf(mon.toLowerCase().slice(0, 3)) + 1;
    const make = (yr: number) => `${yr}-${pad(mo)}-${pad(d)}`;
    let iso = make(y ? Number(y) : Number(today.slice(0, 4)));
    if (!y && iso < today) iso = make(Number(today.slice(0, 4)) + 1);
    const real = new Date(`${iso}T12:00:00Z`);
    if (isNaN(real.getTime()) || real.toISOString().slice(0, 10) !== iso) bad = true;
    else day = iso;
  };

  cut(/ every ?day | daily /i, () => { repeat = [0, 1, 2, 3, 4, 5, 6]; }) ||
    cut(new RegExp(` every ((?:(?:${DAYS})(?: ?,? ?(?:and |& ?)?))+)(?= )`, "i"), (m) => {
      repeat = [...new Set((m[1].match(new RegExp(DAYS, "gi")) ?? []).map(dayNo))].sort((a, b) => a - b);
    });
  if (repeat.length) day = repeat.map(next).sort()[0];
  else {
    cut(new RegExp(` (?:on )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})(?: (20\\d{2}))? `, "i"), (m) => setDate(Number(m[1]), m[2], m[3])) ||
      cut(new RegExp(` (?:on )?(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?(?: (20\\d{2}))? `, "i"), (m) => setDate(Number(m[2]), m[1], m[3])) ||
      cut(/ (today|tonight) /i, () => { day = today; }) ||
      cut(/ (tomorrow|tmrw) /i, () => { day = addDays(today, 1); }) ||
      cut(new RegExp(` (?:on |this |next )?(${DAYS})(?= +$)`, "i"), (m) => { day = next(dayNo(m[1])); }) ||
      cut(new RegExp(` (?:on |this |next )?(${DAYS}) `, "i"), (m) => { day = next(dayNo(m[1])); });
  }
  if (bad) return null;

  const title = t.replace(/\s+/g, " ").trim().replace(/[\s,]+$/, "");
  if (!title) return null;
  // A time with no day means today, or tomorrow if that time has gone. Neither a day nor a time isn't an event yet.
  if (!day) {
    if (!time) return null;
    day = passed ? addDays(today, 1) : today;
  }
  return { title: title[0].toUpperCase() + title.slice(1), day, time, minutes, repeat };
}

/** When it ends, as a London clock time (used with Google's Europe/London setting). */
export function endOf(day: string, time: string, minutes: number): string {
  return new Date(new Date(`${day}T${time}:00Z`).getTime() + minutes * 60000).toISOString().slice(0, 19);
}

// ---------------------------------------------------------------- monthly review
export function reviewText(d: {
  month: string;
  goals: { title: string; area: string; current: number; target: number | null; unit: string; due: string | null }[];
  habits: { name: string; days: number; target_per_week: number }[];
  daysSoFar: number;
  sleepAvg: number | null;
  waterDays: number;
  sessions: number;
  scores: Scores;
}): string {
  const wheel = AREAS.filter((a) => d.scores[a] != null).map((a) => `${a} ${d.scores[a]}/10`).join(", ");
  return [
    `Here is my progress for ${d.month}, ${d.daysSoFar} days in. Help me review it.`,
    "",
    "Goals",
    ...(d.goals.length ? d.goals.map((g) => `- ${g.title} (${g.area})${g.target ? `: ${g.current} of ${g.target}${g.unit ? ` ${g.unit}` : ""}` : ""}${g.due ? `, by ${g.due}` : ""}`) : ["- None set yet"]),
    "",
    "Habits",
    ...(d.habits.length ? d.habits.map((h) => `- ${h.name}: ${h.days} days (aiming for ${h.target_per_week} a week)`) : ["- None set yet"]),
    "",
    "Body",
    `- Sleep: ${d.sleepAvg == null ? "not logged" : `${sleepText(d.sleepAvg)} a night on average`}`,
    `- Water goal met on ${d.waterDays} days`,
    `- Workouts: ${d.sessions}`,
    "",
    `Life wheel: ${wheel || "not scored yet"}`,
    "",
    "Be direct. Tell me what moved, what stalled and why that might be, then help me choose no more than three things for next month. Ask me questions one at a time if you need more.",
  ].join("\n");
}
