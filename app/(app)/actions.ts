"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { auth, isAllowed, signOut } from "@/auth";
import { guessKind, KINDS, taggedKind } from "@/lib/sorting";
import { addManualCardio, addManualRun, addSubstackIdea, SUBSTACK_STATUSES } from "@/lib/data";
import { moveInList } from "@/lib/order";
import { parseDuration } from "@/lib/runs";
import { setSetting, sql } from "@/lib/db";
import { boardUrl } from "@/lib/pinterest";
import { addDays, pastOrToday, timeOf, todayISO, weekday } from "@/lib/dates";
import { dayFix, editExerciseList, moveExercise, MUSCLES, parseMachineGuess, workoutChoices } from "@/lib/fitness";
import { askClaudeImage, claudeConfigured } from "@/lib/claude";
import { addTask, createEvent, deleteEvent, deleteTask, listTasks, setTaskDone, updateEvent } from "@/lib/google";
import { alreadyOpen, findCopies } from "@/lib/taskcopies";
import { forGrams } from "@/lib/food";
import { AREAS, endOf, readEvent, SLEEP_TYPED_MAX } from "@/lib/planner";

// Every change made on the site goes through here. Each one checks you're signed in first.
async function guard() {
  const session = await auth();
  if (!session?.user || !isAllowed(session.user.email, true)) redirect("/login");
}

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const numOrNull = (f: FormData, k: string) => {
  const v = str(f, k).replace(",", ".");
  return v === "" || isNaN(Number(v)) ? null : Number(v);
};

function done(...paths: string[]) {
  for (const p of ["/", ...paths]) revalidatePath(p);
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}

// ---------------------------------------------------------------- reordering
/** Up and Down buttons on habits, goals and Substack ideas. The list's order is read exactly as the page shows it,
 *  the item swaps with its neighbour, and every position in that list is written again (0, 1, 2…). */
export async function moveItem(f: FormData) {
  await guard();
  const id = Number(f.get("id"));
  const dir = str(f, "dir") === "up" ? "up" : "down";
  const s = await sql();
  const list = str(f, "list");
  if (list === "habits") {
    const rows = await s`select id from habits where not archived order by position, id`;
    const order = moveInList(rows.map((r) => Number(r.id)), id, dir);
    for (const [i, x] of order.entries()) await s`update habits set position = ${i} where id = ${x}`;
    done("/habits");
  } else if (list === "goals") {
    const [g] = await s`select status, area from goals where id = ${id}`;
    if (!g) return;
    const rows = await s`select id from goals where status = ${g.status} and area = ${g.area} order by position, due nulls last, id`;
    const order = moveInList(rows.map((r) => Number(r.id)), id, dir);
    for (const [i, x] of order.entries()) await s`update goals set position = ${i} where id = ${x}`;
    done("/goals");
  } else if (list === "ideas") {
    const [g] = await s`select status from substack_ideas where id = ${id}`;
    if (!g) return;
    const rows = await s`select id from substack_ideas where status = ${g.status} order by position, updated_at desc`;
    const order = moveInList(rows.map((r) => Number(r.id)), id, dir);
    for (const [i, x] of order.entries()) await s`update substack_ideas set position = ${i} where id = ${x}`;
    done("/substack-ideas");
  }
}

// ---------------------------------------------------------------- habits
export async function addHabit(f: FormData) {
  await guard();
  const name = str(f, "name");
  if (!name) return;
  const s = await sql();
  await s`insert into habits (name, target_per_week, position) values (${name}, ${numOrNull(f, "target") ?? 7}, (select coalesce(max(position), 0) + 1 from habits))`;
  done("/habits");
}

export async function toggleHabit(f: FormData) {
  await guard();
  const id = Number(f.get("id"));
  const day = str(f, "day") || todayISO();
  const s = await sql();
  const del = await s`delete from habit_logs where habit_id = ${id} and day = ${day} returning habit_id`;
  if (!del.length) await s`insert into habit_logs (habit_id, day) values (${id}, ${day}) on conflict do nothing`;
  done("/habits", "/centre");
}

