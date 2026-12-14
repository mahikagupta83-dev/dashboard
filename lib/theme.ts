// A new look every quarter: an old-world, luxe palette (four accents per season) and its own headline font.
// A Pinterest board named "Theme · Q1" (Q2, Q3, Q4) can replace the accent with that board's colours.
export type Palette = {
  name: string;
  ground: string; card: string; ink: string; muted: string; line: string; accent: string; soft: string;
  pops: [string, string, string, string];
  font: 1 | 2 | 3 | 4; // which headline font (see app/layout.tsx)
  quote: string;
};

export const SEASONS: Record<1 | 2 | 3 | 4, Palette> = {
  1: { name: "Midnight pearl", ground: "#DCD8D2", card: "#F4F1EC", ink: "#0F1A2B", muted: "#434C5E", line: "#A9A39A", accent: "#1E3A6B", soft: "#E6E2DC",
       pops: ["#1E3A6B", "#7D8BA6", "#F4F1EC", "#2B2D33"], font: 1, quote: "Quiet start, loud dreams." },
  2: { name: "Rose plaster", ground: "#E7CFC8", card: "#F7EEEA", ink: "#2A0F14", muted: "#62403D", line: "#C2A19A", accent: "#8C2F45", soft: "#F0DDD7",
       pops: ["#8C2F45", "#7E8461", "#F7EEEA", "#3A2E2C"], font: 2, quote: "Plant it, then water it daily." },
  3: { name: "Riviera stone", ground: "#E6D7BE", card: "#F7F0E3", ink: "#1C2430", muted: "#4F483C", line: "#BCA98A", accent: "#9A4A23", soft: "#EFE3CF",
       pops: ["#9A4A23", "#3F6E7A", "#F7F0E3", "#2F3236"], font: 3, quote: "Long days, big plans." },
  4: { name: "Velvet & plaster", ground: "#DFCBB9", card: "#F4EBE1", ink: "#2C0107", muted: "#5A3D36", line: "#B9A08C", accent: "#6E0F1F", soft: "#EADBCD",
       pops: ["#6E0F1F", "#8A7262", "#F4EBE1", "#3A332F"], font: 4, quote: "Finish the year in velvet." },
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
  if (!p.pops?.every((c) => HEX.test(c)) || ![1, 2, 3, 4].includes(p.font)) return paletteCss(SEASONS[1]);
  const [p1, p2, p3, p4] = p.pops;
  return `:root{--ground:${p.ground};--card:${p.card};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--soft:${p.soft};` +
    `--pop1:${p1};--pop2:${p2};--pop3:${p3};--pop4:${p4};--display:var(--font-q${p.font})}`;
}
