// Small charts drawn as SVG on the server: no chart library needed.

type Pt = { label: string; value: number };

export function LineChart({
  points,
  smooth,
  unit = "",
  height = 220,
  ariaLabel,
  highlightLast,
  width = 640,
}: {
  width?: number;
  points: Pt[];
  smooth?: Pt[]; // optional second line, e.g. a 7-day average
  unit?: string;
  height?: number;
  ariaLabel: string;
  highlightLast?: string;
}) {
  if (points.length === 0) return <p className="muted small">Nothing logged yet.</p>;
  const W = width, H = height, pl = 44, pr = 16, pt = 18, pb = 28;
  const all = [...points, ...(smooth ?? [])].map((p) => p.value);
  let lo = Math.min(...all), hi = Math.max(...all);
  const pad = Math.max((hi - lo) * 0.15, 1);
  lo = Math.floor(lo - pad);
  hi = Math.ceil(hi + pad);
  const X = (i: number) => (points.length === 1 ? (pl + W - pr) / 2 : pl + ((W - pl - pr) * i) / (points.length - 1));
  const Y = (v: number) => pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo || 1));
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => Math.round(v * 10) / 10);
  const line = (ps: Pt[]) => ps.map((p, i) => `${X(i).toFixed(1)},${Y(p.value).toFixed(1)}`).join(" ");
  const every = Math.max(1, Math.ceil(points.length / 6));
  const last = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={ariaLabel}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pl} x2={W - pr} y1={Y(t)} y2={Y(t)} stroke="var(--line)" />
          <text x={pl - 8} y={Y(t) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{t}</text>
        </g>
      ))}
      {points.map((p, i) =>
        (i % every === 0 && points.length - 1 - i >= every / 2) || i === points.length - 1 ? (
          <text key={i} x={X(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--muted)">{p.label}</text>
        ) : null,
      )}
      {smooth ? (
        <>
          {points.map((p, i) => <circle key={i} cx={X(i)} cy={Y(p.value)} r="3" fill="var(--soft)" stroke="var(--accent)" strokeWidth="1" />)}
          <polyline points={line(smooth)} fill="none" stroke="var(--ink)" strokeWidth="2.2" />
        </>
      ) : (
        <>
          <polyline points={line(points)} fill="none" stroke="var(--accent)" strokeWidth="2.5" />
          {points.map((p, i) => <circle key={i} cx={X(i)} cy={Y(p.value)} r="3.5" fill="var(--accent)" />)}
        </>
      )}
      {highlightLast && (
        <text x={X(points.length - 1) - 6} y={Y(last.value) - 10} textAnchor="end" fontSize="12" fontWeight="600" fill="var(--ink)">
          {highlightLast}
        </text>
      )}
      <desc>{points.map((p) => `${p.label}: ${p.value}${unit}`).join(", ")}</desc>
    </svg>
  );
}

/** Horizontal bars with a target line, e.g. sets per muscle group this week. */
export function TargetBars({ rows }: { rows: { label: string; value: number; target: number }[] }) {
  const max = Math.max(...rows.map((r) => Math.max(r.value, r.target)), 1) * 1.1;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {rows.map((r) => (
        <div key={r.label} style={{ display: "grid", gridTemplateColumns: "100px 1fr 60px", gap: 10, alignItems: "center", fontSize: 14 }}>
          <span>{r.label}</span>
          <span style={{ position: "relative", height: 10, borderRadius: 5, background: "var(--line)" }}>
            <span style={{ position: "absolute", left: 0, top: 0, height: 10, borderRadius: 5, width: `${(r.value / max) * 100}%`, background: r.value >= r.target ? "var(--accent)" : "color-mix(in srgb, var(--accent) 45%, white)" }} />
            <span aria-hidden="true" style={{ position: "absolute", top: -3, height: 16, width: 2, background: "var(--ink)", left: `${(r.target / max) * 100}%` }} />
          </span>
          <span className="muted" style={{ textAlign: "right" }}>{fmt(r.value)} / {r.target}</span>
        </div>
      ))}
    </div>
  );
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export function Progress({ value, max, label }: { value: number; max: number; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className={`bar${max > 0 && value > max ? " over" : ""}`} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label={label}>
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}
