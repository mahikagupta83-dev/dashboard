import { MoveButtons } from "@/components/MoveButtons";
import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { SUBSTACK_STATUSES, substackIdeas } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { addIdea, deleteIdea, updateIdea } from "../actions";

const LABEL: Record<string, string> = { idea: "Idea", drafting: "Drafting", published: "Published" };

export default async function SubstackIdeas({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const picked = (await searchParams).status;
  const all = await substackIdeas();
  const status = (SUBSTACK_STATUSES as readonly string[]).includes(picked ?? "") ? picked : null;
  const ideas = status ? all.filter((i) => i.status === status) : all;
  const email = (process.env.ALLOWED_EMAIL ?? "you@gmail.com").replace("@", "+dashboard@");
  return (
    <>
      <header>
        <h1>Substack ideas</h1>
      </header>
      <section className="card soft">
        <p>Your own posts in the making. Add an idea here, or from anywhere: start a note with <b>Substack:</b> in the + button, or email <b>{email}</b> with a subject starting <b>Substack:</b>. The first line becomes the title.</p>
      </section>

      <section className="card">
        <h3>New idea</h3>
        <form className="stack" action={addIdea}>
          <label className="field">Title<input name="title" placeholder="e.g. What a year of lifting taught me" required /></label>
          <label className="field">Notes (angle, outline, links)<textarea name="notes" /></label>
          <button type="submit">Add idea</button>
        </form>
      </section>

      <div className="row">
        <a className="pill" aria-current={status === null ? "true" : undefined} href="/substack-ideas">All ({all.length})</a>
        {SUBSTACK_STATUSES.map((st) => (
          <a key={st} className="pill" aria-current={status === st ? "true" : undefined} href={`/substack-ideas?status=${st}`}>{LABEL[st]} ({all.filter((i) => i.status === st).length})</a>
        ))}
      </div>

      <div className="grid">
        {ideas.length === 0 && <p className="muted s12">Nothing here yet.</p>}
        {ideas.map((i, n) => (
          <section key={i.id} className="card s6">
            <div className="card-head">
              <span className="label">{LABEL[i.status] ?? i.status}{i.source === "example" ? ", an example you can delete" : ""}</span>
              <span className="row">
                {i.link && <a href={i.link} target="_blank" rel="noopener noreferrer">Open post</a>}
                <MoveButtons list="ideas" id={i.id} name={i.title} first={n === 0 || ideas[n - 1].status !== i.status} last={n === ideas.length - 1 || ideas[n + 1].status !== i.status} />
              </span>
            </div>
            <h3>{i.title}</h3>
            {i.notes && <p style={{ whiteSpace: "pre-wrap" }}>{i.notes}</p>}
            <details>
              <summary>Edit</summary>
              <form className="stack" action={updateIdea} style={{ marginTop: 8 }}>
                <input type="hidden" name="id" value={i.id} />
                <label className="field">Title<input name="title" defaultValue={i.title} required /></label>
                <label className="field">Notes<textarea name="notes" defaultValue={i.notes} style={{ minHeight: 160 }} /></label>
                <div className="row">
                  <label className="field" style={{ flex: "0 0 auto" }}>Stage
                    <select name="status" defaultValue={i.status} style={{ width: "auto" }}>
                      {SUBSTACK_STATUSES.map((st) => <option key={st} value={st}>{LABEL[st]}</option>)}
                    </select>
                  </label>
                  <label className="field" style={{ flex: 1 }}>Link once published<input name="link" type="url" defaultValue={i.link ?? ""} placeholder="https://…" /></label>
                </div>
                <button type="submit" className="small">Save</button>
              </form>
              <form action={deleteIdea} style={{ marginTop: 10 }}>
                <input type="hidden" name="id" value={i.id} />
                <button type="submit" className="ghost small">Delete idea</button>
              </form>
            </details>
          </section>
        ))}
      </div>
    </>
  );
}
