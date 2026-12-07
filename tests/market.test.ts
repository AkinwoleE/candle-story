import assert from "node:assert/strict";
import test from "node:test";
import { marketMood, sampleMarket } from "../lib/data/market.ts";

test("market mood blends the 24h market-cap change with top-100 breadth", () => {
  assert.deepEqual(marketMood(6, 100, 100), { score: 100, label: "Hot" });
  assert.deepEqual(marketMood(-6, 0, 100), { score: 0, label: "Risk-off" });
  const mid = marketMood(1.8, 61, 100);
  assert.equal(mid.score, 63);
  assert.equal(mid.label, "Firm");
});

test("the sample strip is CoinGecko-shaped and does not invent liquidations", () => {
  const sample = sampleMarket();
  assert.equal(sample.source, "sample");
  assert.equal(sample.trending.length, 5);
  assert.match(sample.mood.note, /CoinGecko/);
  assert.equal(sample.mood.score, marketMood(sample.marketCapChange24hPct, sample.top100Up, sample.top100Counted).score);
  assert.ok(sample.derivatives.openInterestUsd && sample.derivatives.volume24hUsd);
  assert.equal("liquidations" in sample, false);
});
