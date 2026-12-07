"use client";

import { formatDay } from "@/lib/format";
import { useAccount } from "./AccountProvider";

export function ProPanel() {
  const account = useAccount();
  const price = account.offer?.priceUsdc ?? 5;
  const sol = account.offer?.solLamports != null ? `${(account.offer.solLamports / 1e9).toFixed(4).replace(/0+$/, "").replace(/\.$/, "")} SOL` : null;
  if (account.session.plan === "pro" && account.session.paidUntil) {
    return (
      <p data-pro-panel className="mt-2 rounded-2xl border border-line bg-paper px-3 py-2 font-mono text-xs text-muted">
        Pro · paid until {formatDay(account.session.paidUntil)}
      </p>
    );
  }
  return (
    <section data-pro-panel className="mt-2 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-paper px-3 py-2">
      <div className="min-w-[8rem]">
        <p className="font-mono text-[10px] tracking-widest text-faint uppercase">Go Pro</p>
        <p className="font-serif text-lg leading-none">
          {price} USDC <span className="font-sans text-sm text-muted">/ 30 days</span>
        </p>
        {sol ? <p className="font-mono text-[11px] text-muted">or {sol}</p> : <p className="font-mono text-[11px] text-muted">Higher limits and a watchlist</p>}
      </div>
      {account.checkout ? (
        <a href={account.checkout.usdcUrl} className="shrink-0" aria-label="Payment code">
          <img src={account.checkout.qr} alt="" className="h-16 w-16 rounded-lg bg-white p-1" />
        </a>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {account.session.wallet && account.offer?.configured ? (
          <>
            <button type="button" className="btn px-3 py-1.5 text-xs" disabled={account.busy} onClick={() => void account.pay("usdc")}>
              Pay with wallet
            </button>
            {account.checkout?.solUrl ? (
              <button type="button" className="btn px-3 py-1.5 text-xs" disabled={account.busy} onClick={() => void account.pay("sol")}>
                Pay in SOL
              </button>
            ) : null}
          </>
        ) : (
          <button type="button" className="btn px-3 py-1.5 text-xs" aria-label="Connect Solana wallet" disabled={account.busy} onClick={() => void account.connect()}>
            Connect Solana wallet
          </button>
        )}
        {account.offer && !account.offer.configured ? <p className="text-xs text-muted">Payments are not configured on this server.</p> : null}
        {account.offer?.cluster === "devnet" ? <p className="font-mono text-[10px] text-faint uppercase">Devnet</p> : null}
      </div>
      {account.error ? <p className="w-full text-xs text-down">{account.error}</p> : null}
    </section>
  );
}
