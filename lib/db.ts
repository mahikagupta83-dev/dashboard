import postgres from "postgres";

// One small connection pool for the whole app. DATABASE_URL comes from the Neon database
// connected in Vercel (the same kind of database as the finance app).
type Sql = ReturnType<typeof postgres>;
const globalForDb = globalThis as unknown as { sql?: Sql; ready?: Promise<void> };

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL || process.env.POSTGRES_URL);
}

function connect(): Sql {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) throw new Error("The database isn't connected yet: DATABASE_URL is missing in Vercel.");
  return postgres(url, { max: 3, idle_timeout: 20, prepare: false });
}

// Tables are created the first time they're needed, so there's no separate setup step.
const SCHEMA = `
create table if not exists settings (key text primary key, value jsonb not null);
create table if not exists google_auth (id int primary key default 1, access_token text, refresh_token text,
  expires_at bigint, scope text, updated_at timestamptz default now());

create table if not exists habits (id serial primary key, name text not null, target_per_week int not null default 7,
  position int not null default 0, archived boolean not null default false, created_at timestamptz default now());
create table if not exists habit_logs (habit_id int references habits(id) on delete cascade, day date not null,
  primary key (habit_id, day));

create table if not exists goals (id serial primary key, title text not null, area text not null default 'Life',
  target numeric, current numeric not null default 0, unit text not null default '', due date,
  why text not null default '', status text not null default 'active', updated_at timestamptz default now(),
  created_at timestamptz default now());
create table if not exists goal_reviews (id serial primary key, goal_id int references goals(id) on delete cascade,
  kind text not null, prompt text not null, answer text not null, created_at timestamptz default now());

create table if not exists books (id serial primary key, title text not null, author text not null default '',
  cover_url text, pages int, current_page int not null default 0, status text not null default 'reading',
  rating int, notes text not null default '', finished_on date, created_at timestamptz default now());

create table if not exists substack_ideas (id serial primary key, title text not null, notes text not null default '',
  status text not null default 'idea', link text, source text not null default 'dashboard',
  created_at timestamptz default now(), updated_at timestamptz default now());

create table if not exists inbox (id serial primary key, source text not null, body text not null,
  kind text not null default 'note', done boolean not null default false, external_id text unique,
  created_at timestamptz default now());

create table if not exists exercises (id serial primary key, name text not null unique, muscle text not null,
  secondary text not null default '');
create table if not exists plan_days (weekday int primary key, title text not null, focus text not null default '',
  time text not null default '18:00', minutes int not null default 60, exercises jsonb not null default '[]',
  calendar_event_id text);
create table if not exists sessions (id serial primary key, day date not null default current_date,
  title text not null, focus text not null default '', notes text not null default '',
  finished boolean not null default false, created_at timestamptz default now());
create table if not exists sets (id serial primary key, session_id int references sessions(id) on delete cascade,
  exercise text not null, set_no int not null, kg numeric not null default 0, reps int not null default 0,
  created_at timestamptz default now());
create table if not exists muscle_targets (muscle text primary key, sets_per_week int not null);

create table if not exists bodyweight (day date primary key, kg numeric not null, source text not null default 'site',
  sent_to_health boolean not null default false, updated_at timestamptz default now());
create table if not exists health_days (day date primary key, calories int, protein int, steps int,
  active_kcal int, updated_at timestamptz default now());

create table if not exists food_log (id serial primary key, day date not null, name text not null,
  brand text not null default '', grams numeric not null, kcal int not null, protein numeric,
  kcal100 int not null, protein100 numeric, created_at timestamptz default now());
alter table food_log add column if not exists portion boolean not null default false;
alter table goals add column if not exists position int not null default 0;
-- 17 Dec: Journal removed at the owner's request, entries included (she confirmed a permanent delete).
drop table if exists journal;
alter table substack_ideas add column if not exists position int not null default 0;
alter table food_log add column if not exists sent_to_health_at timestamptz;

create table if not exists watch_workouts (start timestamptz not null, type text not null, day date not null,
  minutes int, kcal int, primary key (start, type));
alter table watch_workouts add column if not exists seconds int;
alter table watch_workouts add column if not exists km numeric;
alter table watch_workouts add column if not exists hr int;
alter table sessions add column if not exists exercises jsonb;
-- Burnt and eaten figures typed by hand for a finished day. Kept apart from health_days so a Health sync can never overwrite them.
create table if not exists burn_fixes (day date primary key, moved int, total int);
alter table burn_fixes add column if not exists eaten int;

-- 27 Dec: Your centre (sleep, water and the life wheel; each score is kept by day so changes can be seen later).
create table if not exists planner_days (day date primary key, sleep numeric, water int not null default 0,
  updated_at timestamptz default now());
create table if not exists life_scores (day date not null, area text not null, score int not null, primary key (day, area));

create table if not exists sent_emails (day date primary key, sent_at timestamptz default now());
`;

export function db(): Sql {
  if (!globalForDb.sql) globalForDb.sql = connect();
  return globalForDb.sql;
}

export async function sql(): Promise<Sql> {
  const s = db();
  if (!globalForDb.ready) {
    globalForDb.ready = s.unsafe(SCHEMA).then(() => undefined);
    globalForDb.ready.catch(() => (globalForDb.ready = undefined));
  }
  await globalForDb.ready;
  return s;
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const s = await sql();
  const rows = await s`select value from settings where key = ${key}`;
  return rows.length ? (rows[0].value as T) : fallback;
}

export async function setSetting(key: string, value: unknown) {
  const s = await sql();
  await s`insert into settings (key, value) values (${key}, ${s.json(value as never)})
          on conflict (key) do update set value = excluded.value`;
}
