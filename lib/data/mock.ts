import { detectMoments } from "../analysis/moments";
import { chartBlurb, describeMove, headlineBlurb, movedBlurb, newsBlurb, NO_SOLANA_SELLERS, sellersBlurb } from "../content/narrative";
import { templatePost } from "../content/post";
import { formatRangeLabel } from "../format";
import { FIXTURE_END, presetLabel, resolveWindow } from "../range";
import type { Candle, CategoryMove, OverlayPoint, RangePreset, SearchHit, Story, StoryQuery } from "../types";

interface Anchor {
  h: number;
  v: number;
}

interface PeerSpec {
  id: string;
  symbol: string;
  name: string;
  marketCap: number;
  beta: number;
}

interface CategorySpec {
  id: string;
  name: string;
  anchors: Anchor[];
  peers: PeerSpec[];
}

interface Fixture {
  id: string;
  symbol: string;
  name: string;
  mint: string | null;
  chain: "solana" | "other";
  supply: number;
  ath: number;
  price: Anchor[];
  volume: Anchor[];
  benchmark: { id: string; symbol: string; anchors: Anchor[] };
  categories: CategorySpec[];
  news: { title: string; source: string; hoursBeforeEnd: number }[];
  sellers: { seed: string; sold: number; txCount: number }[];
}

const HOURS = 60 * 24;

