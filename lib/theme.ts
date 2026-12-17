// Riso look (chosen 17 Dec, from Hallmark's "Riso" theme, then softened at her ask: "a tiny bit less gaudy"):
// tinted stock (pale pink this quarter, instead of cream) printed from two muted drums.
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
  1: { name: "Federal blue and sunflower", ground: "#FBF5E4", card: "#FBF5E4", ink: "#173268", muted: "#42587F", line: "#C6D2E5", accent: "#EEC55E", soft: "#F5EACB",
       pops: ["#EEC55E", "#F1DDA1", "#F5EACB", "#0D224A"], font: 1, quote: "Quiet start, loud dreams." },
  2: { name: "Green and orange", ground: "#FCF0E9", card: "#FCF0E9", ink: "#0C5C3C", muted: "#34604A", line: "#C1D7CA", accent: "#EE8A54", soft: "#F9DDCD",
       pops: ["#EE8A54", "#FBC8AC", "#F9DDCD", "#04321E"], font: 2, quote: "Plant it, then water it daily." },
  3: { name: "Burgundy and aqua", ground: "#EEF8F8", card: "#EEF8F8", ink: "#6E202C", muted: "#864E53", line: "#E3CACB", accent: "#6ECCD1", soft: "#D3EFF0",
       pops: ["#6ECCD1", "#A9E4E7", "#D3EFF0", "#451119"], font: 3, quote: "Long days, big plans." },
  4: { name: "Blue and rose", ground: "#FCEEF1", card: "#FCEEF1", ink: "#1C3B7E", muted: "#455D8B", line: "#E8C9D3", accent: "#E2769E", soft: "#F7DCE4",
       pops: ["#E2769E", "#F2BFCF", "#F7DCE4", "#0B204F"], font: 4, quote: "Finish the year in velvet." },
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
