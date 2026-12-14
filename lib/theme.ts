// A new look every quarter: maximalist colour (four "pops" per season) and its own headline font.
// A Pinterest board named "Theme · Q1" (Q2, Q3, Q4) can replace the accent with that board's colours.
export type Palette = {
  name: string;
  ground: string; card: string; ink: string; muted: string; line: string; accent: string; soft: string;
  pops: [string, string, string, string];
  font: 1 | 2 | 3 | 4; // which headline font (see app/layout.tsx)
  quote: string;
};

export const SEASONS: Record<1 | 2 | 3 | 4, Palette> = {
  1: { name: "Ice disco", ground: "#E6ECFF", card: "#FFFDF8", ink: "#15153D", muted: "#48486E", line: "#15153D", accent: "#2F3BD6", soft: "#D9DEFF",
       pops: ["#2F3BFF", "#FF4FA3", "#C6F432", "#B9A8FF"], font: 1, quote: "Quiet start, loud dreams." },
  2: { name: "Garden party", ground: "#FFEFF2", card: "#FFFDF7", ink: "#2B0F1A", muted: "#6B3E4C", line: "#2B0F1A", accent: "#B8284F", soft: "#FFD6DF",
       pops: ["#FF5A36", "#E0359B", "#2E9E5B", "#FFD84D"], font: 2, quote: "Plant it, then water it daily." },
  3: { name: "Riviera", ground: "#FFF3D6", card: "#FFFDF6", ink: "#10243A", muted: "#3E5366", line: "#10243A", accent: "#0062A8", soft: "#FFE6A6",
       pops: ["#0077C8", "#FF6F59", "#FFC21A", "#3CCFB8"], font: 3, quote: "Long days, big plans." },
  4: { name: "Velvet season", ground: "#F5E6D3", card: "#FFFAF2", ink: "#2A0E1E", muted: "#5E3A4A", line: "#2A0E1E", accent: "#7B1E5A", soft: "#F2D3DE",
       pops: ["#7B1E5A", "#0F6B4F", "#E5A823", "#D7263D"], font: 4, quote: "Finish the year in full colour." },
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