const BONK: Fixture = {
  id: "bonk",
  symbol: "BONK",
  name: "Bonk",
  mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263",
  chain: "solana",
  supply: 77_400_000_000_000,
  ath: 0.00005825,
  price: [
    { h: 0, v: 0.0000274 },
    { h: 400, v: 0.0000248 },
    { h: 720, v: 0.0000261 },
    { h: 1000, v: 0.0000304 },
    { h: 1200, v: 0.0000322 },
    { h: 1272, v: 0.0000336 },
    { h: 1310, v: 0.0000364 },
    { h: 1337, v: 0.0000372 },
    { h: 1338, v: 0.0000494 },
    { h: 1366, v: 0.0000455 },
    { h: 1393, v: 0.0000428 },
    { h: 1394, v: 0.0000296 },
    { h: 1412, v: 0.0000244 },
    { h: 1424, v: 0.0000262 },
    { h: 1440, v: 0.0000209 },
  ],
  volume: [
    { h: 0, v: 210_000_000 },
    { h: 720, v: 240_000_000 },
    { h: 1200, v: 260_000_000 },
    { h: 1338, v: 980_000_000 },
    { h: 1393, v: 340_000_000 },
    { h: 1394, v: 1_720_000_000 },
    { h: 1412, v: 640_000_000 },
    { h: 1440, v: 470_000_000 },
  ],
  benchmark: {
    id: "solana",
    symbol: "SOL",
    anchors: [
      { h: 0, v: 188 },
      { h: 720, v: 210 },
      { h: 1272, v: 228 },
      { h: 1340, v: 236 },
      { h: 1406, v: 214 },
      { h: 1440, v: 208 },
    ],
  },
  categories: [
    {
      id: "solana-meme-coins",
      name: "Solana Meme",
      anchors: [
        { h: 0, v: 100 },
        { h: 720, v: 108 },
        { h: 1272, v: 124 },
        { h: 1340, v: 141 },
        { h: 1406, v: 112 },
        { h: 1440, v: 98 },
      ],
      peers: [
        { id: "dogwifcoin", symbol: "WIF", name: "dogwifhat", marketCap: 1_420_000_000, beta: 1.25 },
        { id: "popcat", symbol: "POPCAT", name: "Popcat", marketCap: 680_000_000, beta: 1.05 },
        { id: "book-of-meme", symbol: "BOME", name: "BOOK OF MEME", marketCap: 410_000_000, beta: 0.92 },
        { id: "cat-in-a-dogs-world", symbol: "MEW", name: "cat in a dogs world", marketCap: 320_000_000, beta: 0.84 },
        { id: "wen-4", symbol: "WEN", name: "Wen", marketCap: 90_000_000, beta: 0.7 },
      ],
    },
    {
      id: "meme-token",
      name: "Meme",
      anchors: [
        { h: 0, v: 100 },
        { h: 720, v: 104 },
        { h: 1272, v: 112 },
        { h: 1340, v: 118 },
        { h: 1406, v: 103 },
        { h: 1440, v: 96 },
      ],
      peers: [
        { id: "dogecoin", symbol: "DOGE", name: "Dogecoin", marketCap: 28_000_000_000, beta: 0.45 },
        { id: "pepe", symbol: "PEPE", name: "Pepe", marketCap: 7_200_000_000, beta: 0.8 },
        { id: "floki", symbol: "FLOKI", name: "FLOKI", marketCap: 1_600_000_000, beta: 0.9 },
        { id: "mog-coin", symbol: "MOG", name: "Mog Coin", marketCap: 740_000_000, beta: 1.1 },
      ],
    },
    {
      id: "solana-ecosystem",
      name: "Solana Ecosystem",
      anchors: [
        { h: 0, v: 100 },
        { h: 720, v: 111 },
        { h: 1272, v: 118 },
        { h: 1340, v: 121 },
        { h: 1406, v: 112 },
        { h: 1440, v: 109 },
      ],
      peers: [
        { id: "jupiter-exchange-solana", symbol: "JUP", name: "Jupiter", marketCap: 1_800_000_000, beta: 0.7 },
        { id: "jito-governance-token", symbol: "JTO", name: "Jito", marketCap: 1_100_000_000, beta: 0.62 },
        { id: "pyth-network", symbol: "PYTH", name: "Pyth Network", marketCap: 980_000_000, beta: 0.5 },
        { id: "raydium", symbol: "RAY", name: "Raydium", marketCap: 1_400_000_000, beta: 0.74 },
      ],
    },
  ],
  news: [
    { title: "Solana meme volumes pick up as traders crowd the dog basket", source: "Sample Desk", hoursBeforeEnd: 150 },
    { title: "BONK prints a sharp hourly slide as meme beta cools", source: "Sample Wire", hoursBeforeEnd: 36 },
    { title: "Traders rotate within Solana after a hot week for meme pairs", source: "Sample Desk", hoursBeforeEnd: 20 },
    { title: "A look at weekend liquidity in the Solana spot books", source: "Sample Ledger", hoursBeforeEnd: 8 },
  ],
  sellers: [
    { seed: "bonk-seller-aurora", sold: 4_200_000_000_000, txCount: 18 },
    { seed: "bonk-seller-harbor", sold: 2_750_000_000_000, txCount: 11 },
    { seed: "bonk-seller-kiln", sold: 1_920_000_000_000, txCount: 7 },
    { seed: "bonk-seller-north", sold: 1_140_000_000_000, txCount: 9 },
    { seed: "bonk-seller-quill", sold: 860_000_000_000, txCount: 4 },
  ],
};

const WIF: Fixture = {
  id: "dogwifcoin",
  symbol: "WIF",
  name: "dogwifhat",
  mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  chain: "solana",
  supply: 998_926_392,
  ath: 4.83,
  price: [
    { h: 0, v: 2.42 },
    { h: 720, v: 2.15 },
    { h: 1100, v: 2.68 },
    { h: 1272, v: 3.12 },
    { h: 1327, v: 3.18 },
    { h: 1328, v: 3.92 },
    { h: 1360, v: 3.35 },
    { h: 1387, v: 3.05 },
    { h: 1388, v: 2.12 },
    { h: 1410, v: 1.68 },
    { h: 1440, v: 1.46 },
  ],
  volume: [
    { h: 0, v: 180_000_000 },
    { h: 1200, v: 260_000_000 },
    { h: 1328, v: 820_000_000 },
    { h: 1388, v: 1_680_000_000 },
    { h: 1440, v: 490_000_000 },
  ],
  benchmark: BONK.benchmark,
  categories: [BONK.categories[0], BONK.categories[1]],
  news: [
    { title: "dogwifhat extends a multi-day slide with the Solana meme basket", source: "Sample Desk", hoursBeforeEnd: 48 },
    { title: "Leverage comes out of WIF perps after a failed push", source: "Sample Wire", hoursBeforeEnd: 30 },
    { title: "Spot books on Solana stay busy into the weekend", source: "Sample Ledger", hoursBeforeEnd: 12 },
  ],
  sellers: [
    { seed: "wif-seller-maple", sold: 6_400_000, txCount: 14 },
    { seed: "wif-seller-cedar", sold: 4_100_000, txCount: 8 },
    { seed: "wif-seller-brook", sold: 2_800_000, txCount: 6 },
    { seed: "wif-seller-flint", sold: 1_750_000, txCount: 5 },
  ],
};

