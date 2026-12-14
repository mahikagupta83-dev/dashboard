// Turns what an iPhone Shortcut sends ("64.2 kg", "1,650 kcal", 9400) into plain numbers.
export function amount(v: unknown): number | null {
  if (v === undefined || v === null) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const text = String(v).trim();
  // "1,650" is a thousands comma; "64,2" is a decimal comma.
  const cleaned = /^\d{1,3}(,\d{3})+(\.\d+)?/.test(text) ? text.replace(/,/g, "") : text.replace(",", ".");
  const m = cleaned.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

/** A plausible body weight in kg (Shortcuts may send pounds or stone if Health is set to them). */
export function weightKg(v: unknown): number | null {
  const n = amount(v);
  if (n === null) return null;
  const text = String(v).toLowerCase();
  const kg = /lb/.test(text) ? n * 0.45359237 : /st/.test(text) ? n * 6.35029318 : n;
  return kg > 20 && kg < 400 ? Math.round(kg * 10) / 10 : null;
}

export function isoDay(v: unknown, fallback: string): string {
  const m = String(v ?? "").match(/\d{4}-\d{2}-\d{2}/);
  return m ? m[0] : fallback;
}
