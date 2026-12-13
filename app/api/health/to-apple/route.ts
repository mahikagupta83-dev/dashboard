import { sql } from "@/lib/db";
import { bearerOk, unauthorized } from "@/lib/keys";

// Your iPhone Shortcut asks here for weights you typed on the website, saves each one in
// Apple Health ("Log Health Sample"), and they're marked as sent.
export async function GET(req: Request) {
  if (!bearerOk(req, "INGEST_KEY")) return unauthorized();
  const s = await sql();
  const rows = await s`update bodyweight set sent_to_health = true where not sent_to_health and source = 'site'
                       returning day, kg`;
  return Response.json({
    weights: rows.map((r) => ({ day: r.day instanceof Date ? r.day.toISOString().slice(0, 10) : String(r.day), kg: Number(r.kg) })),
  });
}
