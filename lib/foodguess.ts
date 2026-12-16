import { askClaude, claudeConfigured } from "@/lib/claude";
import { parseEstimate, type Food } from "@/lib/food";

export const foodGuessReady = claudeConfigured;

/** Asks Claude for calorie estimates when the food database has nothing (e.g. a café drink). */
export async function estimateFood(q: string): Promise<Food[]> {
  const text = await askClaude(
    "You estimate nutrition for a UK food diary. Use published UK figures for chains and brands when you know them, otherwise typical values. " +
      'Answer with only a JSON array of 1 to 3 options, most likely first: [{"name": string, "brand": string, "grams": number (one typical portion, ml counts as g for drinks), "kcal": number (for that portion), "protein": number (g, for that portion)}].',
    `What I ate: ${q.slice(0, 200)}`,
    500,
    "claude-haiku-5-5",
  );
  return parseEstimate(text);
}
