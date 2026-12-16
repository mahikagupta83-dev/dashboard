import { sendDailyBrief } from "@/lib/brief";
import { bearerOk, unauthorized } from "@/lib/keys";

// Vercel runs this every night at 10pm UK winter time (see vercel.json) as a backup: the evening email
// normally goes with the 9pm Apple Health sync. It is only ever sent once a day.
export const maxDuration = 120;

export async function GET(req: Request) {
  if (!bearerOk(req, "CRON_SECRET")) return unauthorized();
  try {
    return Response.json({ result: await sendDailyBrief() });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "failed" }, { status: 500 });
  }
}
