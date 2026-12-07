import { requestOrigin } from "@/lib/solana/actor";
import { chainId, sessionSecret } from "@/lib/solana/config";
import { issueNonce } from "@/lib/solana/nonce";
import { decodeBase58 } from "@/lib/solana/base58";
import { AUTH_NONCE_LIMIT, clientIp, rateLimit, tooMany } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const budget = rateLimit(`auth-nonce:${clientIp(request)}`, AUTH_NONCE_LIMIT.limit, AUTH_NONCE_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  if (!sessionSecret()) return Response.json({ error: "Sign-in is not configured." }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { wallet?: string } | null;
  const wallet = body?.wallet?.trim() ?? "";
  try {
    if (decodeBase58(wallet).length !== 32) throw new Error("bad");
  } catch {
    return Response.json({ error: "That is not a Solana address." }, { status: 400 });
  }
  const { domain, origin } = requestOrigin(request);
  const issued = issueNonce({ wallet, domain, origin, chain: chainId() });
  return Response.json({ nonce: issued.nonce, issuedAt: issued.issuedAt, domain, origin, chain: chainId() });
}
