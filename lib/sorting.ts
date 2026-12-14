// How things you email or text in get sorted, before (or instead of) asking Claude.
export const KINDS = ["task", "reminder", "event", "research", "idea", "note", "substack"] as const;
export type Kind = (typeof KINDS)[number];

/** Shown on the Inbox tabs, in this order. */
export const KIND_LABELS: Record<Kind, string> = {
  task: "To-dos",
  reminder: "Reminders",
  event: "Events",
  research: "Research",
  idea: "Ideas",
  note: "Notes",
  substack: "Substack ideas",
};

const TAGS: [RegExp, Kind][] = [
  [/^(substack|post idea)\b/i, "substack"],
  [/^(research|read|look ?into|explore|interest(ed|ing)?)\b/i, "research"],
  [/^(remind(er| me)?)\b/i, "reminder"],
  [/^(to-?do|task)\b/i, "task"],
  [/^(event|diary)\b/i, "event"],
  [/^(idea)\b/i, "idea"],
  [/^(note)\b/i, "note"],
];

/** If the subject or first line starts with a word like "Research:" or "Note:", that decides. */
export function taggedKind(text: string): { kind: Kind; rest: string } | null {
  const first = text.trimStart();
  for (const [re, kind] of TAGS) {
    const m = first.match(re);
    if (m && /^[\s:\-–]/.test(first.slice(m[0].length) || " ")) {
      return { kind, rest: first.slice(m[0].length).replace(/^[\s:\-–]+/, "") };
    }
  }
  return null;
}

/** A sensible guess when Claude isn't set up. */
export function guessKind(text: string): Kind {
  const tagged = taggedKind(text);
  if (tagged) return tagged.kind;
  if (/remind|don't forget|dont forget/i.test(text)) return "reminder";
  if (/\b(todo|to do|book |call |buy |pay |send )/i.test(text)) return "task";
  if (/https?:\/\/|research|look into|read about|interesting|article|podcast|study on/i.test(text)) return "research";
  if (/\bidea\b|what if/i.test(text)) return "idea";
  return "note";
}