/** Renames a habit (and its days-per-week aim). Its ticks and streak stay with it. */
export async function editHabit(f: FormData) {
  await guard();
  const id = Number(f.get("id"));
  const name = str(f, "name").slice(0, 80);
  if (!id || !name) return;
  const target = numOrNull(f, "target");
  const s = await sql();
  if (target != null && target >= 1 && target <= 7) await s`update habits set name = ${name}, target_per_week = ${Math.round(target)} where id = ${id}`;
  else await s`update habits set name = ${name} where id = ${id}`;
  done("/habits");
}

export async function archiveHabit(f: FormData) {
  await guard();
  const s = await sql();
  await s`update habits set archived = true where id = ${Number(f.get("id"))}`;
  done("/habits");
}

export async function setHabitView(f: FormData) {
  await guard();
  await setSetting("habit_view", str(f, "view"));
  done("/habits");
}

// ---------------------------------------------------------------- goals
export async function addGoal(f: FormData) {
  await guard();
  const title = str(f, "title");
  if (!title) return;
  const s = await sql();
  await s`insert into goals (title, area, target, unit, due, why, position)
          values (${title}, ${str(f, "area") || "Life"}, ${numOrNull(f, "target")}, ${str(f, "unit")}, ${str(f, "due") || null}, ${str(f, "why")},
                  (select coalesce(max(position), 0) + 1 from goals))`;
  done("/goals");
}

export async function updateGoalProgress(f: FormData) {
  await guard();
  const s = await sql();
  await s`update goals set current = ${numOrNull(f, "current") ?? 0}, updated_at = now() where id = ${Number(f.get("id"))}`;
  done("/goals");
}

export async function setGoalStatus(f: FormData) {
  await guard();
  const s = await sql();
  await s`update goals set status = ${str(f, "status")}, updated_at = now() where id = ${Number(f.get("id"))}`;
  done("/goals");
}

export async function reviewGoal(f: FormData) {
  await guard();
  const answer = str(f, "answer");
  if (!answer) return;
  const s = await sql();
  await s`insert into goal_reviews (goal_id, kind, prompt, answer) values (${Number(f.get("id"))}, ${str(f, "kind") || "check-in"}, ${str(f, "prompt")}, ${answer})`;
  done("/goals");
}

// ---------------------------------------------------------------- books
export async function addBook(f: FormData): Promise<"added" | "exists" | undefined> {
  await guard();
  const title = str(f, "title").slice(0, 300);
  if (!title) return;
  const author = str(f, "author").slice(0, 200);
  const cover = str(f, "cover");
  const s = await sql();
  const [have] = await s`select id from books where lower(title) = lower(${title}) and lower(author) = lower(${author})`;
  if (have) return "exists";
  await s`insert into books (title, author, cover_url, pages, status)
          values (${title}, ${author}, ${cover.startsWith("https://covers.openlibrary.org/") ? cover : null}, ${numOrNull(f, "pages")}, ${str(f, "status") === "want" ? "want" : "reading"})`;
  done("/books");
  return "added";
}

export async function deleteBook(f: FormData) {
  await guard();
  const s = await sql();
  await s`delete from books where id = ${Number(f.get("id"))}`;
  done("/books");
}

/** A cover photo taken or picked on the phone, already shrunk to a small JPEG. */
export async function setBookCover(f: FormData) {
  await guard();
  const cover = str(f, "cover");
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cover) || cover.length > 400_000) return;
  const s = await sql();
  await s`update books set cover_url = ${cover} where id = ${Number(f.get("id"))}`;
  done("/books");
}

export async function updateBook(f: FormData) {
  await guard();
  const s = await sql();
  const id = Number(f.get("id"));
  const status = str(f, "status");
  const page = numOrNull(f, "page");
  if (page !== null) await s`update books set current_page = ${page} where id = ${id}`;
  if (status) await s`update books set status = ${status}, finished_on = ${status === "finished" ? todayISO() : null} where id = ${id}`;
  const rating = numOrNull(f, "rating");
  if (rating !== null && rating >= 0 && rating <= 5) await s`update books set rating = ${rating || null} where id = ${id}`;
  if (f.has("notes")) await s`update books set notes = ${str(f, "notes")} where id = ${id}`;
  done("/books");
}

// ---------------------------------------------------------------- inbox

export async function inboxDone(f: FormData) {
  await guard();
  const s = await sql();
  await s`update inbox set done = true where id = ${Number(f.get("id"))}`;
  done("/inbox");
}

