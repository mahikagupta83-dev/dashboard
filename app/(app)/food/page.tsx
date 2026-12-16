import { NotReady } from "@/components/NotReady";
import { hasDatabase } from "@/lib/db";
import { foodLog, healthDays, recentFoods } from "@/lib/data";
import { niceDate, todayISO } from "@/lib/dates";
import { searchFoods, type Food } from "@/lib/food";
import { addFood, deleteFood } from "../actions";

function AddForm({ f, grams }: { f: Pick<Food, "name" | "brand" | "kcal100" | "protein100">; grams: number }) {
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

export default async function FoodPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  if (!hasDatabase()) return <NotReady />;
  const q = ((await searchParams).q ?? "").trim();
  const today = todayISO();
  const [log, recent, health] = await Promise.all([foodLog(today), recentFoods(), healthDays(2)]);
  let results: Food[] = [];
  let error = "";
  if (q) {
    try {
      results = await searchFoods(q);
    } catch {
      error = "The food database didn’t answer. Try again in a moment.";
    }
  }
  const total = log.reduce((t, e) => t + e.kcal, 0);
  const protein = log.reduce((t, e) => t + (e.protein ?? 0), 0);
  const fromHealth = health.find((h) => h.day === today)?.calories ?? null;
  return (
    <>
      <header>
        <div className="label">Food · {niceDate(today)}</div>
        <h1>What did you eat?</h1>
      </header>

      <section className="card">
        <form className="inline" action="/food" method="get" role="search">
          <label className="sr" htmlFor="food-q">Search foods</label>
          <input id="food-q" name="q" defaultValue={q} placeholder="e.g. Pret falafel wrap, Tesco greek yogurt, banana" autoComplete="off" />
          <button type="submit">Search</button>
        </form>
        <p className="small muted" id="grams-hint">Type what you ate, brands included. Change the grams if you had more or less, then tap Add.</p>
      </section>

      {q && (
        <section className="card">
          <div className="card-head"><span className="label">Results for “{q}”</span></div>
          {error && <p className="error">{error}</p>}
          {!error && results.length === 0 && <p className="muted">Nothing found. Try fewer words, or the brand and one word (e.g. “Alpro oat”).</p>}
          <ul className="list food-list">
            {results.map((f) => (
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
          <p className="small muted">From Open Food Facts, a free public food database. Figures are as printed on the packs people have added.</p>
        </section>
      )}

      <section className="card">
        <div className="card-head"><span className="label">Today</span><span className="small"><b>{total.toLocaleString("en-GB")} kcal</b>{protein ? ` · ${Math.round(protein)} g protein` : ""}</span></div>
        {log.length === 0 && <p className="muted">Nothing logged here yet today.</p>}
        <ul className="list food-list">
          {log.map((e) => (
            <li key={e.id}>
              <div>
                <b>{e.name}</b>{e.brand && <span className="muted"> · {e.brand}</span>}
                <div className="small muted">{e.grams} g · {e.kcal} kcal{e.protein != null && ` · ${e.protein} g protein`}</div>
              </div>
              <form action={deleteFood}>
                <input type="hidden" name="id" value={e.id} />
                <button type="submit" className="ghost small" aria-label={`Remove ${e.name}`}>Remove</button>
              </form>
            </li>
          ))}
        </ul>
        {fromHealth != null && (
          <p className="small muted">Apple Health (MyFitnessPal) says {fromHealth.toLocaleString("en-GB")} kcal today. That’s counted separately, so log each meal in one place only.</p>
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
                  <div className="small muted">{e.kcal100} kcal per 100 g</div>
                </div>
                <AddForm f={e} grams={e.grams} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
