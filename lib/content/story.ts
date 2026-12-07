import { CoinGeckoError, getCoin, getCoinByMint, hasCoinGeckoKey, looksLikeCoinId, searchCoins, solanaMintOf } from "../data/coingecko";
import { buildLiveStory } from "../data/live";
import { buildMockStory, mockSearch } from "../data/mock";
import { OPENAI_LIMIT } from "../rateLimit";
import { isPreset } from "../range";
import type { SearchHit, Story, StoryQuery } from "../types";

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
  const q = (url.searchParams.get("q") ?? url.searchParams.get("id") ?? "bitcoin").trim();
  if (!q || q.length > 120) throw new Error("Enter a token name, symbol, or mint address.");
  return {
    q,
    id: url.searchParams.get("id"),
    range: rangeRaw,
    from: url.searchParams.get("from"),
    to: url.searchParams.get("to"),
  };
}

export async function buildStory(input: StoryQuery, actor = "local", draftLimit = OPENAI_LIMIT.limit): Promise<Story> {
  const reason = mockReason();
  if (reason) return buildMockStory(input, reason);
  return buildLiveStory(input, actor, draftLimit);
}

export async function searchTokens(query: string): Promise<SearchHit[]> {
  const q = query.trim();
  if (q.length > 120) return [];
  if (mockReason()) return mockSearch(q);
  if (!q) return [];
  if (looksLikeCoinId(q)) {
    try {
      const coin = await getCoin(q.toLowerCase());
      const exact: SearchHit = {
        id: coin.id,
        name: coin.name,
        symbol: coin.symbol.toUpperCase(),
        marketCapRank: null,
        thumb: coin.image?.thumb || coin.image?.small || null,
        mint: solanaMintOf(coin),
      };
      const rest = (await searchCoins(q).catch(() => [])).filter((hit) => hit.id !== coin.id).slice(0, 7);
      return [
        exact,
        ...rest.map((hit) => ({
          id: hit.id,
          name: hit.name,
          symbol: hit.symbol.toUpperCase(),
          marketCapRank: hit.market_cap_rank,
          thumb: hit.thumb || hit.large || null,
          mint: null,
        })),
      ];
    } catch (error) {
      if (!(error instanceof CoinGeckoError) || error.status !== 404) throw error;
    }
  }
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

