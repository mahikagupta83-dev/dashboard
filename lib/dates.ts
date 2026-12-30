// Dates in London time, as plain YYYY-MM-DD strings, so "today" is the same on every device.
export const TZ = "Europe/London";

export function todayISO(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function addDays(iso: string, n: number): string {
  const d = new Date(iso + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The day a weight is for: blank means today. Null for a day that hasn't happened yet or isn't a real date. */
export function pastOrToday(raw: string, today: string): string | null {
  if (!raw) return today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || raw < "2000-01-01" || raw > today) return null;
  const d = new Date(raw + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === raw ? raw : null;
}

/** Monday of the week containing iso. */
export function weekStart(iso: string): string {
  const d = new Date(iso + "T12:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(iso, -dow);
}

/** 0 = Monday ... 6 = Sunday */
export function weekday(iso: string): number {
  return (new Date(iso + "T12:00:00Z").getUTCDay() + 6) % 7;
}

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function niceDate(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  return new Date(iso + "T12:00:00Z").toLocaleDateString("en-GB", { ...opts, timeZone: "UTC" });
}

export function timeOf(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
}

export function greeting(d = new Date()): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: TZ }).format(d));
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

/** London start-of-day for an ISO date, as a Date (handles summer time). */
export function londonMidnight(iso: string): Date {
  const guess = new Date(iso + "T00:00:00Z");
  const offset = new Date(guess.toLocaleString("en-US", { timeZone: TZ })).getTime() - new Date(guess.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(guess.getTime() - offset);
}

export function quarterOf(iso: string): 1 | 2 | 3 | 4 {
  return (Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1) as 1 | 2 | 3 | 4;
}

/** The hour (0-23) in London right now. */
export function londonHour(d = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(d));
}

/** The evening email goes out with the first Health sync from 9pm London time. */
export const EVENING_EMAIL_HOUR = 21;
