const NOISE = [
  "made-in-usa",
  "made in usa",
  "made-in-china",
  "made in china",
  "alleged-sec",
  "alleged sec",
  "portfolio",
  "holdings",
  "binance-alpha",
  "binance alpha",
];

export interface RankableCategory {
  id: string;
  name: string;
  market_cap?: number | null;
  correlation?: number | null;
}

export function categoryRelevance(category: RankableCategory, hints: { solana: boolean }): number {
  const id = category.id.toLowerCase();
  const name = category.name.toLowerCase();
  let score = Math.log10(Math.max(10, category.market_cap ?? 10));
  if (NOISE.some((noise) => id.includes(noise) || name.includes(noise))) score -= 40;
  if (hints.solana && (id.includes("solana") || name.includes("solana"))) score += 25;
  if (id.includes("meme") || name.includes("meme")) score += 12;
  if (id.includes("ecosystem") || name.includes("ecosystem")) score += 6;
  if (category.correlation != null) score += Math.abs(category.correlation) * 20;
  return score;
}

export function rankCategories<T extends RankableCategory>(categories: T[], hints: { solana: boolean }): T[] {
  return [...categories].sort((a, b) => categoryRelevance(b, hints) - categoryRelevance(a, hints));
}
