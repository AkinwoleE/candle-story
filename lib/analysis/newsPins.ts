import type { Candle, Moment, NewsItem } from "../types";

export interface NewsPin {
  time: number;
  price: number;
  headline: NewsItem;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

/** ±12h on a 7-day window, scaled with the length of the tape. */
export function newsPadMs(windowMs: number): number {
  const span = windowMs > 0 ? windowMs : WEEK_MS;
  return Math.round(12 * HOUR_MS * (span / WEEK_MS));
}

export function significantDumps(candles: Candle[], moments: Moment[]): { time: number; price: number; severity: number }[] {
  const reds = candles
    .map((candle) => ({
      time: candle.time,
      price: candle.low,
      ret: candle.open ? (candle.close - candle.open) / candle.open : 0,
    }))
    .filter((candle) => candle.ret < 0);
  const worst = reds.length ? Math.min(...reds.map((candle) => candle.ret)) : 0;
  const marked = moments
    .filter((moment) => moment.kind === "drop" || moment.kind === "drawdown")
    .map((moment) => ({
      time: moment.time,
      price: moment.price,
      severity: Math.abs(moment.changePct) + (moment.kind === "drop" ? 5 : 0),
    }));
  const extra = reds
    .filter((candle) => candle.ret <= -0.008 && worst < 0 && candle.ret <= worst * 0.55)
    .map((candle) => ({ time: candle.time, price: candle.price, severity: Math.abs(candle.ret) * 100 }));
  const merged: { time: number; price: number; severity: number }[] = [];
  for (const item of [...marked, ...extra].sort((a, b) => b.severity - a.severity)) {
    if (merged.some((kept) => Math.abs(kept.time - item.time) < 6 * HOUR_MS / 1000)) continue;
    merged.push(item);
  }
  return merged;
}

function mentions(title: string, words: string[]): boolean {
  const text = title.toLowerCase();
  return words.some((word) => word.length >= 3 && text.includes(word.toLowerCase()));
}

function relevance(item: NewsItem, symbol: string, name: string, categories: string[]): number {
  if (mentions(item.title, [symbol, name])) return 3;
  if (mentions(item.title, categories)) return 2;
  return 1;
}

/**
 * One headline per significant dump, the closest strong match inside the pad.
 * Token and category mentions outrank a generic CoinGecko item. Nothing in range means no card.
 */
export function matchNewsToDumps(input: {
  candles: Candle[];
  moments: Moment[];
  news: NewsItem[];
  symbol: string;
  name: string;
  categories: string[];
  windowMs: number;
  limit?: number;
}): NewsPin[] {
  const pad = newsPadMs(input.windowMs);
  const limit = input.limit ?? 4;
  const ranked = input.news.map((item, index) => ({ item, index }));
  const used = new Set<string>();
  const pins: NewsPin[] = [];
  for (const dump of significantDumps(input.candles, input.moments)) {
    const at = dump.time * 1000;
    const nearby = ranked
      .filter(({ item }) => Math.abs(item.publishedAt - at) <= pad)
      .sort((a, b) => {
        const score = relevance(b.item, input.symbol, input.name, input.categories) - relevance(a.item, input.symbol, input.name, input.categories);
        if (score) return score;
        const distance = Math.abs(a.item.publishedAt - at) - Math.abs(b.item.publishedAt - at);
        if (distance) return distance;
        return a.index - b.index;
      });
    const hit = nearby.find(({ item }) => !used.has(item.title.toLowerCase()));
    if (!hit) continue;
    used.add(hit.item.title.toLowerCase());
    pins.push({ time: dump.time, price: dump.price, headline: hit.item });
    if (pins.length >= limit) break;
  }
  return pins.sort((a, b) => a.time - b.time);
}
