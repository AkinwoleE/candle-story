export const INTRO_MS = 1400;
export const DRAW_MS = 7600;
export const HOLD_MS = 1800;
export const END_MS = 2400;

export interface FrameState {
  phase: "intro" | "chart" | "end";
  /** 0–1 along the candle series. */
  progress: number;
  holdIndex: number | null;
  /** 0–1 through the current hold, used for a pulse. */
  pulse: number;
  done: boolean;
}

export function totalMs(holdCount: number): number {
  return INTRO_MS + DRAW_MS + holdCount * HOLD_MS + END_MS;
}

/** Fractions in (0, 1) where the line pauses, sorted and de-duplicated. */
export function momentFractions(candleTimes: number[], momentTimes: number[]): number[] {
  if (candleTimes.length < 2) return [];
  const start = candleTimes[0];
  const span = candleTimes[candleTimes.length - 1] - start || 1;
  const raw = momentTimes
    .map((time) => (time - start) / span)
    .filter((value) => value > 0.02 && value < 0.98)
    .sort((a, b) => a - b);
  const out: number[] = [];
  for (const value of raw) {
    if (!out.length || value - out[out.length - 1] > 0.015) out.push(value);
  }
  return out;
}

export function frameAt(elapsedMs: number, fractions: number[]): FrameState {
  const total = totalMs(fractions.length);
  if (elapsedMs >= total) {
    return { phase: "end", progress: 1, holdIndex: null, pulse: 1, done: true };
  }
  if (elapsedMs < INTRO_MS) {
    return { phase: "intro", progress: 0, holdIndex: null, pulse: elapsedMs / INTRO_MS, done: false };
  }

  let t = elapsedMs - INTRO_MS;
  let cursor = 0;
  for (let i = 0; i < fractions.length; i++) {
    const drawFrac = Math.max(0, fractions[i] - cursor);
    const drawMs = DRAW_MS * drawFrac;
    if (t < drawMs) {
      const progress = drawMs === 0 ? fractions[i] : cursor + drawFrac * (t / drawMs);
      return { phase: "chart", progress, holdIndex: null, pulse: 0, done: false };
    }
    t -= drawMs;
    if (t < HOLD_MS) {
      return { phase: "chart", progress: fractions[i], holdIndex: i, pulse: t / HOLD_MS, done: false };
    }
    t -= HOLD_MS;
    cursor = fractions[i];
  }

  const remain = Math.max(0, 1 - cursor);
  const drawMs = DRAW_MS * remain;
  if (t < drawMs) {
    const progress = drawMs === 0 ? 1 : cursor + remain * (t / drawMs);
    return { phase: "chart", progress, holdIndex: null, pulse: 0, done: false };
  }
  t -= drawMs;
  return { phase: "end", progress: 1, holdIndex: null, pulse: Math.min(1, t / END_MS), done: false };
}
