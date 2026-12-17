import { getSetting, hasDatabase } from "@/lib/db";
import { quarterOf, todayISO } from "@/lib/dates";
import { SEASONS, type Palette } from "@/lib/theme";

/** This quarter's palette, with accent colours from your Pinterest theme board if you set one. */
export async function currentPalette(): Promise<Palette> {
  const today = todayISO();
  const q = quarterOf(today);
  const base = SEASONS[q];
  if (!hasDatabase()) return base;
  try {
    const o = await getSetting<{ quarter: string; accent: string; soft: string } | null>("theme_override", null);
    // The board's colour becomes the fill ink as it is; the text on it is picked to stay readable (lib/theme.ts).
    if (o && o.quarter === `${today.slice(0, 4)}-Q${q}`) return { ...base, accent: o.accent, soft: o.soft, pops: [o.accent, o.soft, o.soft, base.pops[3]] };
  } catch {
    // the database isn't reachable: fall back to the season's own colours
  }
  return base;
}
