import { formatPrice } from "../format";
import { liquidationLabel, pickLiquidationMarks, type ChartMarkup, type OverlayToggles } from "../markup";
import type { Candle } from "../types";

export function paintMarkup(
  ctx: CanvasRenderingContext2D,
  candles: Candle[],
  rect: { x: number; y: number; w: number; h: number },
  toggles: OverlayToggles,
  markup: ChartMarkup,
) {
  if (candles.length < 2) return;
  const low = Math.min(...candles.map((candle) => candle.low));
  const high = Math.max(...candles.map((candle) => candle.high));
  const pad = (high - low) * 0.12 || high * 0.05 || 1;
  const yMin = low - pad;
  const yMax = high + pad;
  const n = candles.length;
  const xAt = (index: number) => rect.x + (index / (n - 1)) * rect.w;
  const yAt = (price: number) => rect.y + ((yMax - price) / (yMax - yMin)) * rect.h;
  const indexAt = (time: number) => {
    let best = 0;
    let dist = Infinity;
    candles.forEach((candle, index) => {
      const next = Math.abs(candle.time - time);
      if (next < dist) {
        dist = next;
        best = index;
      }
    });
    return best;
  };

  ctx.save();
  if (toggles.blocks) {
    for (const block of markup.blocks) {
      const left = xAt(indexAt(block.time));
      const right = xAt(indexAt(block.endTime));
      const top = yAt(block.high);
      const bottom = yAt(block.low);
      ctx.fillStyle = block.side === "bull" ? "rgba(31,191,143,0.22)" : "rgba(255,77,106,0.2)";
      ctx.fillRect(left, Math.min(top, bottom), Math.max(4, right - left), Math.max(3, Math.abs(bottom - top)));
    }
  }
  const rule = (price: number, color: string, label: string) => {
    const y = yAt(price);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(rect.x, y);
    ctx.lineTo(rect.x + rect.w, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = color;
    ctx.font = "600 13px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    ctx.fillText(label, rect.x + 8, y - 3);
  };
  if (toggles.resistance && markup.resistance) rule(markup.resistance.price, "#ff4d6a", `Resistance ${formatPrice(markup.resistance.price)}`);
  if (toggles.support && markup.support) rule(markup.support.price, "#1fbf8f", `Support ${formatPrice(markup.support.price)}`);
  if (toggles.liquidations) {
    const last = candles[candles.length - 1].close;
    const marks = pickLiquidationMarks(markup.liquidations.bins, last, toggles.moreLiquidations);
    for (const mark of marks) {
      const y = yAt(mark.price);
      const bandW = Math.min(rect.w * 0.32, 220);
      const x = rect.x + rect.w - bandW;
      ctx.fillStyle = mark.side === "above" ? "rgba(228,177,90,0.38)" : "rgba(196,181,253,0.38)";
      ctx.fillRect(x, y - 8, bandW, 16);
      ctx.strokeStyle = mark.side === "above" ? "#e4b15a" : "#c4b5fd";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + bandW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = mark.side === "above" ? "#e4b15a" : "#c4b5fd";
      ctx.font = "600 13px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText(liquidationLabel(markup.liquidations.source, mark.side, mark.price), rect.x + 8, y - 4);
    }
  }
  ctx.restore();
}
