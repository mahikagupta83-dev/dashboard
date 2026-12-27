import { sql } from "@/lib/db";
import { isSealed, open, seal } from "@/lib/secretbox";

// Everything that talks to Google: Calendar, Tasks and Gmail.
// The keys are saved when you sign in, and refreshed here when they expire.

type Tokens = { access_token: string; refresh_token: string | null; expires_at: number; scope: string };

export async function saveGoogleTokens(t: Tokens) {
  const s = await sql();
  // Google only sends a refresh token on first consent: keep the old one if none came.
  await s`insert into google_auth (id, access_token, refresh_token, expires_at, scope, updated_at)
          values (1, ${seal(t.access_token)}, ${t.refresh_token ? seal(t.refresh_token) : null}, ${t.expires_at}, ${t.scope}, now())
          on conflict (id) do update set access_token = excluded.access_token,
            refresh_token = coalesce(excluded.refresh_token, google_auth.refresh_token),
            expires_at = excluded.expires_at, scope = excluded.scope, updated_at = now()`;
}

export class GoogleNotConnected extends Error {}

async function accessToken(): Promise<string> {
  const s = await sql();
  const rows = await s`select * from google_auth where id = 1`;
  if (!rows.length) throw new GoogleNotConnected("Sign out and in again to connect Google.");
  const stored = rows[0] as any;
  // Keys saved before they were locked are thrown away: signing in again saves locked ones.
  if (!isSealed(stored.access_token) || (stored.refresh_token && !isSealed(stored.refresh_token))) {
    await s`delete from google_auth where id = 1`;
    throw new GoogleNotConnected("Sign out and in again to reconnect Google.");
  }
  const row = { ...stored, access_token: open(stored.access_token), refresh_token: stored.refresh_token ? open(stored.refresh_token) : null };
  if (!row.access_token) throw new GoogleNotConnected("Sign out and in again to reconnect Google.");
  if (Number(row.expires_at) > Date.now() / 1000 + 60) return row.access_token;
  if (!row.refresh_token) throw new GoogleNotConnected("Sign out and in again to reconnect Google.");
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.AUTH_GOOGLE_ID ?? "",
      client_secret: process.env.AUTH_GOOGLE_SECRET ?? "",
      grant_type: "refresh_token",
      refresh_token: row.refresh_token,
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new GoogleNotConnected("Google asked to sign in again. Sign out and in again.");
  const j = await res.json();
  await saveGoogleTokens({
    access_token: j.access_token,
    refresh_token: null,
    expires_at: Math.floor(Date.now() / 1000) + Number(j.expires_in ?? 3000),
    scope: j.scope ?? row.scope,
  });
  return j.access_token;
}

async function g<T = any>(url: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Google said no (${res.status}).`);
  return res.status === 204 ? (undefined as T) : res.json();
}

/** Runs a Google call and turns failures into a short message, so a page never breaks. */
export async function tryGoogle<T>(fn: () => Promise<T>): Promise<{ data: T | null; error: string | null }> {
  try {
    return { data: await fn(), error: null };
  } catch (e) {
    return { data: null, error: e instanceof Error ? e.message : "Couldn't reach Google." };
  }
}

// ------------------------------------------------------------------ Calendar
export type CalEvent = {
  id: string;
  title: string;
  start: string; // ISO date-time or date
  end: string;
  allDay: boolean;
  location?: string;
  link?: string;
  calendar?: string;
  colorId?: string;
  /** Which shade this calendar gets on the site (0 to 5, in the order of your calendar list). */
  tone?: number;
};

const CAL = "https://www.googleapis.com/calendar/v3";
/** Number of calendar shades in app/globals.css (.tone-0 to .tone-5). */
export const TONES = 6;
/** The class that colours an event by its calendar, e.g. " tone-2" (empty for birthdays). */
export const tone = (e: Pick<CalEvent, "tone">) => (e.tone == null ? "" : ` tone-${e.tone}`);

function toEvent(e: any, calendar?: string): CalEvent {
  return {
    id: e.id,
    title: e.summary ?? "(no title)",
    start: e.start?.dateTime ?? e.start?.date,
    end: e.end?.dateTime ?? e.end?.date,
    allDay: !e.start?.dateTime,
    location: e.location,
    link: e.htmlLink,
    calendar,
    colorId: e.colorId,
  };
}

export async function listCalendars(): Promise<{ id: string; name: string; color: string }[]> {
  const j = await g(`${CAL}/users/me/calendarList?minAccessRole=reader`);
  return (j.items ?? [])
    .filter((c: any) => c.selected !== false)
    .map((c: any) => ({ id: c.id, name: c.summaryOverride ?? c.summary, color: c.backgroundColor }));
}

export async function listEvents(from: Date, to: Date): Promise<CalEvent[]> {
  const cals = await listCalendars();
  const all = await Promise.all(
    cals.slice(0, 12).map(async (c, i) => {
      const q = new URLSearchParams({
        timeMin: from.toISOString(),
        timeMax: to.toISOString(),
        singleEvents: "true",
        orderBy: "startTime",
        maxResults: "250",
      });
      try {
        const j = await g(`${CAL}/calendars/${encodeURIComponent(c.id)}/events?${q}`);
        return (j.items ?? []).filter((e: any) => e.status !== "cancelled").map((e: any) => ({ ...toEvent(e, c.name), tone: i % TONES }));
      } catch {
        return [];
      }
    }),
  );
  return all.flat().sort((a, b) => a.start.localeCompare(b.start));
}

export async function listBirthdays(from: Date, to: Date): Promise<CalEvent[]> {
  const q = new URLSearchParams({
    timeMin: from.toISOString(),
    timeMax: to.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    eventTypes: "birthday",
  });
  const j = await g(`${CAL}/calendars/primary/events?${q}`);
  return (j.items ?? []).map((e: any) => toEvent(e, "Birthdays"));
}

export async function createEvent(e: {
  title: string;
  start: string;
  end: string;
  timeZone?: string;
  recurrence?: string[];
  description?: string;
  /** All-day events: start and end are plain dates, and end is the day after. */
  allDay?: boolean;
}): Promise<string> {
  const tz = e.timeZone ?? "Europe/London";
  const j = await g(`${CAL}/calendars/primary/events`, {
    method: "POST",
    body: JSON.stringify({
      summary: e.title,
      description: e.description,
      start: e.allDay ? { date: e.start } : { dateTime: e.start, timeZone: tz },
      end: e.allDay ? { date: e.end } : { dateTime: e.end, timeZone: tz },
      recurrence: e.recurrence,
    }),
  });
  return j.id;
}

export async function updateEvent(id: string, e: { title: string; start: string; end: string; recurrence?: string[] }) {
  await g(`${CAL}/calendars/primary/events/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({
      summary: e.title,
      start: { dateTime: e.start, timeZone: "Europe/London" },
      end: { dateTime: e.end, timeZone: "Europe/London" },
      recurrence: e.recurrence,
    }),
  });
}

