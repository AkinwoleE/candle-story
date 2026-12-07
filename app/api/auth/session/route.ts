import { requestActor } from "@/lib/solana/actor";
import { sessionSecret } from "@/lib/solana/config";
import { openSession, readCookie, SESSION_COOKIE } from "@/lib/solana/session";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const secret = sessionSecret();
  const actor = requestActor(request);
  if (!secret || !actor.wallet) return Response.json({ wallet: null, plan: "anon", paidUntil: null });
  const claims = openSession(readCookie(request, SESSION_COOKIE) ?? "", secret);
  return Response.json({
    wallet: claims?.wallet ?? null,
    plan: claims?.plan ?? "anon",
    paidUntil: claims?.paidUntil ?? null,
  });
}
