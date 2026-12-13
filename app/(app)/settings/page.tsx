import { NotReady } from "@/components/NotReady";
import { getSetting, hasDatabase } from "@/lib/db";
import { claudeConfigured } from "@/lib/claude";
import { mailerConfigured } from "@/lib/mailer";
import { pinterestConnected } from "@/lib/pinterest";
import { saveList, sendBriefNow, signOutAction } from "../actions";

export default async function Settings() {
  if (!hasDatabase()) return <NotReady />;
  const [substack, spotify, quotes, directions] = await Promise.all([
    getSetting<string[]>("substack", []),
    getSetting<string[]>("spotify", []),
    getSetting<string[]>("quotes", []),
    getSetting<string>("brief_directions", ""),
  ]);
  const status = [
    ["Google (Calendar, Tasks, Gmail)", true, "Connected when you sign in"],
    ["Daily email", mailerConfigured(), "Needs RESEND_API_KEY in Vercel"],
    ["Claude writes the brief", claudeConfigured(), "Optional: ANTHROPIC_API_KEY in Vercel"],
    ["Pinterest", pinterestConnected(), "Needs PINTEREST_TOKEN in Vercel"],
    ["Finance app card", Boolean(process.env.FINANCE_SUMMARY_KEY), "Needs FINANCE_SUMMARY_KEY in both apps"],
    ["iPhone Shortcuts (Apple Health, texts)", Boolean(process.env.INGEST_KEY), "Needs INGEST_KEY in Vercel"],
  ] as const;
  const List = ({ k, label, value, hint, id }: { k: string; label: string; value: string; hint: string; id: string }) => (
    <section className="card" id={id}>
      <h3>{label}</h3>
      <form className="stack" action={saveList}>
        <input type="hidden" name="key" value={k} />
        <label className="field">{hint}<textarea name="value" defaultValue={value} /></label>
        <button className="ghost" type="submit">Save</button>
      </form>
    </section>
  );
  return (
    <>
      <header><div className="label">Settings</div><h1>Make it yours</h1></header>
      <section className="card">
        <h3>Connections</h3>
        <ul className="list">
          {status.map(([n, ok, hint]) => (
            <li key={n} className="between"><span>{n}</span><span className={ok ? "chip" : "small muted"}>{ok ? "On" : hint}</span></li>
          ))}
        </ul>
      </section>
      <section className="card">
        <h3>Morning email</h3>
        <p className="small muted">Arrives at 7am every day (8am in summer time). Try it now to see how it looks.</p>
        <form action={sendBriefNow}><button type="submit" disabled={!mailerConfigured()}>Send me today’s email now</button></form>
      </section>
      <List id="brief" k="brief_directions" label="Your 7am email: directions" value={directions} hint="Tell your chief of staff what you want each morning: tone, what to include, what to skip." />
      <List id="substack" k="substack" label="Substacks you read" value={substack.join("\n")} hint="One per line: a link (https://name.substack.com) or just the name." />
      <List id="spotify" k="spotify" label="Spotify playlists" value={spotify.join("\n")} hint="One Spotify link per line (Share › Copy link in the Spotify app)." />
      <List id="quotes" k="quotes" label="Words for your mood boards" value={quotes.join("\n")} hint="One quote or phrase per line. They appear as text tiles on your boards." />
      <section className="card">
        <form action={signOutAction}><button className="ghost" type="submit">Sign out</button></form>
      </section>
    </>
  );
}
