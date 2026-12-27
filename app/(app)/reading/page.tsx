import { getSetting, hasDatabase } from "@/lib/db";
import { niceDate } from "@/lib/dates";
import { latestPosts } from "@/lib/substack";
import { NotReady } from "@/components/NotReady";
import { requireUser } from "@/lib/session";

function spotifyEmbed(url: string): string | null {
  const m = url.match(/open\.spotify\.com\/(playlist|album|artist|show|track)\/([A-Za-z0-9]+)/);
  return m ? `https://open.spotify.com/embed/${m[1]}/${m[2]}` : null;
}

export default async function Reading() {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const [pubs, spotify] = await Promise.all([getSetting<string[]>("substack", []), getSetting<string[]>("spotify", [])]);
  const posts = await latestPosts(pubs, 4);
  return (
    <>
      <header className="page-head"><h1>Substack and Spotify</h1></header>
      <div className="grid">
        <section className="card s7">
          <div className="card-head"><span className="label">Latest from your Substacks</span><a href="/settings#substack">Edit list</a></div>
          {pubs.length === 0 && <p className="muted">Add the Substacks you read in <a href="/settings#substack">Settings</a>.</p>}
          <ul className="list">
            {posts.map((p) => (
              <li key={p.link}>
                <a href={p.link} className="serif" style={{ fontSize: 18, color: "var(--ink)" }}>{p.title}</a>
                <div className="small muted">{p.publication} · {niceDate(p.date.slice(0, 10), { day: "numeric", month: "short" })}</div>
                {p.summary && <p className="small">{p.summary}</p>}
              </li>
            ))}
          </ul>
          <p className="small muted">Links open in the Substack app on your phone or iPad if it’s installed.</p>
        </section>
        <section className="card s5">
          <div className="card-head"><span className="label">Music on Spotify</span><a href="/settings#spotify">Edit list</a></div>
          {spotify.length === 0 && <p className="muted">Paste Spotify playlist links in <a href="/settings#spotify">Settings</a>.</p>}
          {spotify.map((u) => {
            const src = spotifyEmbed(u);
            return src ? <iframe key={u} src={src} title="Spotify player" width="100%" height="152" style={{ border: 0, borderRadius: 12 }} allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" /> : null;
          })}
        </section>
      </div>
    </>
  );
}
