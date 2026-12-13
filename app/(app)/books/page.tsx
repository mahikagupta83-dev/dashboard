import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { books } from "@/lib/data";
import { addBook, updateBook } from "../actions";

type Found = { title: string; author: string; cover?: string; pages?: number };

async function search(q: string): Promise<Found[]> {
  try {
    const res = await fetch(`https://openlibrary.org/search.json?${new URLSearchParams({ q, limit: "6", fields: "title,author_name,cover_i,number_of_pages_median" })}`, { next: { revalidate: 86400 } });
    const j = await res.json();
    return (j.docs ?? []).map((d: any) => ({
      title: d.title,
      author: (d.author_name ?? []).slice(0, 2).join(", "),
      cover: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : undefined,
      pages: d.number_of_pages_median,
    }));
  } catch {
    return [];
  }
}

export default async function Books({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!hasDatabase()) return <NotReady />;
  const q = (await searchParams).q?.trim();
  const [list, found] = await Promise.all([books(), q ? search(q) : Promise.resolve([])]);
  const year = new Date().getFullYear();
  const finishedThisYear = list.filter((b) => b.status === "finished" && b.finished_on?.startsWith(String(year))).length;
  const groups = [["reading", "Reading now"], ["want", "Want to read"], ["finished", "Finished"]] as const;
  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div><div className="label">Books</div><h1>Your bookshelf</h1></div>
        <span className="chip">{finishedThisYear} finished in {year}</span>
      </header>
      <section className="card">
        <form className="inline" action="/books">
          <label className="sr" htmlFor="q">Find a book</label>
          <input id="q" name="q" defaultValue={q} placeholder="Find a book by title or author" />
          <button type="submit">Search</button>
        </form>
        {found.length > 0 && (
          <div className="grid">
            {found.map((b) => (
              <form key={b.title + b.author} action={addBook} className="s4 row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                {b.cover && <img src={b.cover} alt="" style={{ width: 52, borderRadius: 4 }} />}
                <div className="stack" style={{ gap: 4, flex: 1 }}>
                  <b>{b.title}</b><span className="small muted">{b.author}</span>
                  <input type="hidden" name="title" value={b.title} />
                  <input type="hidden" name="author" value={b.author} />
                  <input type="hidden" name="cover" value={b.cover ?? ""} />
                  <input type="hidden" name="pages" value={b.pages ?? ""} />
                  <div className="row">
                    <button className="small" name="status" value="reading" type="submit">Reading</button>
                    <button className="ghost small" name="status" value="want" type="submit">Want to read</button>
                  </div>
                </div>
              </form>
            ))}
          </div>
        )}
        <p className="small muted">Book details and covers come from Open Library (free).</p>
      </section>
      {groups.map(([status, label]) => {
        const mine = list.filter((b) => b.status === status);
        if (!mine.length) return null;
        return (
          <section key={status} className="stack">
            <h2>{label}</h2>
            <div className="grid">
              {mine.map((b) => (
                <article key={b.id} className="card s6" style={{ flexDirection: "row", alignItems: "flex-start" }}>
                  {b.cover_url ? <img src={b.cover_url} alt="" style={{ width: 70, borderRadius: 6 }} /> : <div style={{ width: 70, height: 104, borderRadius: 6, background: "var(--soft)" }} />}
                  <div className="stack" style={{ flex: 1 }}>
                    <div><b className="serif" style={{ fontSize: 18 }}>{b.title}</b><div className="small muted">{b.author}</div></div>
                    {status === "reading" && b.pages ? <Progress value={b.current_page} max={b.pages} label="Reading progress" /> : null}
                    <form className="inline" action={updateBook}>
                      <input type="hidden" name="id" value={b.id} />
                      {status === "reading" && (
                        <>
                          <label className="sr" htmlFor={`p-${b.id}`}>Page</label>
                          <input id={`p-${b.id}`} name="page" inputMode="numeric" defaultValue={b.current_page} style={{ maxWidth: 90 }} />
                          <span className="small muted">{b.pages ? `of ${b.pages}` : ""}</span>
                          <button className="ghost small" type="submit">Update</button>
                        </>
                      )}
                      {status !== "finished" && <button className="ghost small" type="submit" name="status" value={status === "want" ? "reading" : "finished"}>{status === "want" ? "Start reading" : "Finished"}</button>}
                      {status === "finished" && (
                        <>
                          <label className="sr" htmlFor={`r-${b.id}`}>Rating</label>
                          <select id={`r-${b.id}`} name="rating" defaultValue={b.rating ?? ""} style={{ maxWidth: 140 }}>
                            <option value="">Rate it</option>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)}</option>)}
                          </select>
                          <button className="ghost small" type="submit">Save</button>
                        </>
                      )}
                    </form>
                    <details>
                      <summary>Notes and quotes</summary>
                      <form className="stack" action={updateBook} style={{ marginTop: 6 }}>
                        <input type="hidden" name="id" value={b.id} />
                        <textarea name="notes" defaultValue={b.notes} aria-label={`Notes on ${b.title}`} />
                        <button className="ghost small" type="submit">Save notes</button>
                      </form>
                    </details>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
