"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { encodeBase58 } from "@/lib/solana/base58";
import { signInMessage } from "@/lib/solana/siws";
import { loadMemory, saveMemory, type DeskMemory, type SavedStory, type WatchItem } from "./memory";

export interface PublicSession {
  wallet: string | null;
  plan: "anon" | "free" | "pro";
  paidUntil: number | null;
}

export interface Offer {
  configured: boolean;
  priceUsdc: number;
  solLamports: number | null;
  cluster: string;
  chain: string;
}

export interface Checkout {
  reference: string;
  treasury: string;
  mint: string;
  priceUsdc: number;
  usdcRaw: string;
  solLamports: number | null;
  chain: string;
  blockhash: string;
  usdcUrl: string;
  solUrl: string | null;
  qr: string;
}

interface AccountContextValue {
  session: PublicSession;
  offer: Offer | null;
  checkout: Checkout | null;
  wallets: Wallet[];
  busy: boolean;
  error: string | null;
  memory: DeskMemory;
  connect: (wallet?: Wallet) => Promise<void>;
  signOut: () => Promise<void>;
  pay: (asset: "usdc" | "sol") => Promise<void>;
  restore: () => Promise<void>;
  watch: (item: WatchItem) => void;
  saveStory: (item: SavedStory) => void;
  clearError: () => void;
}

const EMPTY: PublicSession = { wallet: null, plan: "anon", paidUntil: null };
const AccountContext = createContext<AccountContextValue | null>(null);

async function readJson<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "The request failed.");
  return payload;
}

