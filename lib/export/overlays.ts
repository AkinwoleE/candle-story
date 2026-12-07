import { formatPrice } from "../format";
import { liquidationLabel, pickLiquidationMarks, type ChartMarkup, type OverlayToggles } from "../analysis/markup";
import type { NewsPin } from "../analysis/newsPins";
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
    const rows = marks.map((mark) => ({ mark, y: yAt(mark.price) }));
    const ys = spreadLabelYs(
      rows.map((row) => row.y),
      28,
      rect.y + 20,
      rect.y + rect.h - 16,
    );
    rows.forEach((row, index) => {
      const y = ys[index];
      const bandW = Math.min(rect.w * 0.32, 220);
      const x = rect.x + rect.w - bandW;
      const label = liquidationLabel(markup.liquidations.source, row.mark.side, row.mark.price);
      ctx.font = "600 16px sans-serif";
      const textW = ctx.measureText(label).width;
      const pillX = rect.x + 8;
      const pillY = y - 18;
      ctx.fillStyle = "rgba(12,11,10,0.9)";
      ctx.fillRect(pillX, pillY, textW + 16, 24);
      ctx.fillStyle = row.mark.side === "above" ? "#e4b15a" : "#c4b5fd";
      ctx.fillRect(x, row.y - 7, bandW, 14);
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, pillX + 8, pillY + 12);
    });
  }
  ctx.restore();
}

/** Two measured lines, broken on spaces, with an ellipsis only when the rest does not fit. */
export function wrapTitle(ctx: CanvasRenderingContext2D, title: string, maxWidth: number): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (!words.length || maxWidth <= 0) return [];
  const fits = (text: string) => ctx.measureText(text).width <= maxWidth;
  const ellipsize = (text: string) => {
    if (fits(text)) return text;
    let cut = text;
    while (cut.length > 0 && !fits(`${cut}…`)) cut = cut.slice(0, -1).trimEnd();
    return cut ? `${cut}…` : "…";
  };
  const pack = (start: number, reserveEllipsis: boolean) => {
    let text = "";
    let index = start;
    while (index < words.length) {
      const next = text ? `${text} ${words[index]}` : words[index];
      const more = index < words.length - 1;
      const trial = reserveEllipsis && more ? `${next}…` : next;
      if (!fits(trial)) {
        if (!text) return { text: ellipsize(words[index]), index: words.length };
        return { text: reserveEllipsis ? `${text}…` : text, index };
      }
      text = next;
      index += 1;
    }
    return { text, index };
  };
  const first = pack(0, false);
  if (first.index >= words.length) return [first.text];
  const second = pack(first.index, true);
  return [first.text, second.text];
}

/** Push label baselines apart so neighbouring pills do not sit on top of each other. */
export function spreadLabelYs(ys: number[], gap: number, minY: number, maxY: number): number[] {
  const order = ys.map((y, index) => ({ y, index })).sort((a, b) => a.y - b.y);
  const placed = new Array<number>(ys.length);
  let cursor = minY;
  for (const item of order) {
    const y = Math.min(maxY, Math.max(item.y, cursor));
    placed[item.index] = y;
    cursor = y + gap;
  }
  if (order.length && cursor - gap > maxY) {
    let back = maxY;
    for (let i = order.length - 1; i >= 0; i--) {
      const item = order[i];
      placed[item.index] = Math.max(minY, Math.min(placed[item.index], back));
      back = placed[item.index] - gap;
    }
  }
  return placed;
}

export function paintNewsCards(
  ctx: CanvasRenderingContext2D,
  candles: Candle[],
  rect: { x: number; y: number; w: number; h: number },
  pins: NewsPin[],
  progress: number,
) {
  if (candles.length < 2 || !pins.length) return;
  const start = candles[0].time;
  const span = candles[candles.length - 1].time - start || 1;
  const low = Math.min(...candles.map((candle) => candle.low));
  const high = Math.max(...candles.map((candle) => candle.high));
  const pad = (high - low) * 0.12 || high * 0.05 || 1;
  const yMin = low - pad;
  const yMax = high + pad;
  const yAt = (price: number) => rect.y + ((yMax - price) / (yMax - yMin)) * rect.h;
  const xAt = (time: number) => rect.x + ((time - start) / span) * rect.w;
  const visible = pins.filter((pin) => (pin.time - start) / span <= progress + 0.001);
  const placed: { pin: NewsPin; x: number; y: number; left: number; top: number }[] = [];
  ctx.save();
  for (const pin of visible) {
    const x = xAt(pin.time);
    const y = yAt(pin.price);
    const cardW = 188;
    const cardH = 64;
    let left = x + 12;
    if (left + cardW > rect.x + rect.w - 8) left = x - cardW - 12;
    left = Math.max(rect.x + 4, Math.min(left, rect.x + rect.w - cardW - 4));
    let top = y - cardH - 12;
    let guard = 0;
    while (placed.some((item) => Math.abs(item.left - left) < cardW - 8 && Math.abs(item.top - top) < cardH - 4) && guard < 4) {
      top -= cardH + 8;
      guard += 1;
    }
    top = Math.max(rect.y + 4, Math.min(top, rect.y + rect.h - cardH - 4));
    placed.push({ pin, x, y, left, top });
    ctx.strokeStyle = "rgba(228,177,90,0.95)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(left + (left < x ? cardW : 0), top + cardH / 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(12,11,10,0.94)";
    ctx.fillRect(left, top, cardW, cardH);
    ctx.strokeRect(left, top, cardW, cardH);
    ctx.fillStyle = "#f6f1e7";
    ctx.font = "600 15px sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    wrapTitle(ctx, pin.headline.title, cardW - 16).forEach((line, index) => {
      ctx.fillText(line, left + 8, top + 6 + index * 16);
    });
    ctx.fillStyle = "#e4b15a";
    ctx.font = "12px sans-serif";
    ctx.fillText("around the same time", left + 8, top + 42);
  }
  ctx.restore();
}
