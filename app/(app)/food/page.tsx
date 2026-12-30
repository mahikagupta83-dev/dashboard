import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { dayEnergy, foodLog, recentFoods } from "@/lib/data";
import { niceDate, todayISO } from "@/lib/dates";
import { Suspense } from "react";

import { SearchBox } from "@/components/SearchBox";
import { Progress } from "@/components/Charts";
import { CALORIE_TARGET, searchFoods, type Food } from "@/lib/food";
import { estimateFood, foodGuessReady } from "@/lib/foodguess";
import { requireUser } from "@/lib/session";
import { addFood, addFoodManual, deleteFood } from "../actions";

function AddForm({ f, grams, portion = false }: { f: Pick<Food, "name" | "brand" | "kcal100" | "protein100">; grams: number; portion?: boolean }) {
  if (portion) {
    return (
      <form action={addFood} className="inline food-add">
        <input type="hidden" name="name" value={f.name} />
        <input type="hidden" name="brand" value={f.brand} />
        <input type="hidden" name="kcal100" value={f.kcal100} />
        {f.protein100 != null && <input type="hidden" name="protein100" value={f.protein100} />}
        <input type="hidden" name="grams" value="100" />
        <input type="hidden" name="portion" value="1" />
        <button type="submit" className="small">Add again</button>
      </form>
    );
  }
  return (
    <form action={addFood} className="inline food-add">
      <input type="hidden" name="name" value={f.name} />
      <input type="hidden" name="brand" value={f.brand} />
      <input type="hidden" name="kcal100" value={f.kcal100} />
      {f.protein100 != null && <input type="hidden" name="protein100" value={f.protein100} />}
      <label className="sr" htmlFor={`g-${f.name}-${f.brand}-${f.kcal100}`}>Grams of {f.name}</label>
      <input id={`g-${f.name}-${f.brand}-${f.kcal100}`} name="grams" type="number" inputMode="decimal" min="1" max="5000" step="any" defaultValue={grams} aria-describedby="grams-hint" />
      <span className="small muted">g</span>
      <button type="submit" className="small">Add</button>
    </form>
  );
}

function FoodList({ foods }: { foods: Food[] }) {
  return (
    <ul className="list food-list">
      {foods.map((f) => (
        <li key={f.code || `${f.name}-${f.brand}`}>
          <div>
            <b>{f.name}</b>{f.brand && <span className="muted"> · {f.brand}</span>}
            <div className="small muted">
              {f.kcal100} kcal per 100 g{f.protein100 != null && ` · ${f.protein100} g protein`}
              {f.servingG && ` · a portion is ${f.servingG} g (${Math.round((f.kcal100 * f.servingG) / 100)} kcal)`}
            </div>
          </div>
          <AddForm f={f} grams={f.servingG ?? 100} />
        </li>
      ))}
    </ul>
  );
}

