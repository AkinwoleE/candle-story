import { AUTH_VERIFY_LIMIT, clientIp, rateLimit, tooMany } from "@/lib/rateLimit";
import { decodeBase58 } from "@/lib/solana/base58";
import { sessionSecret } from "@/lib/solana/config";
import { scanPaidUntil } from "@/lib/solana/entitlement";
import { consumeNonce } from "@/lib/solana/nonce";
import { freshClaims, sealSession, sessionCookie } from "@/lib/solana/session";
import { signInMessage } from "@/lib/solana/siws";
import { verifyEd25519 } from "@/lib/solana/verify";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const budget = rateLimit(`auth-verify:${clientIp(request)}`, AUTH_VERIFY_LIMIT.limit, AUTH_VERIFY_LIMIT.windowMs);
  if (!budget.ok) return tooMany(budget.retryAfterSec);
  const secret = sessionSecret();
  if (!secret) return Response.json({ error: "Sign-in is not configured." }, { status: 503 });
  const body = (await request.json().catch(() => null)) as { wallet?: string; signature?: string; nonce?: string } | null;
  const wallet = body?.wallet?.trim() ?? "";
  const nonce = body?.nonce?.trim() ?? "";
  const signatureText = body?.signature?.trim() ?? "";
  const record = consumeNonce(nonce, wallet);
  if (!record) return Response.json({ error: "That sign-in challenge expired. Try again." }, { status: 400 });
  const issued = Date.parse(record.issuedAt);
  if (!Number.isFinite(issued) || Math.abs(Date.now() - issued) > 5 * 60 * 1000) {
    return Response.json({ error: "That sign-in challenge expired. Try again." }, { status: 400 });
  }
  let publicKey: Uint8Array;
  let signature: Uint8Array;
  try {
    publicKey = decodeBase58(wallet);
    signature = decodeBase58(signatureText);
  } catch {
    return Response.json({ error: "The signature could not be read." }, { status: 400 });
  }
  const message = signInMessage({
    domain: record.domain,
    wallet,
    nonce,
    issuedAt: record.issuedAt,
    uri: record.origin,
    chain: record.chain,
  });
  if (!verifyEd25519(new TextEncoder().encode(message), signature, publicKey)) {
    return Response.json({ error: "The signature did not match this sign-in." }, { status: 401 });
  }
  const paidUntil = await scanPaidUntil(wallet, 15);
  const claims = freshClaims(wallet, paidUntil);
  const token = sealSession(claims, secret);
  return Response.json(
    { wallet: claims.wallet, plan: claims.plan, paidUntil: claims.paidUntil },
    { headers: { "set-cookie": sessionCookie(token, request) } },
  );
}
