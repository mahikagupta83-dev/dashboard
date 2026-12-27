import { Fragment } from "react";

import { getSetting, setSetting } from "@/lib/db";
import { quarterOf, todayISO } from "@/lib/dates";
import { listBoards, listPins, pinterestReady, themeBoard, type Pin } from "@/lib/pinterest";
import { requireUser } from "@/lib/session";
import { markQuarterSeen } from "../actions";

/** Picks an accent and a soft colour from the theme board's pins. */
function paletteFromPins(pins: Pin[]) {
  const colours = pins.map((p) => p.color).filter((c): c is string => !!c && /^#[0-9a-f]{6}$/i.test(c));
  if (!colours.length) return null;
  const sat = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    return Math.max(r, g, b) - Math.min(r, g, b);
  };
  const accent = [...colours].sort((a, b) => sat(b) - sat(a))[0];
  const mix = (hex: string, w: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - w) + 255 * w).toString(16).padStart(2, "0")).join("");
  return { accent, soft: mix(accent, 0.82), swatches: colours.slice(0, 8) };
}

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
          <p>Make and change your boards on Pinterest as usual. Once Pinterest is connected, they show up here as a big collage, a pin rotates on Today each day, and a board called “Theme · Q{q}” sets this quarter’s colours.</p>
          <p className="small"><a href="/settings#pinterest">Paste your board links in Settings</a> to connect them.</p>
        </section>
        <Quotes quotes={quotes} />
      </>
    );
  }

  const boards = await listBoards();
  const sp = await searchParams;
  const theme = themeBoard(boards, q);
  const chosen = boards.find((b) => b.id === sp.b) ?? boards.find((b) => b !== theme) ?? boards[0];
  const pins = chosen ? await listPins(chosen.id, 60) : [];
  let palette = null;
  if (theme) {
    palette = paletteFromPins(await listPins(theme.id, 30));
    if (palette) {
      const current = await getSetting<{ quarter: string; accent: string } | null>("theme_override", null);
      if (current?.quarter !== qKey || current.accent !== palette.accent) await setSetting("theme_override", { quarter: qKey, accent: palette.accent, soft: palette.soft });
    }
  }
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
          <p className="small">{theme ? `This quarter’s colours come from “${theme.name}”.` : `Make a Pinterest board called “Theme · Q${q}” and its colours become this quarter’s palette.`} It’s a good moment to refresh your mood boards too.</p>
          <form action={markQuarterSeen}><input type="hidden" name="quarter" value={qKey} /><button className="dark small" type="submit">Done for this quarter</button></form>
        </section>
      )}
      {palette && (
        <div className="row" aria-label="This quarter's colours from your theme board">
          {palette.swatches.map((c) => <span key={c} title={c} style={{ width: 28, height: 28, borderRadius: 8, background: c, border: "1px solid var(--line)" }} />)}
        </div>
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