function feature<T>(wallet: Wallet, name: string): T | null {
  return ((wallet.features as Record<string, T | undefined>)[name] ?? null) as T | null;
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<PublicSession>(EMPTY);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memory, setMemory] = useState<DeskMemory>({ watch: [], saved: [] });

  useEffect(() => {
    void fetch("/api/auth/session")
      .then((response) => response.json())
      .then((payload: PublicSession) => {
        if (payload && "plan" in payload) setSession(payload);
      })
      .catch(() => undefined);
    void fetch("/api/pay/offer")
      .then((response) => response.json())
      .then((payload: Offer) => {
        if (payload && "priceUsdc" in payload) setOffer(payload);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let stop = () => {};
    void import("@wallet-standard/app").then(({ getWallets }) => {
      const api = getWallets();
      const sync = () => setWallets(api.get().filter((wallet) => "solana:signMessage" in wallet.features));
      sync();
      const offRegister = api.on("register", sync);
      const offUnregister = api.on("unregister", sync);
      stop = () => {
        offRegister();
        offUnregister();
      };
    });
    return () => stop();
  }, []);

  useEffect(() => {
    if (session.plan === "pro" && session.wallet) setMemory(loadMemory(session.wallet));
    else setMemory({ watch: [], saved: [] });
  }, [session.plan, session.wallet]);

  const refreshCheckout = useCallback(async () => {
    if (!session.wallet || session.plan === "pro") {
      setCheckout(null);
      return;
    }
    const next = await readJson<Checkout>(await fetch("/api/pay/checkout", { method: "POST" }));
    setCheckout(next);
  }, [session.plan, session.wallet]);

  useEffect(() => {
    if (!session.wallet || session.plan === "pro" || !offer?.configured) return;
    void refreshCheckout().catch((err: unknown) => setError(err instanceof Error ? err.message : "Checkout failed."));
  }, [offer?.configured, refreshCheckout, session.plan, session.wallet]);

  const connect = useCallback(
    async (picked?: Wallet) => {
      setBusy(true);
      setError(null);
      try {
        const chain = offer?.chain ?? "solana:devnet";
        const wallet = picked ?? wallets[0];
        if (!wallet) throw new Error("No Solana wallet found in this browser.");
        const connectFeature = feature<{ connect: () => Promise<unknown> }>(wallet, "standard:connect");
        if (!wallet.accounts.length && connectFeature) await connectFeature.connect();
        const account = wallet.accounts.find((item) => item.chains.some((entry) => entry === chain)) ?? wallet.accounts[0];
        if (!account) throw new Error("The wallet has no account on this network.");
        const nonce = await readJson<{ nonce: string; issuedAt: string; domain: string; origin: string; chain: string }>(
          await fetch("/api/auth/nonce", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ wallet: account.address }) }),
        );
        const signer = feature<{ signMessage: (input: { account: WalletAccount; message: Uint8Array }) => Promise<{ signature: Uint8Array }[]> }>(wallet, "solana:signMessage");
        if (!signer) throw new Error("This wallet cannot sign in.");
        const message = signInMessage({ domain: nonce.domain, wallet: account.address, nonce: nonce.nonce, issuedAt: nonce.issuedAt, uri: nonce.origin, chain: nonce.chain });
        const [signed] = await signer.signMessage({ account, message: new TextEncoder().encode(message) });
        const next = await readJson<PublicSession>(
          await fetch("/api/auth/verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ wallet: account.address, nonce: nonce.nonce, signature: encodeBase58(signed.signature) }),
          }),
        );
        setSession(next);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sign-in failed.");
      } finally {
        setBusy(false);
      }
    },
    [offer?.chain, wallets],
  );

  const signOut = useCallback(async () => {
    await fetch("/api/auth/signout", { method: "POST" });
    setSession(EMPTY);
    setCheckout(null);
  }, []);

  const pay = useCallback(
    async (asset: "usdc" | "sol") => {
      if (!session.wallet) {
        setError("Connect a Solana wallet first.");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const current = await readJson<Checkout>(await fetch("/api/pay/checkout", { method: "POST" }));
        setCheckout(current);
        const wallet = wallets.find((item) => item.accounts.some((account) => account.address === session.wallet));
        const account = wallet?.accounts.find((item) => item.address === session.wallet);
        const sender = wallet ? feature<{ signAndSendTransaction: (input: { account: WalletAccount; transaction: Uint8Array; chain?: string }) => Promise<{ signature: Uint8Array }[]> }>(wallet, "solana:signAndSendTransaction") : null;
        if (!wallet || !account || !sender) throw new Error("Open the same Solana wallet to pay.");
        if (asset === "sol" && !current.solLamports) throw new Error("A SOL price is not available right now. Pay in USDC.");
        const { buildProTransaction } = await import("@/lib/solana/tx");
        const bytes = buildProTransaction({
          payer: session.wallet,
          treasury: current.treasury,
          mint: current.mint,
          reference: current.reference,
          blockhash: current.blockhash,
          asset,
          usdcRaw: BigInt(current.usdcRaw),
          lamports: current.solLamports ?? 0,
        });
        const [sent] = await sender.signAndSendTransaction({ account, transaction: bytes, chain: current.chain });
        const signature = encodeBase58(sent.signature);
        let confirmed: PublicSession | null = null;
        let last = "The payment is not visible yet. Wait a moment and try again.";
        for (let attempt = 0; attempt < 4; attempt += 1) {
          const response = await fetch("/api/pay/verify", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ reference: current.reference, signature }),
          });
          if (response.ok) {
            confirmed = (await response.json()) as PublicSession;
            break;
          }
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          last = payload?.error || last;
          await new Promise((resolve) => window.setTimeout(resolve, 2000));
        }
        if (!confirmed) throw new Error(last);
        setSession(confirmed);
        setCheckout(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : "The payment failed.");
      } finally {
        setBusy(false);
      }
    },
    [session.wallet, wallets],
  );

  const restore = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const next = await readJson<PublicSession>(await fetch("/api/pay/restore", { method: "POST" }));
      setSession(next);
      if (next.plan !== "pro") setError("No Pro payment was found in the last 30 days.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Restore failed.");
    } finally {
      setBusy(false);
    }
  }, []);

  const watch = useCallback(
    (item: WatchItem) => {
      if (session.plan !== "pro" || !session.wallet) return;
      const next = { ...loadMemory(session.wallet), watch: [item, ...loadMemory(session.wallet).watch.filter((row) => row.id !== item.id)] };
      saveMemory(session.wallet, next);
      setMemory(loadMemory(session.wallet));
    },
    [session.plan, session.wallet],
  );

  const saveStory = useCallback(
    (item: SavedStory) => {
      if (session.plan !== "pro" || !session.wallet) return;
      const current = loadMemory(session.wallet);
      const next = { ...current, saved: [item, ...current.saved.filter((row) => !(row.id === item.id && row.range === item.range))] };
      saveMemory(session.wallet, next);
      setMemory(loadMemory(session.wallet));
    },
    [session.plan, session.wallet],
  );

  return (
    <AccountContext.Provider value={{ session, offer, checkout, wallets, busy, error, memory, connect, signOut, pay, restore, watch, saveStory, clearError: () => setError(null) }}>
      {children}
    </AccountContext.Provider>
  );
}

export function useAccount(): AccountContextValue {
  const value = useContext(AccountContext);
  if (!value) throw new Error("Account tools are only available on the desk.");
  return value;
}
