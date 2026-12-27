// One look for the whole site (27 Dec, at the owner's request): pink, lilac and dark pink all year, the same as
// Your centre. It replaced the inks that changed each quarter and the Pinterest "Theme · Qn" colours.
export type Palette = {
  name: string;
  /** ground = the page behind everything; card = boxes; soft = a light pink behind small things. */
  ground: string; card: string; ink: string; muted: string; line: string; accent: string; soft: string;
  /** pops: [rose, pale rose, lilac, deepest plum] */
  pops: [string, string, string, string];
};

export const PINKS: Palette = {
  name: "Pink, lilac and dark pink", ground: "#FDEBF2", card: "#FFF8FB", ink: "#5A1740", muted: "#7A3B5E", line: "#EFC9DA", accent: "#A3255F", soft: "#F9DCE8",
  pops: ["#E3709F", "#F7C3D6", "#E6DBF8", "#43102F"],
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

const HEX = /^#[0-9a-fA-F]{3,8}$/;

export function paletteCss(p: Palette): string {
  // Only plain colour codes may go into the page's styles (Pinterest colours included).
  for (const k of ["ground", "card", "ink", "muted", "line", "accent", "soft"] as const) if (!HEX.test(String(p[k]))) return paletteCss(PINKS);
  if (!p.pops?.every((c) => HEX.test(c))) return paletteCss(PINKS);
  const [p1, p2, p3, p4] = p.pops;
  const onAccent = /^#[0-9a-fA-F]{6}$/.test(p.accent) ? textOn(p.accent, p4, p.ground) : p4;
  return `:root{--ground:${p.ground};--card:${p.card};--ink:${p.ink};--muted:${p.muted};--line:${p.line};--accent:${p.accent};--soft:${p.soft};` +
    `--pop1:${p1};--pop2:${p2};--pop3:${p3};--pop4:${p4};--on-accent:${onAccent}}`;
}
