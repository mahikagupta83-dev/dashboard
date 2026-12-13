import { addDays, quarterOf, weekday } from "./dates.ts";

// Gentle nudges: when to review goals, refresh mood boards, or look back. Pure logic, tested.

export type Nudge = { key: string; title: string; body: string; href: string; action: string };

type Inputs = {
  today: string;
  goals: { id: number; title: string; updated: string; lastReview: string | null }[];
  journalKinds: { kind: string; day: string }[];
  boardsUpdated?: { name: string; updated: string | null }[];
  lastWeighIn?: string | null;
  quarterThemeSeen?: string | null; // e.g. "2026-Q4" once you've looked at the new palette
};

function daysBetween(a: string, b: string) {
  return Math.round((new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime()) / 86400000);
}

export function lastDayOfMonth(iso: string) {
  const d = new Date(iso.slice(0, 8) + "01T12:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + 1);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
}

export function nudges(i: Inputs): Nudge[] {
  const out: Nudge[] = [];
  const t = i.today;
  const doneSince = (kind: string, from: string) => i.journalKinds.some((j) => j.kind === kind && j.day >= from);

  // Weekly review on Saturday or Sunday, unless done this week.
  if (weekday(t) >= 5 && !doneSince("weekly", addDays(t, -weekday(t)))) {
    out.push({ key: "weekly", title: "Weekly review", body: "Look back at your week, move unfinished tasks and pick 3 priorities.", href: "/journal?kind=weekly", action: "Start review" });
  }
  // Monthly review in the last 3 days of the month.
  const end = lastDayOfMonth(t);
  if (daysBetween(t, end) <= 2 && !doneSince("monthly", t.slice(0, 8) + "01")) {
    out.push({ key: "monthly", title: "Monthly review", body: "Which goal are you proudest of? Which needs a new plan?", href: "/journal?kind=monthly", action: "Reflect" });
  }
  // New quarter: new palette, fresh boards (first 14 days of a quarter).
  const q = quarterOf(t);
  const qKey = `${t.slice(0, 4)}-Q${q}`;
  const qStartMonth = String((q - 1) * 3 + 1).padStart(2, "0");
  const qStart = `${t.slice(0, 4)}-${qStartMonth}-01`;
  if (daysBetween(qStart, t) < 14 && i.quarterThemeSeen !== qKey) {
    out.push({ key: "quarter", title: "New quarter, new palette", body: `Make a Pinterest board called “Theme · Q${q}” and refresh your mood boards to match.`, href: "/boards", action: "Refresh boards" });
    if (!doneSince("quarterly", qStart)) {
      out.push({ key: "quarterly", title: "Quarterly goal check", body: "Do these goals still feel like yours? What will you stop, start and keep?", href: "/journal?kind=quarterly", action: "Review goals" });
    }
  }
  // Goals that haven't moved in two weeks.
  for (const g of i.goals) {
    const last = [g.updated, g.lastReview].filter(Boolean).sort().pop() as string;
    if (last && daysBetween(last.slice(0, 10), t) >= 14) {
      out.push({ key: `goal-${g.id}`, title: `“${g.title}” hasn’t moved`, body: "Keep it, change the target, or pause it?", href: `/goals#goal-${g.id}`, action: "Review goal" });
    }
  }
  // Mood boards untouched for 5 weeks.
  for (const b of i.boardsUpdated ?? []) {
    if (b.updated && daysBetween(b.updated.slice(0, 10), t) >= 35) {
      out.push({ key: `board-${b.name}`, title: `Refresh “${b.name}”?`, body: "This board hasn’t changed in over a month. Add a few new pins.", href: "/boards", action: "Open boards" });
      break;
    }
  }
  // No weigh-in for 3 days.
  if (i.lastWeighIn !== undefined && (!i.lastWeighIn || daysBetween(i.lastWeighIn, t) >= 3)) {
    out.push({ key: "weigh", title: "Log your weight", body: "No weigh-in for a few days. It also goes to Apple Health.", href: "/fitness#weight", action: "Log weight" });
  }
  return out;
}

export const REVIEW_PROMPTS: Record<string, string[]> = {
  daily: ["What made today feel like you?", "Three good things today", "What would make tomorrow great?"],
  weekly: ["What moved my goals forward this week?", "What got in the way?", "My 3 priorities for next week"],
  monthly: ["Which goal am I proudest of?", "Which goal needs a new plan?", "What do I want more of next month?"],
  quarterly: ["Do these goals still feel like mine?", "What should I stop, start, keep?", "How do I want next quarter to feel?"],
};
