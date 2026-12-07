import { associatedTokenAddress } from "./ata";
import { APP_MEMO, PRO_WINDOW_MS, proPriceUsdc, treasury, usdcMint, usdcRaw } from "./config";
import { parsePayment, paymentIsValid, type PaymentRules } from "./payment";
import { rpc } from "./rpc";

const CACHE_MAX = 400;
const hits = new Map<string, { paidUntil: number | null; exp: number }>();

function remember(wallet: string, paidUntil: number | null) {
  hits.delete(wallet);
  hits.set(wallet, { paidUntil, exp: Date.now() + (paidUntil ? 120_000 : 20_000) });
  while (hits.size > CACHE_MAX) {
    const oldest = hits.keys().next().value;
    if (oldest === undefined) break;
    hits.delete(oldest);
  }
}

export function paymentRules(payer: string, reference?: string, now = Date.now()): PaymentRules | null {
  const dest = treasury();
  if (!dest) return null;
  const mint = usdcMint();
  return {
    payer,
    treasury: dest,
    treasuryUsdcAccount: associatedTokenAddress(dest, mint),
    usdcMint: mint,
    minUsdcRaw: usdcRaw(proPriceUsdc()),
    minLamports: null,
    memo: APP_MEMO,
    reference,
    now,
    maxAgeMs: PRO_WINDOW_MS,
  };
}

export function withSolFloor(rules: PaymentRules, lamports: number | null): PaymentRules {
  return { ...rules, minLamports: lamports };
}

interface SignatureRow {
  signature: string;
  blockTime?: number | null;
}

export async function scanPaidUntil(wallet: string, limit = 20): Promise<number | null> {
  const rules = paymentRules(wallet);
  if (!rules) return null;
  const cached = hits.get(wallet);
  if (cached && cached.exp > Date.now()) return cached.paidUntil;
  let best: number | null = null;
  try {
    const sigs = await rpc<SignatureRow[]>("getSignaturesForAddress", [wallet, { limit }]);
    for (const sig of sigs) {
      if (sig.blockTime && rules.now - sig.blockTime * 1000 > rules.maxAgeMs) break;
      const tx = await rpc<unknown>("getTransaction", [sig.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
      const parsed = parsePayment(tx);
      if (!parsed) continue;
      const result = paymentIsValid(parsed, rules);
      if (result.ok && (best == null || result.paidUntil > best)) best = result.paidUntil;
    }
  } catch {
    return cached?.paidUntil ?? null;
  }
  remember(wallet, best);
  return best;
}

export async function confirmReference(wallet: string, reference: string, signature?: string, minLamports: number | null = null): Promise<number> {
  const base = paymentRules(wallet, reference);
  if (!base) throw new Error("Payments are not configured.");
  const rules = withSolFloor(base, minLamports);
  const candidates: unknown[] = [];
  if (signature) {
    const direct = await rpc<unknown>("getTransaction", [signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
    if (direct) candidates.push(direct);
  }
  if (!candidates.length) {
    const sigs = await rpc<SignatureRow[]>("getSignaturesForAddress", [reference, { limit: 5 }]);
    for (const sig of sigs) {
      const tx = await rpc<unknown>("getTransaction", [sig.signature, { encoding: "jsonParsed", maxSupportedTransactionVersion: 0, commitment: "confirmed" }]);
      if (tx) candidates.push(tx);
    }
  }
  for (const tx of candidates) {
    const parsed = parsePayment(tx);
    if (!parsed) continue;
    const result = paymentIsValid(parsed, rules);
    if (result.ok) {
      remember(wallet, result.paidUntil);
      return result.paidUntil;
    }
  }
  throw new Error("The payment is not visible yet. Wait a moment and try again.");
}

export function rememberPaidUntil(wallet: string, paidUntil: number | null) {
  remember(wallet, paidUntil);
}

export function forgetEntitlement(wallet: string) {
  hits.delete(wallet);
}
