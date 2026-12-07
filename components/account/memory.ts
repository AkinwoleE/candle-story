import type { RangePreset } from "@/lib/types";

export interface WatchItem {
  id: string;
  symbol: string;
  name: string;
}

export interface SavedStory {
  id: string;
  symbol: string;
  range: RangePreset;
  from?: string;
  to?: string;
  at: number;
}

export interface DeskMemory {
  watch: WatchItem[];
  saved: SavedStory[];
}

const EMPTY: DeskMemory = { watch: [], saved: [] };

export function memoryKey(wallet: string): string {
  return `candle-desk:${wallet}`;
}

export function loadMemory(wallet: string): DeskMemory {
  try {
    const raw = localStorage.getItem(memoryKey(wallet));
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw) as DeskMemory;
    return { watch: parsed.watch ?? [], saved: parsed.saved ?? [] };
  } catch {
    return EMPTY;
  }
}

export function saveMemory(wallet: string, memory: DeskMemory) {
  const next = { watch: memory.watch.slice(0, 12), saved: memory.saved.slice(0, 12) };
  localStorage.setItem(memoryKey(wallet), JSON.stringify(next));
}
