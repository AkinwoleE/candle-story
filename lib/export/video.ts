import { formatCompact, formatPct, formatPrice, formatStamp } from "../format";
import { buildMarkup, PRO_VIEW, type ChartMarkup, type OverlayToggles } from "../analysis/markup";
import type { Candle, Story } from "../types";
import { BG, DOWN, FAINT, GOLD, INK, MUTED, UP, drawBrandMark, fillBackground, font, footer, loadBrandLogo, readFonts, roundRect, wrap, type BrandFonts } from "./canvas";
import { paintMarkup, paintNewsCards } from "./overlays";
import { matchNewsToDumps } from "../analysis/newsPins";
import { frameAt, momentFractions, totalMs, type FrameState } from "./plan";

export interface FrameView {
  toggles: OverlayToggles;
  markup: ChartMarkup;
}

export type Aspect = "16:9" | "9:16";

export function videoSize(aspect: Aspect): { w: number; h: number } {
  return aspect === "16:9" ? { w: 1280, h: 720 } : { w: 720, h: 1280 };
}

export function pickVideoMime(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const options: { mime: string; ext: "mp4" | "webm" }[] = [
    { mime: "video/mp4;codecs=avc1.42E01E", ext: "mp4" },
    { mime: "video/mp4;codecs=avc1", ext: "mp4" },
    { mime: "video/mp4", ext: "mp4" },
    { mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mime: "video/webm;codecs=vp9", ext: "webm" },
    { mime: "video/webm;codecs=vp8", ext: "webm" },
    { mime: "video/webm", ext: "webm" },
  ];
  return options.find((option) => MediaRecorder.isTypeSupported(option.mime)) ?? null;
}

export function drawFrame(canvas: HTMLCanvasElement, story: Story, state: FrameState, view?: FrameView) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const fonts = readFonts();
  const drawn = view ?? { toggles: PRO_VIEW, markup: buildMarkup(story.candles) };
  const { width: w, height: h } = canvas;
  if (state.phase === "intro") drawIntro(ctx, fonts, story, w, h, drawn);
  else if (state.phase === "end") drawEnd(ctx, fonts, story, w, h);
  else drawChart(ctx, fonts, story, w, h, state, drawn);
}

function drawIntro(ctx: CanvasRenderingContext2D, fonts: BrandFonts, story: Story, w: number, h: number, view: FrameView) {
  fillBackground(ctx, w, h);
  const portrait = h > w;
  const margin = portrait ? 36 : 56;
  const accent = story.headline.changePct < 0 ? DOWN : UP;
  ctx.save();
  ctx.globalAlpha = 0.55;
  paintSeries(
    ctx,
    fonts,
    story,
    { x: margin, y: portrait ? 200 : 120, w: w - margin * 2, h: portrait ? 760 : 460 },
    { phase: "chart", progress: 1, holdIndex: null, pulse: 0, done: false },
    accent,
    view,
  );
  ctx.restore();
  const cardW = Math.min(w - margin * 2, portrait ? w - 72 : 760);
  const cardH = portrait ? 280 : 230;
  const cardX = (w - cardW) / 2;
  const cardY = portrait ? 64 : 48;
  ctx.fillStyle = "rgba(12,11,10,0.88)";
  roundRect(ctx, cardX, cardY, cardW, cardH, 28);
  ctx.fill();
  ctx.strokeStyle = "rgba(228,177,90,0.8)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = GOLD;
  ctx.font = font(fonts.mono, 16, 500);
  drawBrandMark(ctx, cardX + 28, cardY + 18, 22);
  ctx.fillText("CANDLE STORY", cardX + 56, cardY + 24);
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, portrait ? 64 : 72, 700);
  ctx.fillText(story.token.symbol, cardX + 28, cardY + 52);
  ctx.fillStyle = MUTED;
  ctx.font = font(fonts.sans, portrait ? 22 : 24, 500);
  wrap(ctx, `${story.token.name} · ${story.window.label}`, cardW - 56)
    .slice(0, 2)
    .forEach((line, index) => ctx.fillText(line, cardX + 28, cardY + (portrait ? 140 : 148) + index * 30));
  footer(ctx, fonts, w, h, margin);
}

