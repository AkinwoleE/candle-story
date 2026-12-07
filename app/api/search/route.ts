import { searchTokens } from "@/lib/content/story";
import { rateLimit, tierLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = requestActor(request);
  const cap = tierLimit("search", actor.plan);
  const budget = rateLimit(`search:${actor.id}`, cap.limit, cap.windowMs);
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
