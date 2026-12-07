import { formatCompact, formatMultiple, formatPct, formatPrice, formatStamp, shortWallet } from "../format";
import { buildMarkup, PRO_VIEW, type ChartMarkup, type OverlayToggles } from "../analysis/markup";
import type { Story } from "../types";
import { paintMarkup, paintNewsCards } from "./overlays";
import { matchNewsToDumps } from "../analysis/newsPins";
import {
  DOWN,
  FAINT,
  GOLD,
  INK,
  MUTED,
  UP,
  canvasBlob,
  loadBrandLogo,
  fillBackground,
  font,
  footer,
  readFonts,
  wrap,
  type BrandFonts,
} from "./canvas";

export type CardKind = "headline" | "chart" | "sellers" | "news" | "moved" | "post";
export type CardSize = "square" | "landscape";

export const CARD_PIXELS: Record<CardSize, { w: number; h: number }> = {
  square: { w: 1080, h: 1080 },
  landscape: { w: 1200, h: 675 },
};

export async function renderCard(
  story: Story,
  kind: CardKind,
  size: CardSize,
  view?: { toggles: OverlayToggles; markup: ChartMarkup },
): Promise<Blob> {
  await document.fonts.ready;
  await loadBrandLogo();
  const { w, h } = CARD_PIXELS[size];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");
  const fonts = readFonts();
  fillBackground(ctx, w, h);
  const landscape = size === "landscape";
  const margin = landscape ? 56 : 72;
  const drawn = view ?? { toggles: PRO_VIEW, markup: buildMarkup(story.candles) };
  if (kind === "headline") drawHeadline(ctx, fonts, story, w, h, margin, landscape);
  else if (kind === "chart") drawChartCard(ctx, fonts, story, w, h, margin, landscape, drawn);
  else if (kind === "sellers") drawSellers(ctx, fonts, story, w, h, margin, landscape);
  else if (kind === "news") drawNews(ctx, fonts, story, w, h, margin, landscape);
  else if (kind === "moved") drawMoved(ctx, fonts, story, w, h, margin, landscape);
  else drawPost(ctx, fonts, story, w, h, margin, landscape);
  footer(ctx, fonts, w, h, margin);
  return canvasBlob(canvas);
}

function kicker(ctx: CanvasRenderingContext2D, fonts: BrandFonts, text: string, x: number, y: number) {
  ctx.fillStyle = GOLD;
  ctx.font = font(fonts.mono, 16, 500);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(text.toUpperCase(), x, y);
}

function drawHeadline(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  margin: number,
  landscape: boolean,
) {
  kicker(ctx, fonts, `${story.token.name} · ${story.window.preset}`, margin, margin);
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, landscape ? 64 : 92, 560);
  ctx.fillText(story.token.symbol, margin, margin + 28);
  const down = story.headline.changePct < 0;
  ctx.fillStyle = down ? DOWN : UP;
  ctx.font = font(fonts.mono, landscape ? 72 : 96, 500);
  ctx.fillText(formatPct(story.headline.changePct), margin, landscape ? margin + 110 : margin + 140);
  ctx.fillStyle = MUTED;
  ctx.font = font(fonts.sans, landscape ? 22 : 26, 400);
  const sub = `${formatPrice(story.headline.priceStart)} → ${formatPrice(story.headline.price)}`;
  ctx.fillText(sub, margin, landscape ? margin + 200 : margin + 260);

  const stats = [
    ["Close", formatPrice(story.headline.price)],
    ["24h vol vs prior", formatMultiple(story.headline.volumeRatio)],
    ["Market cap", formatCompact(story.headline.marketCap)],
    ["From ATH", formatPct(story.headline.athDistancePct)],
  ];
  const top = landscape ? 300 : 420;
  const colW = (w - margin * 2) / (landscape ? 4 : 2);
  stats.forEach((stat, index) => {
    const col = landscape ? index : index % 2;
    const row = landscape ? 0 : Math.floor(index / 2);
    const x = margin + col * colW;
    const y = top + row * 140;
    ctx.fillStyle = FAINT;
    ctx.font = font(fonts.mono, 14, 400);
    ctx.fillText(stat[0].toUpperCase(), x, y);
    ctx.fillStyle = INK;
    ctx.font = font(fonts.serif, landscape ? 32 : 40, 560);
    ctx.fillText(stat[1], x, y + 28);
  });

  if (!landscape) {
    ctx.fillStyle = MUTED;
    ctx.font = font(fonts.sans, 22, 400);
    wrap(ctx, story.blurbs.headline, w - margin * 2)
      .slice(0, 6)
      .forEach((line, index) => ctx.fillText(line, margin, 760 + index * 32));
  }
}

