import { searchTokens } from "@/lib/story";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const q = new URL(request.url).searchParams.get("q") ?? "";
    const hits = await searchTokens(q);
    return Response.json({ hits });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Search failed.";
    return Response.json({ error: message, hits: [] }, { status: 502 });
  }
}
