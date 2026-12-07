import { candlesFromOhlc, candlesFromPrices, marketCapAt, meanVolume, normalised, seriesChange } from "../analysis/candles";
import {
  CoinGeckoError,
  getCategories,
  getCategoryMarkets,
  getCoin,
  getCoinByMint,
  getMarketChart,
  getMarketChartRange,
  getOhlc,
  getOhlcRange,
  looksLikeCoinId,
  searchCoins,
  solanaMintOf,
  type CgCoin,
  type CgMarketChart,
  type CgMarketCoin,
} from "./coingecko";
import { rankCategories } from "../analysis/categories";
import { detectMoments } from "../analysis/moments";
import { chartBlurb, describeMove, headlineBlurb, movedBlurb, newsBlurb, NO_SOLANA_SELLERS, sellersBlurb } from "../content/narrative";
import { ensureCredit, templatePost } from "../content/post";
import { formatRangeLabel } from "../format";
import { presetLabel, resolveWindow } from "../range";
import type { CategoryMove, OverlayPoint, PeerCoin, RangePreset, Story, StoryQuery } from "../types";
import { cached } from "./cache";
import { loadSellers } from "./helius";
import { loadNews } from "./news";
import { OPENAI_CACHE_TTL, OPENAI_LIMIT, rateLimit } from "../rateLimit";

const MINT = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const DAY = 24 * 60 * 60 * 1000;

function isMint(value: string): boolean {
  return MINT.test(value);
}

async function resolveCoin(input: StoryQuery): Promise<CgCoin> {
  if (input.id) {
    try {
      return await getCoin(input.id);
    } catch (error) {
      if (!(error instanceof CoinGeckoError) || error.status !== 404) throw error;
    }
  }
  const query = input.q.trim();
  if (looksLikeCoinId(query)) {
    try {
      return await getCoin(query.toLowerCase());
    } catch (error) {
      if (!(error instanceof CoinGeckoError) || error.status !== 404) throw error;
    }
  }
  if (isMint(query)) {
    try {
      return await getCoinByMint(query);
    } catch (error) {
      if (!(error instanceof CoinGeckoError) || error.status !== 404) throw error;
    }
  }
  const coins = await searchCoins(query);
  if (!coins.length) throw new Error(`No CoinGecko coin matched “${query}”.`);
  const exact = coins.find(
    (coin) =>
      coin.id.toLowerCase() === query.toLowerCase() ||
      coin.symbol.toLowerCase() === query.toLowerCase() ||
      coin.name.toLowerCase() === query.toLowerCase(),
  );
  return getCoin((exact ?? coins[0]).id);
}

async function loadChart(id: string, preset: RangePreset, from: number, to: number): Promise<{ chart: CgMarketChart; priorFrom: number }> {
  const span = to - from;
  const priorFrom = from - span;
  if (preset === "custom") {
    const chart = await getMarketChartRange(id, Math.floor(priorFrom / 1000), Math.floor(to / 1000));
    return { chart, priorFrom };
  }
  const days = preset === "24h" ? 2 : preset === "7d" ? 14 : 60;
  const chart = await getMarketChart(id, days);
  return { chart, priorFrom };
}

async function loadOhlc(id: string, preset: RangePreset, from: number, to: number): Promise<number[][]> {
  try {
    if (preset === "24h") return await getOhlc(id, 1, "hourly");
    if (preset === "7d") return await getOhlc(id, 7, "hourly");
    if (preset === "30d") return await getOhlc(id, 30, "hourly");
    const spanDays = (to - from) / DAY;
    const interval = spanDays <= 31 ? "hourly" : "daily";
    return await getOhlcRange(id, Math.floor(from / 1000), Math.floor(to / 1000), interval);
  } catch {
    return [];
  }
}