function drawChartCard(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  margin: number,
  landscape: boolean,
  view: { toggles: OverlayToggles; markup: ChartMarkup },
) {
  kicker(ctx, fonts, "The path", margin, margin);
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, landscape ? 42 : 56, 560);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(`${story.token.symbol} ${formatPct(story.headline.changePct)}`, margin, margin + 28);
  const rect = {
    x: margin,
    y: landscape ? 150 : 180,
    w: w - margin * 2,
    h: landscape ? 360 : 520,
  };
  const candles = story.candles;
  if (candles.length < 2) return;
  const min = Math.min(...candles.map((candle) => candle.low));
  const max = Math.max(...candles.map((candle) => candle.high));
  const pad = (max - min) * 0.1 || 1;
  const xAt = (i: number) => rect.x + (i / (candles.length - 1)) * rect.w;
  const yAt = (price: number) => rect.y + ((max + pad - price) / (max - min + pad * 2)) * rect.h;
  paintMarkup(ctx, candles, rect, view.toggles, view.markup);
  ctx.beginPath();
  candles.forEach((candle, index) => {
    const x = xAt(index);
    const y = yAt(candle.close);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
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
    paintNewsCards(ctx, candles, rect, pins, 1);
  }
  ctx.strokeStyle = story.headline.changePct < 0 ? DOWN : UP;
  ctx.lineWidth = 4;
  ctx.stroke();
  if (view.toggles.moves) story.moments.forEach((moment) => {
    const start = candles[0].time;
    const span = candles[candles.length - 1].time - start || 1;
    const pos = (moment.time - start) / span;
    const index = Math.round(pos * (candles.length - 1));
    const x = xAt(Math.max(0, Math.min(candles.length - 1, index)));
    const y = yAt(candles[Math.max(0, Math.min(candles.length - 1, index))].close);
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, Math.PI * 2);
    ctx.fillStyle = GOLD;
    ctx.fill();
  });
  ctx.fillStyle = MUTED;
  ctx.font = font(fonts.sans, 18, 400);
  const caption = story.moments.map((moment) => moment.title).join("  ·  ") || "No standout candle";
  wrap(ctx, caption, w - margin * 2)
    .slice(0, 2)
    .forEach((line, index) => ctx.fillText(line, margin, rect.y + rect.h + 24 + index * 26));
}

function drawSellers(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  margin: number,
  landscape: boolean,
) {
  kicker(ctx, fonts, "Largest net sellers", margin, margin);
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, landscape ? 40 : 52, 560);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(story.token.symbol, margin, margin + 26);
  ctx.fillStyle = MUTED;
  ctx.font = font(fonts.sans, 18, 400);
  const note = story.sellers.rows.length
    ? "Share of the sell flow parsed for this window."
    : story.sellers.reason || "Sellers unavailable.";
  wrap(ctx, note, w - margin * 2).slice(0, 2).forEach((line, index) => ctx.fillText(line, margin, margin + (landscape ? 90 : 110) + index * 24));
  const rows = story.sellers.rows.slice(0, landscape ? 4 : 6);
  const top = landscape ? 180 : 230;
  rows.forEach((row, index) => {
    const y = top + index * (landscape ? 90 : 110);
    ctx.fillStyle = INK;
    ctx.font = font(fonts.mono, landscape ? 26 : 30, 500);
    ctx.fillText(shortWallet(row.wallet), margin, y);
    ctx.textAlign = "right";
    ctx.fillStyle = DOWN;
    ctx.fillText(formatCompact(row.soldUsd), w - margin, y);
    ctx.textAlign = "left";
    ctx.fillStyle = FAINT;
    ctx.font = font(fonts.sans, 16, 400);
    ctx.fillText(`${row.pctOfVolume.toFixed(1)}% of parsed sell volume · ${row.txCount} swaps`, margin, y + 36);
  });
  if (!rows.length) {
    ctx.fillStyle = INK;
    ctx.font = font(fonts.serif, 36, 500);
    wrap(ctx, story.sellers.reason || "No seller sample.", w - margin * 2)
      .slice(0, 6)
      .forEach((line, index) => ctx.fillText(line, margin, 280 + index * 48));
  }
}