const POPCAT: Fixture = {
  id: "popcat",
  symbol: "POPCAT",
  name: "Popcat",
  mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr",
  chain: "solana",
  supply: 979_980_000,
  ath: 1.95,
  price: [
    { h: 0, v: 0.82 },
    { h: 720, v: 0.74 },
    { h: 1200, v: 0.91 },
    { h: 1300, v: 1.28 },
    { h: 1360, v: 1.46 },
    { h: 1400, v: 1.05 },
    { h: 1440, v: 0.88 },
  ],
  volume: [
    { h: 0, v: 70_000_000 },
    { h: 1300, v: 240_000_000 },
    { h: 1360, v: 410_000_000 },
    { h: 1400, v: 360_000_000 },
    { h: 1440, v: 150_000_000 },
  ],
  benchmark: BONK.benchmark,
  categories: [BONK.categories[0], BONK.categories[1]],
  news: [
    { title: "Popcat rallies with the Solana cat trade, then gives some back", source: "Sample Desk", hoursBeforeEnd: 70 },
    { title: "Meme liquidity clusters in a handful of Solana pairs", source: "Sample Wire", hoursBeforeEnd: 22 },
  ],
  sellers: [
    { seed: "pop-seller-iris", sold: 18_000_000, txCount: 9 },
    { seed: "pop-seller-jade", sold: 11_500_000, txCount: 5 },
    { seed: "pop-seller-opal", sold: 7_200_000, txCount: 4 },
  ],
};

const SOL: Fixture = {
  id: "solana",
  symbol: "SOL",
  name: "Solana",
  mint: "So11111111111111111111111111111111111111112",
  chain: "solana",
  supply: 480_000_000,
  ath: 263.8,
  price: [
    { h: 0, v: 168 },
    { h: 500, v: 155 },
    { h: 900, v: 198 },
    { h: 1200, v: 224 },
    { h: 1320, v: 236 },
    { h: 1380, v: 221 },
    { h: 1440, v: 214 },
  ],
  volume: [
    { h: 0, v: 2_400_000_000 },
    { h: 900, v: 3_100_000_000 },
    { h: 1320, v: 5_600_000_000 },
    { h: 1380, v: 4_800_000_000 },
    { h: 1440, v: 3_400_000_000 },
  ],
  benchmark: {
    id: "bitcoin",
    symbol: "BTC",
    anchors: [
      { h: 0, v: 68000 },
      { h: 720, v: 72000 },
      { h: 1200, v: 91000 },
      { h: 1440, v: 97000 },
    ],
  },
  categories: [
    {
      id: "layer-1",
      name: "Layer 1",
      anchors: [
        { h: 0, v: 100 },
        { h: 720, v: 106 },
        { h: 1200, v: 118 },
        { h: 1440, v: 121 },
      ],
      peers: [
        { id: "ethereum", symbol: "ETH", name: "Ethereum", marketCap: 320_000_000_000, beta: 0.7 },
        { id: "avalanche-2", symbol: "AVAX", name: "Avalanche", marketCap: 16_000_000_000, beta: 1.1 },
        { id: "sui", symbol: "SUI", name: "Sui", marketCap: 12_000_000_000, beta: 1.3 },
        { id: "near", symbol: "NEAR", name: "NEAR Protocol", marketCap: 6_000_000_000, beta: 0.9 },
      ],
    },
    BONK.categories[2],
  ],
  news: [
    { title: "Solana holds a bid as meme pairs swing harder underneath it", source: "Sample Desk", hoursBeforeEnd: 40 },
    { title: "Network fees stay elevated through a busy trading week", source: "Sample Ledger", hoursBeforeEnd: 16 },
  ],
  sellers: [
    { seed: "sol-seller-delta", sold: 420_000, txCount: 12 },
    { seed: "sol-seller-echo", sold: 260_000, txCount: 7 },
    { seed: "sol-seller-foxtrot", sold: 140_000, txCount: 5 },
  ],
};

