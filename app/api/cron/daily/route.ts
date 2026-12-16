import { sendDailyBrief } from "@/lib/brief";
import { bearerOk, unauthorized } from "@/lib/keys";

// Vercel runs this every evening (see vercel.json) and sends CRON_SECRET with it.
export const maxDuration = 120;

export async function GET(req: Request) {
  if (!bearerOk(req, "CRON_SECRET")) return unauthorized();
  try {
    return Response.json({ result: await sendDailyBrief() });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
