import { askClaude } from "@/lib/claude";
import { addToInbox } from "@/lib/data";
import { getSetting, setSetting } from "@/lib/db";
import { addTask, mailText, searchMail } from "@/lib/google";

// Email-in: anything YOU send (it must be in your Sent folder) to your address with "+dashboard" lands in the dashboard inbox.
// Claude (if set up) decides whether it's a task, reminder, event or idea, and adds tasks to Google Tasks.

const KINDS = ["task", "reminder", "event", "idea", "note"];

export async function checkEmailIn(force = false) {
  const last = await getSetting<number>("emailin_checked", 0);
  if (!force && Date.now() - last < 10 * 60 * 1000) return 0;
  await setSetting("emailin_checked", Date.now());
  const mails = await searchMail("in:sent to:+dashboard newer_than:3d", 20);
  let added = 0;
  for (const m of mails) {
    const body = await mailText(m.id);
    const sorted = await sortNote(body);
    await addToInbox("email", sorted.text, sorted.kind, `gmail:${m.id}`);
    if ((sorted.kind === "task" || sorted.kind === "reminder") && sorted.title) {
      const already = await getSetting<string[]>("emailin_tasks", []);
      if (!already.includes(m.id)) {
        await addTask(sorted.title, { due: sorted.due ?? undefined, notes: body });
        await setSetting("emailin_tasks", [...already.slice(-200), m.id]);
      }
    }
    added++;
  }
  return added;
}

export async function sortNote(text: string): Promise<{ kind: string; title: string; due: string | null; text: string }> {
  const fallback = { kind: /remind|todo|to do|don't forget|book |call |buy /i.test(text) ? "task" : "note", title: text.split("\n")[0].slice(0, 120), due: null, text };
  const answer = await askClaude(
    "You sort short personal notes for a private dashboard. Reply with JSON only: {\"kind\": one of task|reminder|event|idea|note, \"title\": short title, \"due\": YYYY-MM-DD or null}. Today is " + new Date().toISOString().slice(0, 10) + ".",
    text.slice(0, 1500),
    200,
  ).catch(() => null);
  if (!answer) return fallback;
  try {
    const j = JSON.parse(answer.replace(/^```(json)?|```$/g, "").trim());
    return { kind: KINDS.includes(j.kind) ? j.kind : "note", title: String(j.title || fallback.title).slice(0, 200), due: /^\d{4}-\d{2}-\d{2}$/.test(j.due ?? "") ? j.due : null, text };
  } catch {
    return fallback;
  }
}
