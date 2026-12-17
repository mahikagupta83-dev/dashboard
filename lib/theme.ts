// Riso look (chosen 17 Dec, from Hallmark's "Riso" theme): bright uncoated stock printed from two drums.
// One ink writes every word (ink), the other fills (accent); where they cross they make a third colour.
// The pair changes every quarter. A Pinterest board named "Theme · Q1" (Q2, Q3, Q4) can replace the fill ink.
export type Palette = {
  name: string;
  /** ground = the paper; card = the paper too (cards are framed, not filled); soft = a light screen of the fill ink. */
  ground: string; card: string; ink: string; muted: string; line: string; accent: string; soft: string;
  /** pops: [fill ink, half-strength screen of it, light screen, deepest shade of the writing ink] */
  pops: [string, string, string, string];
  font: 1 | 2 | 3 | 4; // kept for old settings; the faces are set in app/layout.tsx
  quote: string;
};

export const SEASONS: Record<1 | 2 | 3 | 4, Palette> = {
  1: { name: "Federal blue and sunflower", ground: "#F8F5ED", card: "#F8F5ED", ink: "#0C2D6F", muted: "#395487", line: "#C1CEE5", accent: "#F9C718", soft: "#F9EFC9",
       pops: ["#F9C718", "#F0D777", "#F9EFC9", "#082256"], font: 1, quote: "Quiet start, loud dreams." },
  2: { name: "Green and fluorescent orange", ground: "#F8F5ED", card: "#F8F5ED", ink: "#005E37", muted: "#357153", line: "#B8D6C5", accent: "#FF7527", soft: "#FFE5D7",
       pops: ["#FF7527", "#FFBB92", "#FFE5D7", "#00331C"], font: 2, quote: "Plant it, then water it daily." },
  3: { name: "Burgundy and aqua", ground: "#F8F5ED", card: "#F8F5ED", ink: "#721026", muted: "#89474D", line: "#E4C5C6", accent: "#3ACED6", soft: "#D1F3F4",
       pops: ["#3ACED6", "#90E1E6", "#D1F3F4", "#490C18"], font: 3, quote: "Long days, big plans." },
  4: { name: "Medium blue and fluorescent pink", ground: "#F8F5ED", card: "#F8F5ED", ink: "#1A3C9F", muted: "#4360A4", line: "#BFCEEC", accent: "#FE419D", soft: "#FEE1EA",
       pops: ["#FE419D", "#FFACCD", "#FEE1EA", "#061B64"], font: 4, quote: "Finish the year in velvet." },
};

/** Relative luminance of a hex colour (0 = black, 1 = white). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Text colour for a fill: the deepest ink on a light fill, the paper on a dark one (a Pinterest colour can be either). */
export function textOn(fill: string, dark: string, light: string): string {
  const l = luminance(fill);
  return (l + 0.05) / (luminance(dark) + 0.05) >= (luminance(light) + 0.05) / (l + 0.05) ? dark : light;
}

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
  if (!p.pops?.every((c) => HEX.test(c))) return paletteCss(SEASONS[1]);
  const [p1, p2, p3, p4] = p.pops;
  const onAccent = /^#[0-9a-fA-F]{6}$/.test(p.accent) ? textOn(p.accent, p4, p.ground) : p4;
  return `:root{--ground:${p.ground};--card:${p.card};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--soft:${p.soft};` +
    `--pop1:${p1};--pop2:${p2};--pop3:${p3};--pop4:${p4};--on-accent:${onAccent}}`;
}
