import { loadMarketOverview } from "@/lib/data/market";
import { clientIp, MARKET_LIMIT, rateLimit, tooMany } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const budget = rateLimit(`market:${clientIp(request)}`, MARKET_LIMIT.limit, MARKET_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  try {
    return Response.json(await loadMarketOverview());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Market overview failed.";
    return Response.json({ error: message }, { status: 502 });
  }
}
