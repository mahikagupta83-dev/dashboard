import { addDays, londonMidnight, niceDate, timeOf, todayISO, WD, weekStart } from "@/lib/dates";
import { listEvents, tone, tryGoogle } from "@/lib/google";
import { requireUser } from "@/lib/session";
import { quickAddEvent } from "../actions";

export default async function Calendar({ searchParams }: { searchParams: Promise<{ m?: string; view?: string; d?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const today = todayISO();
  const view = sp.view === "day" ? "day" : sp.view === "week" ? "week" : "month";
  const month = sp.m && /^\d{4}-\d{2}$/.test(sp.m) ? sp.m : today.slice(0, 7);
  const first = `${month}-01`;
  const gridStart = weekStart(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const day = sp.d && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : today;
  const ws = weekStart(day);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const range = view === "month" ? [gridStart, addDays(gridStart, 42)] : view === "week" ? [ws, addDays(ws, 7)] : [day, addDays(day, 1)];
  const events = await tryGoogle(() => listEvents(londonMidnight(range[0]), londonMidnight(range[1])));
  const list = events.data ?? [];
  const calendars = [...new Map(list.filter((e) => e.calendar).map((e) => [e.calendar!, e])).values()];
  const on = (d: string) => list.filter((e) => (e.allDay ? e.start <= d && d < e.end : todayOfDate(e.start) === d));
  const prev = new Date(first + "T12:00:00Z"); prev.setUTCMonth(prev.getUTCMonth() - 1);
  const next = new Date(first + "T12:00:00Z"); next.setUTCMonth(next.getUTCMonth() + 1);

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div>
          <h1>{view === "month" ? niceDate(first, { month: "long", year: "numeric" }) : view === "week" ? `Week of ${niceDate(ws, { day: "numeric", month: "long" })}` : niceDate(day)}</h1>
          <p className="sub">From Google Calendar</p>
        </div>
        <div className="row">
          <a className="pill" aria-current={view === "day" ? "true" : undefined} href={`/calendar?view=day&d=${day}`}>Day</a>
          <a className="pill" aria-current={view === "week" ? "true" : undefined} href={`/calendar?view=week&d=${day}`}>Week</a>
          <a className="pill" aria-current={view === "month" ? "true" : undefined} href={`/calendar?m=${month}`}>Month</a>
          {view === "week" ? (
            <>
              <a className="pill" href={`/calendar?view=week&d=${addDays(ws, -7)}`} aria-label="Previous week">‹</a>
              <a className="pill" href={`/calendar?view=week&d=${addDays(ws, 7)}`} aria-label="Next week">›</a>
            </>
          ) : view === "month" ? (
            <>
              <a className="pill" href={`/calendar?m=${prev.toISOString().slice(0, 7)}`} aria-label="Previous month">‹</a>
              <a className="pill" href={`/calendar?m=${next.toISOString().slice(0, 7)}`} aria-label="Next month">›</a>
            </>
          ) : (
            <>
              <a className="pill" href={`/calendar?view=day&d=${addDays(day, -1)}`} aria-label="Previous day">‹</a>
              <a className="pill" href={`/calendar?view=day&d=${addDays(day, 1)}`} aria-label="Next day">›</a>
            </>
          )}
        </div>
      </header>
      {events.error && <p className="error">{events.error}</p>}
      {calendars.length > 1 && (
        <ul className="cal-key" aria-label="Your calendars">
          {calendars.map((e) => <li key={e.calendar} className={tone(e).trim()}>{e.calendar}</li>)}
        </ul>
      )}

      {view === "week" ? (
        <div className="wk" aria-label="Week">
          {weekDays.map((d) => {
            const evs = on(d);
            return (
              <section key={d} className={d === today ? "today" : ""} aria-label={niceDate(d)}>
                <a href={`/calendar?view=day&d=${d}`} style={{ color: "inherit", textDecoration: "none" }}>
                  <div className="label">{niceDate(d, { weekday: "short" })}</div>
                  <div className="serif" style={{ fontSize: 26 }}>{Number(d.slice(8))}</div>
                </a>
                {evs.length === 0 && <span className="small muted">Free</span>}
                {evs.map((e) => <a key={e.id + d} className={`ev${tone(e)}`} href={e.link}><b>{e.allDay ? "All day" : timeOf(e.start)}</b> {e.title}</a>)}
              </section>
            );
          })}
        </div>
      ) : view === "month" ? (
        <section aria-label="Month">
          <div className="month" style={{ marginBottom: 6 }}>{WD.map((w) => <span key={w} className="label" style={{ background: "none", border: 0, minHeight: 0 }}>{w}</span>)}</div>
          <div className="month">
            {days.map((d) => {
              const evs = on(d);
              return (
                <div key={d} className={`${d === today ? "today" : ""} ${evs.length ? "has" : ""}`} style={{ opacity: d.slice(0, 7) === month ? 1 : 0.45 }}>
                  <a href={`/calendar?view=day&d=${d}`} style={{ color: "inherit", textDecoration: "none", fontWeight: 600 }}>{Number(d.slice(8))}</a>
                  {evs.slice(0, 3).map((e) => <a key={e.id + d} className={`ev${tone(e)}`} href={e.link}>{e.allDay ? "" : timeOf(e.start) + " "}{e.title}</a>)}
                  {evs.length > 3 && <span className="small muted">and {evs.length - 3} more</span>}
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <section className="card">
          {list.length === 0 && <p className="muted">Nothing planned.</p>}
          {list.map((e) => (
            <a key={e.id} className={`event${tone(e)}`} href={e.link} style={{ textDecoration: "none", color: "inherit" }}>
              <time>{e.allDay ? "All day" : timeOf(e.start)}</time>
              <span>{e.title}{e.location ? <span className="muted">, {e.location}</span> : null} <span className="small muted">({e.calendar})</span></span>
            </a>
          ))}
        </section>
      )}

      <section className="card">
        <h3>Add an event</h3>
        <form className="inline" action={quickAddEvent}>
          <label className="sr" htmlFor="ev-title">Title</label>
          <input id="ev-title" name="title" placeholder="What" />
          <label className="sr" htmlFor="ev-day">Day</label>
          <input id="ev-day" name="day" type="date" defaultValue={day} style={{ maxWidth: 170 }} />
          <label className="sr" htmlFor="ev-time">Time</label>
          <input id="ev-time" name="time" type="time" defaultValue="09:00" style={{ maxWidth: 120 }} />
          <label className="sr" htmlFor="ev-min">Minutes</label>
          <input id="ev-min" name="minutes" inputMode="numeric" defaultValue="60" style={{ maxWidth: 90 }} />
          <button type="submit">Add to Google Calendar</button>
        </form>
      </section>
    </>
  );
}

function todayOfDate(isoDateTime: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(isoDateTime));
}