function changeField(row: CgMarketCoin, horizon: "24h" | "7d" | "30d"): number | null {
  const value =
    horizon === "24h"
      ? (row.price_change_percentage_24h_in_currency ?? row.price_change_percentage_24h)
      : horizon === "7d"
        ? row.price_change_percentage_7d_in_currency
        : row.price_change_percentage_30d_in_currency;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function horizonFor(preset: RangePreset, from: number, to: number): "24h" | "7d" | "30d" | "custom" {
  if (preset !== "custom") return preset === "24h" ? "24h" : preset === "7d" ? "7d" : "30d";
  const days = (to - from) / DAY;
  if (days < 2) return "24h";
  if (days < 16) return "7d";
  if (days < 45) return "30d";
  return "custom";
}

function weighted(rows: { change: number | null; cap: number | null }[]): number | null {
  let sum = 0;
  let weight = 0;
  for (const row of rows) {
    if (row.change == null || !row.cap) continue;
    sum += row.change * row.cap;
    weight += row.cap;
  }
  return weight ? sum / weight : null;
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

async function maybeOpenAI(story: Story, actor = "local", draftLimit = OPENAI_LIMIT.limit): Promise<Story["post"]> {
  const fallback = templatePost(story);
  const key = process.env.OPENAI_API_KEY;
  if (!key) return { engine: "template", ...fallback };
  const cacheKey = [
    "openai",
    story.token.id,
    story.window.preset,
    story.window.from,
    story.window.to,
    story.moments.map((moment) => `${moment.kind}:${moment.time}`).join("|"),
  ].join(":");
  const facts = {
    token: story.token,
    window: story.window,
    headline: story.headline,
    moments: story.moments,
    sellers: story.sellers.rows.slice(0, 5),
    news: story.news.items.slice(0, 4).map((item) => ({ title: item.title, source: item.source, publishedAt: item.publishedAt })),
    categories: story.movedWith.categories.map((category) => ({
      name: category.name,
      changePct: category.changePct,
      peers: category.peers.slice(0, 3),
    })),
    benchmark: story.movedWith.benchmark,
    read: story.movedWith.read,
  };
  try {
    return await cached(cacheKey, OPENAI_CACHE_TTL, async () => {
      const budget = rateLimit(`openai:${actor}`, draftLimit, OPENAI_LIMIT.windowMs);
      if (!budget.ok) throw new Error("limited");
      const drafted = await draftWithModel(key, facts);
      if (!drafted) throw new Error("template");
      return drafted;
    });
  } catch {
    return { engine: "template", ...fallback };
  }
}

async function draftWithModel(key: string, facts: unknown): Promise<Story["post"] | null> {
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You draft a short X thread for a crypto market recap. Use only the numbers in the JSON. Never invent a cause. Describe news as happening around the same time. Each thread post must be <= 270 characters. Return JSON {\"caption\": string, \"thread\": string[]}. Include the exact phrase Data by CoinGecko in the last post.",
          },
          { role: "user", content: JSON.stringify(facts) },
        ],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return null;
    const parsed = JSON.parse(content) as { caption?: string; thread?: string[] };
    const thread = (parsed.thread ?? []).map((line) => line.trim()).filter(Boolean).slice(0, 8);
    if (!thread.length || thread.some((line) => line.length > 300)) return null;
    const caption = ensureCredit(parsed.caption || thread[0]);
    if (!thread.some((line) => line.toLowerCase().includes("data by coingecko"))) {
      thread.push("Data by CoinGecko.");
    }
    return { engine: "openai", caption, thread };
  } catch {
    return null;
  }
}

