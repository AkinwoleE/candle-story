import { PAY_VERIFY_LIMIT, rateLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";
import { takeCheckout } from "@/lib/solana/checkout";
import { sessionSecret } from "@/lib/solana/config";
import { confirmReference } from "@/lib/solana/entitlement";
import { freshClaims, sealSession, sessionCookie } from "@/lib/solana/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const actor = requestActor(request);
  const budget = rateLimit(`pay-verify:${actor.id}`, PAY_VERIFY_LIMIT.limit, PAY_VERIFY_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  const secret = sessionSecret();
  if (!secret || !actor.wallet) return Response.json({ error: "Connect a Solana wallet first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { reference?: string; signature?: string } | null;
  const reference = body?.reference?.trim() ?? "";
  const checkout = takeCheckout(reference, actor.wallet);
  if (!checkout) return Response.json({ error: "That checkout expired. Start it again." }, { status: 400 });
  try {
    const paidUntil = await confirmReference(actor.wallet, reference, body?.signature?.trim(), checkout.solLamports);
    const claims = freshClaims(actor.wallet, paidUntil);
    return Response.json(
      { wallet: claims.wallet, plan: claims.plan, paidUntil: claims.paidUntil },
      { headers: { "set-cookie": sessionCookie(sealSession(claims, secret), request) } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "The payment could not be confirmed.";
    return Response.json({ error: message }, { status: 409 });
  }
}
