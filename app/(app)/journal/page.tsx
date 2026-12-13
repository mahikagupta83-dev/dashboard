import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { niceDate, todayISO } from "@/lib/dates";
import { journal } from "@/lib/data";
import { REVIEW_PROMPTS } from "@/lib/nudges";
import { addJournal } from "../actions";

const KINDS = [["daily", "Daily"], ["weekly", "Weekly review"], ["monthly", "Monthly review"], ["quarterly", "Quarterly review"]] as const;

export default async function Journal({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  if (!hasDatabase()) return <NotReady />;
  const kind = (await searchParams).kind ?? "daily";
  const prompts = REVIEW_PROMPTS[kind] ?? REVIEW_PROMPTS.daily;
  const today = todayISO();
  const entries = await journal(60);
  const prompt = prompts[Number(today.slice(8)) % prompts.length];
  const yearAgo = entries.find((e) => e.day.slice(5) === today.slice(5) && e.day.slice(0, 4) !== today.slice(0, 4));
  return (
    <>
      <header>
        <div className="label">Journal · {niceDate(today)}</div>
        <h1>Reflections</h1>
      </header>
      <div className="row">{KINDS.map(([k, l]) => <a key={k} className="pill" aria-current={kind === k ? "true" : undefined} href={`/journal?kind=${k}`}>{l}</a>)}</div>
      {yearAgo && (
        <section className="card soft"><span className="label">On this day, {yearAgo.day.slice(0, 4)}</span><p>{yearAgo.body}</p></section>
      )}
      <section className="card">
        <form className="stack" action={addJournal}>
          <input type="hidden" name="kind" value={kind} />
          {kind === "daily" ? (
            <>
              <input type="hidden" name="prompt" value={prompt} />
              <label className="field"><span className="serif" style={{ fontSize: 22, color: "var(--ink)" }}>{prompt}</span><textarea name="body" /></label>
            </>
          ) : (
            <>
              <input type="hidden" name="prompt" value={prompts.join(" / ")} />
              {prompts.map((p) => <p key={p} className="serif" style={{ fontSize: 19 }}>{p}</p>)}
              <label className="field">Your answers<textarea name="body" style={{ minHeight: 200 }} /></label>
            </>
          )}
          <button type="submit">Save</button>
        </form>
      </section>
      <section className="stack">
        {entries.map((e) => (
          <article key={e.id} className="card">
            <div className="between"><span className="label">{niceDate(e.day)} · {e.kind}</span></div>
            {e.prompt && <p className="small muted">{e.prompt}</p>}
            <p style={{ whiteSpace: "pre-wrap" }}>{e.body}</p>
          </article>
        ))}
      </section>
    </>
  );
}
