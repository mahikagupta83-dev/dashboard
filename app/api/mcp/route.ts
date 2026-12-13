import { addToInbox, bodyweight, goals, habitsWithLogs, plan } from "@/lib/data";
import { sql } from "@/lib/db";
import { addDays, londonMidnight, timeOf, todayISO, weekday } from "@/lib/dates";
import { addTask, listEvents, listTasks } from "@/lib/google";
import { bearerOk, unauthorized } from "@/lib/keys";

// A small private connector (MCP server) so assistants like Meta's Muse or Claude can read your day
// and add things. Address: <your site>/api/mcp, with "Authorization: Bearer <MCP_KEY>".

const TOOLS = [
  { name: "get_today", description: "Today's calendar, to-dos, gym session, habits and goals.", inputSchema: { type: "object", properties: {} } },
  { name: "add_task", description: "Add a to-do or reminder to Google Tasks.", inputSchema: { type: "object", properties: { title: { type: "string" }, due: { type: "string", description: "YYYY-MM-DD, optional" } }, required: ["title"] } },
  { name: "add_note", description: "Save a note or idea to the dashboard inbox.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] } },
  { name: "log_habit", description: "Mark a habit as done today.", inputSchema: { type: "object", properties: { habit: { type: "string", description: "Habit name" } }, required: ["habit"] } },
  { name: "log_weight", description: "Log today's bodyweight in kg (it also goes to Apple Health).", inputSchema: { type: "object", properties: { kg: { type: "number" } }, required: ["kg"] } },
];

async function callTool(name: string, args: Record<string, unknown>): Promise<string> {
  const today = todayISO();
  const s = await sql();
  switch (name) {
    case "get_today": {
      const [events, tasks, planDays, habits, goalList, weights] = await Promise.all([
        listEvents(londonMidnight(today), londonMidnight(addDays(today, 1))).catch(() => []),
        listTasks().catch(() => []),
        plan(),
        habitsWithLogs(today, today),
        goals(),
        bodyweight(7),
      ]);
      const gym = planDays.find((p) => p.weekday === weekday(today));
      return JSON.stringify({
        date: today,
        calendar: events.map((e) => `${e.allDay ? "all day" : timeOf(e.start)} ${e.title}`),
        todos: tasks.filter((t) => !t.done).slice(0, 10).map((t) => t.title),
        gym: gym ? `${gym.title} ${gym.focus} at ${gym.time}` : "rest day",
        habits: habits.map((h) => `${h.name}: ${h.days.includes(today) ? "done" : "not yet"}`),
        goals: goalList.map((g) => `${g.title}${g.target ? ` (${g.current}/${g.target} ${g.unit})` : ""}`),
        weight: weights[weights.length - 1] ?? null,
      });
    }
    case "add_task":
      await addTask(String(args.title).slice(0, 300), { due: typeof args.due === "string" ? args.due : undefined });
      return "Added to Google Tasks.";
    case "add_note":
      await addToInbox("assistant", String(args.text).slice(0, 4000));
      return "Saved to the dashboard inbox.";
    case "log_habit": {
      const [h] = await s`select id, name from habits where not archived and lower(name) like ${"%" + String(args.habit).toLowerCase() + "%"} limit 1`;
      if (!h) return "No habit with that name.";
      await s`insert into habit_logs (habit_id, day) values (${h.id}, ${today}) on conflict do nothing`;
      return `Logged “${h.name}” for today.`;
    }
    case "log_weight": {
      const kg = Number(args.kg);
      if (!(kg > 20 && kg < 400)) return "That weight doesn't look right.";
      await s`insert into bodyweight (day, kg, source, sent_to_health) values (${today}, ${kg}, 'site', false)
              on conflict (day) do update set kg = excluded.kg, source = 'site', sent_to_health = false, updated_at = now()`;
      return `Logged ${kg} kg for today.`;
    }
  }
  throw new Error("Unknown tool");
}

type Rpc = { jsonrpc: "2.0"; id?: string | number; method: string; params?: any };

async function handle(m: Rpc) {
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id: m.id, result });
  switch (m.method) {
    case "initialize":
      return ok({ protocolVersion: m.params?.protocolVersion ?? "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "personal-dashboard", version: "1.0.0" } });
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS });
    case "tools/call":
      try {
        const text = await callTool(m.params?.name, m.params?.arguments ?? {});
        return ok({ content: [{ type: "text", text }] });
      } catch (e) {
        return ok({ content: [{ type: "text", text: e instanceof Error ? e.message : "Failed" }], isError: true });
      }
    default:
      return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Method not found" } };
  }
}

export async function POST(req: Request) {
  if (!bearerOk(req, "MCP_KEY")) return unauthorized();
  const body = await req.json().catch(() => null);
  if (!body) return Response.json({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" } }, { status: 400 });
  const msgs: Rpc[] = Array.isArray(body) ? body : [body];
  const replies = (await Promise.all(msgs.filter((m) => m.id !== undefined).map(handle)));
  if (!replies.length) return new Response(null, { status: 202 }); // notifications only
  return Response.json(Array.isArray(body) ? replies : replies[0]);
}

export async function GET() {
  return new Response("Method not allowed", { status: 405 });
}
