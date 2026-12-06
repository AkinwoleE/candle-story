import { formatCompact, formatMultiple, formatPct, formatPrice, formatRangeLabel, formatStamp, shortWallet } from "./format";
import type { CategoryMove, Story } from "./types";

export const NO_SOLANA_SELLERS =
  "This token has no Solana mint on CoinGecko, so wallet-level sellers aren't available.";

export function describeMove(input: {
  symbol: string;
  tokenPct: number;
  benchmark: { symbol: string; changePct: number | null };
  categories: Pick<CategoryMove, "name" | "changePct" | "correlation">[];
}): string {
  const named = input.categories.filter((category) => category.changePct != null);
  const bench =
    input.benchmark.changePct != null
      ? `${input.benchmark.symbol} ${input.benchmark.changePct.toFixed(1)}%`
      : input.benchmark.symbol;
  if (!named.length) {
    return `${input.symbol} finished ${input.tokenPct.toFixed(1)}% while ${bench} moved over the same window. Category baskets didn't come back, so the sector gap isn't measurable. Headlines from around the same time stay beside the price.`;
  }
  const widest = named.reduce((best, category) =>
    Math.abs(input.tokenPct - (category.changePct ?? 0)) > Math.abs(input.tokenPct - (best.changePct ?? 0)) ? category : best,
  );
  const widestGap = input.tokenPct - (widest.changePct ?? 0);
  const sameWay =
    input.tokenPct === 0 ||
    (widest.changePct ?? 0) === 0 ||
    Math.sign(input.tokenPct) === Math.sign(widest.changePct ?? 0);
  const parts = named.map((category) => {
    const gap = input.tokenPct - (category.changePct ?? 0);
    const corr = category.correlation != null ? `, r ${category.correlation.toFixed(2)}` : "";
    return `${category.name} ${category.changePct!.toFixed(1)}% (${gap >= 0 ? "+" : ""}${gap.toFixed(1)} pts vs the token${corr})`;
  });
  const reading = !sameWay
    ? `${input.symbol} finished ${input.tokenPct.toFixed(1)}% and ${widest.name} finished ${(widest.changePct ?? 0).toFixed(1)}%, so the signs disagree.`
    : Math.abs(widestGap) <= 8
      ? `The widest gap is ${widestGap.toFixed(1)} pts versus ${widest.name}, and the signs agree, close enough to read as a sector-wide move.`
      : `${input.symbol} and ${widest.name} differ by ${widestGap.toFixed(1)} pts, the widest gap on this tape.`;
  return `${input.symbol} ${input.tokenPct.toFixed(1)}%. Baskets: ${parts.join("; ")}. ${bench} on the same window. ${reading} Headlines from around the same time stay in the clue column.`;
}

export function headlineBlurb(story: Story): string {
  const h = story.headline;
  const direction = h.changePct < 0 ? "fell" : h.changePct > 0 ? "rose" : "closed flat";
  const magnitude = `${Math.abs(h.changePct).toFixed(1)}%`;
  const highBit =
    h.changePct < 0 && h.highToEndPct < -8
      ? ` From the high inside the window it is ${formatPct(h.highToEndPct)}.`
      : "";
  const vol =
    h.volumeRatio != null
      ? `Average 24h volume was ${formatCompact(h.volume)}, ${formatMultiple(h.volumeRatio)} the prior window of the same length.`
      : `Average 24h volume was ${formatCompact(h.volume)}.`;
  return `${story.token.name} (${story.token.symbol}) ${direction} ${magnitude} from ${formatPrice(h.priceStart)} to ${formatPrice(h.price)} over ${formatRangeLabel(story.window.from, story.window.to)}.${highBit} ${vol} Market cap at the close was ${formatCompact(h.marketCap)}, ${formatPct(h.athDistancePct)} from the ${formatPrice(h.ath)} all-time high. Data by CoinGecko.`;
}

export function chartBlurb(story: Story): string {
  if (!story.moments.length) {
    return `Price and 24h volume across ${formatRangeLabel(story.window.from, story.window.to)}. No single candle stood out. Data by CoinGecko.`;
  }
  const bits = story.moments.map((moment) => `${moment.title} at ${formatStamp(moment.time * 1000)}: ${moment.detail}`);
  return `Marked turns in ${story.token.symbol}, read off the candles. ${bits.join(" ")} Data by CoinGecko.`;
}

export function sellersBlurb(story: Story): string {
  if (story.sellers.status !== "ready" || !story.sellers.rows.length) {
    return story.sellers.reason ?? "On-chain sellers were not available for this story.";
  }
  const top = story.sellers.rows
    .slice(0, 3)
    .map((row) => `${shortWallet(row.wallet)} sold ${formatCompact(row.soldUsd)} (${row.pctOfVolume.toFixed(1)}% of parsed sell flow)`)
    .join("; ");
  const slice = story.sellers.reason ? `${story.sellers.reason} ` : "";
  return `${slice}Largest net sellers: ${top}. Data by CoinGecko.`;
}

export function newsBlurb(story: Story): string {
  if (story.news.status !== "ready" || !story.news.items.length) {
    return story.news.reason ?? "No headlines were returned for this window.";
  }
  const lines = story.news.items
    .slice(0, 4)
    .map((item) => `${item.source}: “${item.title}” (${formatStamp(item.publishedAt)})`)
    .join(" ");
  return `Headlines published around the same time as this ${story.token.symbol} window. They are context, listed beside the move. ${lines} Data by CoinGecko.`;
}

export function movedBlurb(story: Story): string {
  return `${story.movedWith.read} Data by CoinGecko.`;
}