export async function inboxToTask(f: FormData) {
  await guard();
  const s = await sql();
  const id = Number(f.get("id"));
  const [row] = await s`select body from inbox where id = ${id}`;
  if (row) await addTask(String(row.body).split("\n")[0].slice(0, 200), { notes: String(row.body) });
  await s`update inbox set done = true where id = ${id}`;
  done("/inbox", "/tasks");
}

export async function addInboxNote(f: FormData) {
  await guard();
  const body = str(f, "body");
  if (!body) return;
  if (guessKind(body) === "substack") {
    await addSubstackIdea(body);
    done("/inbox", "/substack-ideas");
    return;
  }
  const s = await sql();
  // The same note twice in a day (a double tap, or sent twice) is only kept once.
  const [dupe] = await s`select id from inbox where not done and lower(trim(body)) = lower(${body}) and created_at > now() - interval '1 day' limit 1`;
  if (!dupe) {
    const kind = guessKind(body);
    // Tangled thoughts is the kitchen sink: to-dos and reminders are sorted straight into Google Tasks.
    let sorted = false;
    if (kind === "task" || kind === "reminder") {
      const title = (taggedKind(body)?.rest ?? body).split("\n")[0].slice(0, 200);
      sorted = await addTask(title, { notes: body }).then(() => true, () => false);
    }
    await s`insert into inbox (source, body, kind, done) values ('dashboard', ${body.slice(0, 4000)}, ${kind}, ${sorted})`;
  }
  done("/inbox", "/tasks");
}

/** Edit a note in Tangled thoughts: its words and its folder. */
export async function updateInboxNote(f: FormData) {
  await guard();
  const id = Number(f.get("id"));
  const body = str(f, "body").slice(0, 4000);
  const kind = str(f, "kind");
  if (!id || !body) return;
  const s = await sql();
  if (kind === "substack") {
    // Moving a note to Substack ideas: it leaves Tangled thoughts and becomes an idea.
    await addSubstackIdea(body);
    await s`update inbox set done = true where id = ${id}`;
    done("/inbox", "/substack-ideas");
    return;
  }
  await s`update inbox set body = ${body}, kind = ${(KINDS as readonly string[]).includes(kind) ? kind : guessKind(body)} where id = ${id}`;
  done("/inbox");
}

// ---------------------------------------------------------------- Substack ideas
export async function addIdea(f: FormData) {
  await guard();
  const title = str(f, "title");
  if (!title) return;
  await addSubstackIdea(`${title}\n${str(f, "notes")}`);
  done("/substack-ideas");
}

export async function updateIdea(f: FormData) {
  await guard();
  const id = Number(f.get("id"));
  const title = str(f, "title").slice(0, 200);
  if (!id || !title) return;
  const status = (SUBSTACK_STATUSES as readonly string[]).includes(str(f, "status")) ? str(f, "status") : "idea";
  const link = /^https?:\/\//.test(str(f, "link")) ? str(f, "link").slice(0, 500) : null;
  const s = await sql();
  await s`update substack_ideas set title = ${title}, notes = ${str(f, "notes").slice(0, 8000)}, status = ${status}, link = ${link}, updated_at = now() where id = ${id}`;
  done("/substack-ideas");
}

export async function deleteIdea(f: FormData) {
  await guard();
  const s = await sql();
  await s`delete from substack_ideas where id = ${Number(f.get("id"))}`;
  done("/substack-ideas");
}

// ---------------------------------------------------------------- Google Tasks & Calendar
export async function quickAddTask(f: FormData) {
  await guard();
  const title = str(f, "title");
  // Never add a second open copy of the same to-do (e.g. Enter pressed twice on a slow connection).
  if (title && !alreadyOpen(await listTasks(), title)) await addTask(title, { due: str(f, "due") || undefined });
  done("/tasks");
}

/** Deletes repeated open to-dos, keeping one of each. Only runs when the owner taps the button. */
export async function removeTaskCopies() {
  await guard();
  for (const g of findCopies(await listTasks())) {
    for (const t of g.copies) await deleteTask(t.list, t.id);
  }
  done("/tasks");
}

export async function toggleTask(f: FormData) {
  await guard();
  await setTaskDone(str(f, "list"), str(f, "id"), str(f, "done") === "1");
  done("/tasks");
}

