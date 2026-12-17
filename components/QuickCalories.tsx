"use client";

import { useEffect, useState } from "react";

import { addFoodManual } from "@/app/(app)/actions";

/** Today's quick calories box: type a number, tap Add, and it goes in today's food log as "Quick add". */
export function QuickCalories() {
  const [added, setAdded] = useState<number | null>(null);
  useEffect(() => {
    if (added == null) return;
    const t = setTimeout(() => setAdded(null), 2500);
    return () => clearTimeout(t);
  }, [added]);
  return (
    <form
      className="inline quick-kcal"
      action={async (f) => {
        const kcal = Number(f.get("kcal"));
        await addFoodManual(f);
        setAdded(kcal);
      }}
    >
      <label className="sr" htmlFor="kcal-quick">Calories to add</label>
      <input id="kcal-quick" name="kcal" type="number" inputMode="numeric" min="1" max="5000" required placeholder="Add calories" />
      <button type="submit">Add</button>
      {added != null && <span className="small book-added" role="status">Added {added.toLocaleString("en-GB")} kcal</span>}
    </form>
  );
}