function drawNews(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  margin: number,
  landscape: boolean,
) {
  kicker(ctx, fonts, "Around the same time", margin, margin);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, landscape ? 36 : 48, 560);
  ctx.fillText("Headlines, not causes", margin, margin + 24);
  const items = story.news.items.slice(0, landscape ? 3 : 5);
  const top = landscape ? 140 : 180;
  if (!items.length) {
    ctx.fillStyle = MUTED;
    ctx.font = font(fonts.sans, 24, 400);
    wrap(ctx, story.news.reason || "No headlines around this window.", w - margin * 2).forEach((line, index) =>
      ctx.fillText(line, margin, top + index * 34),
    );
    return;
  }
  items.forEach((item, index) => {
    const y = top + index * (landscape ? 140 : 150);
    ctx.fillStyle = GOLD;
    ctx.font = font(fonts.mono, 14, 500);
    ctx.fillText(`${item.source.toUpperCase()} · ${formatStamp(item.publishedAt)}`, margin, y);
    ctx.fillStyle = INK;
    ctx.font = font(fonts.serif, landscape ? 26 : 30, 500);
    wrap(ctx, item.title, w - margin * 2)
      .slice(0, 2)
      .forEach((line, lineIndex) => ctx.fillText(line, margin, y + 28 + lineIndex * 34));
  });
}

function drawMoved(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  margin: number,
  landscape: boolean,
) {
  kicker(ctx, fonts, "What moved with it", margin, margin);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, landscape ? 36 : 46, 560);
  wrap(ctx, story.movedWith.read, w - margin * 2)
    .slice(0, landscape ? 3 : 6)
    .forEach((line, index) => ctx.fillText(line, margin, margin + 36 + index * (landscape ? 40 : 52)));
  const cats = story.movedWith.categories.slice(0, 3);
  const top = landscape ? 280 : 520;
  const colW = (w - margin * 2) / Math.max(1, cats.length);
  cats.forEach((category, index) => {
    const x = margin + index * colW;
    ctx.fillStyle = FAINT;
    ctx.font = font(fonts.mono, 14, 400);
    ctx.fillText(category.name.toUpperCase().slice(0, 22), x, top);
    ctx.fillStyle = (category.changePct ?? 0) < 0 ? DOWN : UP;
    ctx.font = font(fonts.serif, landscape ? 36 : 44, 560);
    ctx.fillText(formatPct(category.changePct), x, top + 24);
    ctx.fillStyle = MUTED;
    ctx.font = font(fonts.sans, 16, 400);
    const peers = category.peers
      .slice(0, 3)
      .map((peer) => `${peer.symbol} ${formatPct(peer.changePct)}`)
      .join("   ");
    ctx.fillText(peers.slice(0, 42), x, top + (landscape ? 78 : 90));
  });
}

function drawPost(
  ctx: CanvasRenderingContext2D,
  fonts: BrandFonts,
  story: Story,
  w: number,
  h: number,
  margin: number,
  landscape: boolean,
) {
  kicker(ctx, fonts, story.post.engine === "openai" ? "Draft" : "Draft · template", margin, margin);
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = INK;
  ctx.font = font(fonts.serif, landscape ? 28 : 34, 500);
  const text = story.post.thread.slice(0, landscape ? 4 : 6).join("\n\n");
  const lines = text.split("\n");
  let y = margin + 40;
  ctx.font = font(fonts.sans, landscape ? 22 : 26, 400);
  for (const line of lines) {
    if (!line) {
      y += 16;
      continue;
    }
    const wrapped = wrap(ctx, line, w - margin * 2);
    for (const part of wrapped) {
      if (y > h - 120) return;
      ctx.fillText(part, margin, y);
      y += landscape ? 30 : 36;
    }
  }
}
