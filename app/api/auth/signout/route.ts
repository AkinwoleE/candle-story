import { clearSessionCookie } from "@/lib/solana/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return Response.json({ ok: true }, { headers: { "set-cookie": clearSessionCookie(request) } });
}
