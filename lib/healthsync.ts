// Turns what an iPhone Shortcut sends ("64.2 kg", "1,650 kcal", 9400) into plain numbers.
export function amount(v: unknown): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const text = String(v).trim();
  // "1,650" is a thousands comma; "64,2" is a decimal comma.
  const cleaned = /^\d{1,3}(,\d{3})+(\.\d+)?/.test(text) ? text.replace(/,/g, "") : text.replace(",", ".");
  const m = cleaned.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** A plausible body weight in kg (Shortcuts may send pounds or stone if Health is set to them). */
export function weightKg(v: unknown): number | null {
  const n = amount(v);
  if (n === null) return null;
  const text = String(v).toLowerCase();
  const kg = /lb/.test(text) ? n * 0.45359237 : /st/.test(text) ? n * 6.35029318 : n;
  return kg > 20 && kg < 400 ? Math.round(kg * 10) / 10 : null;
}

export function isoDay(v: unknown, fallback: string): string {
  const m = String(v ?? "").match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : fallback;
}

export type WatchWorkout = { type: string; start: string; day: string; minutes: number | null; seconds: number | null; kcal: number | null; km: number | null; hr: number | null };

/** Workouts sent by the Shortcut: a list of {type, start, minutes|duration, kcal}. Start must be a date
 *  the Shortcut formatted as ISO 8601 (e.g. 2026-12-16T07:30:00Z). Duration over 600 is taken as seconds. */
export function parseWorkouts(v: unknown): WatchWorkout[] {
  if (!Array.isArray(v)) return [];
  const out: WatchWorkout[] = [];
  for (const w of v.slice(0, 50)) {
    if (!w || typeof w !== "object") continue;
    const type = String((w as any).type ?? (w as any).name ?? "Workout").trim().slice(0, 60) || "Workout";
    const startAt = shortcutDate((w as any).start ?? (w as any).date);
    if (!startAt) continue;
    const endAt = shortcutDate((w as any).end);
    const rawDur = (w as any).minutes ?? (w as any).duration;
    let minutes = clockMinutes(rawDur) ?? amount(rawDur);
    if (minutes !== null && minutes > 600) minutes = minutes / 60; // seconds
    if ((minutes === null || minutes <= 0) && endAt) minutes = (endAt.getTime() - startAt.getTime()) / 60000;
    const distText = String((w as any).km ?? (w as any).distance ?? "").toLowerCase();
    let km = amount((w as any).km ?? (w as any).distance);
    if (km !== null && (/\bm\b|metre|meter/.test(distText.replace(/km/g, "")) || km > 200)) km = km / 1000;
    if (km !== null && /mi/.test(distText)) km = km * 1.609344;
    const hr = amount((w as any).hr ?? (w as any).heart_rate ?? (w as any).avg_hr);
    const kcal = amount((w as any).kcal ?? (w as any).calories ?? (w as any).energy);
    out.push({
      type,
      start: startAt.toISOString(),
      day: new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(startAt),
      minutes: minutes !== null && minutes > 0 && minutes < 1440 ? Math.round(minutes) : null,
      seconds: minutes !== null && minutes > 0 && minutes < 1440 ? Math.round(minutes * 60) : null,
      km: km !== null && km > 0 && km < 300 ? Math.round(km * 100) / 100 : null,
      hr: hr !== null && hr > 30 && hr < 250 ? Math.round(hr) : null,
      kcal: kcal !== null && kcal >= 0 && kcal < 10000 ? Math.round(kcal) : null,
    });
  }
  return out;
}

/** Shortcuts sends dates as ISO ("2026-12-16T20:41:00Z") or as text like "16 Dec 2026 at 20:41". */
export function shortcutDate(v: unknown): Date | null {
  const s = String(v ?? "").trim().replace(/\s+at\s+/i, " ");
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) || d.getFullYear() < 2000 ? null : d;
}

/** "0:38:04" or "38:04" → minutes. Anything else → null. */
function clockMinutes(v: unknown): number | null {
  const m = String(v ?? "").trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2]) + Number(m[3]) / 60;
}

/** The "Health Auto Export" app (REST API automation) posts {"data": {"workouts": [...], "metrics": [...]}}.
 *  Its workouts look like {"name": "Indoor Run", "start": "2026-12-16 20:41:00 +0000", "end": "…", "duration": 931,
 *  "distance": {"qty": 2.04, "units": "km"}, "activeEnergyBurned": {"qty": 122, "units": "kcal"}, "avgHeartRate": {"qty": 178}}.
 *  This turns them into the same shape the Shortcut sends, so both work. */
export function fromAutoExport(body: any): unknown[] {
  const list = body?.data?.workouts;
  if (!Array.isArray(list)) return [];
  const q = (v: any) => (v && typeof v === "object" ? v.qty ?? v.avg ?? v.Avg : v);
  const unitOf = (v: any) => (v && typeof v === "object" ? String(v.units ?? "") : "");
  return list.slice(0, 50).map((w: any) => {
    const dist = w.distance ?? w.totalDistance;
    const energy = w.activeEnergyBurned ?? w.activeEnergy ?? w.totalEnergy;
    const hr = w.avgHeartRate ?? w.heartRate?.avg ?? w.averageHeartRate;
    const secs = Number(w.duration);
    return {
      type: w.name ?? w.workoutActivityType ?? "Workout",
      start: w.start,
      end: w.end,
      minutes: Number.isFinite(secs) && secs > 0 ? secs / 60 : undefined,
      distance: q(dist) != null ? `${q(dist)} ${unitOf(dist) || "km"}` : undefined,
      kcal: q(energy) != null && !/kj/i.test(unitOf(energy)) ? q(energy) : q(energy) != null ? Number(q(energy)) / 4.184 : undefined,
      hr: q(hr),
    };
  });
}
