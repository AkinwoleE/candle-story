import type { Candle, Moment, MomentKind } from "../types";

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function candleReturn(candle: Candle): number {
  if (!candle.open) return 0;
  return (candle.close - candle.open) / candle.open;
}

export function detectMoments(candles: Candle[]): Moment[] {
  if (candles.length < 4) return [];

  let dropI = -1;
  let pumpI = -1;
  let dropRet = 0;
  let pumpRet = 0;
  candles.forEach((candle, index) => {
    const ret = candleReturn(candle);
    if (dropI === -1 || ret < dropRet) {
      dropI = index;
      dropRet = ret;
    }
    if (pumpI === -1 || ret > pumpRet) {
      pumpI = index;
      pumpRet = ret;
    }
  });

  const volumes = candles.map((candle) => candle.volume).filter((v) => v > 0);
  const med = median(volumes);
  let volumeI = -1;
  let volumeMultiple = 0;
  candles.forEach((candle, index) => {
    if (!med || index === dropI || index === pumpI) return;
    const multiple = candle.volume / med;
    if (multiple >= 2 && multiple > volumeMultiple) {
      volumeI = index;
      volumeMultiple = multiple;
    }
  });
  if (volumeI === -1 && med) {
    candles.forEach((candle, index) => {
      const multiple = candle.volume / med;
      if (multiple > volumeMultiple) {
        volumeI = index;
        volumeMultiple = multiple;
      }
    });
    if (volumeMultiple < 1.8) volumeI = -1;
  }

  let drawI = -1;
  let drawSize = 0;
  for (let i = 0; i < candles.length - 2; i++) {
    let minAfter = Infinity;
    for (let j = i + 1; j < candles.length; j++) minAfter = Math.min(minAfter, candles[j].low, candles[j].close);
    const drop = candles[i].close > 0 ? (candles[i].close - minAfter) / candles[i].close : 0;
    if (drop > drawSize) {
      drawSize = drop;
      drawI = i;
    }
  }
  if (drawSize < 0.04 || drawI === dropI) drawI = -1;

  const moments: Moment[] = [];

  const push = (index: number, kind: MomentKind, title: string, detail: string, changePct: number) => {
    const candle = candles[index];
    if (!candle) return;
    moments.push({
      id: `${kind}-${candle.time}`,
      time: candle.time,
      kind,
      title,
      detail,
      price: candle.close,
      changePct,
    });
  };

  if (drawI >= 0) {
    push(
      drawI,
      "drawdown",
      "Drawdown starts",
      `Price prints a local high, then gives back ${(drawSize * 100).toFixed(1)}% before the window ends.`,
      drawSize * 100,
    );
  }
  if (pumpI >= 0 && pumpRet > 0.004) {
    push(
      pumpI,
      "pump",
      "Largest up candle",
      `The strongest green candle closes ${(pumpRet * 100).toFixed(1)}% above its open.`,
      pumpRet * 100,
    );
  }
  if (dropI >= 0 && dropRet < -0.004) {
    const volBit =
      med && candles[dropI].volume
        ? ` 24h volume on that bar was ${(candles[dropI].volume / med).toFixed(1)}× the window median.`
        : "";
    push(
      dropI,
      "drop",
      "Largest down candle",
      `The heaviest red candle closes ${(Math.abs(dropRet) * 100).toFixed(1)}% under its open.${volBit}`,
      dropRet * 100,
    );
  }
  if (volumeI >= 0) {
    push(
      volumeI,
      "volume",
      "Volume spike",
      `24h volume jumps to ${volumeMultiple.toFixed(1)}× the median reading in this window.`,
      volumeMultiple,
    );
  }

  const order: MomentKind[] = ["drawdown", "pump", "drop", "volume"];
  moments.sort((a, b) => a.time - b.time || order.indexOf(a.kind) - order.indexOf(b.kind));
  return moments;
}
