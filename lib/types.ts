export type RangePreset = "24h" | "7d" | "30d" | "custom";

export type MomentKind = "drop" | "pump" | "volume" | "drawdown";

export interface Candle {
  /** Unix seconds, unique and ascending. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  /** CoinGecko 24h volume reading nearest this candle, not interval volume. */
  volume: number;
}

export interface Moment {
  id: string;
  time: number;
  kind: MomentKind;
  title: string;
  detail: string;
  price: number;
  /** Intra-candle return for drop/pump, drawdown size, or volume multiple. */
  changePct: number;
}

export interface SearchHit {
  id: string;
  name: string;
  symbol: string;
  marketCapRank: number | null;
  thumb: string | null;
  mint: string | null;
}

export interface SellerRow {
  wallet: string;
  sold: number;
  soldUsd: number;
  /** Share of parsed sell notional in the window. */
  pctOfVolume: number;
  txCount: number;
}

export interface NewsItem {
  title: string;
  url: string;
  source: string;
  publishedAt: number;
  placement: "inside" | "near" | "wider" | "sector";
}

export interface PeerCoin {
  id: string;
  symbol: string;
  name: string;
  changePct: number;
  marketCap: number | null;
}

export interface CategoryMove {
  id: string;
  name: string;
  changePct: number | null;
  method: string;
  correlation: number | null;
  peers: PeerCoin[];
}

export interface OverlayPoint {
  time: number;
  token: number;
  benchmark: number;
  categories: Record<string, number>;
}

export interface Story {
  source: "live" | "mock";
  notice: string | null;
  token: {
    id: string;
    symbol: string;
    name: string;
    image: string | null;
    mint: string | null;
    chain: "solana" | "other";
    categories: { id: string; name: string }[];
  };
  window: {
    preset: RangePreset;
    from: number;
    to: number;
    label: string;
  };
  headline: {
    price: number;
    priceStart: number;
    changePct: number;
    windowHigh: number;
    windowLow: number;
    highToEndPct: number;
    /** Mean 24h volume across the window. */
    volume: number;
    /** Mean 24h volume across the previous window of equal length. */
    priorVolume: number | null;
    /** volume / priorVolume. */
    volumeRatio: number | null;
    marketCap: number;
    ath: number;
    athDistancePct: number;
  };
  candles: Candle[];
  moments: Moment[];
  sellers: {
    status: "ready" | "unavailable";
    reason: string | null;
    rows: SellerRow[];
  };
  news: {
    status: "ready" | "unavailable";
    reason: string | null;
    sourceLabel: string | null;
    items: NewsItem[];
  };
  movedWith: {
    benchmark: { id: string; symbol: string; changePct: number | null };
    categories: CategoryMove[];
    overlay: OverlayPoint[];
    read: string;
  };
  post: {
    engine: "template" | "openai";
    caption: string;
    thread: string[];
  };
  blurbs: {
    headline: string;
    chart: string;
    sellers: string;
    news: string;
    moved: string;
  };
}

export interface StoryQuery {
  q: string;
  id?: string | null;
  range: RangePreset;
  from?: string | null;
  to?: string | null;
}
