export const MAINNET_USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const DEVNET_USDC = "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU";
export const APP_MEMO = "Candle Story Pro";
export const PRO_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
export const USDC_DECIMALS = 6;

export type Cluster = "devnet" | "mainnet-beta";

export function cluster(): Cluster {
  const raw = (process.env.SOLANA_CLUSTER ?? "devnet").trim().toLowerCase();
  if (raw === "mainnet" || raw === "mainnet-beta") return "mainnet-beta";
  return "devnet";
}

export function chainId(): "solana:devnet" | "solana:mainnet" {
  return cluster() === "devnet" ? "solana:devnet" : "solana:mainnet";
}

export function rpcUrl(): string {
  const key = process.env.HELIUS_API_KEY?.trim();
  const net = cluster();
  if (key) {
    const host = net === "devnet" ? "devnet.helius-rpc.com" : "mainnet.helius-rpc.com";
    return `https://${host}/?api-key=${encodeURIComponent(key)}`;
  }
  return net === "devnet" ? "https://api.devnet.solana.com" : "https://api.mainnet-beta.solana.com";
}

export function usdcMint(): string {
  const set = process.env.USDC_MINT?.trim();
  if (set) return set;
  return cluster() === "devnet" ? DEVNET_USDC : MAINNET_USDC;
}

export function proPriceUsdc(): number {
  const n = Number(process.env.PRO_PRICE_USDC ?? "5");
  return Number.isFinite(n) && n > 0 ? n : 5;
}

export function treasury(): string | null {
  const wallet = process.env.PRO_TREASURY_WALLET?.trim();
  return wallet || null;
}

export function sessionSecret(): string | null {
  const secret = process.env.SESSION_SECRET?.trim();
  return secret || null;
}

export function usdcRaw(price = proPriceUsdc(), decimals = USDC_DECIMALS): bigint {
  return BigInt(Math.round(price * 10 ** decimals));
}