export async function quickAddEvent(f: FormData) {
  await guard();
  const title = str(f, "title");
  const day = str(f, "day") || todayISO();
  const time = str(f, "time") || "09:00";
  const mins = numOrNull(f, "minutes") ?? 60;
  if (!title) return;
  const start = `${day}T${time}:00`;
  const end = new Date(new Date(`${day}T${time}:00Z`).getTime() + mins * 60000).toISOString().slice(0, 19);
  await createEvent({ title, start, end });
  done("/calendar");
}

// ---------------------------------------------------------------- fitness
export async function startSession(f: FormData) {
  await guard();
  const s = await sql();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "day")) ? str(f, "day") : todayISO();
  const planDays = (await s`select * from plan_days order by weekday`) as unknown as { weekday: number; title: string; focus: string; exercises: string[] }[];
  const choices = workoutChoices(planDays, weekday(day));
  // A chosen session ("Quick upper body", another day's plan…) or, with nothing chosen, today's plan.
  const asked = str(f, "choice");
  const pick = choices.find((c) => c.title === asked) ?? choices.find((c) => c.kind === "today");
  const title = pick?.title || "Workout";
  const focus = pick?.focus ?? "";
  const list = editExerciseList(pick?.exercises ?? [], {});
  // Tapping Start twice carries on today's open session. Changing your mind before logging anything
  // swaps that session over rather than leaving an empty one behind.
  const [same] = await s`select id from sessions where day = ${day} and title = ${title} and not finished order by id desc limit 1`;
  if (same) redirect(`/fitness/session/${same.id}`);
  const [empty] = await s`select id from sessions where day = ${day} and not finished
                          and not exists (select 1 from sets where sets.session_id = sessions.id) order by id desc limit 1`;
  const [row] = empty
    ? await s`update sessions set title = ${title}, focus = ${focus}, exercises = ${s.json(list)} where id = ${empty.id} returning id`
    : await s`insert into sessions (day, title, focus, exercises) values (${day}, ${title}, ${focus}, ${s.json(list)}) returning id`;
  done("/fitness");
  redirect(`/fitness/session/${row.id}${list.length ? "" : "?pick=1"}`);
}

/** Skip an exercise in a session, or add one. The page sends the list it shows, so plan-made sessions work too. */
export async function editSessionExercises(f: FormData) {
  await guard();
  const s = await sql();
  const id = Number(f.get("session"));
  if (!Number.isInteger(id)) return;
  let shown: unknown = [];
  try { shown = JSON.parse(str(f, "list") || "[]"); } catch { shown = []; }
  const remove = str(f, "remove") || undefined;
  const add = str(f, "add") || undefined;
  const move = str(f, "move");
  let list = editExerciseList(shown, { remove, add });
  if (move && (str(f, "dir") === "up" || str(f, "dir") === "down")) list = moveExercise(list, move, str(f, "dir") as "up" | "down");
  await s`update sessions set exercises = ${s.json(list)} where id = ${id}`;
  done("/fitness", `/fitness/session/${id}`);
  if (add) redirect(`/fitness/session/${id}#ex-${list.indexOf(add.trim())}`);
}

/** "I did today's workout": finishes today's session, making one if needed, so the day counts as trained. */
export async function markDayDone(f: FormData) {
  await guard();
  const s = await sql();
  const day = todayISO();
  const [plan] = await s`select * from plan_days where weekday = ${weekday(day)}`;
  const title = plan?.title || "Workout";
  const [open] = await s`select id from sessions where day = ${day} order by finished, id desc limit 1`;
  if (open) await s`update sessions set finished = true where id = ${open.id}`;
  else await s`insert into sessions (day, title, focus, finished) values (${day}, ${title}, ${plan?.focus ?? ""}, true)`;
  done("/fitness");
  if (str(f, "back")) redirect(str(f, "back").startsWith("/") ? str(f, "back") : "/fitness");
}