export async function buildLiveStory(input: StoryQuery, actor = "local", draftLimit = OPENAI_LIMIT.limit): Promise<Story> {
  const coin = await resolveCoin(input);
  const preset = input.range;
  const { from, to } = resolveWindow(preset, input.from, input.to, Date.now());
  const [{ chart, priorFrom }, ohlc] = await Promise.all([loadChart(coin.id, preset, from, to), loadOhlc(coin.id, preset, from, to)]);

  const volumes = chart.total_volumes ?? [];
  const ohlcCandles = candlesFromOhlc(ohlc, volumes, from, to);
  const priceCandles = candlesFromPrices(chart, from, to);
  const candles = ohlcCandles.length >= 8 ? ohlcCandles : priceCandles;
  if (candles.length < 4) {
    throw new Error("CoinGecko returned too few points for that window.");
  }

  const priorCandles = candlesFromPrices(chart, priorFrom, from - 1);
  const first = candles[0];
  const last = candles[candles.length - 1];
  const windowHigh = Math.max(...candles.map((candle) => candle.high));
  const windowLow = Math.min(...candles.map((candle) => candle.low));
  const changePct = ((last.close - first.open) / first.open) * 100;
  const volume = meanVolume(candles) ?? 0;
  const priorVolume = meanVolume(priorCandles);
  const ath = coin.market_data?.ath?.usd ?? windowHigh;
  const marketCap = marketCapAt(chart, to) ?? coin.market_data?.market_cap?.usd ?? 0;
  const mint = solanaMintOf(coin) || (coin.id === "solana" ? "So11111111111111111111111111111111111111112" : null);

  const moments = detectMoments(candles);
  const benchmarkId = coin.id === "solana" ? "bitcoin" : "solana";
  const benchmarkSymbol = benchmarkId === "bitcoin" ? "BTC" : "SOL";

  const [categoriesResult, sellersResult, newsResult, benchmarkChart] = await Promise.all([
    loadCategories(coin, preset, from, to, changePct).catch((error: unknown) => ({
      categories: [] as CategoryMove[],
      overlayCategories: {} as Record<string, { time: number; value: number }[]>,
      error: error instanceof Error ? error.message : "Category data failed.",
    })),
    mint
      ? loadSellers(
          mint,
          from,
          to,
          candles,
          moments.map((moment) => ({ time: moment.time, kind: moment.kind, title: moment.title })),
        )
          .then((result) => ({
            status: "ready" as const,
            reason: result.note,
            rows: result.rows,
          }))
          .catch((error: unknown) => ({
            status: "unavailable" as const,
            reason: error instanceof Error ? error.message : "Seller history failed.",
            rows: [],
          }))
      : Promise.resolve({
          status: "unavailable" as const,
          reason: NO_SOLANA_SELLERS,
          rows: [],
        }),
    loadNews(coin.id, coin.symbol, from, to, {
      momentTimes: moments.map((moment) => moment.time * 1000),
      categoryNames: coin.categories ?? [],
    })
      .then((result) => ({
        status: result.items.length ? ("ready" as const) : ("unavailable" as const),
        reason: result.items.length
          ? (result.note ?? "Headlines are placed beside the window. They printed around the same time. This desk does not treat them as a cause.")
          : result.warning,
        sourceLabel: result.sourceLabel,
        items: result.items,
      }))
      .catch((error: unknown) => ({
        status: "unavailable" as const,
        reason: error instanceof Error ? error.message : "News failed.",
        sourceLabel: null,
        items: [],
      })),
    loadChart(benchmarkId, preset, from, to).catch(() => null),
  ]);

  const benchmarkChange = benchmarkChart ? seriesChange(benchmarkChart.chart.prices, from, to) : null;
  const tokenNorm = normalised(chart.prices, from, to, Math.max(1, Math.floor((chart.prices?.length ?? 1) / 120)));
  const benchNorm = benchmarkChart
    ? normalised(benchmarkChart.chart.prices, from, to, Math.max(1, Math.floor(benchmarkChart.chart.prices.length / 120)))
    : [];

  const overlay = alignOverlay(tokenNorm, benchNorm, categoriesResult.overlayCategories);
  const categories = rankCategories(
    categoriesResult.categories.map((category) => ({
      ...category,
      correlation: correlationWith(tokenNorm, categoriesResult.overlayCategories[category.id]),
    })),
    { solana: Boolean(mint) },
  );

  const movedRead = describeMove({
    symbol: coin.symbol.toUpperCase(),
    tokenPct: changePct,
    benchmark: { symbol: benchmarkSymbol, changePct: benchmarkChange },
    categories,
  });
  const movedWithNote = categoriesResult.error ? `${movedRead} ${categoriesResult.error}` : movedRead;

  const story: Story = {
    source: "live",
    notice: null,
    token: {
      id: coin.id,
      symbol: coin.symbol.toUpperCase(),
      name: coin.name,
      image: coin.image?.large || coin.image?.small || null,
      mint,
      chain: mint ? "solana" : "other",
      categories: categories.map((category) => ({ id: category.id, name: category.name })),
    },
    window: {
      preset,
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
      highToEndPct: windowHigh ? ((last.close - windowHigh) / windowHigh) * 100 : 0,
      volume,
      priorVolume,
      volumeRatio: priorVolume ? volume / priorVolume : null,
      marketCap,
      ath,
      athDistancePct: ath ? ((last.close - ath) / ath) * 100 : 0,
    },
    candles,
    moments,
    sellers: sellersResult,
    news: newsResult,
    movedWith: {
      benchmark: { id: benchmarkId, symbol: benchmarkSymbol, changePct: benchmarkChange },
      categories,
      overlay,
      read: movedWithNote,
    },
    post: { engine: "template", caption: "", thread: [] },
    blurbs: { headline: "", chart: "", sellers: "", news: "", moved: "" },
  };

  story.post = await maybeOpenAI(story, actor, draftLimit);
  story.blurbs = {
    headline: headlineBlurb(story),
    chart: chartBlurb(story),
    sellers: sellersBlurb(story),
    news: newsBlurb(story),
    moved: movedBlurb(story),
  };
  return story;
}