function drawEnd(ctx: CanvasRenderingContext2D, fonts: BrandFonts, story: Story, w: number, h: number) {
  fillBackground(ctx, w, h);
  const portrait = h > w;
  const margin = portrait ? 56 : 80;
  const down = story.headline.changePct < 0;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = GOLD;
  ctx.font = font(fonts.mono, 16, 500);
  drawBrandMark(ctx, margin, (portrait ? 280 : 170) - 2, 28);
  ctx.fillText("CANDLE STORY", margin + 36, portrait ? 280 : 170);
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, portrait ? 84 : 92, 560);
  ctx.fillText(story.token.symbol, margin, portrait ? 320 : 210);
  ctx.fillStyle = down ? DOWN : UP;
  ctx.font = font(fonts.mono, portrait ? 64 : 72, 500);
  ctx.fillText(formatPct(story.headline.changePct), margin, portrait ? 430 : 330);
  ctx.fillStyle = MUTED;
  ctx.font = font(fonts.sans, portrait ? 26 : 28, 400);
  const sub = `${formatPrice(story.headline.priceStart)} → ${formatPrice(story.headline.price)} · mcap ${formatCompact(story.headline.marketCap)}`;
  wrap(ctx, sub, w - margin * 2).forEach((line, index) => ctx.fillText(line, margin, (portrait ? 530 : 430) + index * 36));
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin, portrait ? 680 : 540);
  ctx.lineTo(margin + 120, portrait ? 680 : 540);
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, portrait ? 36 : 40, 500);
  ctx.fillText("Data by CoinGecko", margin, portrait ? 710 : 570);
  footer(ctx, fonts, w, h, margin);
}

function drawChart(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  state: FrameState,
  view: FrameView,
) {
  fillBackground(ctx, w, h);
  const portrait = h > w;
  const margin = portrait ? 40 : 56;
  const candles = story.candles;
  const live = priceAtProgress(candles, state.progress);
  const livePct = candles.length && candles[0].open ? ((live - candles[0].open) / candles[0].open) * 100 : 0;
  const accent = livePct < 0 ? DOWN : UP;

  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillStyle = GOLD;
  ctx.font = font(fonts.mono, 13, 500);
  drawBrandMark(ctx, margin, 14, 18);
  ctx.fillText("CANDLE STORY", margin + 24, 28);
  ctx.textAlign = "right";
  ctx.fillStyle = FAINT;
  ctx.fillText("DATA BY COINGECKO", w - margin, 28);

  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, portrait ? 48 : 42, 560);
  ctx.fillText(story.token.symbol, margin, portrait ? 58 : 52);
  ctx.font = font(fonts.mono, portrait ? 36 : 28, 500);
  ctx.fillStyle = accent;
  ctx.fillText(formatPct(livePct), margin, portrait ? 112 : 100);
  ctx.fillStyle = MUTED;
  ctx.font = font(fonts.sans, 16, 400);
  ctx.fillText(`${formatPrice(candles[0]?.open ?? 0)} → ${formatPrice(live)}`, margin + (portrait ? 0 : 160), portrait ? 160 : 108);

  const chartTop = portrait ? 188 : 168;
  const chartH = portrait ? 760 : 360;
  const chart = { x: margin, y: chartTop, w: w - margin * 2, h: chartH };
  paintSeries(ctx, fonts, story, chart, state, accent, view);

  const hold = state.holdIndex != null ? nearestMoment(story, state.progress) : null;
  if (hold) {
    const boxY = portrait ? 980 : 560;
    const boxH = portrait ? 200 : 110;
    ctx.fillStyle = "rgba(12,11,10,0.82)";
    roundRect(ctx, margin, boxY, w - margin * 2, boxH, 18);
    ctx.fill();
    ctx.strokeStyle = "rgba(228,177,90,0.7)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.font = font(fonts.mono, 13, 500);
    ctx.textAlign = "left";
    ctx.fillText(hold.title.toUpperCase(), margin + 24, boxY + 18);
    ctx.fillStyle = FAINT;
    ctx.textAlign = "right";
    ctx.fillText(formatStamp(hold.time * 1000), w - margin - 24, boxY + 18);
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = font(fonts.sans, portrait ? 26 : 20, 400);
    const lines = wrap(ctx, hold.detail, w - margin * 2 - 48);
    lines.slice(0, portrait ? 5 : 2).forEach((line, index) => {
      ctx.fillText(line, margin + 24, boxY + 48 + index * (portrait ? 34 : 26));
    });
  } else {
    ctx.fillStyle = FAINT;
    ctx.font = font(fonts.mono, 13, 400);
    ctx.textAlign = "left";
    ctx.fillText("24h volume · price from CoinGecko", margin, h - 36);
  }
  if (view.toggles.news) {
    const pins = matchNewsToDumps({
      candles: story.candles,
      moments: story.moments,
      news: story.news.items,
      symbol: story.token.symbol,
      name: story.token.name,
      categories: story.movedWith.categories.map((category) => category.name),
      windowMs: story.window.to - story.window.from,
    });
    const volumeH = Math.round(chart.h * 0.22);
    paintNewsCards(ctx, story.candles, { x: chart.x, y: chart.y, w: chart.w, h: chart.h - volumeH - 16 }, pins, state.progress);
  }
}