export async function logSet(f: FormData) {
  await guard();
  const s = await sql();
  const sessionId = Number(f.get("session"));
  const exercise = str(f, "exercise");
  const kg = numOrNull(f, "kg") ?? 0;
  const reps = numOrNull(f, "reps") ?? 0;
  if (!exercise || reps <= 0) return;
  const [{ n }] = await s`select coalesce(max(set_no), 0)::int as n from sets where session_id = ${sessionId} and exercise = ${exercise}`;
  await s`insert into sets (session_id, exercise, set_no, kg, reps) values (${sessionId}, ${exercise}, ${n + 1}, ${kg}, ${reps})`;
  revalidatePath(`/fitness/session/${sessionId}`);
  done("/fitness");
  // No redirect: the page refreshes where you are, so you stay on the same exercise.
}

/** Photo of a gym machine: Claude names the exercise, it goes into today's session (replacing the one on screen
 *  if nothing was logged for it yet), and progress is tracked under that name from then on. */
export async function swapByPhoto(f: FormData): Promise<{ ok: boolean; message: string; at?: number }> {
  await guard();
  const id = Number(f.get("session"));
  const photo = str(f, "photo");
  if (!Number.isInteger(id) || !photo.startsWith("data:image/jpeg;base64,") || photo.length > 2_000_000) return { ok: false, message: "That photo couldn't be read. Try again." };
  if (!claudeConfigured()) return { ok: false, message: "Photo matching needs Claude switched on for your site first (one setting in Vercel). Pick the exercise from the list for now." };
  const s = await sql();
  const known = (await s`select name, muscle from exercises order by name`) as unknown as { name: string; muscle: string }[];
  const answer = await askClaudeImage(
    "You identify gym machines and exercises from a photo. Reply with JSON only: {\"name\": \"...\", \"muscle\": \"...\"}. " +
      "If the machine matches one of the user's exercises, use that exact name. Otherwise give a short common name (e.g. \"Pec deck fly\"). " +
      `muscle is one of: ${[...MUSCLES, "Cardio"].join(", ")}. If you can't tell, reply {"name": "unknown"}.`,
    `My exercises: ${known.map((k) => k.name).join(", ")}. Which exercise is this machine for?`,
    photo,
  );
  const guess = parseMachineGuess(answer, known);
  if (!guess) return { ok: false, message: "I couldn't tell which machine that is. Try a photo showing the whole machine, or pick from the list." };
  if (guess.isNew) await s`insert into exercises (name, muscle) values (${guess.name}, ${guess.muscle}) on conflict (name) do nothing`;
  let shown: unknown = [];
  try { shown = JSON.parse(str(f, "list") || "[]"); } catch { shown = []; }
  const current = str(f, "current");
  const [{ n }] = await s`select count(*)::int as n from sets where session_id = ${id} and exercise = ${current}`;
  const list = editExerciseList(shown, { remove: current && n === 0 ? current : undefined, add: guess.name });
  await s`update sessions set exercises = ${s.json(list)} where id = ${id}`;
  done("/fitness", `/fitness/session/${id}`);
  return { ok: true, message: `${guess.name}${guess.isNew ? " (new)" : ""} added. Opening it now.`, at: list.indexOf(guess.name) };
}

export async function deleteSet(f: FormData) {
  await guard();
  const s = await sql();
  await s`delete from sets where id = ${Number(f.get("id"))}`;
  revalidatePath(`/fitness/session/${Number(f.get("session"))}`);
  done("/fitness");
}

export async function finishSession(f: FormData) {
  await guard();
  const s = await sql();
  await s`update sessions set finished = true, notes = coalesce(nullif(${str(f, "notes")}, ''), notes) where id = ${Number(f.get("session"))}`;
  done("/fitness");
  redirect("/fitness");
}

export async function addExercise(f: FormData) {
  await guard();
  const name = str(f, "name");
  if (!name) return;
  const s = await sql();
  await s`insert into exercises (name, muscle, secondary) values (${name}, ${str(f, "muscle") || "Core"}, ${str(f, "secondary")})
          on conflict (name) do update set muscle = excluded.muscle, secondary = excluded.secondary`;
  done("/fitness/plan");
}