const BTC: Fixture = {
  id: "bitcoin",
  symbol: "BTC",
  name: "Bitcoin",
  mint: null,
  chain: "other",
  supply: 19_780_000,
  ath: 103_900,
  price: [
    { h: 0, v: 62_400 },
    { h: 360, v: 69_200 },
    { h: 640, v: 59_800 },
    { h: 900, v: 74_600 },
    { h: 1100, v: 87_400 },
    { h: 1272, v: 91_200 },
    { h: 1310, v: 96_800 },
    { h: 1324, v: 95_400 },
    { h: 1325, v: 102_800 },
    { h: 1368, v: 103_400 },
    { h: 1387, v: 99_600 },
    { h: 1388, v: 94_100 },
    { h: 1410, v: 98_600 },
    { h: 1440, v: 97_200 },
  ],
  volume: [
    { h: 0, v: 28_000_000_000 },
    { h: 1100, v: 42_000_000_000 },
    { h: 1325, v: 86_000_000_000 },
    { h: 1368, v: 71_000_000_000 },
    { h: 1388, v: 94_000_000_000 },
    { h: 1440, v: 48_000_000_000 },
  ],
  benchmark: {
    id: "ethereum",
    symbol: "ETH",
    anchors: [
      { h: 0, v: 2_420 },
      { h: 900, v: 2_680 },
      { h: 1272, v: 3_240 },
      { h: 1325, v: 3_720 },
      { h: 1368, v: 3_910 },
      { h: 1388, v: 3_480 },
      { h: 1440, v: 3_620 },
    ],
  },
  categories: [
    {
      id: "layer-1",
      name: "Layer 1",
      anchors: [
        { h: 0, v: 100 },
        { h: 900, v: 108 },
        { h: 1272, v: 116 },
        { h: 1325, v: 124 },
        { h: 1368, v: 127 },
        { h: 1388, v: 119 },
        { h: 1440, v: 121 },
      ],
      peers: [
        { id: "ethereum", symbol: "ETH", name: "Ethereum", marketCap: 420_000_000_000, beta: 0.85 },
        { id: "solana", symbol: "SOL", name: "Solana", marketCap: 90_000_000_000, beta: 1.15 },
        { id: "binancecoin", symbol: "BNB", name: "BNB", marketCap: 95_000_000_000, beta: 0.55 },
        { id: "avalanche-2", symbol: "AVAX", name: "Avalanche", marketCap: 16_000_000_000, beta: 1.05 },
      ],
    },
    {
      id: "proof-of-work-pow",
      name: "Proof of Work",
      anchors: [
        { h: 0, v: 100 },
        { h: 900, v: 104 },
        { h: 1272, v: 109 },
        { h: 1325, v: 114 },
        { h: 1388, v: 108 },
        { h: 1440, v: 110 },
      ],
      peers: [
        { id: "litecoin", symbol: "LTC", name: "Litecoin", marketCap: 8_400_000_000, beta: 0.7 },
        { id: "bitcoin-cash", symbol: "BCH", name: "Bitcoin Cash", marketCap: 9_200_000_000, beta: 0.75 },
        { id: "dogecoin", symbol: "DOGE", name: "Dogecoin", marketCap: 42_000_000_000, beta: 0.9 },
        { id: "kaspa", symbol: "KAS", name: "Kaspa", marketCap: 4_100_000_000, beta: 1.2 },
      ],
    },
  ],
  news: [
    { title: "Bitcoin trades through $100,000 as spot volumes swell", source: "Sample Desk", hoursBeforeEnd: 120 },
    { title: "ETF inflows stay positive while Bitcoin gives back part of the week", source: "Sample Wire", hoursBeforeEnd: 72 },
    { title: "Traders watch the $94,000 shelf after a fast intraday dip in Bitcoin", source: "Sample Ledger", hoursBeforeEnd: 52 },
    { title: "Dollar liquidity and rates sit beside a busy Bitcoin week", source: "Sample Desk", hoursBeforeEnd: 8 },
  ],
  sellers: [],
};

