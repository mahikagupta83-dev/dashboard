import { Suspense } from "react";

import { AddBook } from "@/components/AddBook";
import { BookCover } from "@/components/BookCover";
import { BookPhoto } from "@/components/BookPhoto";
import { Progress } from "@/components/Charts";
import { NotReady } from "@/components/NotReady";
import { SearchBox } from "@/components/SearchBox";
import { hasDatabase } from "@/lib/db";
import { books } from "@/lib/data";
import { requireUser } from "@/lib/session";
import { deleteBook, updateBook } from "../actions";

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
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const q = (await searchParams).q?.trim();
  const qOk = q && q.length >= 2 ? q : "";
  const [list, found] = await Promise.all([books(), qOk ? search(qOk) : Promise.resolve([])]);
  const year = new Date().getFullYear();
  const finishedThisYear = list.filter((b) => b.status === "finished" && b.finished_on?.startsWith(String(year))).length;
  const groups = [["reading", "Reading now"], ["want", "Want to read"], ["finished", "Finished"]] as const;
  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div className="page-head"><h1>Your bookshelf</h1></div>
        <span className="chip">{finishedThisYear} finished in {year}</span>
      </header>
      <section className="card">
        <Suspense>
          <SearchBox id="q" label="Find a book" placeholder="Find a book by title or author" />
        </Suspense>
        {qOk && found.length === 0 && <p className="small muted">No books found for “{qOk}”. Try the title only, or the author’s surname.</p>}
        {found.length > 0 && (
          <div className="grid">
            {found.map((b) => (
              <div key={b.title + b.author} className="s4 row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
                <BookCover src={b.cover ?? null} title={b.title} width={52} />
                <div className="stack" style={{ gap: 4, flex: 1 }}>
                  <b>{b.title}</b><span className="small muted">{b.author}</span>
                  <AddBook title={b.title} author={b.author} cover={b.cover} pages={b.pages} />
                </div>
              </div>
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
                  <BookCover src={b.cover_url} title={b.title} />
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
                    </form>
                    <div className="stars" role="group" aria-label={`Rate ${b.title}`}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <form key={n} action={updateBook}>
                          <input type="hidden" name="id" value={b.id} />
                          <input type="hidden" name="rating" value={b.rating === n ? 0 : n} />
                          <button type="submit" className={`star link${(b.rating ?? 0) >= n ? " on" : ""}`}
                            aria-label={`${n} star${n > 1 ? "s" : ""}${b.rating === n ? " (tap to clear)" : ""}`} aria-pressed={(b.rating ?? 0) >= n} />
                        </form>
                      ))}
                    </div>
                    <div className="row">
                      {!b.cover_url?.startsWith("data:") && <BookPhoto id={b.id} title={b.title} />}
                      <form action={deleteBook}>
                        <input type="hidden" name="id" value={b.id} />
                        <button type="submit" className="ghost small" aria-label={`Delete ${b.title}`}>Delete</button>
                      </form>
                    </div>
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
