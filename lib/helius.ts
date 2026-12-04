import { cached } from "./cache";
import { formatStamp } from "./format";
import type { Candle, MomentKind, SellerRow } from "./types";

const PAD_SEC = 2 * 60 * 60;

export interface SellerAnchor {
  time: number;
  kind: MomentKind | string;
  title: string;
}

export interface SellerSlice {
  fromSec: number;
  toSec: number;
  label: string;
}

/** Hours around the largest down candle and the drawdown start, clamped to the story window. */
export function sellerSlices(moments: SellerAnchor[], fromSec: number, toSec: number): SellerSlice[] {
  const anchors = moments.filter((moment) => moment.kind === "drop" || moment.kind === "drawdown");
  const chosen = anchors.length ? anchors : moments.slice(0, 1);
  if (!chosen.length) {
    return [{ fromSec: Math.max(fromSec, toSec - PAD_SEC), toSec, label: "the end of the window" }];
  }
  const raw = chosen
    .map((moment) => ({
      fromSec: Math.max(fromSec, moment.time - PAD_SEC),
      toSec: Math.min(toSec, moment.time + PAD_SEC),
      label: moment.title,
    }))
    .filter((slice) => slice.toSec > slice.fromSec)
    .sort((a, b) => a.fromSec - b.fromSec);
  const merged: SellerSlice[] = [];
  for (const slice of raw) {
    const last = merged[merged.length - 1];
    if (last && slice.fromSec <= last.toSec + 15 * 60) {
      last.toSec = Math.max(last.toSec, slice.toSec);
      if (!last.label.includes(slice.label)) last.label = `${last.label} and ${slice.label}`;
    } else {
      merged.push({ ...slice });
    }
  }
  return merged.length ? merged : [{ fromSec: Math.max(fromSec, toSec - PAD_SEC), toSec, label: "the end of the window" }];
}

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

export async function loadSellers(
  mint: string,
  fromMs: number,
  toMs: number,
  candles: Candle[],
  moments: SellerAnchor[] = [],
): Promise<{
  rows: SellerRow[];
  note: string;
}> {
  const key = process.env.HELIUS_API_KEY;
  if (!key) {
    throw new Error("Set HELIUS_API_KEY to load the largest net sellers from Helius swap history.");
  }

  const fromSec = Math.floor(fromMs / 1000);
  const toSec = Math.floor(toMs / 1000);
  const slices = sellerSlices(moments, fromSec, toSec);
  const sliceKey = slices.map((slice) => `${slice.fromSec}-${slice.toSec}`).join(",");
  const txs = await cached(`helius:${mint}:${sliceKey}`, 60_000, () => fetchSliceSwaps(mint, key, slices));

  const net = new Map<string, { sold: number; soldUsd: number; txCount: number }>();

  for (const tx of txs) {
    const when = tx.timestamp ?? 0;
    if (when && (when < fromSec || when > toSec)) continue;
    const px = priceAt(candles, when || toSec);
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
      const row = net.get(wallet) ?? { sold: 0, soldUsd: 0, txCount: 0 };
      row.sold += amount;
      row.soldUsd += amount * px;
      row.txCount += 1;
      net.set(wallet, row);
    }
  }

  const priced = [...net.entries()]
    .map(([wallet, row]) => ({
      wallet,
      sold: row.sold,
      txCount: row.txCount,
      soldUsd: row.soldUsd,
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
      ? `Sampled ${txs.length} Helius swaps in ${sliceLabel(slices)}. Shares are of that sell flow, valued at the CoinGecko price nearest each swap.`
      : `Helius returned no swaps in ${sliceLabel(slices)}.`,
  };
}

function sliceLabel(slices: SellerSlice[]): string {
  return slices
    .map((slice) => `${slice.label} (${formatStamp(slice.fromSec * 1000)} – ${formatStamp(slice.toSec * 1000)})`)
    .join("; ");
}

interface SignatureRow {
  signature?: string;
  blockTime?: number | null;
}

interface SignaturePage {
  data?: SignatureRow[];
  paginationToken?: string | null;
}

async function fetchSliceSwaps(mint: string, key: string, slices: SellerSlice[]): Promise<HeliusTx[]> {
  const signatures = new Map<string, number>();
  for (const slice of slices) {
    const rows = await signaturesInSlice(mint, key, slice);
    for (const row of rows) {
      if (row.signature) signatures.set(row.signature, row.blockTime ?? 0);
    }
  }
  if (!signatures.size) return [];
  return parseEnhanced(key, [...signatures.keys()]);
}

/**
 * Land inside a time slice with an indexed blockTime filter, then page with
 * paginationToken (the before-cursor) until the slice start (the until bound).
 */
async function signaturesInSlice(mint: string, key: string, slice: SellerSlice): Promise<SignatureRow[]> {
  const collected: SignatureRow[] = [];
  let paginationToken: string | undefined;
  for (let page = 0; page < 2; page++) {
    const config: Record<string, unknown> = {
      transactionDetails: "signatures",
      sortOrder: "desc",
      limit: 100,
      commitment: "finalized",
      filters: {
        blockTime: { gte: slice.fromSec, lte: slice.toSec },
        status: "succeeded",
      },
    };
    // paginationToken is the chronological before-cursor. blockTime.gte is the until bound.
    if (paginationToken) config.paginationToken = paginationToken;
    const result = await heliusRpc<SignaturePage>(key, "getTransactionsForAddress", [mint, config]);
    const rows = result?.data ?? [];
    if (!rows.length) break;
    collected.push(...rows);
    const oldest = rows[rows.length - 1];
    if ((oldest?.blockTime ?? 0) > 0 && (oldest.blockTime ?? 0) < slice.fromSec) break;
    if (!result.paginationToken || result.paginationToken === paginationToken) break;
    paginationToken = result.paginationToken;
  }
  return collected.filter((row) => {
    const when = row.blockTime ?? 0;
    return row.signature && (!when || (when >= slice.fromSec && when <= slice.toSec));
  });
}

async function heliusRpc<T>(key: string, method: string, params: unknown[]): Promise<T> {
  const response = await fetch(`https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: "candle-story", method, params }),
    cache: "no-store",
  });
  const payload = (await response.json().catch(() => null)) as { result?: T; error?: { message?: string } } | null;
  if (!response.ok || !payload || payload.error) {
    throw new Error(`Helius ${method} ${response.status}: ${payload?.error?.message ?? response.statusText}`.slice(0, 220));
  }
  return payload.result as T;
}

async function parseEnhanced(key: string, signatures: string[]): Promise<HeliusTx[]> {
  const parsed: HeliusTx[] = [];
  for (let index = 0; index < signatures.length; index += 100) {
    const response = await fetch(`https://mainnet.helius-rpc.com/v0/transactions?api-key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ transactions: signatures.slice(index, index + 100) }),
      cache: "no-store",
    });
    const payload = (await response.json().catch(() => null)) as unknown;
    if (!response.ok || !Array.isArray(payload)) {
      const message = typeof payload === "object" && payload && "error" in payload ? String((payload as { error: unknown }).error) : response.statusText;
      throw new Error(`Helius parse ${response.status}: ${message}`.slice(0, 220));
    }
    parsed.push(...(payload as HeliusTx[]));
  }
  return parsed;
}