function correlationWith(
  token: { time: number; value: number }[],
  other: { time: number; value: number }[] | undefined,
): number | null {
  if (!other?.length) return null;
  const aligned = token.map((point) => {
    let best = other[0];
    let dist = Math.abs(other[0].time - point.time);
    for (const candidate of other) {
      const next = Math.abs(candidate.time - point.time);
      if (next < dist) {
        best = candidate;
        dist = next;
      }
    }
    return best.value;
  });
  return pearson(
    token.map((point) => point.value),
    aligned,
  );
}

function alignOverlay(
  token: { time: number; value: number }[],
  benchmark: { time: number; value: number }[],
  categories: Record<string, { time: number; value: number }[]>,
): OverlayPoint[] {
  return token.map((point) => {
    const cats: Record<string, number> = {};
    for (const [id, series] of Object.entries(categories)) {
      if (!series.length) continue;
      let best = series[0];
      let dist = Math.abs(series[0].time - point.time);
      for (const candidate of series) {
        const next = Math.abs(candidate.time - point.time);
        if (next < dist) {
          best = candidate;
          dist = next;
        }
      }
      cats[id] = best.value;
    }
    let bench = 0;
    if (benchmark.length) {
      let best = benchmark[0];
      let dist = Math.abs(benchmark[0].time - point.time);
      for (const candidate of benchmark) {
        const next = Math.abs(candidate.time - point.time);
        if (next < dist) {
          best = candidate;
          dist = next;
        }
      }
      bench = best.value;
    }
    return { time: point.time, token: point.value, benchmark: bench, categories: cats };
  });
}

