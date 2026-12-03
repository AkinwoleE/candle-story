import { cached } from "./cache";
import type { Candle, SellerRow } from "./types";

interface TokenAmount {
  tokenAmount?: string;
  decimals?: number;
}

interface SwapSide {
  userAccount?: string;
  mint?: string;
  rawTokenAmount?: TokenAmount;
}

interface Transfer {
  fromUserAccount?: string;
  toUserAccount?: string;
  mint?: string;
  tokenAmount?: number;
}

interface HeliusTx {
  signature?: string;
  timestamp?: number;
  type?: string;
  feePayer?: string;
  tokenTransfers?: Transfer[];
  events?: {
    swap?: {
      tokenInputs?: SwapSide[];
      tokenOutputs?: SwapSide[];
    };
  };
}

function amountOf(side: SwapSide): number {
  const raw = side.rawTokenAmount;
  if (!raw?.tokenAmount) return 0;
  const decimals = raw.decimals ?? 0;
  const value = Number(raw.tokenAmount);
  if (!Number.isFinite(value)) return 0;
  return value / 10 ** decimals;
}

function priceAt(candles: Candle[], timeSec: number): number {
  if (!candles.length) return 0;
  let best = candles[0];
  let dist = Math.abs(candles[0].time - timeSec);
  for (const candle of candles) {
    const next = Math.abs(candle.time - timeSec);
    if (next < dist) {
      best = candle;
      dist = next;
    }
  }
  return best.close;
}

export async function loadSellers(mint: string, fromMs: number, toMs: number, candles: Candle[]): Promise<{
  rows: SellerRow[];
  note: string;
}> {
  const key = process.env.HELIUS_API_KEY;
  if (!key) {
    throw new Error("Set HELIUS_API_KEY to load the largest net sellers from Helius swap history.");
  }

  const fromSec = Math.floor(fromMs / 1000);
  const toSec = Math.floor(toMs / 1000);
  const txs = await cached(`helius:${mint}:${fromSec}:${toSec}`, 60_000, () => fetchSwaps(mint, key, fromSec, toSec));

  const net = new Map<string, { sold: number; txCount: number }>();

  for (const tx of txs) {
    const when = tx.timestamp ?? 0;
    if (when && (when < fromSec || when > toSec)) continue;
    const soldThisTx = new Map<string, number>();
    const swap = tx.events?.swap;
    const inputs = swap?.tokenInputs ?? [];
    let usedSwap = false;
    for (const input of inputs) {
      if (!input.mint || input.mint !== mint || !input.userAccount) continue;
      const amount = amountOf(input);
      if (amount <= 0) continue;
      usedSwap = true;
      soldThisTx.set(input.userAccount, (soldThisTx.get(input.userAccount) ?? 0) + amount);
    }
    if (!usedSwap) {
      const flows = new Map<string, number>();
      for (const transfer of tx.tokenTransfers ?? []) {
        if (transfer.mint !== mint || !transfer.tokenAmount) continue;
        if (transfer.fromUserAccount) {
          flows.set(transfer.fromUserAccount, (flows.get(transfer.fromUserAccount) ?? 0) + transfer.tokenAmount);
        }
        if (transfer.toUserAccount) {
          flows.set(transfer.toUserAccount, (flows.get(transfer.toUserAccount) ?? 0) - transfer.tokenAmount);
        }
      }
      for (const [wallet, amount] of flows) {
        if (amount > 0) soldThisTx.set(wallet, amount);
      }
    }
    for (const [wallet, amount] of soldThisTx) {
      const row = net.get(wallet) ?? { sold: 0, txCount: 0 };
      row.sold += amount;
      row.txCount += 1;
      net.set(wallet, row);
    }
  }

  const priced = [...net.entries()]
    .map(([wallet, row]) => ({
      wallet,
      sold: row.sold,
      txCount: row.txCount,
      soldUsd: row.sold * priceAt(candles, toSec),
    }))
    .filter((row) => row.sold > 0 && row.wallet.length > 20)
    .sort((a, b) => b.soldUsd - a.soldUsd)
    .slice(0, 8);

  const total = priced.reduce((sum, row) => sum + row.soldUsd, 0);
  return {
    rows: priced.map((row) => ({
      ...row,
      pctOfVolume: total ? (row.soldUsd / total) * 100 : 0,
    })),
    note: txs.length
      ? `Parsed from ${txs.length} Helius swap transactions that touch this mint (capped sample). Shares are of that sell flow, valued at the CoinGecko close.`
      : "Helius returned no swaps for this mint in the window.",
  };
}

async function fetchSwaps(mint: string, key: string, fromSec: number, toSec: number): Promise<HeliusTx[]> {
  const collected: HeliusTx[] = [];
  let before: string | null = null;
  for (let page = 0; page < 4; page++) {
    const url = new URL(`https://mainnet.helius-rpc.com/v0/addresses/${mint}/transactions`);
    url.searchParams.set("api-key", key);
    url.searchParams.set("type", "SWAP");
    url.searchParams.set("limit", "100");
    url.searchParams.set("sort-order", "desc");
    url.searchParams.set("gte-time", String(fromSec));
    url.searchParams.set("lte-time", String(toSec));
    if (before) url.searchParams.set("before-signature", before);

    const response = await fetch(url, { cache: "no-store" });
    const payload = (await response.json().catch(() => null)) as unknown;
    if (!response.ok) {
      const message = typeof payload === "object" && payload && "error" in payload ? String((payload as { error: unknown }).error) : response.statusText;
      throw new Error(`Helius ${response.status}: ${message}`.slice(0, 220));
    }
    if (!Array.isArray(payload)) {
      const record = payload as { signature?: string; error?: string; message?: string } | null;
      if (record?.signature && record.signature !== before && page < 3) {
        before = record.signature;
        continue;
      }
      if (collected.length) break;
      const message = record?.error || record?.message || "Helius returned an unexpected payload";
      throw new Error(String(message).slice(0, 220));
    }
    const batch = payload as HeliusTx[];
    if (!batch.length) break;
    collected.push(...batch);
    const last = batch[batch.length - 1]?.signature;
    if (!last || last === before) break;
    before = last;
    const oldest = batch[batch.length - 1]?.timestamp ?? 0;
    if (oldest && oldest < fromSec) break;
  }
  return collected;
}
