import { buildStory, parseStoryQuery } from "@/lib/content/story";
import { rateLimit, tierLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = requestActor(request);
  const cap = tierLimit("story", actor.plan);
  const budget = rateLimit(`story:${actor.id}`, cap.limit, cap.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  try {
    const drafts = tierLimit("openai", actor.plan);
    const story = await buildStory(parseStoryQuery(new URL(request.url)), actor.id, drafts.limit);
    return Response.json(story);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The story failed.";
    const status = /no sample coin|no coingecko coin|too few points/i.test(message) ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}