async function loadCategories(
  coin: CgCoin,
  preset: RangePreset,
  from: number,
  to: number,
  _tokenPct: number,
): Promise<{
  categories: CategoryMove[];
  overlayCategories: Record<string, { time: number; value: number }[]>;
  error?: string;
}> {
  const names = coin.categories ?? [];
  if (!names.length) {
    return { categories: [], overlayCategories: {}, error: "CoinGecko lists no categories for this token." };
  }
  const all = await getCategories();
  const solana = Boolean(coin.platforms?.solana || coin.detail_platforms?.solana?.contract_address);
  const matched = rankCategories(
    names
      .map((name) => all.find((category) => category.name.toLowerCase() === name.toLowerCase()))
      .filter((category): category is NonNullable<typeof category> => Boolean(category)),
    { solana },
  ).slice(0, 3);

  if (!matched.length) {
    return {
      categories: names.slice(0, 3).map((name) => ({
        id: name.toLowerCase().replace(/\s+/g, "-"),
        name,
        changePct: null,
        method: "name only",
        correlation: null,
        peers: [],
      })),
      overlayCategories: {},
      error: "Category ids didn't match the market-data list.",
    };
  }

  const horizon = horizonFor(preset, from, to);
  const markets = await Promise.all(
    matched.map(async (category) => {
      try {
        return { category, rows: await getCategoryMarkets(category.id) };
      } catch {
        return { category, rows: [] as CgMarketCoin[] };
      }
    }),
  );

  const overlayCategories: Record<string, { time: number; value: number }[]> = {};
  const categories: CategoryMove[] = [];

  for (const entry of markets) {
    const rows = entry.rows.filter((row) => row.id !== coin.id);
    let changePct: number | null = null;
    let method = "";
    if (horizon === "24h" && typeof entry.category.market_cap_change_24h === "number") {
      changePct = entry.category.market_cap_change_24h;
      method = "CoinGecko category market cap, 24h";
    } else if (horizon !== "custom") {
      changePct = weighted(rows.map((row) => ({ change: changeField(row, horizon), cap: row.market_cap })));
      method = `Cap-weighted ${horizon} move of the largest coins in the category`;
    } else {
      const leaders = rows.slice(0, 3);
      const charts = await Promise.all(leaders.map((row) => loadChart(row.id, preset, from, to).catch(() => null)));
      const changes = charts
        .map((item, index) => ({
          change: item ? seriesChange(item.chart.prices, from, to) : null,
          cap: leaders[index].market_cap,
        }));
      changePct = weighted(changes);
      method = "Cap-weighted start-to-end move of the largest coins, same custom window";
    }

    const leaders = rows.slice(0, horizon === "custom" ? 4 : 2);
    const leaderCharts = await Promise.all(leaders.map((row) => loadChart(row.id, preset, from, to).catch(() => null)));
    const peerPool: PeerCoin[] =
      horizon === "custom"
        ? leaders.flatMap((row, index) => {
            const item = leaderCharts[index];
            const change = item ? seriesChange(item.chart.prices, from, to) : null;
            if (change == null) return [];
            return [
              {
                id: row.id,
                symbol: row.symbol.toUpperCase(),
                name: row.name,
                marketCap: row.market_cap,
                changePct: change,
              },
            ];
          })
        : rows.slice(0, 8).map((row) => ({
            id: row.id,
            symbol: row.symbol.toUpperCase(),
            name: row.name,
            marketCap: row.market_cap,
            changePct: changeField(row, horizon) ?? 0,
          }));
    const sameWay = peerPool.filter((peer) => Math.sign(peer.changePct) === Math.sign(changePct ?? 0));
    const picked = (sameWay.length >= 3 ? sameWay : peerPool).slice(0, 5);

    const norms = leaderCharts
      .slice(0, 2)
      .map((item) => (item ? normalised(item.chart.prices, from, to, Math.max(1, Math.floor(item.chart.prices.length / 80))) : []))
      .filter((series) => series.length > 2);
    if (norms.length) {
      const base = norms[0];
      overlayCategories[entry.category.id] = base.map((point, index) => {
        const values = norms.map((series) => series[Math.min(index, series.length - 1)]?.value ?? point.value);
        const avg = values.reduce((sum, value) => sum + value, 0) / values.length;
        return { time: point.time, value: avg };
      });
    }

    categories.push({
      id: entry.category.id,
      name: entry.category.name,
      changePct,
      method,
      correlation: null,
      peers: picked,
    });
  }

  return { categories, overlayCategories };
}
