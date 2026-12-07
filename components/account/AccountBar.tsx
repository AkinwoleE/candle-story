"use client";

import { useState } from "react";
import { formatDay } from "@/lib/format";
import { shortAddress } from "@/lib/solana/base58";
import type { RangePreset } from "@/lib/types";
import { useAccount } from "./AccountProvider";
import type { SavedStory } from "./memory";

export function AccountBar({
  token,
  range,
  from,
  to,
  onOpen,
}: {
  token: { id: string; symbol: string; name: string } | null;
  range: RangePreset;
  from: string;
  to: string;
  onOpen: (item: SavedStory) => void;
}) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  const signedIn = Boolean(account.session.wallet);

  return (
    <div className="relative">
      {signedIn ? (
        <button type="button" className="btn h-9 max-w-[7.5rem] truncate px-2! font-mono text-xs sm:max-w-none sm:px-3!" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {shortAddress(account.session.wallet ?? "")}
        </button>
      ) : (
        <button
          type="button"
          className="btn h-9 shrink-0 px-2! text-xs whitespace-nowrap sm:px-3!"
          aria-label="Connect Solana wallet"
          disabled={account.busy}
          onClick={() => {
            if (account.wallets.length > 1) {
              setPicking((value) => !value);
              return;
            }
            void account.connect();
          }}
        >
          <span className="md:hidden">Connect</span>
          <span className="hidden md:inline">Connect Solana wallet</span>
        </button>
      )}
      {picking && !signedIn ? (
        <div className="absolute right-0 z-40 mt-2 w-52 rounded-2xl border border-line bg-paper p-1 shadow-xl">
          {account.wallets.length ? (
            account.wallets.map((wallet) => (
              <button
                key={wallet.name}
                type="button"
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-paper-2"
                onClick={() => {
                  setPicking(false);
                  void account.connect(wallet);
                }}
              >
                {wallet.name}
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-sm text-muted">No Solana wallet found in this browser.</p>
          )}
        </div>
      ) : null}
      {open && signedIn ? (
        <div className="absolute right-0 z-40 mt-2 w-64 rounded-2xl border border-line bg-paper p-3 text-sm shadow-xl">
          <p className="font-mono text-[10px] tracking-widest text-faint uppercase">{account.session.plan === "pro" ? "Pro" : "Free"}</p>
          <p className="mt-1 text-ink">{account.session.plan === "pro" && account.session.paidUntil ? `Paid until ${formatDay(account.session.paidUntil)}` : "Signed in"}</p>
          {account.session.plan === "pro" && token ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn px-2 py-1 text-xs" onClick={() => account.watch(token)}>
                Watch {token.symbol}
              </button>
              <button
                type="button"
                className="btn px-2 py-1 text-xs"
                onClick={() => account.saveStory({ ...token, range, from: range === "custom" ? from : undefined, to: range === "custom" ? to : undefined, at: Date.now() })}
              >
                Save story
              </button>
            </div>
          ) : (
            <p className="mt-2 text-muted">Pro keeps a watchlist and saved stories in this browser.</p>
          )}
          {account.memory.watch.length ? (
            <ul className="mt-2 space-y-1">
              {account.memory.watch.map((item) => (
                <li key={item.id}>
                  <button type="button" className="font-mono text-xs text-ink" onClick={() => onOpen({ ...item, range: "7d", at: Date.now() })}>
                    {item.symbol}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {account.memory.saved.length ? (
            <ul className="mt-2 space-y-1">
              {account.memory.saved.map((item) => (
                <li key={`${item.id}-${item.range}-${item.at}`}>
                  <button type="button" className="text-left text-xs text-ink" onClick={() => onOpen(item)}>
                    {item.symbol} · {item.range}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className="btn px-2 py-1 text-xs" disabled={account.busy} onClick={() => void account.restore()}>
              Restore Pro
            </button>
            <button
              type="button"
              className="btn px-2 py-1 text-xs"
              onClick={() => {
                setOpen(false);
                void account.signOut();
              }}
            >
              Sign out
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
