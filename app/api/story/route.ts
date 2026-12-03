import { buildStory, parseStoryQuery } from "@/lib/story";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const story = await buildStory(parseStoryQuery(new URL(request.url)));
    return Response.json(story);
  } catch (error) {
    const message = error instanceof Error ? error.message : "The story failed.";
    const status = /no sample coin|no coingecko coin|too few points/i.test(message) ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}
