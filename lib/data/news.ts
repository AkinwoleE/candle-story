import { cached } from "./cache";
import { getCategories, getCategoryMarkets, type CgNewsItem } from "./coingecko";
import { cgGet } from "./coingecko";
import type { NewsItem } from "../types";

const NEAR = 36 * 60 * 60 * 1000;
const WIDE = 7 * 24 * 60 * 60 * 1000;

/** A single headline, or one that is old relative to the window, should not block sector news. */
export function widerShouldYield(items: NewsItem[], windowTo: number): boolean {
  if (items.length < 2) return true;
  const newest = Math.max(...items.map((item) => item.publishedAt));
  return windowTo - newest > 10 * 24 * 60 * 60 * 1000;
}

export function sectorHeadlineFits(title: string, symbol: string): boolean {
  const text = title.toLowerCase();
  const sym = symbol.toLowerCase();
  if (sym.length >= 3 && text.includes(sym)) return true;
  return /\bsolana\b|\bmeme\b|memecoin|\bbonk\b|\bwif\b|dogwif|popcat|\bpepe\b|\bfloki\b/.test(text);
}

export function pickHeadlines(items: NewsItem[], momentTimes: number[], limit = 8): NewsItem[] {
  const inside = items.filter((item) => item.placement === "inside");
  const pool = inside.length ? inside : items;
  const newestFirst = [...pool].sort((a, b) => b.publishedAt - a.publishedAt);
  const closest = [...pool].sort((a, b) => {
    const da = momentTimes.length ? Math.min(...momentTimes.map((time) => Math.abs(a.publishedAt - time))) : 0;
    const db = momentTimes.length ? Math.min(...momentTimes.map((time) => Math.abs(b.publishedAt - time))) : 0;
    return da - db || b.publishedAt - a.publishedAt;
  });
  const picked: NewsItem[] = [];
  const seen = new Set<string>();
  const push = (item?: NewsItem) => {
    if (!item || picked.length >= limit) return;
    const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, "");
    if (seen.has(key)) return;
    seen.add(key);
    picked.push(item);
  };
  push(newestFirst[0]);
  for (const item of newestFirst.slice(0, 3)) push(item);
  for (const item of closest) push(item);
  return picked.sort((a, b) => a.publishedAt - b.publishedAt);
}

function safeUrl(value: string | undefined): string {
  if (!value) return "";
  try {
    const url = new URL(value);
    if (url.protocol === "http:" || url.protocol === "https:") return url.toString();
  } catch {
    return "";
  }
  return "";
}

function place(publishedAt: number, fromMs: number, toMs: number): NewsItem["placement"] | null {
  if (publishedAt >= fromMs && publishedAt <= toMs) return "inside";
  if (publishedAt >= fromMs - NEAR && publishedAt <= toMs + NEAR) return "near";
  return null;
}

async function fetchCoinArticles(coinId: string): Promise<Omit<NewsItem, "placement">[]> {
  const pages = await Promise.all(
    [1, 2].map((page) =>
      cgGet<CgNewsItem[]>(`/news?coin_id=${encodeURIComponent(coinId)}&type=news&per_page=20&page=${page}`, 5 * 60_000).catch(
        () => [] as CgNewsItem[],
      ),
    ),
  );
  const items: Omit<NewsItem, "placement">[] = [];
  for (const article of pages.flat()) {
    if (!article.title || !article.posted_at) continue;
    const publishedAt = Date.parse(article.posted_at);
    if (!Number.isFinite(publishedAt)) continue;
    items.push({
      title: article.title,
      url: safeUrl(article.url),
      source: article.source_name || "CoinGecko",
      publishedAt,
    });
  }
  return items;
}

function within(items: Omit<NewsItem, "placement">[], fromMs: number, toMs: number, pad: number, placement: NewsItem["placement"]): NewsItem[] {
  return items.flatMap((item) => {
    if (item.publishedAt < fromMs - pad || item.publishedAt > toMs + pad) return [];
    const tight = place(item.publishedAt, fromMs, toMs);
    return [{ ...item, placement: tight ?? placement }];
  });
}

interface PanicPost {
  title?: string;
  published_at?: string;
  created_at?: string;
  url?: string;
  original_url?: string;
  source?: { title?: string } | string;
}

