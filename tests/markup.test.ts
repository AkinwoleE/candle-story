import assert from "node:assert/strict";
import test from "node:test";
import { spreadLabelYs, wrapTitle } from "../lib/export/overlays.ts";
import { analystNotes, detectLevels, detectOrderBlocks, estimateLiquidations, liquidationLabel, liquidationMapFromPrints, pickLiquidationMarks } from "../lib/analysis/markup.ts";
import type { Candle } from "../lib/types.ts";

function bar(index: number, open: number, high: number, low: number, close: number, volume = 100): Candle {
  return { time: 1_700_000_000 + index * 3600, open, high, low, close, volume };
}

test("a bullish order block is the last red candle before the break, and it stops when price returns", () => {
  const candles: Candle[] = [
    bar(0, 100, 101, 99, 100),
    bar(1, 100, 102, 99, 101),
    bar(2, 101, 103, 100, 102),
    bar(3, 102, 104, 101, 103),
    bar(4, 103, 110, 102, 104),
    bar(5, 104, 105, 100, 101),
    bar(6, 101, 103, 99, 100),
    bar(7, 100, 101, 97, 98),
    bar(8, 98, 116, 97, 114, 4000),
    bar(9, 114, 115, 112, 113),
    bar(10, 113, 114, 96, 97),
  ];
  const blocks = detectOrderBlocks(candles);
  const bull = blocks.find((block) => block.side === "bull");
  assert.ok(bull);
  assert.equal(bull.high, 101);
  assert.equal(bull.low, 97);
  assert.equal(bull.mitigated, true);
  assert.equal(bull.endTime, candles[10].time);
  assert.ok(blocks.filter((block) => block.side === "bull").length <= 3);
});

test("a bearish order block is the last green candle before a break of the swing low", () => {
  const candles: Candle[] = [
    bar(0, 100, 106, 99, 105),
    bar(1, 105, 108, 102, 106),
    bar(2, 106, 109, 100, 101),
    bar(3, 101, 104, 96, 98),
    bar(4, 98, 100, 90, 97),
    bar(5, 97, 103, 96, 102),
    bar(6, 102, 106, 101, 105),
    bar(7, 100, 108, 99, 107),
    bar(8, 107, 109, 78, 80, 5000),
    bar(9, 80, 84, 76, 78),
    bar(10, 78, 110, 77, 104),
  ];
  const bear = detectOrderBlocks(candles).find((block) => block.side === "bear");
  assert.ok(bear);
  assert.equal(bear.high, 108);
  assert.equal(bear.low, 99);
  assert.equal(bear.mitigated, true);
});

test("resistance is the strongest shelf above price and support is the nearest major shelf below", () => {
  const candles: Candle[] = [];
  const shape = [
    [100, 104, 99, 102],
    [102, 121, 101, 104],
    [104, 106, 100, 101],
    [101, 103, 96, 98],
    [98, 100, 94, 99],
    [99, 118, 98, 103],
    [103, 105, 97, 100],
    [100, 102, 80, 96],
    [96, 99, 94, 98],
    [98, 122, 97, 104],
    [104, 106, 100, 101],
    [101, 103, 95, 97],
    [97, 99, 79, 95],
    [95, 100, 94, 99],
    [99, 101, 96, 100],
  ];
  shape.forEach((ohlc, index) => {
    const [open, high, low, close] = ohlc;
    const volume = index === 13 ? 50_000 : 100;
    candles.push(bar(index, open, high, low, close, volume));
  });
  const { resistance, support } = detectLevels(candles);
  assert.ok(resistance);
  assert.ok(support);
  assert.ok(resistance.price > 110);
  assert.ok(support.price < 100);
  assert.ok(Math.abs(support.price - 95) < 4 || support.source === "volume");
});

test("liquidation estimate weights 10x levels at high-volume prices and says it is estimated", () => {
  const candles = [bar(0, 100, 101, 99, 100, 20), bar(1, 100, 102, 98, 100, 20_000), bar(2, 100, 101, 99, 100, 20), bar(3, 100, 101, 99, 100, 20)];
  const map = estimateLiquidations(candles);
  assert.equal(map.source, "estimated");
  assert.match(map.note, /Estimated liquidation levels/);
  assert.ok(map.above);
  assert.ok(map.below);
  assert.ok(Math.abs(map.above.price - 110) < 2);
  assert.ok(Math.abs(map.below.price - 90) < 2);
  const notes = analystNotes(
    { blocks: [], support: { price: 90, touches: 2, source: "swings" }, resistance: { price: 110, touches: 2, source: "swings" }, liquidations: map },
    100,
  );
  assert.match(notes, /not financial advice/i);
  assert.doesNotMatch(notes, /you should|buy now|sell now/i);
});

test("liquidation marks keep the strongest cluster each side, and a near-tie", () => {
  const bins = [
    { price: 110, weight: 100 },
    { price: 120, weight: 85 },
    { price: 130, weight: 40 },
    { price: 90, weight: 100 },
    { price: 80, weight: 50 },
  ];
  const marks = pickLiquidationMarks(bins, 100, false);
  const above = marks.filter((mark) => mark.side === "above").map((mark) => mark.price);
  const below = marks.filter((mark) => mark.side === "below").map((mark) => mark.price);
  assert.deepEqual(above.sort((a, b) => a - b), [110, 120]);
  assert.deepEqual(below, [90]);
  const extra = pickLiquidationMarks(bins, 100, true);
  assert.equal(extra.filter((mark) => mark.side === "above").length, 3);
  assert.equal(extra.filter((mark) => mark.side === "below").length, 2);
  assert.equal(liquidationLabel("estimated", "above", 113724), "est. Liq cluster ↑ $113,724");
  assert.equal(liquidationLabel("okx", "below", 93312), "exchange Liq cluster ↓ $93,312");
});

test("export news titles wrap on words and ellipsize the second line", () => {
  const ctx = {
    measureText: (text: string) => ({ width: text.length * 8 }),
  } as CanvasRenderingContext2D;
  const lines = wrapTitle(ctx, "Bitcoin rebounds to $40,000 after the dip", 140);
  assert.deepEqual(lines, ["Bitcoin rebounds", "to $40,000 after…"]);
  for (const line of lines) assert.ok(ctx.measureText(line).width <= 140);
  assert.deepEqual(wrapTitle(ctx, "Bitcoin holds", 140), ["Bitcoin holds"]);
});

test("liquidation label rows are pushed apart when they would overlap", () => {
  const placed = spreadLabelYs([100, 108, 240], 28, 20, 400);
  assert.ok(placed[1] - placed[0] >= 28);
  assert.ok(Math.abs(placed[2] - 240) < 1);
});

test("exchange prints far from the window are not treated as this chart's liquidations", () => {
  const candles = [bar(0, 0.00003, 0.000031, 0.00002, 0.000021, 1000), bar(1, 0.000021, 0.000022, 0.000019, 0.00002, 1000)];
  const mapped = liquidationMapFromPrints(
    [
      { price: 0.0000016, size: 100 },
      { price: 0.0000017, size: 80 },
      { price: 0.0000015, size: 40 },
    ],
    candles,
  );
  assert.equal(mapped, null);
});
