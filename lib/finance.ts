// The finance card. The finance app shares totals only (never transactions) through one private
// link that needs FINANCE_SUMMARY_KEY. Until that's set up, the card just links to the app.
export type FinanceSummary = { month: string; left_to_spend: number; spent: number; budget: number; saved: number; to_check: number };

export const FINANCE_URL = process.env.FINANCE_APP_URL || "https://finance-app-taupe-eight.vercel.app";

export async function financeSummary(): Promise<FinanceSummary | null> {
  const key = process.env.FINANCE_SUMMARY_KEY;
  if (!key) return null;
  try {
    const res = await fetch(`${FINANCE_URL}/api/dashboard-summary`, {
      headers: { Authorization: `Bearer ${key}` },
      next: { revalidate: 600 },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function gbp(n: number) {
  return n.toLocaleString("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
}
