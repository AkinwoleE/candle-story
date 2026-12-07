import { PAY_CHECKOUT_LIMIT, clientIp, rateLimit, tooMany } from "@/lib/rateLimit";
import { chainId, cluster, proPriceUsdc, treasury, usdcMint } from "@/lib/solana/config";
import { solLamportsForPro } from "@/lib/solana/checkout";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const budget = rateLimit(`pay-offer:${clientIp(request)}`, PAY_CHECKOUT_LIMIT.limit, PAY_CHECKOUT_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  const solLamports = await solLamportsForPro();
  return Response.json({
    configured: Boolean(treasury()),
    priceUsdc: proPriceUsdc(),
    solLamports,
    mint: usdcMint(),
    cluster: cluster(),
    chain: chainId(),
  });
}
