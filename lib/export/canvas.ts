export interface BrandFonts {
  serif: string;
  sans: string;
  mono: string;
}

export const INK = "#f6f1e7";
export const MUTED = "#a39b8e";
export const FAINT = "#6f685e";
export const GOLD = "#e4b15a";
export const DOWN = "#ff4d2e";
export const UP = "#1fbf8f";
export const BG = "#0c0b0a";
export const PAPER = "#161411";

export function readFonts(): BrandFonts {
  const style = getComputedStyle(document.body);
  return {
    serif: style.getPropertyValue("--font-fraunces").trim() || "Georgia, serif",
    sans: style.getPropertyValue("--font-outfit").trim() || "sans-serif",
    mono: style.getPropertyValue("--font-plex").trim() || "monospace",
  };
}

export function font(family: string, size: number, weight = 500): string {
  return `${weight} ${size}px ${family}`;
}

export function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function fillBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(w * 0.15, 0, 0, w * 0.15, 0, w * 0.7);
  glow.addColorStop(0, "rgba(228,177,90,0.16)");
  glow.addColorStop(1, "rgba(228,177,90,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  const heat = ctx.createRadialGradient(w, h, 0, w, h, w * 0.55);
  heat.addColorStop(0, "rgba(255,77,46,0.12)");
  heat.addColorStop(1, "rgba(255,77,46,0)");
  ctx.fillStyle = heat;
  ctx.fillRect(0, 0, w, h);
}

let brandLogo: HTMLImageElement | null = null;

export function loadBrandLogo(): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();
  if (brandLogo?.complete && brandLogo.naturalWidth) return Promise.resolve();
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      brandLogo = image;
      resolve();
    };
    image.onerror = () => resolve();
    image.src = "/logo/logo-icon.svg";
  });
}

export function drawBrandMark(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  if (!brandLogo?.complete || !brandLogo.naturalWidth) return;
  ctx.drawImage(brandLogo, x, y, size, size);
}

export function footer(ctx: CanvasRenderingContext2D, fonts: BrandFonts, w: number, h: number, margin: number) {
  ctx.font = font(fonts.mono, Math.max(14, Math.round(w * 0.014)), 400);
  ctx.fillStyle = FAINT;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("DATA BY COINGECKO", margin, h - margin * 0.55);
  const label = "CANDLE STORY";
  const labelWidth = ctx.measureText(label).width;
  const size = Math.max(16, Math.round(w * 0.02));
  const textX = w - margin;
  drawBrandMark(ctx, textX - labelWidth - size - 8, h - margin * 0.55 - size + 4, size);
  ctx.textAlign = "right";
  ctx.fillText(label, textX, h - margin * 0.55);
}

export async function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  await document.fonts.ready;
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode the PNG.");
  return blob;
}
