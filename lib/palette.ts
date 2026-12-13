import { getSetting, hasDatabase } from "@/lib/db";
import { quarterOf, todayISO } from "@/lib/dates";
import { SEASONS, readableAccent, type Palette } from "@/lib/theme";

/** This quarter's palette, with accent colours from your Pinterest theme board if you set one. */
export async function currentPalette(): Promise<Palette> {
  const today = todayISO();
  const q = quarterOf(today);
  const base = SEASONS[q];
  if (!hasDatabase()) return base;
  try {
    const o = await getSetting<{ quarter: string; accent: string; soft: string } | null>("theme_override", null);
    if (o && o.quarter === `${today.slice(0, 4)}-Q${q}`) return { ...base, accent: readableAccent(o.accent), soft: o.soft };
  } catch {
    // the database isn't reachable: fall back to the season's own colours
  }
  return base;
}
