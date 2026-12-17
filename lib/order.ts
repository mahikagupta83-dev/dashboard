// Reordering lists (habits, goals, Substack ideas) with Up and Down buttons. Pure logic, tested.

/** Moves `id` one place up or down in `ids` and returns the new order (unchanged at either end). */
export function moveInList(ids: number[], id: number, dir: "up" | "down"): number[] {
  const i = ids.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
