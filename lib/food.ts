/** Daily calorie goal (the owner asked for 1,500). */
export const CALORIE_TARGET = 1500;

// Food search (Open Food Facts, a free public food database with good UK brand coverage).
// The parsing and maths are pure functions so they can be tested; searchFoods() does the fetch.

export type Food = { code: string; name: string; brand: string; kcal100: number; protein100: number | null; servingG: number | null };

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);

/** Brands come as "Tesco, Tesco Finest" or ["xx:Tesco"]; keep the first, without the language tag. */
function brandOf(b: unknown): string {
  const first = Array.isArray(b) ? b[0] : String(b ?? "").split(",")[0];
  return String(first ?? "").replace(/^[a-z]{2}:/, "").trim();
}

/** One Open Food Facts product -> a Food, or null if it has no name or no calories. */
export function parseProduct(p: any): Food | null {
  const name = String(p?.product_name_en || p?.product_name || "").trim();
  const nut = p?.nutriments ?? {};
  let kcal = n(nut["energy-kcal_100g"]);
  if (kcal == null && n(nut["energy-kj_100g"]) != null) kcal = n(nut["energy-kj_100g"])! / 4.184;
  if (!name || kcal == null || kcal < 0 || kcal > 950) return null;
  const serving = n(p?.serving_quantity);
  return {
    code: String(p?.code ?? ""),
    name,
    brand: brandOf(p?.brands),
    kcal100: Math.round(kcal),
    protein100: n(nut.proteins_100g) == null ? null : Math.round(n(nut.proteins_100g)! * 10) / 10,
    servingG: serving && serving > 0 && serving < 2000 ? Math.round(serving) : null,
  };
}

/** Parse a search response, dropping unusable and repeated products. */
export function parseSearch(json: any): Food[] {
  const seen = new Set<string>();
  const out: Food[] = [];
  for (const p of json?.products ?? []) {
    const f = parseProduct(p);
    if (!f) continue;
    const key = `${f.name.toLowerCase()}|${f.brand.toLowerCase()}|${f.kcal100}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f);
  }
  return out;
}

/** Calories and protein for an amount in grams. */
export function forGrams(f: { kcal100: number; protein100: number | null }, grams: number) {
  return { kcal: Math.round((f.kcal100 * grams) / 100), protein: f.protein100 == null ? null : Math.round((f.protein100 * grams) / 10) / 10 };
}

const FIELDS = "code,product_name,product_name_en,brands,nutriments,serving_quantity";
const UA = { "User-Agent": "PersonalDashboard/1.0 (private food diary)" };

/** Shorter versions of a long search, for when every word must match: "a b c d e" -> "a b c d", "a b c". */
export function shorterQueries(q: string): string[] {
  const words = q.split(/\s+/).filter(Boolean);
  const out = [words.join(" ")];
  for (let n = words.length - 1; n >= 2; n--) out.push(words.slice(0, n).join(" "));
  return out.slice(0, 5);
}

// Open Food Facts' search service (fast; every word must match).
async function searchNew(q: string): Promise<Food[]> {
  const params = new URLSearchParams({ q, page_size: "24", fields: FIELDS });
  const r = await fetch(`https://search.openfoodfacts.org/search?${params}`, { headers: UA, signal: AbortSignal.timeout(8000), next: { revalidate: 86400 } });
  if (!r.ok) throw new Error(`Food search failed (${r.status})`);
  return parseSearch({ products: (await r.json()).hits });
}

// The older search (slower and sometimes busy), used if the new one fails.
async function searchOld(q: string): Promise<Food[]> {
  const params = new URLSearchParams({ search_terms: q, search_simple: "1", json: "1", page_size: "24", sort_by: "unique_scans_n", fields: FIELDS });
  const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, { headers: UA, signal: AbortSignal.timeout(10000), next: { revalidate: 86400 } });
  if (!r.ok) throw new Error(`Food search failed (${r.status})`);
  return parseSearch(await r.json());
}

/** Finds foods; if nothing matches every word, tries with fewer words. */
export async function searchFoods(q: string): Promise<Food[]> {
  const term = q.trim().replace(/\s+/g, " ").slice(0, 80);
  if (term.length < 2) return [];
  try {
    for (const t of shorterQueries(term)) {
      const found = await searchNew(t);
      if (found.length) return found.slice(0, 15);
    }
    return [];
  } catch {
    return (await searchOld(term)).slice(0, 15);
  }
}

/** Claude's estimates come back as JSON: [{"name","brand","grams","kcal","protein"}] for one typical portion.
 *  Turned into Foods (per 100 g) so they can be added like any search result. */
export function parseEstimate(text: string | null): Food[] {
  if (!text) return [];
  const m = text.match(/\[[\s\S]*\]/);
  if (!m) return [];
  let arr: any[];
  try {
    arr = JSON.parse(m[0]);
  } catch {
    return [];
  }
  const out: Food[] = [];
  for (const [i, e] of (Array.isArray(arr) ? arr : []).slice(0, 4).entries()) {
    const grams = n(e?.grams);
    const kcal = n(e?.kcal);
    const name = String(e?.name ?? "").trim().slice(0, 120);
    if (!name || !grams || grams <= 0 || grams > 3000 || kcal == null || kcal < 0 || kcal > 5000) continue;
    const protein = n(e?.protein);
    out.push({
      code: `claude-${i}`,
      name,
      brand: String(e?.brand ?? "").trim().slice(0, 60),
      kcal100: Math.round((kcal * 100) / grams),
      protein100: protein == null ? null : Math.round(((protein * 100) / grams) * 10) / 10,
      servingG: Math.round(grams),
    });
  }
  return out;
}

/** The day's calorie budget. The goal starts at CALORIE_TARGET and grows by what Apple Health says you
 *  burnt moving (active energy, which includes workouts). Food logged on the site counts unless it has
 *  already gone to Apple Health before Health's figure was last read (then it's inside that figure). */
export function energyBudget(o: {
  healthEaten: number | null;
  healthReadAt: string | null;
  foods: { kcal: number; protein: number | null; sentToHealthAt: string | null }[];
  active: number | null;
  base?: number;
}) {
  const readAt = o.healthReadAt ? Date.parse(o.healthReadAt) : null;
  const counted = o.foods.filter((f) => !f.sentToHealthAt || readAt === null || Date.parse(f.sentToHealthAt) >= readAt);
  const siteEaten = counted.reduce((t, f) => t + f.kcal, 0);
  const eaten = (o.healthEaten ?? 0) + siteEaten;
  const burnt = Math.max(0, o.active ?? 0);
  const goal = (o.base ?? CALORIE_TARGET) + burnt;
  const siteProtein = counted.reduce((t, f) => t + (f.protein ?? 0), 0);
  return { eaten, siteEaten, siteProtein, healthEaten: o.healthEaten ?? 0, burnt, goal, left: goal - eaten, net: eaten - burnt };
}
