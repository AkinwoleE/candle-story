import { randomBytes } from "node:crypto";

const TTL_MS = 5 * 60 * 1000;
const MAX = 500;

export interface NonceRecord {
  wallet: string;
  issuedAt: string;
  domain: string;
  origin: string;
  chain: string;
  exp: number;
}

const nonces = new Map<string, NonceRecord>();

function trim() {
  const now = Date.now();
  for (const [key, row] of nonces) {
    if (row.exp <= now) nonces.delete(key);
  }
  while (nonces.size > MAX) {
    const oldest = nonces.keys().next().value;
    if (oldest === undefined) break;
    nonces.delete(oldest);
  }
}

export function issueNonce(input: Omit<NonceRecord, "exp" | "issuedAt"> & { issuedAt?: string }): { nonce: string; issuedAt: string } {
  trim();
  const nonce = randomBytes(16).toString("base64url");
  const issuedAt = input.issuedAt ?? new Date().toISOString();
  nonces.set(nonce, { ...input, issuedAt, exp: Date.now() + TTL_MS });
  trim();
  return { nonce, issuedAt };
}

/** Single use. Returns the record only when the nonce is live and bound to this wallet. */
export function consumeNonce(nonce: string, wallet: string): NonceRecord | null {
  const row = nonces.get(nonce);
  nonces.delete(nonce);
  if (!row || row.exp <= Date.now() || row.wallet !== wallet) return null;
  return row;
}
