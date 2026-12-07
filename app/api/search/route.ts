import { searchTokens } from "@/lib/content/story";
import { clientIp, rateLimit, SEARCH_LIMIT, tooMany } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const budget = rateLimit(`search:${clientIp(request)}`, SEARCH_LIMIT.limit, SEARCH_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  try {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    const hits = await searchTokens(q);
    return Response.json({ hits });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed.";
    return Response.json({ error: message, hits: [] }, { status: 502 });
  }
}
