// Food search (Open Food Facts, a free public food database with good UK brand coverage).
// The parsing and maths are pure functions so they can be tested; searchFoods() does the fetch.

export type Food = { code: string; name: string; brand: string; kcal100: number; protein100: number | null; servingG: number | null };

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);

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
    brand: String(p?.brands ?? "").split(",")[0].trim(),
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

async function search(q: string, ukOnly: boolean): Promise<Food[]> {
  const params = new URLSearchParams({ search_terms: q, search_simple: "1", json: "1", page_size: "24", sort_by: "unique_scans_n", fields: FIELDS });
  if (ukOnly) params.set("countries_tags_en", "united-kingdom");
  const r = await fetch(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, {
    headers: { "User-Agent": "PersonalDashboard/1.0 (private food diary)" },
    signal: AbortSignal.timeout(12000),
    next: { revalidate: 86400 },
  });
  if (!r.ok) throw new Error(`Food search failed (${r.status})`);
  return parseSearch(await r.json());
}

/** Searches UK products first, then the whole database if that finds little. */
export async function searchFoods(q: string): Promise<Food[]> {
  const term = q.trim().slice(0, 80);
  if (!term) return [];
  const uk = await search(term, true);
  if (uk.length >= 6) return uk.slice(0, 15);
  const all = await search(term, false);
  const keys = new Set(uk.map((f) => f.code));
  return [...uk, ...all.filter((f) => !keys.has(f.code))].slice(0, 15);
}