export async function savePlanDay(f: FormData) {
  await guard();
  const s = await sql();
  const wd = Number(f.get("weekday"));
  const title = str(f, "title");
  if (!title) {
    const [old] = await s`delete from plan_days where weekday = ${wd} returning calendar_event_id`;
    if (old?.calendar_event_id) await deleteEvent(old.calendar_event_id).catch(() => {});
    done("/fitness", "/fitness/plan", "/calendar");
    return;
  }
  const exercises = f.getAll("exercises").map(String).filter(Boolean);
  await s`insert into plan_days (weekday, title, focus, time, minutes, exercises)
          values (${wd}, ${title}, ${str(f, "focus")}, ${str(f, "time") || "18:00"}, ${numOrNull(f, "minutes") ?? 60}, ${s.json(exercises)})
          on conflict (weekday) do update set title = excluded.title, focus = excluded.focus, time = excluded.time,
            minutes = excluded.minutes, exercises = excluded.exercises`;
  // Saving a day also puts it in Google Calendar. If Google can't be reached, the plan is still saved.
  const [row] = await s`select * from plan_days where weekday = ${wd}`;
  await syncPlanDay(s, row).catch(() => {});
  done("/fitness", "/fitness/plan", "/calendar");
}

const BYDAY = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

/** Puts one training day in Google Calendar as a weekly repeating event, or updates it. */
async function syncPlanDay(s: Awaited<ReturnType<typeof sql>>, p: any) {
  const today = todayISO();
  const offset = (p.weekday - weekday(today) + 7) % 7;
  const day = addDays(today, offset);
  const start = `${day}T${p.time}:00`;
  const end = new Date(new Date(`${day}T${p.time}:00Z`).getTime() + p.minutes * 60000).toISOString().slice(0, 19);
  const ev = {
    title: `Gym: ${p.title}${p.focus ? ` · ${p.focus}` : ""}`,
    start,
    end,
    recurrence: [`RRULE:FREQ=WEEKLY;BYDAY=${BYDAY[p.weekday]}`],
    description: `Plan: ${(p.exercises as string[]).join(", ")}\nLog it on your dashboard.`,
  };
  if (p.calendar_event_id) {
    try {
      await updateEvent(p.calendar_event_id, ev);
      return;
    } catch {
      // the event was deleted in Google Calendar: make a new one
    }
  }
  const id = await createEvent(ev);
  await s`update plan_days set calendar_event_id = ${id} where weekday = ${p.weekday}`;
}

/** Puts the whole weekly gym plan in Google Calendar again (each save already does its own day). */
export async function syncPlanToCalendar() {
  await guard();
  const s = await sql();
  const rows = await s`select * from plan_days order by weekday`;
  let failed = 0;
  for (const p of rows) await syncPlanDay(s, p).catch(() => failed++);
  if (!failed) await setSetting("plan_needs_sync", false);
  done("/", "/fitness", "/fitness/plan", "/calendar");
}

export async function setMuscleTarget(f: FormData) {
  await guard();
  const s = await sql();
  await s`insert into muscle_targets (muscle, sets_per_week) values (${str(f, "muscle")}, ${numOrNull(f, "sets") ?? 10})
          on conflict (muscle) do update set sets_per_week = excluded.sets_per_week`;
  done("/fitness/plan");
}

export async function logWeight(f: FormData) {
  await guard();
  const kg = numOrNull(f, "kg");
  if (!kg || kg < 20 || kg > 400) return;
  const today = todayISO();
  const day = pastOrToday(str(f, "day"), today);
  if (!day) return;
  const s = await sql();
  // Today's weight: sent_to_health = false, so your iPhone Shortcut picks it up and saves it in Apple Health.
  // A past day's stays on the site: if the Shortcut saved it under the day it runs, Health would send the
  // old weight back as today's.
  const keepHere = day < today;
  await s`insert into bodyweight (day, kg, source, sent_to_health) values (${day}, ${kg}, 'site', ${keepHere})
          on conflict (day) do update set kg = excluded.kg, source = 'site', sent_to_health = excluded.sent_to_health, updated_at = now()`;
  done("/fitness", "/fitness/week");
}

/** Height, year of birth and formula, for working out what your body burns at rest. */
export async function saveBodyFacts(f: FormData) {
  await guard();
  const heightCm = numOrNull(f, "height");
  const birthYear = numOrNull(f, "born");
  const age = Number(todayISO().slice(0, 4)) - (birthYear ?? 0);
  if (!heightCm || heightCm < 120 || heightCm > 230 || !birthYear || !Number.isInteger(birthYear) || age < 14 || age > 110) return;
  await setSetting("body_facts", { heightCm, birthYear, formula: str(f, "formula") === "male" ? "male" : "female" });
  done("/fitness", "/fitness/week");
}

