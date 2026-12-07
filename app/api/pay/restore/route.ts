import { PAY_RESTORE_LIMIT, rateLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";
import { sessionSecret } from "@/lib/solana/config";
import { forgetEntitlement, scanPaidUntil } from "@/lib/solana/entitlement";
import { freshClaims, sealSession, sessionCookie } from "@/lib/solana/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const actor = requestActor(request);
  const budget = rateLimit(`pay-restore:${actor.id}`, PAY_RESTORE_LIMIT.limit, PAY_RESTORE_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  const secret = sessionSecret();
  if (!secret || !actor.wallet) return Response.json({ error: "Connect a Solana wallet first." }, { status: 401 });
  forgetEntitlement(actor.wallet);
  const paidUntil = await scanPaidUntil(actor.wallet, 25);
  const claims = freshClaims(actor.wallet, paidUntil);
  return Response.json(
    { wallet: claims.wallet, plan: claims.plan, paidUntil: claims.paidUntil },
    { headers: { "set-cookie": sessionCookie(sealSession(claims, secret), request) } },
  );
}
