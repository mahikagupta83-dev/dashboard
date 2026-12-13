"use client";

import { useEffect, useState } from "react";

/** A simple rest timer for between sets. */
export function RestTimer() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    if (left === null || left <= 0) return;
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  const mm = left === null ? "" : `${Math.floor(Math.max(left, 0) / 60)}:${String(Math.max(left, 0) % 60).padStart(2, "0")}`;
  return (
    <div className="card dark" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
      <div>
        <div className="label">Rest</div>
        <div className="serif" style={{ fontSize: 30 }} aria-live="polite">{left === null ? "Ready" : left <= 0 ? "Go!" : mm}</div>
      </div>
      <div className="row">
        {[60, 90, 120, 180].map((s) => (
          <button key={s} className="ghost small" type="button" onClick={() => setLeft(s)}>{s < 120 ? `${s}s` : `${s / 60} min`}</button>
        ))}
        {left !== null && <button className="small" type="button" onClick={() => setLeft(null)}>Stop</button>}
      </div>
    </div>
  );
}