/** A finished day's burnt and eaten calories, typed by hand. A blank box goes back to the synced figure. */
export async function saveDayCalories(f: FormData) {
  await guard();
  const day = str(f, "day");
  const today = todayISO();
  if (!day || day >= today || !pastOrToday(day, today)) return;
  const fix = dayFix(numOrNull(f, "moved"), numOrNull(f, "total"), numOrNull(f, "eaten"));
  if (!fix) return;
  const s = await sql();
  if (fix === "clear") await s`delete from burn_fixes where day = ${day}`;
  else await s`insert into burn_fixes (day, moved, total, eaten) values (${day}, ${fix.moved}, ${fix.total}, ${fix.eaten})
               on conflict (day) do update set moved = excluded.moved, total = excluded.total, eaten = excluded.eaten`;
  done("/fitness", "/fitness/week");
}

/** Removes a weigh-in (e.g. a wrong one that came from Apple Health). Delete it in Health too, or it comes back. */
export async function deleteWeight(f: FormData) {
  await guard();
  const day = str(f, "day");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
  const s = await sql();
  await s`delete from bodyweight where day = ${day}`;
  done("/fitness", "/fitness/week");
}

// ---------------------------------------------------------------- settings
export async function saveList(f: FormData) {
  await guard();
  const key = str(f, "key");
  if (!["substack", "spotify", "quotes", "brief_directions", "links"].includes(key)) return;
  const lines = str(f, "value").split("\n").map((l) => l.trim()).filter(Boolean);
  await setSetting(key, key === "brief_directions" ? str(f, "value") : lines);
  done("/settings", "/reading");
}

/** Your Pinterest board links, tidied (short pin.it links are opened to find the board). */
export async function savePinterestBoards(f: FormData) {
  await guard();
  const lines = str(f, "value").split(/\s+/).map((l) => l.trim()).filter(Boolean).slice(0, 30);
  const urls = (await Promise.all(lines.map((l) => boardUrl(l)))).filter((u): u is string => Boolean(u));
  await setSetting("pinterest_boards", [...new Set(urls)]);
  done("/settings", "/boards");
}

export async function markQuarterSeen(f: FormData) {
  await guard();
  await setSetting("quarter_seen", str(f, "quarter"));
  done("/boards");
}

export async function sendBriefNow() {
  await guard();
  const { sendDailyBrief } = await import("@/lib/brief");
  await sendDailyBrief(true);
  done("/settings");
}

// ------------------------------------------------------------------ food diary
export async function addFood(f: FormData) {
  await guard();
  const name = str(f, "name").slice(0, 200);
  const kcal100 = numOrNull(f, "kcal100");
  const grams = numOrNull(f, "grams");
  if (!name || kcal100 == null || kcal100 < 0 || kcal100 > 950 || !grams || grams <= 0 || grams > 5000) return;
  const protein100 = numOrNull(f, "protein100");
  const { kcal, protein } = f.has("portion") && grams === 100
    ? { kcal: Math.round(kcal100), protein: protein100 }
    : forGrams({ kcal100, protein100 }, grams);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "day")) ? str(f, "day") : todayISO();
  const s = await sql();
  await s`insert into food_log (day, name, brand, grams, kcal, protein, kcal100, protein100, portion)
          values (${day}, ${name}, ${str(f, "brand").slice(0, 120)}, ${grams}, ${kcal}, ${protein}, ${Math.round(kcal100)}, ${protein100}, ${f.has("portion")})`;
  done("/food");
}

/** "Add it yourself": a name and calories for the portion, protein optional.
 *  The quick calories boxes (Today and the + menu) send only a number: it is saved as "Quick add". */
export async function addFoodManual(f: FormData) {
  await guard();
  const name = str(f, "name").slice(0, 200) || "Quick add";
  const kcal = numOrNull(f, "kcal");
  if (!name || kcal == null || kcal < 0 || kcal > 5000) return;
  const protein = numOrNull(f, "protein");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "day")) ? str(f, "day") : todayISO();
  const s = await sql();
  await s`insert into food_log (day, name, brand, grams, kcal, protein, kcal100, protein100, portion)
          values (${day}, ${name}, '', 100, ${Math.round(kcal)}, ${protein}, ${Math.round(kcal)}, ${protein}, true)`;
  done("/food");
}

