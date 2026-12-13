import { NAV } from "@/lib/nav";

export default function More() {
  return (
    <>
      <header><h1>Everything</h1></header>
      <div className="grid">
        {[...NAV, { href: "/study", label: "Study" }].map((n) => (
          <a key={n.href} href={n.href} className="card s4" style={{ textDecoration: "none", color: "var(--ink)" }}>
            <span className="serif" style={{ fontSize: 20 }}>{n.label}</span>
          </a>
        ))}
      </div>
    </>
  );
}
