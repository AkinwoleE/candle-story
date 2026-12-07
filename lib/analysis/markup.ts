import { formatPrice } from "../format";
import type { Candle } from "../types";

export interface OverlayToggles {
  blocks: boolean;
  resistance: boolean;
  support: boolean;
  liquidations: boolean;
  /** When liquidation levels are on, show the top three clusters each side. Off keeps the strongest, plus a second only if it is nearly as heavy. */
  moreLiquidations: boolean;
  news: boolean;
  moves: boolean;
  volume: boolean;
}

export const PRO_VIEW: OverlayToggles = {
  blocks: true,
  resistance: true,
  support: true,
  liquidations: true,
  moreLiquidations: false,
  news: true,
  moves: true,
  volume: true,
};

export const CLEAN_VIEW: OverlayToggles = {
  blocks: false,
  resistance: false,
  support: false,
  liquidations: false,
  moreLiquidations: false,
  news: false,
  moves: false,
  volume: false,
};

export interface OrderBlock {
  side: "bull" | "bear";
  time: number;
  endTime: number;
  high: number;
  low: number;
  mitigated: boolean;
}

export interface PriceLevel {
  price: number;
  touches: number;
  source: "swings" | "volume";
}

export interface LiqBin {
  price: number;
  weight: number;
}

export interface LiqMark extends LiqBin {
  side: "above" | "below";
}

export interface LiquidationMap {
  source: "estimated" | "okx";
  note: string;
  bins: LiqBin[];
  above: LiqBin | null;
  below: LiqBin | null;
}

export interface ChartMarkup {
  blocks: OrderBlock[];
  resistance: PriceLevel | null;
  support: PriceLevel | null;
  liquidations: LiquidationMap;
  notes: string;
}

interface Pivot {
  index: number;
  price: number;
}

const LEVERAGES = [10, 25, 50, 100];

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function swingPivots(candles: Candle[], wing = 2): { highs: Pivot[]; lows: Pivot[] } {
  const highs: Pivot[] = [];
  const lows: Pivot[] = [];
  for (let i = wing; i < candles.length - wing; i++) {
    let high = true;
    let low = true;
    for (let k = 1; k <= wing; k++) {
      if (candles[i].high < candles[i - k].high || candles[i].high < candles[i + k].high) high = false;
      if (candles[i].low > candles[i - k].low || candles[i].low > candles[i + k].low) low = false;
    }
    if (high) highs.push({ index: i, price: candles[i].high });
    if (low) lows.push({ index: i, price: candles[i].low });
  }
  return { highs, lows };
}

function clusterPrices(prices: number[], tolerance: number): { price: number; touches: number }[] {
  const sorted = [...prices].sort((a, b) => a - b);
  const groups: number[][] = [];
  for (const price of sorted) {
    const group = groups[groups.length - 1];
    const mean = group ? group.reduce((sum, value) => sum + value, 0) / group.length : 0;
    if (!group || Math.abs(price - mean) > tolerance) groups.push([price]);
    else group.push(price);
  }
  return groups.map((group) => ({
    price: group.reduce((sum, value) => sum + value, 0) / group.length,
    touches: group.length,
  }));
}

/** Last opposite candle before a close that breaks a swing, extended until price trades back through it. */
export function detectOrderBlocks(candles: Candle[]): OrderBlock[] {
  if (candles.length < 8) return [];
  const bodies = candles.map((candle) => Math.abs(candle.close - candle.open)).filter((value) => value > 0);
  const medBody = median(bodies) || 0;
  const { highs, lows } = swingPivots(candles, 2);
  const found: OrderBlock[] = [];
  const used = new Set<string>();

  const push = (side: "bull" | "bear", origin: number, impulse: number) => {
    const zone = candles[origin];
    const key = `${side}-${zone.time}`;
    if (used.has(key)) return;
    used.add(key);
    let end = candles.length - 1;
    let mitigated = false;
    for (let k = impulse + 1; k < candles.length; k++) {
      const candle = candles[k];
      const overlaps = candle.low <= zone.high && candle.high >= zone.low;
      if (!overlaps) continue;
      end = k;
      mitigated = true;
      break;
    }
    found.push({
      side,
      time: zone.time,
      endTime: candles[end].time,
      high: zone.high,
      low: zone.low,
      mitigated,
    });
  };

  for (let i = 3; i < candles.length; i++) {
    const candle = candles[i];
    const prev = candles[i - 1].close;
    const body = Math.abs(candle.close - candle.open);
    const strong = body >= medBody * 0.9 && body > 0;

    if (candle.close > candle.open && candle.close > prev && strong) {
      const broken = highs.filter((pivot) => pivot.index < i - 1 && prev <= pivot.price && candle.close > pivot.price);
      const swing = broken.sort((a, b) => b.index - a.index)[0];
      if (swing) {
        let origin = -1;
        for (let j = i - 1; j >= Math.max(0, i - 8); j--) {
          if (candles[j].close < candles[j].open) {
            origin = j;
            break;
          }
        }
        if (origin >= 0) push("bull", origin, i);
      }
    }

    if (candle.close < candle.open && candle.close < prev && strong) {
      const broken = lows.filter((pivot) => pivot.index < i - 1 && prev >= pivot.price && candle.close < pivot.price);
      const swing = broken.sort((a, b) => b.index - a.index)[0];
      if (swing) {
        let origin = -1;
        for (let j = i - 1; j >= Math.max(0, i - 8); j--) {
          if (candles[j].close > candles[j].open) {
            origin = j;
            break;
          }
        }
        if (origin >= 0) push("bear", origin, i);
      }
    }
  }

  const bulls = found.filter((block) => block.side === "bull").slice(-3);
  const bears = found.filter((block) => block.side === "bear").slice(-3);
  return [...bulls, ...bears].sort((a, b) => a.time - b.time);
}

