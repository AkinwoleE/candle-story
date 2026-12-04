export type MoveDirection = "dump" | "pump" | "flat";
export type SeverityTier = "Ripple" | "Wave" | "Swell" | "Tsunami";
export type RankLetter = "S" | "A" | "B" | "C" | "D";
export type WalletTier = "Minnow" | "Dolphin" | "Whale" | "Leviathan";

export interface MoveScore {
  direction: MoveDirection;
  /** 0–100. Magnitude, volume, path, and distance from the all-time high. */
  value: number;
  tier: SeverityTier;
  rank: RankLetter;
  label: "Dump Score" | "Pump Score" | "Flat tape";
}

export interface ScoreInput {
  changePct: number;
  volumeRatio: number | null;
  highToEndPct: number;
  athDistancePct: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function tierFor(score: number): SeverityTier {
  if (score >= 75) return "Tsunami";
  if (score >= 50) return "Swell";
  if (score >= 25) return "Wave";
  return "Ripple";
}

export function rankFor(score: number): RankLetter {
  if (score >= 90) return "S";
  if (score >= 75) return "A";
  if (score >= 50) return "B";
  if (score >= 25) return "C";
  return "D";
}

/**
 * A desk score for how violent the window was.
 * It is a reading of the tape, not a forecast and not a cause.
 */
export function scoreMove(input: ScoreInput): MoveScore {
  const direction: MoveDirection = input.changePct <= -1 ? "dump" : input.changePct >= 1 ? "pump" : "flat";
  const magnitude = clamp((Math.abs(input.changePct) / 40) * 50, 0, 50);
  const volume = input.volumeRatio == null ? 0 : clamp(((input.volumeRatio - 1) / 2) * 25, 0, 25);
  const path = clamp((Math.abs(input.highToEndPct) / 60) * 15, 0, 15);
  const ath = direction === "flat" ? 0 : clamp((Math.abs(input.athDistancePct) / 80) * 10, 0, 10);
  const value = Math.round(clamp(magnitude + volume + path + ath, 0, 100));
  return {
    direction,
    value,
    tier: tierFor(value),
    rank: rankFor(value),
    label: direction === "dump" ? "Dump Score" : direction === "pump" ? "Pump Score" : "Flat tape",
  };
}

export function walletTier(pctOfVolume: number): WalletTier {
  if (pctOfVolume >= 30) return "Leviathan";
  if (pctOfVolume >= 15) return "Whale";
  if (pctOfVolume >= 8) return "Dolphin";
  return "Minnow";
}

/** Share-point gap versus the wallet ranked immediately above. Positive means this wallet is smaller. */
export function shareGap(pct: number, leaderPct: number): number {
  return Math.round((leaderPct - pct) * 10) / 10;
}
