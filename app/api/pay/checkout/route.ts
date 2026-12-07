import { PAY_CHECKOUT_LIMIT, rateLimit, tooMany } from "@/lib/rateLimit";
import { requestActor } from "@/lib/solana/actor";
import { openCheckout } from "@/lib/solana/checkout";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const actor = requestActor(request);
  const budget = rateLimit(`pay-checkout:${actor.id}`, PAY_CHECKOUT_LIMIT.limit, PAY_CHECKOUT_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  if (!actor.wallet) return Response.json({ error: "Connect a Solana wallet first." }, { status: 401 });
  try {
    return Response.json(await openCheckout(actor.wallet));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Checkout failed.";
    const status = /not configured/i.test(message) ? 503 : 502;
    return Response.json({ error: message }, { status });
  }
}
