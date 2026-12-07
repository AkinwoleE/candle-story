export interface ParsedPayment {
  timeMs: number;
  feePayer: string;
  memo: string | null;
  accountKeys: string[];
  sol: { source: string; destination: string; lamports: number }[];
  tokens: { source: string; destination: string; mint: string; raw: bigint; authority: string }[];
}

export interface PaymentRules {
  payer: string;
  treasury: string;
  treasuryUsdcAccount: string;
  usdcMint: string;
  minUsdcRaw: bigint;
  minLamports: number | null;
  memo: string;
  /** When set, the transaction must include this reference key. Otherwise the memo identifies the app. */
  reference?: string;
  now: number;
  maxAgeMs: number;
}

export function paymentIsValid(payment: ParsedPayment, rules: PaymentRules): { ok: true; paidUntil: number } | { ok: false; reason: string } {
  if (!Number.isFinite(payment.timeMs)) return { ok: false, reason: "The payment has no time." };
  const age = rules.now - payment.timeMs;
  if (age < -120_000 || age > rules.maxAgeMs) return { ok: false, reason: "The payment is outside the 30-day window." };
  if (payment.feePayer !== rules.payer) return { ok: false, reason: "The payer does not match the signed-in wallet." };
  const identified = rules.reference ? payment.accountKeys.includes(rules.reference) : (payment.memo ?? "").includes(rules.memo);
  if (!identified) return { ok: false, reason: "The payment is not marked for this app." };
  const usdc = payment.tokens.some(
    (row) => row.mint === rules.usdcMint && row.destination === rules.treasuryUsdcAccount && row.authority === rules.payer && row.raw >= rules.minUsdcRaw,
  );
  const sol =
    rules.minLamports != null &&
    payment.sol.some((row) => row.source === rules.payer && row.destination === rules.treasury && row.lamports >= (rules.minLamports ?? 0));
  if (!usdc && !sol) return { ok: false, reason: "The amount, mint, or recipient does not match." };
  return { ok: true, paidUntil: payment.timeMs + rules.maxAgeMs };
}

interface AccountKey {
  pubkey: string;
  signer?: boolean;
}

function asKey(value: unknown): AccountKey | null {
  if (typeof value === "string") return { pubkey: value, signer: false };
  if (!value || typeof value !== "object") return null;
  const row = value as { pubkey?: string; signer?: boolean };
  if (!row.pubkey) return null;
  return { pubkey: row.pubkey, signer: Boolean(row.signer) };
}

function walkInstructions(tx: Record<string, unknown>): unknown[] {
  const message = (tx.transaction as { message?: { instructions?: unknown[] } } | undefined)?.message;
  const top = message?.instructions ?? [];
  const inner = ((tx.meta as { innerInstructions?: { instructions?: unknown[] }[] } | undefined)?.innerInstructions ?? []).flatMap(
    (group) => group.instructions ?? [],
  );
  return [...top, ...inner];
}

export function parsePayment(tx: unknown): ParsedPayment | null {
  if (!tx || typeof tx !== "object") return null;
  const row = tx as Record<string, unknown>;
  const blockTime = row.blockTime;
  if (typeof blockTime !== "number") return null;
  const message = (row.transaction as { message?: { accountKeys?: unknown[] } } | undefined)?.message;
  const keys = (message?.accountKeys ?? []).map(asKey).filter((key): key is AccountKey => Boolean(key));
  const loaded = row.meta as { loadedAddresses?: { writable?: string[]; readonly?: string[] } } | undefined;
  const extra = [...(loaded?.loadedAddresses?.writable ?? []), ...(loaded?.loadedAddresses?.readonly ?? [])];
  const accountKeys = [...keys.map((key) => key.pubkey), ...extra];
  const feePayer = keys.find((key) => key.signer)?.pubkey ?? accountKeys[0];
  if (!feePayer) return null;
  const sol: ParsedPayment["sol"] = [];
  const tokens: ParsedPayment["tokens"] = [];
  const memos: string[] = [];
  for (const instruction of walkInstructions(row)) {
    if (!instruction || typeof instruction !== "object") continue;
    const item = instruction as { program?: string; parsed?: unknown };
    if (item.program === "spl-memo" || item.program === "memo") {
      if (typeof item.parsed === "string") memos.push(item.parsed);
      continue;
    }
    if (!item.parsed || typeof item.parsed !== "object") continue;
    const parsed = item.parsed as { type?: string; info?: Record<string, unknown> };
    const info = parsed.info ?? {};
    if (item.program === "system" && parsed.type === "transfer") {
      const source = String(info.source ?? "");
      const destination = String(info.destination ?? "");
      const lamports = Number(info.lamports);
      if (source && destination && Number.isFinite(lamports)) sol.push({ source, destination, lamports });
    }
    if (item.program === "spl-token" && parsed.type === "transferChecked") {
      const tokenAmount = info.tokenAmount as { amount?: string } | undefined;
      const rawText = tokenAmount?.amount ?? (typeof info.amount === "string" ? info.amount : "");
      if (!rawText || !info.mint || !info.destination || !info.authority) continue;
      try {
        tokens.push({
          source: String(info.source ?? ""),
          destination: String(info.destination),
          mint: String(info.mint),
          raw: BigInt(rawText),
          authority: String(info.authority),
        });
      } catch {
        /* skip a malformed amount */
      }
    }
  }
  return { timeMs: blockTime * 1000, feePayer, memo: memos.join("\n") || null, accountKeys, sol, tokens };
}
