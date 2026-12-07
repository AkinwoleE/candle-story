import { cached, createLimiter } from "./cache";

const BASE = "https://pro-api.coingecko.com/api/v3";
const limit = createLimiter(4);

export class CoinGeckoError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "CoinGeckoError";
  }
}

export function hasCoinGeckoKey(): boolean {
  return Boolean(process.env.COINGECKO_API_KEY);
}

export async function cgGet<T>(path: string, ttlMs: number): Promise<T> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new CoinGeckoError(0, "COINGECKO_API_KEY is not set");
  return cached(`cg:${path}`, ttlMs, () =>
    limit(async () => {
      const response = await fetch(`${BASE}${path}`, {
        headers: {
          accept: "application/json",
          "x-cg-pro-api-key": key,
        },
        cache: "no-store",
      });
      if (!response.ok) {
        const body = (await response.text()).slice(0, 180);
        throw new CoinGeckoError(response.status, `CoinGecko ${response.status} on ${path.split("?")[0]}: ${body}`);
      }
      return (await response.json()) as T;
    }),
  );
}

export interface CgSearchCoin {
  id: string;
  name: string;
  symbol: string;
  market_cap_rank: number | null;
  thumb?: string;
  large?: string;
}

export interface CgSearch {
  coins?: CgSearchCoin[];
}

export interface CgCoin {
  id: string;
  symbol: string;
  name: string;
  categories?: string[];
  image?: { large?: string; small?: string; thumb?: string };
  platforms?: Record<string, string | null>;
  detail_platforms?: Record<string, { contract_address?: string | null } | null>;
  market_data?: {
    current_price?: { usd?: number };
    market_cap?: { usd?: number };
    ath?: { usd?: number };
    ath_change_percentage?: { usd?: number };
    total_volume?: { usd?: number };
  };
}

export interface CgMarketChart {
  prices: [number, number][];
  market_caps: [number, number][];
  total_volumes: [number, number][];
}

export interface CgCategory {
  id: string;
  name: string;
  market_cap: number | null;
  market_cap_change_24h: number | null;
  volume_24h?: number | null;
}

export interface CgMarketCoin {
  id: string;
  symbol: string;
  name: string;
  market_cap: number | null;
  price_change_percentage_24h?: number | null;
  price_change_percentage_24h_in_currency?: number | null;
  price_change_percentage_7d_in_currency?: number | null;
  price_change_percentage_30d_in_currency?: number | null;
}

export interface CgNewsItem {
  title?: string;
  url?: string;
  posted_at?: string;
  source_name?: string;
  type?: string;
  related_coin_ids?: string[];
}

const COIN_QS =
  "localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false";

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function looksLikeCoinId(value: string): boolean {
  const query = value.trim();
  if (MINT.test(query)) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(query) && query.length >= 3 && query.length <= 80;
}

export function solanaMintOf(coin: CgCoin): string | null {
  const fromPlatforms = coin.platforms?.solana;
  const fromDetail = coin.detail_platforms?.solana?.contract_address;
  const mint = (fromPlatforms || fromDetail || "").trim();
  return mint || null;
}

export async function searchCoins(query: string): Promise<CgSearchCoin[]> {
  const data = await cgGet<CgSearch>(`/search?query=${encodeURIComponent(query)}`, 5 * 60_000);
  return data.coins ?? [];
}

export async function getCoin(id: string): Promise<CgCoin> {
  return cgGet<CgCoin>(`/coins/${encodeURIComponent(id)}?${COIN_QS}`, 60_000);
}

export async function getCoinByMint(mint: string): Promise<CgCoin> {
  return cgGet<CgCoin>(`/coins/solana/contract/${encodeURIComponent(mint)}?${COIN_QS}`, 60_000);
}

export async function getMarketChart(id: string, days: number | "max"): Promise<CgMarketChart> {
  return cgGet<CgMarketChart>(
    `/coins/${encodeURIComponent(id)}/market_chart?vs_currency=usd&days=${days}&precision=full`,
    60_000,
  );
}

export async function getMarketChartRange(id: string, fromSec: number, toSec: number): Promise<CgMarketChart> {
  return cgGet<CgMarketChart>(
    `/coins/${encodeURIComponent(id)}/market_chart/range?vs_currency=usd&from=${fromSec}&to=${toSec}&precision=full`,
    60_000,
  );
}

export async function getOhlc(id: string, days: number, interval?: "hourly" | "daily"): Promise<number[][]> {
  const extra = interval ? `&interval=${interval}` : "";
  return cgGet<number[][]>(
    `/coins/${encodeURIComponent(id)}/ohlc?vs_currency=usd&days=${days}&precision=full${extra}`,
    60_000,
  );
}

export async function getOhlcRange(id: string, fromSec: number, toSec: number, interval: "hourly" | "daily"): Promise<number[][]> {
  return cgGet<number[][]>(
    `/coins/${encodeURIComponent(id)}/ohlc/range?vs_currency=usd&from=${fromSec}&to=${toSec}&interval=${interval}&precision=full`,
    90_000,
  );
}

export async function getCategories(): Promise<CgCategory[]> {
  return cgGet<CgCategory[]>("/coins/categories?order=market_cap_desc", 10 * 60_000);
}

export async function getCategoryMarkets(categoryId: string): Promise<CgMarketCoin[]> {
  return cgGet<CgMarketCoin[]>(
    `/coins/markets?vs_currency=usd&category=${encodeURIComponent(categoryId)}&order=market_cap_desc&per_page=10&page=1&sparkline=false&price_change_percentage=24h,7d,30d&precision=full`,
    60_000,
  );
}