function nearestMoment(story: Story, progress: number) {
  const candles = story.candles;
  if (!candles.length || !story.moments.length) return null;
  const start = candles[0].time;
  const span = candles[candles.length - 1].time - start || 1;
  let best = story.moments[0];
  let dist = Infinity;
  for (const moment of story.moments) {
    const d = Math.abs((moment.time - start) / span - progress);
    if (d < dist) {
      best = moment;
      dist = d;
    }
  }
  return dist < 0.05 ? best : null;
}

function priceAtProgress(candles: Candle[], progress: number): number {
  if (!candles.length) return 0;
  const f = Math.max(0, Math.min(1, progress)) * (candles.length - 1);
  const i = Math.floor(f);
  const t = f - i;
  const a = candles[i];
  const b = candles[Math.min(candles.length - 1, i + 1)];
  return a.close + (b.close - a.close) * t;
}

function paintSeries(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  rect: { x: number; y: number; w: number; h: number },
  state: FrameState,
  accent: string,
  view: FrameView,
) {
  const candles = story.candles;
  if (candles.length < 2) return;
  const volumeH = Math.round(rect.h * 0.22);
  const plotH = rect.h - volumeH - 16;
  const lows = candles.map((candle) => candle.low);
  const highs = candles.map((candle) => candle.high);
  const min = Math.min(...lows);
  const max = Math.max(...highs);
  const pad = (max - min) * 0.12 || max * 0.05 || 1;
  const yMin = min - pad;
  const yMax = max + pad;
  const vols = candles.map((candle) => candle.volume);
  const maxVol = Math.max(...vols, 1);
  const n = candles.length;
  const last = Math.max(1, state.progress * (n - 1));

  const xAt = (index: number) => rect.x + (index / (n - 1)) * rect.w;
  const yAt = (price: number) => rect.y + ((yMax - price) / (yMax - yMin)) * plotH;

  ctx.save();
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
  ctx.clip();
  ctx.fillStyle = "rgba(246,241,231,0.03)";
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  ctx.strokeStyle = "rgba(246,241,231,0.08)";
  ctx.lineWidth = 1;
  ctx.font = font(fonts.mono, 12, 400);
  ctx.fillStyle = FAINT;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (let g = 0; g <= 4; g++) {
    const price = yMax - ((yMax - yMin) * g) / 4;
    const y = yAt(price);
    ctx.beginPath();
    ctx.moveTo(rect.x, y);
    ctx.lineTo(rect.x + rect.w, y);
    ctx.stroke();
    ctx.fillText(formatPrice(price), rect.x + 8, y - 6);
  }

  paintMarkup(ctx, candles, { x: rect.x, y: rect.y, w: rect.w, h: plotH }, view.toggles, view.markup);

  const volTop = rect.y + plotH + 16;
  if (view.toggles.volume) for (let i = 0; i < n; i++) {
    const bw = Math.max(1, rect.w / n - 1);
    const bh = (candles[i].volume / maxVol) * (volumeH - 8);
    ctx.fillStyle = "rgba(228,177,90,0.16)";
    ctx.fillRect(xAt(i) - bw / 2, volTop + volumeH - bh, bw, bh);
  }
  ctx.beginPath();
  ctx.moveTo(xAt(0), yAt(candles[0].close));
  for (let i = 1; i < n; i++) ctx.lineTo(xAt(i), yAt(candles[i].close));
  ctx.strokeStyle = "rgba(246,241,231,0.45)";
  ctx.lineWidth = 2;
  ctx.stroke();

  if (view.toggles.volume) for (let i = 0; i < n; i++) {
    if (i > last) break;
    const bw = Math.max(1, rect.w / n - 1);
    const bh = (candles[i].volume / maxVol) * (volumeH - 8);
    ctx.fillStyle = i / (n - 1) <= state.progress ? "rgba(228,177,90,0.55)" : "rgba(228,177,90,0.12)";
    ctx.fillRect(xAt(i) - bw / 2, volTop + volumeH - bh, bw, bh);
  }

  ctx.beginPath();
  ctx.moveTo(xAt(0), yAt(candles[0].close));
  const endIndex = Math.floor(last);
  for (let i = 1; i <= endIndex; i++) ctx.lineTo(xAt(i), yAt(candles[i].close));
  const frac = last - endIndex;
  const tipX = xAt(last);
  const tipY = yAt(priceAtProgress(candles, state.progress));
  if (frac > 0 && endIndex < n - 1) ctx.lineTo(tipX, tipY);

  ctx.lineTo(tipX, rect.y + plotH);
  ctx.lineTo(rect.x, rect.y + plotH);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, rect.y, 0, rect.y + plotH);
  fill.addColorStop(0, accent === DOWN ? "rgba(255,77,46,0.28)" : "rgba(31,191,143,0.28)");
  fill.addColorStop(1, "rgba(12,11,10,0)");
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(xAt(0), yAt(candles[0].close));
  for (let i = 1; i <= endIndex; i++) ctx.lineTo(xAt(i), yAt(candles[i].close));
  if (frac > 0 && endIndex < n - 1) ctx.lineTo(tipX, tipY);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.lineJoin = "round";
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.arc(tipX, tipY, 5, 0, Math.PI * 2);
  ctx.fill();

  if (view.toggles.moves) story.moments.forEach((moment) => {
    const pos = (moment.time - candles[0].time) / (candles[candles.length - 1].time - candles[0].time || 1);
    if (pos > state.progress + 0.001) return;
    const mi = Math.round(pos * (n - 1));
    const x = xAt(Math.max(0, Math.min(n - 1, mi)));
    const y = yAt(candles[Math.max(0, Math.min(n - 1, mi))].close);
    const active = state.holdIndex != null && Math.abs(pos - state.progress) < 0.03;
    const radius = active ? 8 + Math.sin(state.pulse * Math.PI) * 3 : 5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = active ? GOLD : moment.kind === "pump" ? UP : DOWN;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = BG;
    ctx.stroke();
  });

  ctx.restore();
}

