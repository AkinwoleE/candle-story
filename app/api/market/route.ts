import { loadMarketOverview } from "@/lib/data/market";
import { rateLimit, tierLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = requestActor(request);
  const cap = tierLimit("market", actor.plan);
  const budget = rateLimit(`market:${actor.id}`, cap.limit, cap.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  try {
    return Response.json(await loadMarketOverview());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Market overview failed.";
    return Response.json({ error: message }, { status: 502 });
  }
}
