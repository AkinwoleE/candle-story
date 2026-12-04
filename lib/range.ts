import type { RangePreset } from "./types";

const DAY = 24 * 60 * 60 * 1000;

export const FIXTURE_END = Date.parse("2024-12-10T00:00:00.000Z");

export function isPreset(value: string | null | undefined): value is RangePreset {
  return value === "24h" || value === "7d" || value === "30d" || value === "custom";
}

export function durationMs(preset: RangePreset): number | null {
  if (preset === "24h") return DAY;
  if (preset === "7d") return 7 * DAY;
  if (preset === "30d") return 30 * DAY;
  return null;
}

export function resolveWindow(
  preset: RangePreset,
  fromRaw: string | null | undefined,
  toRaw: string | null | undefined,
  now: number,
): { from: number; to: number } {
  if (preset !== "custom") {
    const span = durationMs(preset) ?? 7 * DAY;
    return { from: now - span, to: now };
  }
  const from = fromRaw ? Date.parse(fromRaw) : NaN;
  const to = toRaw ? Date.parse(toRaw) : NaN;
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    throw new Error("Custom range needs both a start and an end.");
  }
  if (to <= from) throw new Error("The end of the range has to be after the start.");
  const span = to - from;
  if (span < 60 * 60 * 1000) throw new Error("Pick a window of at least an hour.");
  if (span > 120 * DAY) throw new Error("Keep the custom window to 120 days or less.");
  return { from, to };
}

export function presetLabel(preset: RangePreset): string {
  if (preset === "24h") return "24 hours";
  if (preset === "7d") return "7 days";
  if (preset === "30d") return "30 days";
  return "custom window";
}
