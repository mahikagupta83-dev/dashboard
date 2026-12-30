import { calorieBox } from "@/lib/calorie-email";
import { askClaude } from "@/lib/claude";
import { getSetting, sql } from "@/lib/db";
import { addDays, londonMidnight, niceDate, timeOf, todayISO, weekday } from "@/lib/dates";
import { bodyweight, dayEnergy, goals, habitsWithLogs, inbox, plan, sessions, watchWorkouts } from "@/lib/data";
import { checkEmailIn } from "@/lib/emailin";
import { financeSummary, gbp } from "@/lib/finance";
import { listBirthdays, listEvents, listTasks, searchMail } from "@/lib/google";
import { sendEmail } from "@/lib/mailer";
import { nudges } from "@/lib/nudges";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const quiet = async <T,>(fn: () => Promise<T>, fb: T) => fn().catch(() => fb);

/** Gathers the facts for the evening email: how today went, and what's coming tomorrow. */
export async function gatherDay() {
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  const from = londonMidnight(tomorrow);
  const to = londonMidnight(addDays(tomorrow, 1));
  const [events, tasks, mail, bdays, planDays, weights, habits, goalList, notes, finance, energy, done, watch] = await Promise.all([
    quiet(() => listEvents(from, to), []),
    quiet(() => listTasks(), []),
    quiet(() => searchMail("is:unread in:inbox category:primary newer_than:3d", 5), []),
    quiet(() => listBirthdays(from, londonMidnight(addDays(today, 8))), []),
    quiet(() => plan(), []),
    quiet(() => bodyweight(14), []),
    quiet(() => habitsWithLogs(today, today), []),
    quiet(() => goals(), []),
    quiet(() => inbox(), []),
    financeSummary(),
    quiet(() => dayEnergy(today), null),
    quiet(() => sessions(3), []),
    quiet(() => watchWorkouts(2), []),
  ]);
  const gymToday = planDays.find((p) => p.weekday === weekday(today));
  const gym = planDays.find((p) => p.weekday === weekday(tomorrow));
  const trained = [
    ...done.filter((x) => x.day === today).map((x) => x.title),
    ...watch.filter((w) => w.day === today).map((w) => `${w.type}${w.minutes ? ` (${w.minutes} min)` : ""}`),
  ];
  return {
    today,
    tomorrow,
    energy,
    calories: energy
      ? energy.eaten <= 0 ? "No food was logged today, so calories left is unknown." : `Eaten ${energy.eaten} kcal, burnt ${energy.burnt} kcal moving, goal ${energy.goal} kcal: ${energy.left >= 0 ? `${energy.left} kcal under` : `${-energy.left} kcal over`}. Protein ${energy.protein} g.${energy.steps ? ` Steps ${energy.steps}.` : ""}`
      : null,
    trainedToday: trained.length ? trained : [gymToday ? `Planned ${gymToday.title}, nothing logged` : "Rest day"],
    events: events.map((e) => `${e.allDay ? "All day" : timeOf(e.start)} ${e.title}`),
    tasks: tasks.filter((t) => !t.done && (!t.due || t.due.slice(0, 10) <= tomorrow)).map((t) => t.title).slice(0, 8),
    emails: mail.map((m) => `${m.from}: ${m.subject}`),
    birthdays: bdays.map((b) => `${b.title} (${niceDate(b.start.slice(0, 10), { weekday: "short", day: "numeric", month: "short" })})`),
    gym: gym ? `${gym.title}${gym.focus ? `, ${gym.focus}` : ""} at ${gym.time}: ${gym.exercises.join(", ")}` : "Rest day",
    weight: weights.length ? `${weights[weights.length - 1].kg} kg (2 weeks ago ${weights[0].kg} kg)` : null,
    habitsToday: habits.map((h) => `${h.name}: ${h.days.length ? "done" : "not yet"}`),
    goals: goalList.map((g) => `${g.title}${g.target ? ` ${g.current}/${g.target} ${g.unit}` : ""}`),
    captured: notes.slice(0, 5).map((n) => n.body.split("\n")[0].slice(0, 100)),
    nudges: nudges({
      today,
      goals: goalList.map((g) => ({ id: g.id, title: g.title, updated: new Date(g.updated_at).toISOString(), lastReview: g.last_review ? new Date(g.last_review).toISOString() : null })),
      lastWeighIn: weights[weights.length - 1]?.day ?? null,
    }).map((n) => `${n.title}: ${n.body}`),
    money: finance ? `${gbp(finance.left_to_spend)} left to spend in ${finance.month}` : null,
  };
}

function section(title: string, items: string[]) {
  if (!items.length) return "";
  return `<h3 style="font:600 13px sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#6A6258;margin:22px 0 6px">${esc(title)}</h3><ul style="margin:0;padding-left:18px">${items.map((i) => `<li style="margin:4px 0">${esc(i)}</li>`).join("")}</ul>`;
}

export async function buildBrief() {
  const d = await gatherDay();
  const site = process.env.AUTH_URL || "";
  const directions = await getSetting<string>("brief_directions", "");
  const written = await askClaude(
    "You are Mahika's warm, concise chief of staff. Write her evening email as simple HTML (p, h3, ul, li, b only; no styles). " +
      "First a short wrap-up of today (training, habits, and how the food went), then what matters for tomorrow. " +
      "A box above your text already shows her calories left, eaten, goal and protein, so don't repeat those numbers unless her directions ask for them. British English. No emoji. Under 250 words. " +
      (directions ? `Her standing directions: ${directions}` : ""),
    JSON.stringify(d),
    1500,
  ).catch(() => null);
  const body = written
    ? written.replace(/<script[\s\S]*?<\/script>/gi, "")
    : [
        section("Today’s training", d.trainedToday),
        section("Habits today", d.habitsToday),
        section("Tomorrow", d.events.length ? d.events : ["Nothing in your calendar."]),
        section("Tomorrow’s gym", [d.gym]),
        section("To-dos for tomorrow", d.tasks),
        section("Emails waiting", d.emails),
        section("Birthdays this week", d.birthdays),
        section("Nudges", d.nudges),
        section("Money", d.money ? [d.money] : []),
        section("Bodyweight", d.weight ? [d.weight] : []),
        section("Captured", d.captured),
      ].join("");
  const html = `<div style="font:16px/1.5 Georgia,serif;color:#1E2A24;max-width:560px;margin:auto;padding:8px">
<h1 style="font-weight:400;font-size:28px;margin:0 0 4px">${esc(niceDate(d.today))}</h1>${d.energy ? calorieBox(d.energy) : ""}${body}
${site ? `<p style="margin-top:28px"><a href="${esc(site)}" style="color:#3F5A47">Open your dashboard</a></p>` : ""}</div>`;
  return { subject: `Your evening · ${niceDate(d.today, { weekday: "long", day: "numeric", month: "short" })}`, html };
}

/** Sends the evening email once a day. */
export async function sendDailyBrief(force = false) {
  const s = await sql();
  const today = todayISO();
  if (!force) {
    // Not until the owner has written what she wants in it (Settings → Your evening email).
    if (!(await getSetting<string>("brief_directions", "")).trim()) return "waiting for directions";
    const [row] = await s`select 1 from sent_emails where day = ${today}`;
    if (row) return "already sent today";
  }
  await quiet(() => checkEmailIn(true), 0);
  const { subject, html } = await buildBrief();
  await sendEmail(subject, html);
  await s`insert into sent_emails (day) values (${today}) on conflict do nothing`;
  return "sent";
}
