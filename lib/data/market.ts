import { cgGet, hasCoinGeckoKey } from "./coingecko";

const TTL = 90_000;

export const MOOD_NOTE = "Derived from CoinGecko: 24h market-cap change and the share of the top 100 that are up.";

export interface TrendingCoin {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  change24hPct: number;
}

export interface MarketOverview {
  source: "live" | "sample";
  mood: { score: number; label: string; note: string };
  marketCapUsd: number;
  marketCapChange24hPct: number;
  btcDominancePct: number;
  top100Up: number;
  top100Counted: number;
  trending: TrendingCoin[];
  derivatives: { openInterestUsd: number | null; volume24hUsd: number | null };
}

interface CgGlobal {
  data?: {
    total_market_cap?: { usd?: number };
    market_cap_percentage?: { btc?: number };
    market_cap_change_percentage_24h_usd?: number;
  };
}

interface CgTrending {
  coins?: {
    item?: {
      id?: string;
      name?: string;
      symbol?: string;
      data?: {
        price?: number | string;
        price_change_percentage_24h?: number | { usd?: number };
      };
    };
  }[];
}

interface CgMarketRow {
  id?: string;
  current_price?: number | null;
  price_change_percentage_24h?: number | null;
}

interface CgDerivExchange {
  open_interest_btc?: number | string | null;
  trade_volume_24h_btc?: number | string | null;
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** 0–100 from the 24h market-cap change (−6% to +6%) and how many of the top 100 are up. */
export function marketMood(mcapChange24hPct: number, top100Up: number, top100Counted: number): { score: number; label: string } {
  const change = clamp((mcapChange24hPct + 6) / 12, 0, 1);
  const breadth = top100Counted > 0 ? clamp(top100Up / top100Counted, 0, 1) : 0.5;
  const score = Math.round(100 * (0.6 * change + 0.4 * breadth));
  const label = score >= 80 ? "Hot" : score >= 62 ? "Firm" : score >= 45 ? "Mixed" : score >= 28 ? "Soft" : "Risk-off";
  return { score, label };
}

function usd(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const n = Number(value.replace(/[^0-9.-]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function changePct(value: number | { usd?: number } | undefined): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "object" && value && typeof value.usd === "number" && Number.isFinite(value.usd)) return value.usd;
  return null;
}

function sumBtc(rows: CgDerivExchange[], field: "open_interest_btc" | "trade_volume_24h_btc"): number {
  return rows.reduce((sum, row) => {
    const n = Number(row[field]);
    return Number.isFinite(n) && n > 0 ? sum + n : sum;
  }, 0);
}

export function sampleMarket(): MarketOverview {
  const marketCapChange24hPct = 1.8;
  const top100Up = 61;
  const top100Counted = 100;
  return {
    source: "sample",
    mood: { ...marketMood(marketCapChange24hPct, top100Up, top100Counted), note: MOOD_NOTE },
    marketCapUsd: 3_420_000_000_000,
    marketCapChange24hPct,
    btcDominancePct: 56.2,
    top100Up,
    top100Counted,
    trending: [
      { id: "bitcoin", symbol: "BTC", name: "Bitcoin", priceUsd: 97_200, change24hPct: 1.4 },
      { id: "solana", symbol: "SOL", name: "Solana", priceUsd: 214, change24hPct: 2.1 },
      { id: "bonk", symbol: "BONK", name: "Bonk", priceUsd: 0.0000209, change24hPct: -4.2 },
      { id: "dogwifcoin", symbol: "WIF", name: "dogwifhat", priceUsd: 2.84, change24hPct: 3.6 },
      { id: "popcat", symbol: "POPCAT", name: "Popcat", priceUsd: 1.12, change24hPct: -1.8 },
    ],
    derivatives: { openInterestUsd: 48_200_000_000, volume24hUsd: 91_400_000_000 },
  };
}

function useSample(): boolean {
  const flag = (process.env.MOCK_DATA ?? "").trim().toLowerCase();
  return flag === "1" || flag === "true" || !hasCoinGeckoKey();
}

export async function loadMarketOverview(): Promise<MarketOverview> {
  if (useSample()) return sampleMarket();

  const [global, trending, markets, exchanges] = await Promise.all([
    cgGet<CgGlobal>("/global", TTL),
    cgGet<CgTrending>("/search/trending", TTL),
    cgGet<CgMarketRow[]>(
      "/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false&price_change_percentage=24h",
      TTL,
    ),
    cgGet<CgDerivExchange[]>("/derivatives/exchanges", TTL).catch(() => [] as CgDerivExchange[]),
  ]);

  const marketCapUsd = global.data?.total_market_cap?.usd;
  const marketCapChange24hPct = global.data?.market_cap_change_percentage_24h_usd;
  const btcDominancePct = global.data?.market_cap_percentage?.btc;
  if (marketCapUsd == null || marketCapChange24hPct == null || btcDominancePct == null) {
    throw new Error("CoinGecko global data was incomplete.");
  }

  const counted = markets.filter((row) => typeof row.price_change_percentage_24h === "number");
  const top100Up = counted.filter((row) => (row.price_change_percentage_24h ?? 0) > 0).length;
  const btcPrice = markets.find((row) => row.id === "bitcoin")?.current_price;
  const oiBtc = sumBtc(exchanges, "open_interest_btc");
  const volBtc = sumBtc(exchanges, "trade_volume_24h_btc");
  const toUsd = (btc: number) => (btcPrice && btc > 0 ? btc * btcPrice : null);

  const coins: TrendingCoin[] = [];
  for (const row of trending.coins ?? []) {
    const item = row.item;
    const priceUsd = usd(item?.data?.price);
    const pct = changePct(item?.data?.price_change_percentage_24h);
    if (!item?.id || !item.symbol || priceUsd == null || pct == null) continue;
    coins.push({
      id: item.id,
      symbol: item.symbol.toUpperCase(),
      name: item.name || item.symbol.toUpperCase(),
      priceUsd,
      change24hPct: pct,
    });
    if (coins.length === 5) break;
  }

  return {
    source: "live",
    mood: { ...marketMood(marketCapChange24hPct, top100Up, counted.length), note: MOOD_NOTE },
    marketCapUsd,
    marketCapChange24hPct,
    btcDominancePct,
    top100Up,
    top100Counted: counted.length,
    trending: coins,
    derivatives: { openInterestUsd: toUsd(oiBtc), volume24hUsd: toUsd(volBtc) },
  };
}