function volumeNode(candles: Candle[]): { price: number; share: number } | null {
  const low = Math.min(...candles.map((candle) => candle.low));
  const high = Math.max(...candles.map((candle) => candle.high));
  const span = high - low || 1;
  const bins = 28;
  const weights = Array.from({ length: bins }, () => 0);
  let total = 0;
  for (const candle of candles) {
    const typical = (candle.high + candle.low + candle.close) / 3;
    const index = Math.min(bins - 1, Math.max(0, Math.floor(((typical - low) / span) * bins)));
    weights[index] += candle.volume;
    total += candle.volume;
  }
  if (!total) return null;
  let best = 0;
  for (let i = 1; i < bins; i++) if (weights[i] > weights[best]) best = i;
  return { price: low + ((best + 0.5) / bins) * span, share: weights[best] / total };
}

export function detectLevels(candles: Candle[]): { resistance: PriceLevel | null; support: PriceLevel | null } {
  if (candles.length < 8) return { resistance: null, support: null };
  const last = candles[candles.length - 1].close;
  const tolerance = Math.abs(last) * 0.012 || 0.01;
  const { highs, lows } = swingPivots(candles, 2);
  const highClusters = clusterPrices(highs.map((pivot) => pivot.price), tolerance).map((cluster) => ({
    ...cluster,
    source: "swings" as const,
  }));
  const lowClusters = clusterPrices(lows.map((pivot) => pivot.price), tolerance).map((cluster) => ({
    ...cluster,
    source: "swings" as const,
  }));
  const node = volumeNode(candles);
  const above: PriceLevel[] = highClusters.filter((level) => level.price > last * 1.002);
  const below: PriceLevel[] = lowClusters.filter((level) => level.price < last * 0.998);
  if (node && node.share >= 0.12) {
    const level = { price: node.price, touches: 3, source: "volume" as const };
    if (node.price > last * 1.002) above.push(level);
    if (node.price < last * 0.998) below.push(level);
  }
  above.sort((a, b) => b.touches - a.touches || Math.abs(a.price - last) - Math.abs(b.price - last));
  const majorBelow = below.filter((level) => level.touches >= 2);
  const supportPool = majorBelow.length ? majorBelow : below;
  supportPool.sort((a, b) => Math.abs(a.price - last) - Math.abs(b.price - last));
  let support = supportPool[0] ?? null;
  if (!support) {
    const windowLow = Math.min(...candles.map((candle) => candle.low));
    if (windowLow <= last) support = { price: windowLow, touches: 1, source: "swings" };
  }
  return {
    resistance: above[0] ?? null,
    support,
  };
}

/** Where 10x/25x/50x/100x longs and shorts opened at high-volume prices would be forced out. */
export function estimateLiquidations(candles: Candle[]): LiquidationMap {
  const last = candles[candles.length - 1]?.close ?? 0;
  const empty: LiquidationMap = {
    source: "estimated",
    note: "Estimated liquidation levels. No candles to place them on.",
    bins: [],
    above: null,
    below: null,
  };
  if (!last || candles.length < 2) return empty;
  const entries = candles.filter((candle) => candle.volume > 0 && (candle.high + candle.low + candle.close) / 3 > 0);
  if (!entries.length) return empty;
  const step = Math.abs(last) * 0.015 || 0.01;
  const bins = new Map<number, number>();
  for (const candle of entries) {
    const entry = (candle.high + candle.low + candle.close) / 3;
    if (!entry) continue;
    for (const leverage of LEVERAGES) {
      const weight = candle.volume * (10 / leverage);
      const longLiq = binPrice(entry * (1 - 1 / leverage), step);
      const shortLiq = binPrice(entry * (1 + 1 / leverage), step);
      bins.set(longLiq, (bins.get(longLiq) ?? 0) + weight);
      bins.set(shortLiq, (bins.get(shortLiq) ?? 0) + weight);
    }
  }
  const all = [...bins.entries()].map(([price, weight]) => ({ price, weight })).sort((a, b) => a.price - b.price);
  const above = all.filter((bin) => bin.price > last * 1.003).sort((a, b) => b.weight - a.weight)[0] ?? null;
  const below = all.filter((bin) => bin.price < last * 0.997).sort((a, b) => b.weight - a.weight)[0] ?? null;
  return {
    source: "estimated",
    note: "Estimated liquidation levels. Modelled from 10x, 25x, 50x, and 100x positions at high-volume prices in this window, not an exchange feed.",
    bins: all,
    above,
    below,
  };
}

