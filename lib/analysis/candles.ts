import type { CgMarketChart } from "../data/coingecko";
import type { Candle } from "../types";

function nearest(points: [number, number][], timeMs: number): number {
  if (!points.length) return 0;
  let best = points[0];
  let bestDist = Math.abs(points[0][0] - timeMs);
  for (const point of points) {
    const dist = Math.abs(point[0] - timeMs);
    if (dist < bestDist) {
      best = point;
      bestDist = dist;
    }
  }
  return best[1];
}

function dedupe(candles: Candle[]): Candle[] {
  const map = new Map<number, Candle>();
  for (const candle of candles) {
    if (!Number.isFinite(candle.close) || candle.close <= 0) continue;
    map.set(candle.time, candle);
  }
  return [...map.values()].sort((a, b) => a.time - b.time);
}

export function candlesFromOhlc(ohlc: number[][], volumes: [number, number][], fromMs: number, toMs: number): Candle[] {
  const rows: Candle[] = [];
  for (const row of ohlc) {
    const [timeMs, open, high, low, close] = row;
    if (timeMs < fromMs - 60_000 || timeMs > toMs + 60_000) continue;
    if (![open, high, low, close].every((value) => typeof value === "number" && Number.isFinite(value))) continue;
    rows.push({
      time: Math.floor(timeMs / 1000),
      open,
      high,
      low,
      close,
      volume: nearest(volumes, timeMs),
    });
  }
  return dedupe(rows);
}

/** Close-to-close candles when OHLC isn't available. Volume is the 24h reading. */
export function candlesFromPrices(chart: CgMarketChart, fromMs: number, toMs: number): Candle[] {
  const prices = chart.prices.filter(([time]) => time >= fromMs && time <= toMs);
  const volumes = chart.total_volumes.filter(([time]) => time >= fromMs - 3_600_000 && time <= toMs + 3_600_000);
  const rows: Candle[] = [];
  for (let i = 1; i < prices.length; i++) {
    const open = prices[i - 1][1];
    const close = prices[i][1];
    if (!Number.isFinite(open) || !Number.isFinite(close) || close <= 0) continue;
    rows.push({
      time: Math.floor(prices[i][0] / 1000),
      open,
      high: Math.max(open, close),
      low: Math.min(open, close),
      close,
      volume: nearest(volumes.length ? volumes : chart.total_volumes, prices[i][0]),
    });
  }
  return dedupe(rows);
}

export function meanVolume(candles: Candle[]): number | null {
  const values = candles.map((candle) => candle.volume).filter((volume) => volume > 0);
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function marketCapAt(chart: CgMarketChart, timeMs: number): number | null {
  const caps = chart.market_caps.filter((point) => Number.isFinite(point[1]) && point[1] > 0);
  if (!caps.length) return null;
  let best = caps[0];
  let bestDist = Math.abs(caps[0][0] - timeMs);
  for (const point of caps) {
    const dist = Math.abs(point[0] - timeMs);
    if (dist < bestDist) {
      best = point;
      bestDist = dist;
    }
  }
  return best[1];
}

export function seriesChange(points: [number, number][], fromMs: number, toMs: number): number | null {
  const inside = points.filter(([time, value]) => time >= fromMs && time <= toMs && value > 0);
  if (inside.length < 2) return null;
  const start = inside[0][1];
  const end = inside[inside.length - 1][1];
  if (!start) return null;
  return ((end - start) / start) * 100;
}

export function normalised(points: [number, number][], fromMs: number, toMs: number, step: number): { time: number; value: number }[] {
  const inside = points.filter(([time, value]) => time >= fromMs && time <= toMs && value > 0);
  if (inside.length < 2) return [];
  const base = inside[0][1];
  const out: { time: number; value: number }[] = [];
  for (let i = 0; i < inside.length; i += step) {
    out.push({ time: Math.floor(inside[i][0] / 1000), value: ((inside[i][1] - base) / base) * 100 });
  }
  const last = inside[inside.length - 1];
  const lastTime = Math.floor(last[0] / 1000);
  if (!out.length || out[out.length - 1].time !== lastTime) {
    out.push({ time: lastTime, value: ((last[1] - base) / base) * 100 });
  }
  return out;
}
