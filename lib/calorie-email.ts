// The "calories left" box at the top of the evening email. No database code, so it can be tested.
// Email apps ignore stylesheets and some ignore divs' sizes, so it is a table with inline styles.
import { PINKS } from "./theme.ts";

export type DayEnergy = { eaten: number; burnt: number; goal: number; left: number; protein: number; steps?: number | null };

const num = (v: number) => Math.round(v).toLocaleString("en-GB");

/** The headline: how many calories are left, or how far over, or that nothing was logged. */
export function calorieHeadline(e: DayEnergy): { big: string; small: string } {
  // With no food logged, "1,500 left" would look like a real result.
  if (e.eaten <= 0) return { big: "No food logged", small: `Your goal today was ${num(e.goal)} kcal` };
  const left = Math.round(e.left);
  if (left === 0) return { big: "0 kcal left", small: "You landed exactly on your goal" };
  return left > 0
    ? { big: `${num(left)} kcal left`, small: "Calories remaining today" }
    : { big: `${num(-left)} kcal over`, small: "Past today’s calorie goal" };
}

export function calorieBox(e: DayEnergy): string {
  const { big, small } = calorieHeadline(e);
  const p = PINKS;
  const font = "font-family:Outfit,Helvetica,Arial,sans-serif";
  const pct = e.goal > 0 ? Math.min(100, Math.max(0, Math.round((e.eaten / e.goal) * 100))) : 0;
  const cell = (w: number, colour: string) => (w > 0 ? `<td width="${w}%" height="10" bgcolor="${colour}" style="height:10px;line-height:10px;font-size:0">&nbsp;</td>` : "");
  const bar = e.eaten > 0
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 10px;border-radius:5px;overflow:hidden"><tr>${cell(pct, p.accent)}${cell(100 - pct, p.pops[1])}</tr></table>`
    : "";
  const facts = [
    e.eaten > 0 ? `${num(e.eaten)} eaten of ${num(e.goal)}` : "",
    e.burnt > 0 ? `goal includes ${num(e.burnt)} burnt moving` : "",
    e.protein > 0 ? `${num(e.protein)} g protein` : "",
    e.steps ? `${num(e.steps)} steps` : "",
  ].filter(Boolean).join(" · ");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0 20px"><tr><td bgcolor="${p.soft}" style="background:${p.soft};border-radius:20px;padding:20px 22px;color:${p.ink};${font}">` +
    `<div style="font-size:36px;line-height:1.15;font-weight:700;color:${p.accent}">${big}</div>` +
    `<div style="font-size:15px;line-height:1.4;margin-top:2px">${small}</div>${bar}` +
    (facts ? `<div style="font-size:14px;line-height:1.5;color:${p.muted}">${facts}</div>` : "") +
    `</td></tr></table>`;
}
