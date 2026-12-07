import assert from "node:assert/strict";
import test from "node:test";
import { detectMoments } from "../lib/analysis/moments.ts";
import { buildMarkup } from "../lib/analysis/markup.ts";
import { buildMockStory } from "../lib/data/mock.ts";
import { NO_SOLANA_SELLERS } from "../lib/content/narrative.ts";
import { templatePost } from "../lib/content/post.ts";
import { frameAt, momentFractions, totalMs } from "../lib/export/plan.ts";
import type { Candle } from "../lib/types.ts";

function candle(time: number, open: number, close: number, volume: number): Candle {
  return { time, open, high: Math.max(open, close), low: Math.min(open, close), close, volume };
}

test("moments mark the drop, the pump, the volume spike, and the drawdown", () => {
  const candles: Candle[] = [];
  for (let i = 0; i < 30; i++) {
    const open = 100 - i * 0.2;
    candles.push(candle(1_700_000_000 + i * 3600, open, open - 0.1, 100));
  }
  candles[4] = candle(candles[4].time, 90, 110, 120);
  candles[12] = candle(candles[12].time, 100, 70, 140);
  candles[18] = candle(candles[18].time, 80, 78, 900);
  const moments = detectMoments(candles);
  const kinds = moments.map((moment) => moment.kind);
  assert.ok(kinds.includes("pump"));
  assert.ok(kinds.includes("drop"));
  assert.ok(kinds.includes("volume"));
  assert.equal(moments.find((moment) => moment.kind === "drop")?.time, candles[12].time);
  assert.equal(moments.find((moment) => moment.kind === "volume")?.time, candles[18].time);
});

test("BONK sample story fills every section and credits CoinGecko", () => {
  const story = buildMockStory({ q: "BONK", range: "7d" }, "flag");
  assert.equal(story.source, "mock");
  assert.equal(story.token.symbol, "BONK");
  assert.ok(story.headline.changePct < -20);
  assert.ok((story.headline.volumeRatio ?? 0) > 1.3);
  assert.ok(story.candles.length > 100);
  assert.ok(story.moments.length >= 3);
  const drop = story.moments.find((moment) => moment.kind === "drop");
  assert.ok(drop && drop.changePct < -8, `expected a real down candle, got ${drop?.changePct}`);
  assert.ok(story.sellers.rows.length >= 3);
  assert.ok(Math.abs(story.sellers.rows.reduce((sum, row) => sum + row.pctOfVolume, 0) - 100) < 0.2);
  assert.ok(story.news.items.length >= 2);
  assert.match(story.blurbs.news, /around the same time/i);
  assert.doesNotMatch(story.blurbs.news, /caused|because of the headline/i);
  assert.ok(story.movedWith.categories.length >= 2);
  assert.ok(story.movedWith.overlay.length > 10);
  assert.match(story.post.caption, /Data by CoinGecko/);
  assert.ok(story.post.thread.every((line) => line.length <= 280));
  assert.equal(story.token.mint, "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263");
});

test("BTC sample is Bitcoin, skips Solana sellers, and marks the tape", () => {
  const story = buildMockStory({ q: "BTC", id: "bitcoin", range: "7d" }, "flag");
  assert.equal(story.token.symbol, "BTC");
  assert.equal(story.token.name, "Bitcoin");
  assert.equal(story.token.chain, "other");
  assert.equal(story.token.mint, null);
  assert.equal(story.sellers.status, "unavailable");
  assert.equal(story.sellers.rows.length, 0);
  assert.equal(story.sellers.reason, NO_SOLANA_SELLERS);
  assert.ok(story.news.items.some((item) => /bitcoin/i.test(item.title)));
  assert.ok(story.movedWith.categories.length >= 1);
  const markup = buildMarkup(story.candles);
  const last = story.candles[story.candles.length - 1].close;
  assert.ok(markup.blocks.length >= 1);
  assert.ok(markup.resistance && markup.resistance.price > last);
  assert.ok(markup.support && markup.support.price < last);
  assert.equal(markup.liquidations.source, "estimated");
  assert.match(markup.liquidations.note, /Estimated liquidation levels/);
  assert.match(story.blurbs.headline, /Bitcoin \(BTC\)/);
});

test("mint search resolves WIF and an unknown query fails clearly", () => {
  const wif = buildMockStory({ q: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", range: "24h" }, "no-key");
  assert.equal(wif.token.symbol, "WIF");
  assert.match(wif.notice ?? "", /CoinGecko key/);
  assert.throws(() => buildMockStory({ q: "not-a-coin", range: "7d" }, "flag"), /BONK, WIF, POPCAT, SOL/);
});

test("template thread stays inside a post and keeps the credit", () => {
  const story = buildMockStory({ q: "sol", id: "solana", range: "30d" }, "flag");
  const post = templatePost(story);
  assert.ok(post.thread.length >= 4);
  assert.ok(post.thread.some((line) => line.includes("Data by CoinGecko")));
  assert.ok(post.thread.every((line) => line.length <= 280));
});

test("video plan pauses on each marked fraction and ends after the card", () => {
  const times = Array.from({ length: 11 }, (_, index) => index * 100);
  const fractions = momentFractions(times, [250, 700]);
  assert.equal(fractions.length, 2);
  const held = new Set<number>();
  const total = totalMs(fractions.length);
  for (let elapsed = 0; elapsed <= total; elapsed += 50) {
    const frame = frameAt(elapsed, fractions);
    if (frame.holdIndex != null) held.add(frame.holdIndex);
    assert.ok(frame.progress >= 0 && frame.progress <= 1);
  }
  assert.deepEqual([...held], [0, 1]);
  assert.equal(frameAt(0, fractions).phase, "intro");
  assert.equal(frameAt(total - 100, fractions).phase, "end");
  assert.equal(frameAt(total + 10, fractions).done, true);
});
