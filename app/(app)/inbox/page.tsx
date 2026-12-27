import { Fragment } from "react";

import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { inbox } from "@/lib/data";
import { checkEmailIn } from "@/lib/emailin";
import { KIND_LABELS, KINDS, type Kind } from "@/lib/sorting";
import { requireUser } from "@/lib/session";
import { addInboxNote, inboxDone, inboxToTask, updateInboxNote } from "../actions";

/** Shows web links in a note as tappable links. */
function WithLinks({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return (
    <>
      {parts.map((p, i) =>
        /^https?:\/\//.test(p) ? (
          <a key={i} href={p} target="_blank" rel="noopener noreferrer" style={{ wordBreak: "break-all" }}>{p}</a>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  );
}

export default async function Inbox({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  await checkEmailIn().catch(() => 0); // picks up anything you emailed in (at most every 10 minutes)
  const picked = (await searchParams).kind;
  const kind = (KINDS as readonly string[]).includes(picked ?? "") ? (picked as Kind) : null;
  const all = await inbox();
  const items = kind ? all.filter((i) => i.kind === kind) : all;
  const count = (k: Kind) => all.filter((i) => i.kind === k).length;
  const email = (process.env.ALLOWED_EMAIL ?? "you@gmail.com").replace("@", "+dashboard@");
  return (
    <>
      <header className="page-head"><h1>Tangled thoughts</h1><p className="sub">Everything you captured</p></header>
      <section className="card soft">
        <p><b>Email anything to {email}</b> from your Gmail and it lands here, sorted into to-dos, reminders, events, research, ideas or notes. To-dos and reminders go straight into Google Tasks; everything else waits here until you sort it.</p>
        <p className="small muted">To choose the folder yourself, start the subject with <b>Research:</b>, <b>Note:</b>, <b>Idea:</b>, <b>Remind:</b> or <b>To-do:</b>. Start with <b>Substack:</b> and it goes straight to your <a href="/substack-ideas">Substack ideas</a>. Links you send can be tapped here.</p>
      </section>
      <section className="card">
        <form className="inline" action={addInboxNote}>
          <label className="sr" htmlFor="note">New note</label>
          <input id="note" name="body" placeholder="Jot something down (start with Research: or Idea: to file it)" />
          <button type="submit">Add</button>
        </form>
      </section>
      <div className="row">
        <a className="pill" aria-current={kind === null ? "true" : undefined} href="/inbox">All ({all.length})</a>
        {KINDS.filter((k) => k !== "substack").map((k) => (
          <a key={k} className="pill" aria-current={kind === k ? "true" : undefined} href={`/inbox?kind=${k}`}>{KIND_LABELS[k]} ({count(k)})</a>
        ))}
      </div>
      <section className="card">
        {items.length === 0 && <p className="muted">All clear.</p>}
        <ul className="list">
          {items.map((i) => (
            <li key={i.id} className="between" style={{ alignItems: "flex-start" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <span className="chip">{KIND_LABELS[i.kind as Kind] ?? i.kind}</span> <span className="small muted">from {i.source} · {new Date(i.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" })}</span>
                <p style={{ whiteSpace: "pre-wrap", marginTop: 4 }}><WithLinks text={i.body} /></p>
                <details style={{ marginTop: 6 }}>
                  <summary>Edit</summary>
                  <form className="stack" action={updateInboxNote} style={{ marginTop: 8 }}>
                    <input type="hidden" name="id" value={i.id} />
                    <label className="sr" htmlFor={`edit-${i.id}`}>Note</label>
                    <textarea id={`edit-${i.id}`} name="body" defaultValue={i.body} />
                    <div className="row">
                      <label className="sr" htmlFor={`kind-${i.id}`}>Folder</label>
                      <select id={`kind-${i.id}`} name="kind" defaultValue={i.kind} style={{ width: "auto" }}>
                        {KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}
                      </select>
                      <button type="submit" className="small">Save</button>
                    </div>
                  </form>
                </details>
              </div>
              <div className="row">
                {i.kind !== "task" && i.kind !== "reminder" && (
                  <form action={inboxToTask}><input type="hidden" name="id" value={i.id} /><button className="ghost small" type="submit">To Google Tasks</button></form>
                )}
                <form action={inboxDone}><input type="hidden" name="id" value={i.id} /><button className="ghost small" type="submit">Done</button></form>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
