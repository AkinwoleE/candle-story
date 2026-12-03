import { formatCompact, formatMultiple, formatPct, formatPrice, formatRangeLabel, formatStamp, shortWallet } from "./format";
import type { Story } from "./types";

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
  return `Largest net sellers of ${story.token.symbol} in swaps Helius returned for this window: ${top}. Shares are of the parsed sell flow, valued with the CoinGecko price. Data by CoinGecko.`;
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
