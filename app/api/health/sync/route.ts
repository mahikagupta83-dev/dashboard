import { sql } from "@/lib/db";
import { after } from "next/server";

import { sendDailyBrief } from "@/lib/brief";
import { addDays, EVENING_EMAIL_HOUR, londonHour, todayISO } from "@/lib/dates";
import { amount, fromAutoExport, isoDay, parseWorkouts, weightKg } from "@/lib/healthsync";
import { bearerOk, unauthorized } from "@/lib/keys";

// One iPhone Shortcut does the whole Apple Health sync in a single request:
//   sends  {"weight": "64.2 kg", "weight_date": "2026-12-14", "calories": "1650 kcal", "protein": 110, "steps": 9400}
//   gets   {"saved": true, "weights": [{"day": "2026-12-13", "kg": 64.5}]}  <- weights typed on the website,
//          for the Shortcut to save into Apple Health. They're marked as sent.
// Optional: "active": 420 (Active Energy today, so the calorie goal grows when you move),
//           "want_foods": true (get back food logged on the site, to save into Health),
//           "workouts": [{"type": "Traditional Strength Training", "start": "2026-12-16T07:30:00Z", "minutes": 52, "kcal": 310, "km": 5.2, "hr": 150}]
export async function POST(req: Request) {
  if (!bearerOk(req, "INGEST_KEY")) return unauthorized();
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) return Response.json({ error: "Send JSON" }, { status: 400 });
  const today = todayISO();
  const s = await sql();

  const kg = weightKg(b.weight);
  if (kg !== null) {
    const day = isoDay(b.weight_date, today);
    // A weight typed on the website always wins for its day. Health's "latest weight" can be an older
    // sample, and must never overwrite what you typed here (that's how 63 became 60 on 16 Dec).
    await s`insert into bodyweight (day, kg, source, sent_to_health) values (${day}, ${kg}, 'health', true)
            on conflict (day) do update set kg = excluded.kg, source = 'health', sent_to_health = true, updated_at = now()
            where bodyweight.source = 'health'`;
  }

  const n = (v: unknown) => {
    const x = amount(v);
    return x === null || x < 0 ? null : Math.round(x);
  };
  const [calories, protein, steps, active] = [n(b.calories), n(b.protein), n(b.steps), n(b.active)];
  if ([calories, protein, steps, active].some((x) => x !== null)) {
    const day = isoDay(b.day, today);
    await s`insert into health_days (day, calories, protein, steps, active_kcal) values (${day}, ${calories}, ${protein}, ${steps}, ${active})
            on conflict (day) do update set calories = coalesce(excluded.calories, health_days.calories), protein = coalesce(excluded.protein, health_days.protein),
              steps = coalesce(excluded.steps, health_days.steps), active_kcal = coalesce(excluded.active_kcal, health_days.active_kcal), updated_at = now()`;
  }

  const workouts = parseWorkouts([...(Array.isArray(b.workouts) ? b.workouts : []), ...fromAutoExport(b)]);
  for (const w of workouts) {
    await s`insert into watch_workouts (start, type, day, minutes, seconds, kcal, km, hr)
            values (${w.start}, ${w.type}, ${w.day}, ${w.minutes}, ${w.seconds}, ${w.kcal}, ${w.km}, ${w.hr})
            on conflict (start, type) do update set minutes = excluded.minutes, seconds = excluded.seconds, kcal = excluded.kcal,
              km = coalesce(excluded.km, watch_workouts.km), hr = coalesce(excluded.hr, watch_workouts.hr)`;
  }

  const rows = await s`update bodyweight set sent_to_health = true where not sent_to_health and source = 'site' returning day, kg`;
  // Food logged on the website, for the Shortcut to save into Apple Health as Dietary Energy.
  // Only when the Shortcut asks ("want_foods": true), so nothing is marked sent that Health never got.
  const foods = b.want_foods === true
    ? await s`update food_log set sent_to_health_at = clock_timestamp()
              where sent_to_health_at is null and day >= ${addDays(today, -1)} returning name, kcal, protein, day`
    : [];

  // The 9pm sync also sends the evening email (once a day), so it has the day's final numbers.
  // The nightly cron in vercel.json is the backup if the Shortcut doesn't run.
  if (londonHour() >= EVENING_EMAIL_HOUR) after(() => sendDailyBrief().catch(() => undefined));

  return Response.json({
    saved: true,
    foods: foods.map((f) => ({ name: f.name, kcal: f.kcal, protein: f.protein == null ? null : Number(f.protein), day: f.day instanceof Date ? f.day.toISOString().slice(0, 10) : String(f.day) })),
    workouts: workouts.length,
    weights: rows.map((r) => ({ day: r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day), kg: Number(r.kg) })),
  });
}
