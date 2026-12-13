import { addToInbox } from "@/lib/data";
import { sql } from "@/lib/db";
import { todayISO } from "@/lib/dates";
import { sortNote } from "@/lib/emailin";
import { bearerOk, unauthorized } from "@/lib/keys";

// Your iPhone Shortcuts send things here: weight and calories from Apple Health, and texts.
// Each request must carry the INGEST_KEY. Examples (JSON):
//   {"type":"weight","day":"2026-12-14","kg":64.2}
//   {"type":"health","day":"2026-12-14","calories":1650,"protein":110,"steps":9400,"active_kcal":420}
//   {"type":"text","from":"Priya","body":"Dinner Friday 8pm?"}
export async function POST(req: Request) {
  if (!bearerOk(req, "INGEST_KEY")) return unauthorized();
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return Response.json({ error: "Send JSON" }, { status: 400 });
  const items = Array.isArray(body) ? body : [body];
  const s = await sql();
  let saved = 0;
  for (const it of items) {
    const day = /^\d{4}-\d{2}-\d{2}/.test(String(it.day ?? "")) ? String(it.day).slice(0, 10) : todayISO();
    if (it.type === "weight") {
      const kg = Number(String(it.kg).replace(",", "."));
      if (!(kg > 20 && kg < 400)) continue;
      // A weight typed on the website that hasn't reached Apple Health yet wins over Health's value.
      await s`insert into bodyweight (day, kg, source, sent_to_health) values (${day}, ${Math.round(kg * 10) / 10}, 'health', true)
              on conflict (day) do update set kg = excluded.kg, source = 'health', sent_to_health = true, updated_at = now()
              where bodyweight.source = 'health' or bodyweight.sent_to_health`;
      saved++;
    } else if (it.type === "health") {
      const n = (v: unknown) => (v === undefined || v === null || v === "" || isNaN(Number(v)) ? null : Math.round(Number(v)));
      await s`insert into health_days (day, calories, protein, steps, active_kcal) values (${day}, ${n(it.calories)}, ${n(it.protein)}, ${n(it.steps)}, ${n(it.active_kcal)})
              on conflict (day) do update set calories = coalesce(excluded.calories, health_days.calories), protein = coalesce(excluded.protein, health_days.protein),
                steps = coalesce(excluded.steps, health_days.steps), active_kcal = coalesce(excluded.active_kcal, health_days.active_kcal), updated_at = now()`;
      saved++;
    } else if (it.type === "text" || it.type === "note") {
      const text = String(it.body ?? "").slice(0, 4000);
      if (!text) continue;
      const sorted = await sortNote(text);
      await addToInbox(it.from ? `text from ${String(it.from).slice(0, 60)}` : String(it.type), text, sorted.kind);
      saved++;
    }
  }
  return Response.json({ saved });
}
