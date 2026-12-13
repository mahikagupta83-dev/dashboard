import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { inbox } from "@/lib/data";
import { addInboxNote, inboxDone, inboxToTask } from "../actions";

export default async function Inbox() {
  if (!hasDatabase()) return <NotReady />;
  const items = await inbox();
  const email = (process.env.ALLOWED_EMAIL ?? "you@gmail.com").replace("@", "+dashboard@");
  return (
    <>
      <header><div className="label">Inbox</div><h1>Everything you captured</h1></header>
      <section className="card soft">
        <p><b>Email anything to {email}</b> and it lands here within the hour, sorted into a task, reminder, event or idea. Texts from your iPhone Shortcut and notes from Muse arrive here too.</p>
      </section>
      <section className="card">
        <form className="inline" action={addInboxNote}>
          <label className="sr" htmlFor="note">New note</label>
          <input id="note" name="body" placeholder="Jot something down" />
          <button type="submit">Add</button>
        </form>
      </section>
      <section className="card">
        {items.length === 0 && <p className="muted">All clear.</p>}
        <ul className="list">
          {items.map((i) => (
            <li key={i.id} className="between" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <span className="chip">{i.kind}</span> <span className="small muted">from {i.source} · {new Date(i.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}</span>
                <p style={{ whiteSpace: "pre-wrap", marginTop: 4 }}>{i.body}</p>
              </div>
              <div className="row">
                <form action={inboxToTask}><input type="hidden" name="id" value={i.id} /><button className="ghost small" type="submit">Make a to-do</button></form>
                <form action={inboxDone}><input type="hidden" name="id" value={i.id} /><button className="ghost small" type="submit">Done</button></form>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
