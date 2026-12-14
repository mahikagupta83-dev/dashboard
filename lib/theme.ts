// A new palette every quarter. A Pinterest board named "Theme · Q1" (Q2, Q3, Q4) can replace
// the accent colours with that board's own colours.
export type Palette = { name: string; ground: string; card: string; ink: string; muted: string; line: string; accent: string; soft: string; quote: string };

export const SEASONS: Record<1 | 2 | 3 | 4, Palette> = {
  1: { name: "Winter light", ground: "#F4F6F8", card: "#FFFFFF", ink: "#1F2A36", muted: "#5A6573", line: "#DCE3EA", accent: "#4E6E8E", soft: "#DCE5EE", quote: "Quiet start, clear head." },
  2: { name: "Spring bloom", ground: "#F8F5F0", card: "#FFFFFF", ink: "#2A2620", muted: "#6B6158", line: "#EADFD6", accent: "#A9566A", soft: "#F2DCE0", quote: "Plant it, then water it daily." },
  3: { name: "Summer citrus", ground: "#FFF9EE", card: "#FFFFFF", ink: "#2B2418", muted: "#6E604A", line: "#F0E3C8", accent: "#A8621A", soft: "#F7E3BF", quote: "Long days, big plans." },
  4: { name: "Autumn forest", ground: "#F7F5F0", card: "#FFFFFF", ink: "#1E2A24", muted: "#6A6258", line: "#E7E2D8", accent: "#3F5A47", soft: "#E3EBE3", quote: "Finish the year gently." },
};

/** Darkens a hex colour until white text on it is readable (contrast 4.5:1). */
export function readableAccent(hex: string): string {
  let [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const lum = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  for (let i = 0; i < 30; i++) {
    const L = 0.2126 * lum(r) + 0.7152 * lum(g) + 0.0722 * lum(b);
    if (1.05 / (L + 0.05) >= 4.5) break;
    [r, g, b] = [r, g, b].map((v) => Math.round(v * 0.9));
  }
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

const HEX = /^#[0-9a-fA-F]{3,8}$/;

export function paletteCss(p: Palette): string {
  // Only plain colour codes may go into the page's styles (Pinterest colours included).
  for (const k of ["ground", "card", "ink", "muted", "line", "accent", "soft"] as const) if (!HEX.test(String(p[k]))) return paletteCss(SEASONS[1]);
  return `:root{--ground:${p.ground};--card:${p.card};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--soft:${p.soft}}`;
}