async function cryptoPanic(symbol: string, fromMs: number, toMs: number): Promise<NewsItem[]> {
  const token = process.env.CRYPTOPANIC_API_KEY;
  if (!token) return [];
  const bases = process.env.CRYPTOPANIC_API_BASE
    ? [process.env.CRYPTOPANIC_API_BASE]
    : [
        "https://cryptopanic.com/api/v1/posts/",
        "https://cryptopanic.com/api/free/v2/posts/",
        "https://cryptopanic.com/api/growth/v2/posts/",
      ];

  return cached(`panic:${symbol}:${fromMs}:${toMs}`, 5 * 60_000, async () => {
    let lastError = "CryptoPanic did not return headlines.";
    for (const base of bases) {
      const url = new URL(base);
      url.searchParams.set("auth_token", token);
      url.searchParams.set("currencies", symbol.toUpperCase());
      url.searchParams.set("kind", "news");
      url.searchParams.set("public", "true");
      url.searchParams.set("regions", "en");
      try {
        const response = await fetch(url, { cache: "no-store", headers: { accept: "application/json" } });
        if (!response.ok) {
          lastError = `CryptoPanic ${response.status} from ${base.split("/api/")[1] ?? "the API"}.`;
          continue;
        }
        const payload = (await response.json()) as { results?: PanicPost[] };
        const results = payload.results ?? [];
        const items: NewsItem[] = [];
        for (const post of results) {
          const publishedAt = Date.parse(post.published_at || post.created_at || "");
          const placement = place(publishedAt, fromMs, toMs);
          if (!post.title || !placement) continue;
          const source =
            typeof post.source === "string" ? post.source : post.source?.title || "CryptoPanic";
          items.push({
            title: post.title,
            url: safeUrl(post.original_url || post.url),
            source,
            publishedAt,
            placement,
          });
        }
        return items;
      } catch (error) {
        lastError = error instanceof Error ? error.message : lastError;
      }
    }
    if (lastError) throw new Error(lastError);
    return [];
  });
}

async function sectorArticles(coinId: string, symbol: string, categoryNames: string[], fromMs: number, toMs: number): Promise<NewsItem[]> {
  const names = categoryNames.filter((name) => /solana|meme/i.test(name)).slice(0, 2);
  if (!names.length) return [];
  const coinIds = new Set<string>();
  if (names.some((name) => /solana/i.test(name))) coinIds.add("solana");
  {
    const all = await getCategories().catch(() => []);
    const categoryIds = names
      .map((name) => all.find((category) => category.name.toLowerCase() === name.toLowerCase())?.id)
      .filter((id): id is string => Boolean(id));
    const markets = await Promise.all(categoryIds.map((id) => getCategoryMarkets(id).catch(() => [])));
    for (const rows of markets) {
      for (const row of rows.slice(0, 3)) {
        if (row.id !== coinId) coinIds.add(row.id);
      }
    }
  }
  coinIds.delete(coinId);
  const ids = [...coinIds].slice(0, 3);
  const batches = await Promise.all(ids.map((id) => fetchCoinArticles(id).catch(() => [])));
  return batches
    .flatMap((articles) => within(articles, fromMs, toMs, WIDE, "sector"))
    .filter((item) => sectorHeadlineFits(item.title, symbol));
}

export async function loadNews(
  coinId: string,
  symbol: string,
  fromMs: number,
  toMs: number,
  options?: { momentTimes?: number[]; categoryNames?: string[] },
): Promise<{
  items: NewsItem[];
  sourceLabel: string | null;
  warning: string | null;
  note: string | null;
}> {
  const momentTimes = options?.momentTimes ?? [];
  const categoryNames = options?.categoryNames ?? [];
  let coinItems: NewsItem[] = [];
  let note: string | null = null;
  let coinFailed = false;

  try {
    const articles = await fetchCoinArticles(coinId);
    const tight = within(articles, fromMs, toMs, NEAR, "near");
    const wider = within(articles, fromMs, toMs, WIDE, "wider");
    if (tight.length) {
      coinItems = tight;
    } else if (wider.length && !widerShouldYield(wider, toMs)) {
      coinItems = wider;
      note = "No headlines for this token fell inside the window. These are the closest CoinGecko headlines in a wider span, from around the same time.";
    } else {
      coinItems = [];
      note = wider.length ? "wider-thin" : null;
    }
  } catch {
    coinFailed = true;
  }

  let sectorItems: NewsItem[] = [];
  if (!coinItems.length) {
    try {
      sectorItems = await sectorArticles(coinId, symbol, categoryNames, fromMs, toMs);
      if (sectorItems.length) {
        note = "No headlines for this token in the window. These are sector headlines from around the same time. They are context, not a cause.";
      }
    } catch {
      sectorItems = [];
    }
    if (!sectorItems.length && note === "wider-thin") {
      const articles = await fetchCoinArticles(coinId).catch(() => []);
      coinItems = within(articles, fromMs, toMs, WIDE, "wider");
      note = coinItems.length
        ? "No headlines for this token fell inside the window. These are the closest CoinGecko headlines in a wider span, from around the same time."
        : null;
    }
  }

  let panic: NewsItem[] = [];
  let panicFailed = false;
  if (process.env.CRYPTOPANIC_API_KEY) {
    try {
      panic = await cryptoPanic(symbol, fromMs, toMs);
    } catch {
      panicFailed = true;
    }
  }

  const items = pickHeadlines([...coinItems, ...panic, ...sectorItems], momentTimes, 8);
  const labels = [
    coinItems.length ? "CoinGecko News" : null,
    panic.length ? "Headlines" : null,
    sectorItems.length && !coinItems.length ? "sector headlines" : null,
  ].filter(Boolean);

  let warning: string | null = null;
  if (!items.length) {
    warning = coinFailed
      ? "CoinGecko news didn't respond, and no sector headlines came back."
      : "CoinGecko returned no headlines for this token in the window, in a wider span, or from related baskets.";
    if (panicFailed) warning = `${warning} An extra headline source also failed.`;
  }

  return {
    items,
    sourceLabel: labels.join(" + ") || null,
    warning,
    note,
  };
}