export const FIXTURES: Fixture[] = [BTC, BONK, WIF, POPCAT, SOL];

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function syntheticWallet(seed: string): string {
  let hash = 2166136261;
  let out = "";
  for (let i = 0; i < 44; i++) {
    hash ^= seed.charCodeAt(i % seed.length);
    hash = Math.imul(hash, 16777619);
    out += B58[Math.abs(hash) % B58.length];
  }
  return out;
}

function lerp(a: number, b: number, t: number): number {
  const s = t * t * (3 - 2 * t);
  return a + (b - a) * s;
}

function at(anchors: Anchor[], hour: number): number {
  if (hour <= anchors[0].h) return anchors[0].v;
  for (let i = 1; i < anchors.length; i++) {
    if (hour <= anchors[i].h) {
      const span = anchors[i].h - anchors[i - 1].h || 1;
      return lerp(anchors[i - 1].v, anchors[i].v, (hour - anchors[i - 1].h) / span);
    }
  }
  return anchors[anchors.length - 1].v;
}

function series(anchors: Anchor[]): { hour: number; value: number }[] {
  const points: { hour: number; value: number }[] = [];
  for (let hour = 0; hour <= HOURS; hour++) points.push({ hour, value: at(anchors, hour) });
  return points;
}

function buildCandles(fixture: Fixture): Candle[] {
  const prices = series(fixture.price);
  const volumes = series(fixture.volume);
  const candles: Candle[] = [];
  const start = FIXTURE_END - HOURS * 60 * 60 * 1000;
  for (let i = 1; i < prices.length; i++) {
    const open = prices[i - 1].value;
    const close = prices[i].value;
    const wobble = 1 + (((i * 17) % 7) - 3) * 0.0015;
    const high = Math.max(open, close) * Math.max(1, wobble);
    const low = Math.min(open, close) * Math.min(1, 2 - wobble);
    candles.push({
      time: Math.floor((start + i * 60 * 60 * 1000) / 1000),
      open,
      high,
      low,
      close,
      volume: volumes[i].value,
    });
  }
  return candles;
}

function mean(values: number[]): number | null {
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function changeOf(anchors: Anchor[], fromHour: number, toHour: number): number {
  const start = at(anchors, fromHour);
  const end = at(anchors, toHour);
  if (!start) return 0;
  return ((end - start) / start) * 100;
}

function hourOf(ms: number): number {
  const start = FIXTURE_END - HOURS * 60 * 60 * 1000;
  return (ms - start) / (60 * 60 * 1000);
}

function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 5) return null;
  let sa = 0;
  let sb = 0;
  for (let i = 0; i < n; i++) {
    sa += a[i];
    sb += b[i];
  }
  const ma = sa / n;
  const mb = sb / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  if (!da || !db) return null;
  return num / Math.sqrt(da * db);
}

export function findFixture(query: string): Fixture | null {
  const q = query.trim().toLowerCase();
  if (!q) return BTC;
  return (
    FIXTURES.find(
      (fixture) =>
        fixture.id === q ||
        fixture.symbol.toLowerCase() === q ||
        fixture.name.toLowerCase() === q ||
        fixture.mint?.toLowerCase() === q,
    ) ?? null
  );
}

export function mockSearch(query: string): SearchHit[] {
  const q = query.trim().toLowerCase();
  const list = FIXTURES.filter((fixture) => {
    if (!q) return true;
    return (
      fixture.symbol.toLowerCase().includes(q) ||
      fixture.name.toLowerCase().includes(q) ||
      fixture.id.includes(q) ||
      fixture.mint?.toLowerCase().includes(q)
    );
  });
  return list.map((fixture) => ({
    id: fixture.id,
    name: fixture.name,
    symbol: fixture.symbol,
    marketCapRank:
      fixture.symbol === "BTC" ? 1 : fixture.symbol === "SOL" ? 5 : fixture.symbol === "BONK" ? 58 : fixture.symbol === "WIF" ? 72 : 90,
    thumb: null,
    mint: fixture.mint,
  }));
}

