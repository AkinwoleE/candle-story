import { cached } from "./cache";
import type { CgNewsItem } from "./coingecko";
import { cgGet } from "./coingecko";
import type { NewsItem } from "./types";

const NEAR = 36 * 60 * 60 * 1000;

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

async function coinGeckoNews(coinId: string, fromMs: number, toMs: number): Promise<NewsItem[]> {
  const pages = await Promise.all(
    [1, 2].map((page) =>
      cgGet<CgNewsItem[]>(`/news?coin_id=${encodeURIComponent(coinId)}&type=news&per_page=20&page=${page}`, 5 * 60_000).catch(
        () => [] as CgNewsItem[],
      ),
    ),
  );
  const items: NewsItem[] = [];
  for (const article of pages.flat()) {
    if (!article.title || !article.posted_at) continue;
    const publishedAt = Date.parse(article.posted_at);
    const placement = place(publishedAt, fromMs, toMs);
    if (!placement) continue;
    items.push({
      title: article.title,
      url: safeUrl(article.url),
      source: article.source_name || "CoinGecko",
      publishedAt,
      placement,
    });
  }
  return items;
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

export async function loadNews(coinId: string, symbol: string, fromMs: number, toMs: number): Promise<{
  items: NewsItem[];
  sourceLabel: string | null;
  warning: string | null;
}> {
  const warnings: string[] = [];
  let gecko: NewsItem[] = [];
  let panic: NewsItem[] = [];

  try {
    gecko = await coinGeckoNews(coinId, fromMs, toMs);
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : "CoinGecko news failed.");
  }

  if (!process.env.CRYPTOPANIC_API_KEY) {
    warnings.push("CRYPTOPANIC_API_KEY is not set.");
  } else {
    try {
      panic = await cryptoPanic(symbol, fromMs, toMs);
    } catch (error) {
      warnings.push(error instanceof Error ? error.message : "CryptoPanic failed.");
    }
  }

  const seen = new Set<string>();
  const items = [...gecko, ...panic]
    .sort((a, b) => a.publishedAt - b.publishedAt)
    .filter((item) => {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]+/g, "");
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 8);

  const labels = [gecko.length ? "CoinGecko News" : null, panic.length ? "CryptoPanic" : null].filter(Boolean);
  return {
    items,
    sourceLabel: labels.join(" + ") || null,
    warning: items.length ? null : warnings[0] ?? "No headlines around this window.",
  };
}
