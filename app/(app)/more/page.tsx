import { FINANCE_URL } from "@/lib/finance";
import { NAV } from "@/lib/nav";
import { requireUser } from "@/lib/session";

// Everything that isn't on Today lives here.
const SKIP = new Set(["/", "/centre", "/fitness", "/food", "/habits"]);

export default async function More() {
  await requireUser();
  const links = [...NAV.filter((n) => !SKIP.has(n.href)), ...(FINANCE_URL ? [{ href: FINANCE_URL, label: "Money" }] : [])];
  return (
    <>
      <header><h1>Everything else</h1></header>
      <div className="grid">
        {links.map((n) => (
          <a key={n.href} href={n.href} className="card s4 tile" style={{ textDecoration: "none", color: "var(--ink)" }}>
            <span className="serif" style={{ fontSize: 20 }}>{n.label}</span>
          </a>
        ))}
      </div>
    </>
  );
}
