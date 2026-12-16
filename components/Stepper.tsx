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
    el.value = String(decimal ? Math.round(v * 100) / 100 : Math.round(v));
  };
  return (
    <div className="stepper">
      <label htmlFor={id} className="small muted">{label}</label>
      <div className="stepper-row">
        <button type="button" className="step" aria-label={`Less ${label}`} onClick={() => bump(-step)}>−</button>
        <input ref={ref} id={id} name={name} inputMode={decimal ? "decimal" : "numeric"} defaultValue={defaultValue} aria-label={label} />
        <button type="button" className="step" aria-label={`More ${label}`} onClick={() => bump(step)}>+</button>
      </div>
      <span className="small muted">{unit}</span>
    </div>
  );
}
