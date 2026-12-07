import { generateKeyPairSync } from "node:crypto";
import QRCode from "qrcode";
import { cgGet, hasCoinGeckoKey } from "../data/coingecko";
import { encodeBase58 } from "./base58";
import { APP_MEMO, chainId, cluster, proPriceUsdc, treasury, usdcMint, usdcRaw } from "./config";
import { rpc } from "./rpc";

function referenceKey(): string {
  const { publicKey } = generateKeyPairSync("ed25519");
  const der = publicKey.export({ format: "der", type: "spki" });
  return encodeBase58(new Uint8Array(der.subarray(der.length - 32)));
}

const TTL_MS = 45 * 60 * 1000;
const MAX = 400;

export interface Checkout {
  wallet: string;
  reference: string;
  exp: number;
  solLamports: number | null;
}

const checkouts = new Map<string, Checkout>();

function trim() {
  const now = Date.now();
  for (const [key, row] of checkouts) {
    if (row.exp <= now) checkouts.delete(key);
  }
  while (checkouts.size > MAX) {
    const oldest = checkouts.keys().next().value;
    if (oldest === undefined) break;
    checkouts.delete(oldest);
  }
}

export function takeCheckout(reference: string, wallet: string): Checkout | null {
  const row = checkouts.get(reference);
  if (!row || row.exp <= Date.now() || row.wallet !== wallet) return null;
  return row;
}

export async function solLamportsForPro(): Promise<number | null> {
  const flag = (process.env.MOCK_DATA ?? "").trim().toLowerCase();
  if (flag === "1" || flag === "true" || !hasCoinGeckoKey()) return null;
  try {
    const data = await cgGet<{ solana?: { usd?: number } }>("/simple/price?ids=solana&vs_currencies=usd", 60_000);
    const usd = data.solana?.usd;
    if (!usd || usd <= 0) return null;
    return Math.ceil((proPriceUsdc() / usd) * 1e9);
  } catch {
    return null;
  }
}

export function payUrl(input: { treasury: string; amount: string; reference: string; mint?: string }): string {
  const params = new URLSearchParams({
    amount: input.amount,
    reference: input.reference,
    label: "Candle Story",
    message: "Pro for 30 days",
    memo: APP_MEMO,
  });
  if (input.mint) params.set("spl-token", input.mint);
  return `solana:${input.treasury}?${params.toString()}`;
}

export async function openCheckout(wallet: string): Promise<{
  reference: string;
  treasury: string;
  mint: string;
  priceUsdc: number;
  usdcRaw: string;
  solLamports: number | null;
  cluster: string;
  chain: string;
  blockhash: string;
  usdcUrl: string;
  solUrl: string | null;
  qr: string;
}> {
  const dest = treasury();
  if (!dest) throw new Error("Payments are not configured.");
  trim();
  const reference = referenceKey();
  const solLamports = await solLamportsForPro();
  checkouts.set(reference, { wallet, reference, exp: Date.now() + TTL_MS, solLamports });
  trim();
  const blockhash = await rpc<{ value: { blockhash: string } }>("getLatestBlockhash", [{ commitment: "confirmed" }]);
  const priceUsdc = proPriceUsdc();
  const usdcUrl = payUrl({ treasury: dest, amount: priceUsdc.toString(), reference, mint: usdcMint() });
  const solUrl = solLamports ? payUrl({ treasury: dest, amount: (solLamports / 1e9).toFixed(4).replace(/0+$/, "").replace(/\.$/, ""), reference }) : null;
  const qr = await QRCode.toDataURL(usdcUrl, { margin: 1, width: 180 });
  return {
    reference,
    treasury: dest,
    mint: usdcMint(),
    priceUsdc,
    usdcRaw: usdcRaw(priceUsdc).toString(),
    solLamports,
    cluster: cluster(),
    chain: chainId(),
    blockhash: blockhash.value.blockhash,
    usdcUrl,
    solUrl,
    qr,
  };
}
