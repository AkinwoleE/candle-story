import assert from "node:assert/strict";
import test from "node:test";
import { rankCategories } from "../lib/analysis/categories.ts";
import { looksLikeCoinId } from "../lib/data/coingecko.ts";
import { sellerSlices } from "../lib/data/helius.ts";
import { describeMove } from "../lib/content/narrative.ts";
import { pickHeadlines, widerShouldYield } from "../lib/data/news.ts";
import type { NewsItem } from "../lib/types.ts";

function item(title: string, publishedAt: number, placement: NewsItem["placement"]): NewsItem {
  return { title, url: "", source: "Desk", publishedAt, placement };
}

test("seller slices sit on the drop and the drawdown, not the newest minutes", () => {
  const drop = 1_700_000_000;
  const drawdown = drop - 3 * 24 * 60 * 60;
  const slices = sellerSlices(
    [
      { time: drop, kind: "drop", title: "Largest down candle" },
      { time: drawdown, kind: "drawdown", title: "Drawdown starts" },
      { time: drop - 3600, kind: "volume", title: "Volume spike" },
    ],
    drawdown - 86400,
    drop + 86400,
  );
  assert.equal(slices.length, 2);
  assert.ok(slices.some((slice) => slice.label.includes("Largest down candle")));
  assert.ok(slices.some((slice) => slice.label.includes("Drawdown starts")));
  for (const slice of slices) {
    assert.ok(slice.toSec - slice.fromSec <= 4 * 60 * 60 + 1);
  }
});

test("overlapping moment slices merge", () => {
  const t = 1_700_000_000;
  const slices = sellerSlices(
    [
      { time: t, kind: "drop", title: "Largest down candle" },
      { time: t + 30 * 60, kind: "drawdown", title: "Drawdown starts" },
    ],
    t - 86400,
    t + 86400,
  );
  assert.equal(slices.length, 1);
  assert.match(slices[0].label, /Largest down candle/);
  assert.match(slices[0].label, /Drawdown starts/);
});

test("headline pick keeps the newest and the ones nearest the turns", () => {
  const drop = Date.parse("2024-12-08T02:00:00Z");
  const headlines = [
    item("oldest inside", drop - 5 * 86400000, "inside"),
    item("near the drop", drop + 30 * 60 * 1000, "inside"),
    item("newest inside", drop + 2 * 86400000, "inside"),
    item("middle", drop + 20 * 3600 * 1000, "inside"),
  ];
  const picked = pickHeadlines(headlines, [drop], 3);
  const titles = picked.map((row) => row.title);
  assert.ok(titles.includes("newest inside"));
  assert.ok(titles.includes("near the drop"));
  assert.equal(titles.includes("oldest inside"), false);
});

test("made in usa loses to a solana meme basket", () => {
  const ranked = rankCategories(
    [
      { id: "made-in-usa", name: "Made in USA", market_cap: 2_000_000_000_000 },
      { id: "solana-meme-coins", name: "Solana Meme", market_cap: 5_000_000_000, correlation: 0.8 },
      { id: "meme-token", name: "Meme", market_cap: 40_000_000_000, correlation: 0.4 },
    ],
    { solana: true },
  );
  assert.equal(ranked[0].id, "solana-meme-coins");
  assert.notEqual(ranked[0].id, "made-in-usa");
});

test("coin ids are accepted and mints are not treated as ids", () => {
  assert.equal(looksLikeCoinId("dogwifcoin"), true);
  assert.equal(looksLikeCoinId("DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263"), false);
});

test("the sector blurb uses the actual gaps", () => {
  const text = describeMove({
    symbol: "BONK",
    tokenPct: -37.8,
    benchmark: { symbol: "SOL", changePct: -8.8 },
    categories: [
      { name: "Solana Meme", changePct: -21, correlation: 0.77 },
      { name: "Meme", changePct: -14.3, correlation: 0.73 },
    ],
  });
  assert.match(text, /-37\.8%/);
  assert.match(text, /Solana Meme -21\.0%/);
  assert.match(text, /SOL -8\.8%/);
  assert.match(text, /-16\.8 pts/);
  assert.match(text, /around the same time/i);
});

test("opposite signs are not called a sector-wide move", () => {
  const text = describeMove({
    symbol: "POPCAT",
    tokenPct: 1.2,
    benchmark: { symbol: "SOL", changePct: -2 },
    categories: [{ name: "Meme", changePct: -5.4, correlation: 0.2 }],
  });
  assert.doesNotMatch(text, /sector-wide/);
  assert.match(text, /signs disagree/);
});

test("a single wider headline yields to sector news", () => {
  const lone = item("only one", Date.now(), "wider");
  assert.equal(widerShouldYield([lone], Date.now()), true);
  const fresh = [item("a", Date.now(), "wider"), item("b", Date.now() - 1000, "wider")];
  assert.equal(widerShouldYield(fresh, Date.now()), false);
});