export async function deleteFood(f: FormData) {
  await guard();
  const s = await sql();
  await s`delete from food_log where id = ${Number(f.get("id"))}`;
  done("/food");
}

// ------------------------------------------------------------------ runs
export async function logRun(f: FormData) {
  await guard();
  const km = numOrNull(f, "km");
  const seconds = parseDuration(str(f, "time"));
  if (!km || km <= 0 || km > 100 || !seconds) return;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "day")) ? str(f, "day") : todayISO();
  const hr = numOrNull(f, "hr");
  await addManualRun(day, km, seconds, hr && hr > 30 && hr < 250 ? Math.round(hr) : null);
  done("/fitness");
}

/** Cardio from a gym session (Run, Stairmaster, Spin): time, optional distance and heart rate. */
export async function logCardio(f: FormData) {
  await guard();
  const kind = str(f, "exercise").slice(0, 60);
  const seconds = parseDuration(str(f, "time"));
  if (!kind || !seconds) return;
  const km = numOrNull(f, "km");
  const hr = numOrNull(f, "hr");
  const day = /^\d{4}-\d{2}-\d{2}$/.test(str(f, "day")) ? str(f, "day") : todayISO();
  await addManualCardio(day, kind, km && km > 0 && km <= 300 ? km : null, seconds, hr && hr > 30 && hr < 250 ? Math.round(hr) : null);
  const id = str(f, "session");
  done("/fitness", ...(id ? [`/fitness/session/${id}`] : []));
}

// ------------------------------------------------------------------ Your centre
/** Sleep or water for a day. Only what changed is sent, so the two never overwrite each other. */
export async function savePlannerDay(day: string, change: { sleep?: number; water?: number }): Promise<boolean> {
  await guard();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > todayISO()) return false;
  const s = await sql();
  if (typeof change?.sleep === "number" && change.sleep >= 0 && change.sleep <= SLEEP_TYPED_MAX) {
    const h = Math.round(change.sleep * 60) / 60;
    await s`insert into planner_days (day, sleep) values (${day}, ${h}) on conflict (day) do update set sleep = excluded.sleep, updated_at = now()`;
  } else if (typeof change?.water === "number" && Number.isInteger(change.water) && change.water >= 0 && change.water <= 20) {
    await s`insert into planner_days (day, water) values (${day}, ${change.water}) on conflict (day) do update set water = excluded.water, updated_at = now()`;
  } else return false;
  done("/centre");
  return true;
}

export async function saveLifeScores(f: FormData) {
  await guard();
  const s = await sql();
  for (const a of AREAS) {
    const v = numOrNull(f, a);
    if (v === null || !Number.isInteger(v) || v < 1 || v > 10) continue;
    await s`insert into life_scores (day, area, score) values (${todayISO()}, ${a}, ${v}) on conflict (day, area) do update set score = excluded.score`;
  }
  done("/centre");
}

/** "dentist Tue 4pm" straight into Google Calendar. */
export async function addTypedEvent(text: string): Promise<{ ok: boolean; message: string }> {
  await guard();
  const e = readEvent(String(text).slice(0, 200), todayISO(), timeOf(new Date().toISOString()));
  if (!e) return { ok: false, message: "Add a name with a day or time, like: dentist Tue 4pm" };
  const recurrence = e.repeat.length ? [`RRULE:FREQ=WEEKLY;BYDAY=${e.repeat.map((d) => BYDAY[d]).join(",")}`] : undefined;
  try {
    await createEvent(e.time
      ? { title: e.title, start: `${e.day}T${e.time}:00`, end: endOf(e.day, e.time, e.minutes), recurrence }
      : { title: e.title, start: e.day, end: addDays(e.day, 1), allDay: true, recurrence });
  } catch {
    return { ok: false, message: "Google Calendar didn't take it. Try again, or sign out and back in." };
  }
  done("/centre", "/calendar");
  return { ok: true, message: `${e.title} is in your calendar.` };
}

export async function setVisionBoard(f: FormData) {
  await guard();
  await setSetting("vision_board", str(f, "board").slice(0, 300));
  done("/centre");
}