function binPrice(price: number, step: number): number {
  return Math.round(price / step) * step;
}

/** Strongest cluster on a side, plus a second when it is within 80% of that intensity. More levels keeps the top three. */
export function pickLiquidationMarks(bins: LiqBin[], last: number, more: boolean): LiqMark[] {
  const take = (side: "above" | "below", pool: LiqBin[]): LiqMark[] => {
    const ranked = [...pool].sort((a, b) => b.weight - a.weight || Math.abs(a.price - last) - Math.abs(b.price - last));
    if (!ranked.length) return [];
    const kept = more ? ranked.slice(0, 3) : ranked.filter((bin, index) => index === 0 || bin.weight >= ranked[0].weight * 0.8).slice(0, 2);
    return kept.map((bin) => ({ ...bin, side }));
  };
  return [
    ...take("above", bins.filter((bin) => bin.price > last)),
    ...take("below", bins.filter((bin) => bin.price < last)),
  ];
}

export function liquidationLabel(source: LiquidationMap["source"], side: "above" | "below", price: number): string {
  const prefix = source === "okx" ? "exchange " : "est. ";
  const arrow = side === "above" ? "↑" : "↓";
  return `${prefix}Liq cluster ${arrow} ${formatPrice(price)}`;
}

export function analystNotes(markup: Pick<ChartMarkup, "blocks" | "support" | "resistance" | "liquidations">, price: number): string {
  const parts: string[] = [];
  const openBull = [...markup.blocks].reverse().find((block) => block.side === "bull" && !block.mitigated);
  const bull = openBull ?? [...markup.blocks].reverse().find((block) => block.side === "bull");
  if (bull) {
    const edge = price >= bull.high ? bull.high : bull.low;
    const place = price > bull.high ? "just above" : price < bull.low ? "under" : "inside";
    parts.push(`Price is sitting ${place} the ${formatPrice(edge)} order block`);
  }
  if (markup.support) parts.push(`next major support ${formatPrice(markup.support.price)}`);
  if (markup.resistance) parts.push(`main resistance ${formatPrice(markup.resistance.price)}`);
  if (markup.liquidations.above) {
    const kind = markup.liquidations.source === "estimated" ? "Estimated liquidation cluster" : "Liquidation cluster";
    parts.push(`${kind} above near ${formatPrice(markup.liquidations.above.price)}`);
  }
  if (markup.liquidations.below) {
    const kind = markup.liquidations.source === "estimated" ? "estimated cluster" : "cluster";
    parts.push(`${kind} below near ${formatPrice(markup.liquidations.below.price)}`);
  }
  if (!parts.length) return "No standout level in this window. This describes the tape. It is not financial advice.";
  return `${parts.join("; ")}. This describes the tape. It is not financial advice.`;
}

export function buildMarkup(candles: Candle[], liquidations?: LiquidationMap): ChartMarkup {
  const blocks = detectOrderBlocks(candles);
  const { resistance, support } = detectLevels(candles);
  const map = liquidations ?? estimateLiquidations(candles);
  const markup = { blocks, resistance, support, liquidations: map, notes: "" };
  markup.notes = analystNotes(markup, candles[candles.length - 1]?.close ?? 0);
  return markup;
}

export interface LiquidationPrint {
  price: number;
  size: number;
}

/** Keep exchange prints only when they land on this window's price. Otherwise the chart stays on the estimate. */
export function liquidationMapFromPrints(prints: LiquidationPrint[], candles: Candle[]): LiquidationMap | null {
  if (!prints.length || candles.length < 2) return null;
  const low = Math.min(...candles.map((candle) => candle.low));
  const high = Math.max(...candles.map((candle) => candle.high));
  const span = high - low || high * 0.05 || 1;
  const near = prints.filter((print) => print.price >= low - span * 0.35 && print.price <= high + span * 0.35 && print.price > 0);
  if (near.length < 3) return null;
  const last = candles[candles.length - 1].close;
  const step = Math.abs(last) * 0.015 || span / 20;
  const bins = new Map<number, number>();
  for (const print of near) {
    const price = binPrice(print.price, step);
    bins.set(price, (bins.get(price) ?? 0) + print.size);
  }
  const all = [...bins.entries()].map(([price, weight]) => ({ price, weight }));
  const above = all.filter((bin) => bin.price > last).sort((a, b) => b.weight - a.weight)[0] ?? null;
  const below = all.filter((bin) => bin.price < last).sort((a, b) => b.weight - a.weight)[0] ?? null;
  if (!above && !below) return null;
  return {
    source: "okx",
    note: "Exchange liquidation prints that land on this window. The marks are the heaviest clusters above and below the last price.",
    bins: all.sort((a, b) => a.price - b.price),
    above,
    below,
  };
}