function sliceNotice(from: number, to: number): string | null {
  const start = FIXTURE_END - HOURS * 60 * 60 * 1000;
  if (from < start || to > FIXTURE_END) {
    return `The sample only covers ${formatRangeLabel(start, FIXTURE_END)}. The window was clamped to that span.`;
  }
  return null;
}

export function buildMockStory(input: StoryQuery, reason: "flag" | "no-key"): Story {
  const fixture = findFixture(input.id || input.q);
  if (!fixture) {
    throw new Error(
      `No sample coin matched “${input.q}”. Try BTC, BONK, WIF, POPCAT, SOL, or one of their mints. Turn off MOCK_DATA for the live CoinGecko search.`,
    );
  }
  const preset = input.range;
  const requested = resolveWindow(preset, input.from, input.to, FIXTURE_END);
  const start = FIXTURE_END - HOURS * 60 * 60 * 1000;
  const from = Math.max(requested.from, start);
  const to = Math.min(requested.to, FIXTURE_END);
  const candlesAll = buildCandles(fixture);
  const inWindow = candlesAll.filter((candle) => candle.time * 1000 >= from && candle.time * 1000 <= to);
  const span = to - from;
  const prior = candlesAll.filter((candle) => candle.time * 1000 >= from - span && candle.time * 1000 < from);
  if (inWindow.length < 4) throw new Error("That window is too thin in the sample series. Widen it.");

  const first = inWindow[0];
  const last = inWindow[inWindow.length - 1];
  const windowHigh = Math.max(...inWindow.map((candle) => candle.high));
  const windowLow = Math.min(...inWindow.map((candle) => candle.low));
  const changePct = ((last.close - first.open) / first.open) * 100;
  const volume = mean(inWindow.map((candle) => candle.volume)) ?? 0;
  const priorVolume = mean(prior.map((candle) => candle.volume));
  const volumeRatio = priorVolume ? volume / priorVolume : null;
  const marketCap = last.close * fixture.supply;
  const athDistancePct = ((last.close - fixture.ath) / fixture.ath) * 100;
  const moments = detectMoments(inWindow);

  const fromHour = Math.max(0, hourOf(from));
  const toHour = Math.min(HOURS, hourOf(to));
  const benchmarkChange = changeOf(fixture.benchmark.anchors, fromHour, toHour);

  const tokenLevel = inWindow.map((candle) => ((candle.close - first.open) / first.open) * 100);
  const categories: CategoryMove[] = fixture.categories.slice(0, 3).map((category) => {
    const changePctCat = changeOf(category.anchors, fromHour, toHour);
    const catLevel = inWindow.map((candle) => {
      const hour = hourOf(candle.time * 1000);
      const base = at(category.anchors, fromHour);
      const value = at(category.anchors, hour);
      return base ? ((value - base) / base) * 100 : 0;
    });
    return {
      id: category.id,
      name: category.name,
      changePct: changePctCat,
      method: "sample index, same window as the token",
      correlation: pearson(tokenLevel, catLevel),
      peers: category.peers.slice(0, 5).map((peer) => ({
        id: peer.id,
        symbol: peer.symbol,
        name: peer.name,
        marketCap: peer.marketCap,
        changePct: changePctCat * peer.beta,
      })),
    };
  });

  const step = Math.max(1, Math.floor(inWindow.length / 120));
  const overlay: OverlayPoint[] = [];
  for (let i = 0; i < inWindow.length; i += step) {
    const candle = inWindow[i];
    const hour = hourOf(candle.time * 1000);
    const benchBase = at(fixture.benchmark.anchors, fromHour);
    const bench = at(fixture.benchmark.anchors, hour);
    const cats: Record<string, number> = {};
    for (const category of fixture.categories.slice(0, 3)) {
      const base = at(category.anchors, fromHour);
      const value = at(category.anchors, hour);
      cats[category.id] = base ? ((value - base) / base) * 100 : 0;
    }
    overlay.push({
      time: candle.time,
      token: first.open ? ((candle.close - first.open) / first.open) * 100 : 0,
      benchmark: benchBase ? ((bench - benchBase) / benchBase) * 100 : 0,
      categories: cats,
    });
  }

  const read = describeMove({
    symbol: fixture.symbol,
    tokenPct: changePct,
    benchmark: { symbol: fixture.benchmark.symbol, changePct: benchmarkChange },
    categories,
  });

  const priceForSellers = last.close;
  const notionals = fixture.sellers.map((seller) => seller.sold * priceForSellers);
  const totalNotional = notionals.reduce((sum, value) => sum + value, 0);
  const sellers =
    fixture.chain === "solana" && fixture.sellers.length
      ? {
          status: "ready" as const,
          reason: "Sample wallets for the demo. They are synthetic and are not real holders.",
          rows: fixture.sellers.map((seller, index) => ({
            wallet: syntheticWallet(seller.seed),
            sold: seller.sold,
            soldUsd: notionals[index],
            pctOfVolume: totalNotional ? (notionals[index] / totalNotional) * 100 : 0,
            txCount: seller.txCount,
          })),
        }
      : {
          status: "unavailable" as const,
          reason: NO_SOLANA_SELLERS,
          rows: [],
        };

  const nearPad = 36 * 60 * 60 * 1000;
  const newsItems = fixture.news
    .map((item) => {
      const publishedAt = FIXTURE_END - item.hoursBeforeEnd * 60 * 60 * 1000;
      const placement = publishedAt >= from && publishedAt <= to ? ("inside" as const) : ("near" as const);
      return {
        title: item.title,
        url: "https://www.coingecko.com/",
        source: item.source,
        publishedAt,
        placement,
      };
    })
    .filter((item) => item.publishedAt >= from - nearPad && item.publishedAt <= to + nearPad)
    .sort((a, b) => a.publishedAt - b.publishedAt);

  const draft: Story = {
    source: "mock",
    notice:
      reason === "flag"
        ? "Sample desk. MOCK_DATA is on, so this is a fixed drawdown ending 10 Dec 2024 UTC, not a live print."
        : "No CoinGecko key on the server, so this is the sample desk. Add a key to use live CoinGecko data.",
    token: {
      id: fixture.id,
      symbol: fixture.symbol,
      name: fixture.name,
      image: null,
      mint: fixture.mint,
      chain: fixture.chain,
      categories: fixture.categories.map((category) => ({ id: category.id, name: category.name })),
    },
    window: {
      preset: preset as RangePreset,
      from,
      to,
      label: `${presetLabel(preset)} · ${formatRangeLabel(from, to)}`,
    },
    headline: {
      price: last.close,
      priceStart: first.open,
      changePct,
      windowHigh,
      windowLow,
      highToEndPct: ((last.close - windowHigh) / windowHigh) * 100,
      volume,
      priorVolume,
      volumeRatio,
      marketCap,
      ath: fixture.ath,
      athDistancePct,
    },
    candles: inWindow,
    moments,
    sellers,
    news: {
      status: newsItems.length ? "ready" : "unavailable",
      reason: newsItems.length ? "Sample headlines written for the demo. They are not wire copy." : "No sample headlines fell around this window.",
      sourceLabel: "Sample desk",
      items: newsItems,
    },
    movedWith: {
      benchmark: { id: fixture.benchmark.id, symbol: fixture.benchmark.symbol, changePct: benchmarkChange },
      categories,
      overlay,
      read,
    },
    post: { engine: "template", caption: "", thread: [] },
    blurbs: { headline: "", chart: "", sellers: "", news: "", moved: "" },
  };

  const clamp = sliceNotice(requested.from, requested.to);
  if (clamp) draft.notice = `${draft.notice} ${clamp}`;

  const post = templatePost(draft);
  draft.post = { engine: "template", ...post };
  draft.blurbs = {
    headline: headlineBlurb(draft),
    chart: chartBlurb(draft),
    sellers: sellersBlurb(draft),
    news: newsBlurb(draft),
    moved: movedBlurb(draft),
  };
  return draft;
}