export async function recordStory(
  canvas: HTMLCanvasElement,
  story: Story,
  onProgress?: (ratio: number) => void,
  view?: FrameView,
): Promise<{ blob: Blob; ext: "mp4" | "webm" }> {
  const chosen = pickVideoMime();
  if (!chosen) throw new Error("This browser can't record video. Try Chrome.");
  await document.fonts.ready;
  await loadBrandLogo();

  const newsTimes =
    !view || view.toggles.news
      ? matchNewsToDumps({
          candles: story.candles,
          moments: story.moments,
          news: story.news.items,
          symbol: story.token.symbol,
          name: story.token.name,
          categories: story.movedWith.categories.map((category) => category.name),
          windowMs: story.window.to - story.window.from,
        }).map((pin) => pin.time)
      : [];
  const fractions = momentFractions(
    story.candles.map((candle) => candle.time),
    [...story.moments.map((moment) => moment.time), ...newsTimes],
  );
  const total = totalMs(fractions.length);
  const manual = canvas.captureStream(0);
  const track = manual.getVideoTracks()[0] as CanvasCaptureMediaStreamTrack | undefined;
  const manualFrames = Boolean(track && typeof track.requestFrame === "function");
  const stream = manualFrames ? manual : canvas.captureStream(30);
  if (!manualFrames) manual.getTracks().forEach((item) => item.stop());
  const recorder = new MediaRecorder(stream, {
    mimeType: chosen.mime,
    videoBitsPerSecond: 6_000_000,
  });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data);
  };

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve();
    recorder.onerror = () => reject(new Error("The recorder failed."));
  });

  drawFrame(canvas, story, frameAt(0, fractions), view);
  if (track && typeof track.requestFrame === "function") track.requestFrame();
  recorder.start(200);

  await new Promise<void>((resolve) => {
    const started = performance.now();
    let lastPaint = 0;
    const step = (now: number) => {
      if (now - lastPaint < 33) {
        requestAnimationFrame(step);
        return;
      }
      lastPaint = now;
      const elapsed = now - started;
      const state = frameAt(elapsed, fractions);
      drawFrame(canvas, story, state, view);
      if (manualFrames && track) track.requestFrame();
      onProgress?.(Math.min(0.99, elapsed / total));
      if (state.done) {
        resolve();
        return;
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  await new Promise((resolve) => setTimeout(resolve, 160));
  recorder.stop();
  stream.getTracks().forEach((item) => item.stop());
  await stopped;
  onProgress?.(1);
  const blob = new Blob(chunks, { type: chosen.mime });
  if (!blob.size) throw new Error("The recording was empty.");
  return { blob, ext: chosen.ext };
}