export default async function FoodPage({ searchParams }: { searchParams: Promise<{ q?: string; ask?: string }> }) {
  await requireUser();
  if (!hasDatabase()) return <NotReady />;
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const canAsk = foodGuessReady();
  let guesses: Food[] = [];
  const today = todayISO();
  const [log, recent, energy] = await Promise.all([foodLog(today), recentFoods(), dayEnergy(today)]);
  let results: Food[] = [];
  let error = "";
  if (q) {
    try {
      results = await searchFoods(q);
    } catch {
      error = "The food database didn’t answer.";
    }
    // Claude is the backup: automatically when nothing is found, or when asked.
    if (canAsk && (sp.ask === "1" || results.length === 0)) guesses = await estimateFood(q).catch(() => []);
  }
  const total = log.reduce((t, e) => t + e.kcal, 0);
  const protein = log.reduce((t, e) => t + (e.protein ?? 0), 0);
  const fromHealth = energy.healthEaten || null;
  return (
    <>
      <header>
        <h1>What did you eat?</h1>
        <p className="sub">{niceDate(today)}</p>
      </header>

      <section className="card">
        <Suspense>
          <SearchBox id="food-q" label="Search foods" placeholder="e.g. Pret falafel wrap, Tesco greek yogurt, banana" />
        </Suspense>
        <p className="small muted" id="grams-hint">Type what you ate, brands included. Change the grams if you had more or less, then tap Add.</p>
      </section>

      {q && (
        <section className="card">
          <div className="card-head"><span className="label">Results for “{q}”</span></div>
          {error && <p className="error">{error}</p>}
          {!error && results.length === 0 && <p className="muted">Not in the food database.</p>}
          <FoodList foods={results} />
          <p className="small muted">From Open Food Facts, a free public food database. Figures are as printed on the packs people have added.</p>
          {canAsk && guesses.length === 0 && results.length > 0 && <a className="small" href={`/food?q=${encodeURIComponent(q)}&ask=1`}>Not right? Ask Claude to estimate it</a>}
        </section>
      )}

      {q && guesses.length > 0 && (
        <section className="card">
          <div className="card-head"><span className="label">Claude’s estimate</span></div>
          <FoodList foods={guesses} />
          <p className="small muted">An estimate from published figures or typical recipes. Adjust the grams if your portion was different.</p>
        </section>
      )}

      <section className="card">
        <details open={Boolean(q) && results.length === 0 && guesses.length === 0}>
          <summary>Add it yourself</summary>
          <form action={addFoodManual} className="food-manual">
            <label className="field">What you had<input name="name" required defaultValue={q} placeholder="e.g. Gingerbread cappuccino, almond milk, large" /></label>
            <label className="field">Calories<input name="kcal" type="number" inputMode="numeric" min="0" max="5000" required /></label>
            <label className="field">Protein (g, optional)<input name="protein" type="number" inputMode="decimal" min="0" max="500" step="any" /></label>
            <button type="submit">Add</button>
          </form>
        </details>
      </section>

      <section className="card">
        <div className="card-head"><span className="label">Today</span><span className="small"><b>{energy.eaten.toLocaleString("en-GB")}</b> of {energy.goal.toLocaleString("en-GB")} kcal</span></div>
        <Progress value={energy.eaten} max={energy.goal} label="Calories eaten today" />
        <div className="energy">
          <div><span className="label">Eaten</span><b>{energy.eaten.toLocaleString("en-GB")}</b></div>
          <div><span className="label">Burnt moving</span><b>{energy.burnt.toLocaleString("en-GB")}</b></div>
          <div><span className="label">Goal</span><b>{energy.goal.toLocaleString("en-GB")}</b><span className="small muted">{CALORIE_TARGET.toLocaleString("en-GB")} + burnt</span></div>
          <div><span className="label">{energy.left >= 0 ? "Left" : "Over"}</span><b>{Math.abs(energy.left).toLocaleString("en-GB")}</b></div>
        </div>
        <a className="small" href="/fitness/week">See your calorie week</a>
        {log.length === 0 && <p className="muted">Nothing logged here yet today.</p>}
        <ul className="list food-list">
          {log.map((e) => (
            <li key={e.id}>
              <div>
                <b>{e.name}</b>{e.brand && <span className="muted"> · {e.brand}</span>}
                <div className="small muted">{e.portion ? "1 portion" : `${e.grams} g`} · {e.kcal} kcal{e.protein != null && ` · ${e.protein} g protein`}</div>
              </div>
              <form action={deleteFood}>
                <input type="hidden" name="id" value={e.id} />
                <button type="submit" className="ghost small" aria-label={`Remove ${e.name}`}>Remove</button>
              </form>
            </li>
          ))}
        </ul>
        {fromHealth != null && (
          <p className="small muted">Eaten includes {fromHealth.toLocaleString("en-GB")} kcal from Apple Health (MyFitnessPal). Log each meal in one place only so nothing counts twice.</p>
        )}
      </section>

      {recent.length > 0 && (
        <section className="card">
          <div className="card-head"><span className="label">Recent foods</span></div>
          <ul className="list food-list">
            {recent.map((e) => (
              <li key={e.id}>
                <div>
                  <b>{e.name}</b>{e.brand && <span className="muted"> · {e.brand}</span>}
                  <div className="small muted">{e.portion ? `${e.kcal} kcal a portion` : `${e.kcal100} kcal per 100 g`}</div>
                </div>
                <AddForm f={e} grams={e.grams} portion={e.portion} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
