"use client";

import { useRef } from "react";

/** A number box with big − and + buttons, so you can change kg or reps with one thumb in the gym. */
export function Stepper({ id, name, label, defaultValue, step, unit, decimal }: {
  id: string; name: string; label: string; defaultValue: number | string; step: number; unit: string; decimal?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const bump = (d: number) => {
    const el = ref.current;
    if (!el) return;
    const v = Math.max(0, (Number(el.value) || 0) + d);
    const next = String(decimal ? Math.round(v * 100) / 100 : Math.round(v));
    if (next === el.value) return;
    el.value = next;
    // The new number rolls in from below when going up, from above when going down, like a counter.
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.animate(
        [{ transform: `translateY(${d > 0 ? 60 : -60}%)`, opacity: 0 }, { transform: "translateY(0)", opacity: 1 }],
        { duration: 160, easing: "cubic-bezier(0.2, 0, 0, 1)" },
      );
    }
  };
  return (
    <div className="stepper">
      <label htmlFor={id} className="small muted">{label}</label>
      <div className="stepper-row">
        <button type="button" className="step" aria-label={`Less ${label}`} onClick={() => bump(-step)}>−</button>
        <span className="roll"><input ref={ref} id={id} name={name} inputMode={decimal ? "decimal" : "numeric"} defaultValue={defaultValue} aria-label={label} /></span>
        <button type="button" className="step" aria-label={`More ${label}`} onClick={() => bump(step)}>+</button>
      </div>
      <span className="small muted">{unit}</span>
    </div>
  );
}
