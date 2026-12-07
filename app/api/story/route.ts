import { buildStory, parseStoryQuery } from "@/lib/content/story";
import { clientIp, rateLimit, STORY_LIMIT, tooMany } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ip = clientIp(request);
  const budget = rateLimit(`story:${ip}`, STORY_LIMIT.limit, STORY_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  try {
    const story = await buildStory(parseStoryQuery(new URL(request.url)), ip);
    return Response.json(story);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The story failed.";
    const status = /no sample coin|no coingecko coin|too few points/i.test(message) ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}
