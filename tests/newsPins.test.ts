import assert from "node:assert/strict";
import test from "node:test";
import { buildMockStory } from "../lib/data/mock.ts";
import { matchNewsToDumps, newsPadMs } from "../lib/analysis/newsPins.ts";
import type { Candle, Moment, NewsItem } from "../lib/types.ts";

function candle(index: number, open: number, close: number): Candle {
  return { time: 1_700_000_000 + index * 3600, open, high: Math.max(open, close), low: Math.min(open, close), close, volume: 100 };
}

function item(title: string, hoursFromDump: number, index = 0): NewsItem {
  return {
    title,
    url: "https://www.coingecko.com/",
    source: "Desk",
    publishedAt: (1_700_000_000 + 10 * 3600) * 1000 + hoursFromDump * 3600 * 1000 + index,
    placement: "inside",
  };
}

test("a 7-day window uses a 12-hour pad and a day scales down", () => {
  assert.equal(newsPadMs(7 * 24 * 3600 * 1000), 12 * 3600 * 1000);
  assert.equal(newsPadMs(24 * 3600 * 1000), Math.round((12 * 3600 * 1000) / 7));
});

test("the headline nearest a dump prefers the token, then category, then list order", () => {
  const candles = Array.from({ length: 20 }, (_, index) => candle(index, 100, 100));
  candles[10] = candle(10, 100, 80);
  const moments: Moment[] = [
    { id: "drop-1", time: candles[10].time, kind: "drop", title: "Largest down candle", detail: "", price: 80, changePct: -20 },
  ];
  const generic = item("Markets are mixed into the weekend", 1, 0);
  const category = item("Layer 1 baskets cool after a fast hour", 2, 1);
  const token = item("Bitcoin slides with the hourly candle", 6, 5);
  const far = item("Bitcoin set a record last month", 30, 0);
  const pins = matchNewsToDumps({
    candles,
    moments,
    news: [generic, category, token, far],
    symbol: "BTC",
    name: "Bitcoin",
    categories: ["Layer 1"],
    windowMs: 7 * 24 * 3600 * 1000,
  });
  assert.equal(pins.length, 1);
  assert.equal(pins[0].headline.title, token.title);
  assert.equal(pins[0].time, candles[10].time);
});

test("a dump with no headline inside the pad gets no card", () => {
  const candles = [candle(0, 100, 100), candle(1, 100, 70)];
  const moments: Moment[] = [
    { id: "drop-1", time: candles[1].time, kind: "drop", title: "Largest down candle", detail: "", price: 70, changePct: -30 },
  ];
  const pins = matchNewsToDumps({
    candles,
    moments,
    news: [item("Bitcoin crashes", 40)],
    symbol: "BTC",
    name: "Bitcoin",
    categories: [],
    windowMs: 7 * 24 * 3600 * 1000,
  });
  assert.equal(pins.length, 0);
});

test("the Bitcoin sample pins a headline on a dump", () => {
  const story = buildMockStory({ q: "BTC", id: "bitcoin", range: "7d" }, "flag");
  const pins = matchNewsToDumps({
    candles: story.candles,
    moments: story.moments,
    news: story.news.items,
    symbol: story.token.symbol,
    name: story.token.name,
    categories: story.movedWith.categories.map((category) => category.name),
    windowMs: story.window.to - story.window.from,
  });
  assert.ok(pins.length >= 1);
  assert.match(pins[0].headline.title, /bitcoin/i);
  assert.doesNotMatch(pins.map((pin) => pin.headline.title).join(" "), /caused|because/i);
});