export async function deleteEvent(id: string) {
  await g(`${CAL}/calendars/primary/events/${encodeURIComponent(id)}`, { method: "DELETE" });
}

// ------------------------------------------------------------------ Tasks
const TASKS = "https://tasks.googleapis.com/tasks/v1";
export type Task = { id: string; list: string; listName: string; title: string; notes?: string; due?: string; done: boolean };

export async function listTaskLists(): Promise<{ id: string; name: string }[]> {
  const j = await g(`${TASKS}/users/@me/lists?maxResults=50`);
  return (j.items ?? []).map((l: any) => ({ id: l.id, name: l.title }));
}

export async function listTasks(opts: { showCompleted?: boolean } = {}): Promise<Task[]> {
  const lists = await listTaskLists();
  const all = await Promise.all(
    lists.map(async (l) => {
      const q = new URLSearchParams({
        maxResults: "100",
        showCompleted: String(Boolean(opts.showCompleted)),
        showHidden: String(Boolean(opts.showCompleted)),
      });
      const j = await g(`${TASKS}/lists/${l.id}/tasks?${q}`);
      return (j.items ?? [])
        .filter((t: any) => t.title)
        .map((t: any) => ({
          id: t.id,
          list: l.id,
          listName: l.name,
          title: t.title,
          notes: t.notes,
          due: t.due,
          done: t.status === "completed",
        }));
    }),
  );
  return all.flat().sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));
}

export async function addTask(title: string, opts: { due?: string; notes?: string; listId?: string } = {}) {
  const listId = opts.listId ?? (await listTaskLists())[0]?.id ?? "@default";
  await g(`${TASKS}/lists/${listId}/tasks`, {
    method: "POST",
    body: JSON.stringify({ title, notes: opts.notes, due: opts.due ? new Date(opts.due).toISOString() : undefined }),
  });
}

export async function deleteTask(listId: string, taskId: string) {
  await g(`${TASKS}/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`, { method: "DELETE" });
}

export async function setTaskDone(listId: string, taskId: string, done: boolean) {
  await g(`${TASKS}/lists/${listId}/tasks/${taskId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: done ? "completed" : "needsAction", completed: done ? undefined : null }),
  });
}

// ------------------------------------------------------------------ Gmail
const GMAIL = "https://gmail.googleapis.com/gmail/v1/users/me";
export type Mail = { id: string; threadId: string; from: string; subject: string; snippet: string; date: string; link: string };

function header(m: any, name: string) {
  return (m.payload?.headers ?? []).find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";
}

export async function searchMail(q: string, max = 6): Promise<Mail[]> {
  const list = await g(`${GMAIL}/messages?${new URLSearchParams({ q, maxResults: String(max) })}`);
  const ids: { id: string }[] = list.messages ?? [];
  return Promise.all(
    ids.map(async ({ id }) => {
      const m = await g(
        `${GMAIL}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`,
      );
      return {
        id,
        threadId: m.threadId,
        from: header(m, "From").replace(/<.*>/, "").replace(/"/g, "").trim(),
        subject: header(m, "Subject") || "(no subject)",
        snippet: (m.snippet ?? "").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&"),
        date: header(m, "Date"),
        link: `https://mail.google.com/mail/u/0/#inbox/${m.threadId}`,
      };
    }),
  );
}

/** The plain text of one email (for emailed-in notes). */
export async function mailText(id: string): Promise<string> {
  const m = await g(`${GMAIL}/messages/${id}?format=full`);
  const parts: any[] = [];
  const walk = (p: any) => {
    if (!p) return;
    if (p.mimeType === "text/plain" && p.body?.data) parts.push(p.body.data);
    (p.parts ?? []).forEach(walk);
  };
  walk(m.payload);
  const raw = parts[0] ?? m.payload?.body?.data ?? "";
  const text = Buffer.from(raw.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  const subject = header(m, "Subject");
  // Drop quoted replies and signatures.
  const body = text.split(/\n(?:On .+wrote:|-- ?\n|Sent from my )/)[0].trim();
  return [subject, body].filter(Boolean).join("\n").slice(0, 2000);
}
