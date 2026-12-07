import { liquidationMapFromPrints, type LiquidationPrint } from "@/lib/analysis/markup";
import { rateLimit, tierLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";
import type { Candle } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const actor = requestActor(request);
  const cap = tierLimit("liquidations", actor.plan);
  const budget = rateLimit(`liquidations:${actor.id}`, cap.limit, cap.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  const body = (await request.json().catch(() => null)) as { symbol?: string; candles?: Candle[] } | null;
  const symbol = (body?.symbol ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const candles = Array.isArray(body?.candles) ? body.candles : [];
  if (!symbol || candles.length < 2) {
    return Response.json({ source: "estimated", reason: "No symbol to look up." });
  }
  const prints = await loadPrints(symbol);
  if (!prints.length) {
    return Response.json({
      source: "estimated",
      reason: `No perp liquidation feed for ${symbol}. Estimated liquidation levels are drawn from this window.`,
    });
  }
  const mapped = liquidationMapFromPrints(prints, candles);
  if (!mapped) {
    return Response.json({
      source: "estimated",
      reason: `${symbol} has perp prints, but they sit outside this window, so these levels are estimated from the candles.`,
    });
  }
  return Response.json(mapped);
}

async function loadPrints(symbol: string): Promise<LiquidationPrint[]> {
  const families = Array.from(new Set([symbol, symbol.endsWith("USDT") ? symbol.slice(0, -4) : symbol].filter(Boolean)));
  const prints: LiquidationPrint[] = [];
  if (process.env.COINGLASS_API_KEY) {
    prints.push(...(await coinglass(symbol)));
  }
  if (!prints.length) {
    for (const family of families) {
      prints.push(...(await okx(family)));
      if (prints.length) break;
    }
  }
  return prints;
}

async function okx(family: string): Promise<LiquidationPrint[]> {
  const url = `https://www.okx.com/api/v5/public/liquidation-orders?instType=SWAP&instFamily=${encodeURIComponent(family)}-USDT&state=filled`;
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!response.ok) return [];
    const payload = (await response.json()) as {
      data?: { details?: { bkPx?: string; sz?: string }[] }[];
    };
    const details = payload.data?.flatMap((row) => row.details ?? []) ?? [];
    return details
      .map((row) => ({ price: Number(row.bkPx), size: Number(row.sz) }))
      .filter((row) => Number.isFinite(row.price) && row.price > 0 && Number.isFinite(row.size));
  } catch {
    return [];
  }
}

async function coinglass(symbol: string): Promise<LiquidationPrint[]> {
  try {
    const response = await fetch(`https://open-api-v4.coinglass.com/api/futures/liquidation/aggregated-history?symbol=${encodeURIComponent(symbol)}&interval=1h`, {
      headers: { "CG-API-KEY": process.env.COINGLASS_API_KEY ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return [];
    const payload = (await response.json()) as { data?: { price?: number; longVolUsd?: number; shortVolUsd?: number }[] };
    return (payload.data ?? [])
      .map((row) => ({ price: Number(row.price), size: Number(row.longVolUsd ?? 0) + Number(row.shortVolUsd ?? 0) }))
      .filter((row) => row.price > 0 && row.size > 0);
  } catch {
    return [];
  }
}
