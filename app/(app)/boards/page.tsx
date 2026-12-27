import { Fragment } from "react";

import { getSetting } from "@/lib/db";
import { quarterOf, todayISO } from "@/lib/dates";
import { listBoards, listPins, pinterestReady } from "@/lib/pinterest";
import { requireUser } from "@/lib/session";
import { markQuarterSeen } from "../actions";

export default async function Boards({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  await requireUser();
  const today = todayISO();
  const q = quarterOf(today);
  const qKey = `${today.slice(0, 4)}-Q${q}`;
  const quotes = await getSetting<string[]>("quotes", ["soft life, sharp mind.", "Say yes to the trip.", "Small steps, every single day."]);

  if (!(await pinterestReady())) {
    return (
      <>
        <header className="page-head"><h1>Your boards, from Pinterest</h1></header>
        <section className="card">
          <p>Make and change your boards on Pinterest as usual. Once Pinterest is connected, they show up here as a big collage and a pin rotates on Today each day.</p>
          <p className="small"><a href="/settings#pinterest">Paste your board links in Settings</a> to connect them.</p>
        </section>
        <Quotes quotes={quotes} />
      </>
    );
  }

  const boards = await listBoards();
  const sp = await searchParams;
  const chosen = boards.find((b) => b.id === sp.b) ?? boards[0];
  const pins = chosen ? await listPins(chosen.id, 60) : [];
  const seen = await getSetting<string | null>("quarter_seen", null);

  return (
    <>
      <header className="between" style={{ alignItems: "flex-end" }}>
        <div className="page-head"><h1>{chosen?.name ?? "Your boards"}</h1><p className="sub">A mood board from Pinterest</p></div>
        {chosen && <a className="btn dark" href={chosen.link}>Open in Pinterest</a>}
      </header>
      <nav className="row" aria-label="Boards">
        {boards.map((b) => <a key={b.id} className="pill" aria-current={b.id === chosen?.id ? "true" : undefined} href={`/boards?b=${encodeURIComponent(b.id)}`}>{b.name}</a>)}
      </nav>

      {seen !== qKey && (
        <section className="card soft">
          <b>New quarter, fresh boards?</b>
          <p className="small">It’s a good moment to refresh your mood boards.</p>
          <form action={markQuarterSeen}><input type="hidden" name="quarter" value={qKey} /><button className="dark small" type="submit">Done for this quarter</button></form>
        </section>
      )}
      <section className="tiles" aria-label="Pins">
        {pins.map((p, i) => (
          <Fragment key={p.id}>
            {i % 7 === 3 && quotes.length > 0 && (
              <div key={`q${i}`} style={{ background: i % 2 ? "var(--accent)" : "var(--ink)", color: i % 2 ? "var(--on-accent)" : "var(--ground)", padding: 20 }}>
                <span className="serif" style={{ fontSize: 26, lineHeight: 1.1 }}>{quotes[(i / 7 | 0) % quotes.length]}</span>
              </div>
            )}
            <a href={p.link} style={{ background: p.color ?? "var(--soft)" }}>
              {p.image ? <img src={p.image} alt={p.title || "Pin"} loading="lazy" /> : <span className="small" style={{ padding: 12, display: "block" }}>{p.title}</span>}
            </a>
          </Fragment>
        ))}
      </section>
      <Quotes quotes={quotes} />
    </>
  );
}

function Quotes({ quotes }: { quotes: string[] }) {
  return (
    <p className="small muted">Fun text tiles come from your words in <a href="/settings#quotes">Settings</a> ({quotes.length} saved).</p>
  );
}
