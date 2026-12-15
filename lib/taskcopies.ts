// Spotting repeated to-dos (e.g. the same task added twice by pressing Enter twice).
// Pure functions with no Google calls, so they can be tested.

type T = { id: string; list: string; title: string; due?: string; done: boolean };

/** Titles count as the same when they match ignoring case, spacing and a trailing full stop. */
export function sameTitle(t: string) {
  return t.trim().replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
}

/** True if an open task with this title already exists. */
export function alreadyOpen(tasks: T[], title: string) {
  const key = sameTitle(title);
  return tasks.some((t) => !t.done && sameTitle(t.title) === key);
}

/** Groups of open tasks in the same list with the same title. Keeps one per group (one with a date if
 *  there is one) and lists the rest as copies to remove. */
export function findCopies<X extends T>(tasks: X[]): { title: string; keep: X; copies: X[] }[] {
  const groups = new Map<string, X[]>();
  for (const t of tasks) {
    if (t.done) continue;
    const k = `${t.list}\u0000${sameTitle(t.title)}`;
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  return [...groups.values()]
    .filter((g) => g.length > 1)
    .map((g) => {
      const keep = g.find((t) => t.due) ?? g[0];
      return { title: keep.title, keep, copies: g.filter((t) => t !== keep) };
    });
}
