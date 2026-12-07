import assert from "node:assert/strict";
import test from "node:test";
import { buildMockStory } from "../lib/data/mock.ts";
import { rankFor, scoreMove, tierFor, walletTier } from "../lib/analysis/score.ts";

test("BONK sample scores as a violent dump", () => {
  const story = buildMockStory({ q: "BONK", range: "7d" }, "flag");
  const score = scoreMove({
    changePct: story.headline.changePct,
    volumeRatio: story.headline.volumeRatio,
    highToEndPct: story.headline.highToEndPct,
    athDistancePct: story.headline.athDistancePct,
  });
  assert.equal(score.direction, "dump");
  assert.equal(score.label, "Dump Score");
  assert.ok(score.value >= 70, `expected a high score, got ${score.value}`);
  assert.ok(score.tier === "Tsunami" || score.tier === "Swell");
  assert.ok(score.rank === "S" || score.rank === "A" || score.rank === "B");
});

test("tiers and ranks step with the score", () => {
  assert.equal(tierFor(10), "Ripple");
  assert.equal(tierFor(30), "Wave");
  assert.equal(tierFor(60), "Swell");
  assert.equal(tierFor(80), "Tsunami");
  assert.equal(rankFor(92), "S");
  assert.equal(rankFor(4), "D");
});

test("a quiet tape stays a ripple", () => {
  const score = scoreMove({ changePct: -0.4, volumeRatio: 1.05, highToEndPct: -1, athDistancePct: -5 });
  assert.equal(score.direction, "flat");
  assert.equal(score.tier, "Ripple");
});

test("wallet size tiers follow share of sell flow", () => {
  assert.equal(walletTier(38), "Leviathan");
  assert.equal(walletTier(18), "Whale");
  assert.equal(walletTier(9), "Dolphin");
  assert.equal(walletTier(3), "Minnow");
});
