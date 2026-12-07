import { formatCompact, formatMultiple, formatPct, formatPrice, formatStamp, shortWallet } from "../format";
import type { Story } from "../types";

function clip(text: string, max = 270): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const sentences = clean.match(/[^.!?]+[.!?]+/g) ?? [];
  let out = "";
  for (const sentence of sentences) {
    const next = `${out}${sentence}`.trim();
    if (next.length > max) break;
    out = `${next} `;
  }
  if (out.trim().length > 40) return out.trim();
  const cut = clean.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > 40 ? cut.slice(0, space) : cut).trim();
}

export function templatePost(story: Story): { caption: string; thread: string[] } {
  const h = story.headline;
  const symbol = story.token.symbol;
  const windowName = story.window.label;
  const vol =
    h.volumeRatio != null
      ? `24h volume averaged ${formatMultiple(h.volumeRatio)} the prior window (${formatCompact(h.volume)}).`
      : `24h volume averaged ${formatCompact(h.volume)}.`;

  const lead = clip(
    `${symbol} ${formatPct(h.changePct)} over ${windowName}. ${formatPrice(h.priceStart)} → ${formatPrice(h.price)}. Mcap ${formatCompact(h.marketCap)}. ${formatPct(h.athDistancePct)} vs ATH ${formatPrice(h.ath)}.`,
  );

  const volume = clip(`${symbol} volume: ${vol} High inside the window ${formatPrice(h.windowHigh)}, low ${formatPrice(h.windowLow)}.`);

  const turns = story.moments.length
    ? story.moments.map((moment) => clip(`${moment.title} (${formatStamp(moment.time * 1000)}): ${moment.detail}`))
    : [clip(`${symbol} didn't print a standout candle in this window.`)];

  const basket = clip(story.movedWith.read);

  const sellerLine =
    story.sellers.status === "ready" && story.sellers.rows.length
      ? clip(
          `Largest net sellers in the parsed ${symbol} swaps: ${story.sellers.rows
            .slice(0, 3)
            .map((row) => `${shortWallet(row.wallet)} ${formatCompact(row.soldUsd)} (${row.pctOfVolume.toFixed(0)}%)`)
            .join(", ")}.`,
        )
      : clip(story.sellers.reason ?? "No on-chain seller sample for this window.");

  const news = clip(
    story.news.items.length
      ? `Around the same time: ${story.news.items
          .slice(0, 2)
          .map((item) => `${item.source} — ${item.title}`)
          .join(" · ")}. Headlines are context beside the move.`
      : "No headlines landed in the sources for this window.",
  );

  const credit = clip(`Data by CoinGecko. Built with Candle Story.`);

  const thread = [lead, volume, ...turns, basket, sellerLine, news, credit].filter((line) => line.length > 0);
  const caption = clip(
    [lead, vol, story.moments[0] ? story.moments.map((m) => m.title).join(", ") + "." : "", "Data by CoinGecko."].join(
      " ",
    ),
    500,
  );

  return { caption, thread };
}

export function ensureCredit(text: string): string {
  if (text.toLowerCase().includes("data by coingecko")) return text;
  return `${text.trim()}\n\nData by CoinGecko.`;
}
