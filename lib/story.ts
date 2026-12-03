import { hasCoinGeckoKey, searchCoins, getCoinByMint, solanaMintOf, CoinGeckoError } from "./coingecko";
import { buildMockStory, mockSearch } from "./mock";
import { buildLiveStory } from "./live";
import { isPreset } from "./range";
import type { SearchHit, Story, StoryQuery } from "./types";

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function mockReason(): "flag" | "no-key" | null {
  const flag = (process.env.MOCK_DATA ?? "").trim().toLowerCase();
  if (flag === "1" || flag === "true") return "flag";
  if (!hasCoinGeckoKey()) return "no-key";
  return null;
}

export function parseStoryQuery(url: URL): StoryQuery {
  const rangeRaw = url.searchParams.get("range") ?? "7d";
  if (!isPreset(rangeRaw)) throw new Error("Range must be 24h, 7d, 30d, or custom.");
  const q = (url.searchParams.get("q") ?? url.searchParams.get("id") ?? "bonk").trim();
  if (!q || q.length > 120) throw new Error("Enter a token name, symbol, or Solana mint.");
  return {
    q,
    id: url.searchParams.get("id"),
    range: rangeRaw,
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  };
}

export async function buildStory(input: StoryQuery): Promise<Story> {
  const reason = mockReason();
  if (reason) return buildMockStory(input, reason);
  return buildLiveStory(input);
}

export async function searchTokens(query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length > 120) return [];
  if (mockReason()) return mockSearch(q);
  if (!q) return [];
  if (MINT.test(q)) {
    try {
      const coin = await getCoinByMint(q);
      return [
        {
          id: coin.id,
          name: coin.name,
          symbol: coin.symbol.toUpperCase(),
          marketCapRank: null,
          thumb: coin.image?.thumb || coin.image?.small || null,
          mint: solanaMintOf(coin) ?? q,
        },
      ];
    } catch (error) {
      if (!(error instanceof CoinGeckoError) || error.status !== 404) throw error;
    }
  }
  const coins = await searchCoins(q);
  return coins.slice(0, 8).map((coin) => ({
    id: coin.id,
    name: coin.name,
    symbol: coin.symbol.toUpperCase(),
    marketCapRank: coin.market_cap_rank,
    thumb: coin.thumb || coin.large || null,
    mint: null,
  }));
}

