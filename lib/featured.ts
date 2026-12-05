import { buildLiveStory } from "./live";
import { buildMockStory } from "./mock";
import { mockReason } from "./story";
import type { Story } from "./types";

const FEATURED: { q: string; id: string; range: "7d" } = { q: "BTC", id: "bitcoin", range: "7d" };

/** Landing preview. Live Bitcoin when CoinGecko is configured, otherwise the BTC fixture. */
export async function loadFeaturedStory(): Promise<Story> {
  const reason = mockReason();
  if (!reason) {
    try {
      return await buildLiveStory(FEATURED);
    } catch {
      return buildMockStory(FEATURED, "no-key");
    }
  }
  return buildMockStory(FEATURED, reason);
}
