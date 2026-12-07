"use client";

import { useEffect, useState } from "react";
import { formatCompact, formatPct, formatPrice } from "@/lib/format";
import type { MarketOverview, TrendingCoin } from "@/lib/data/market";

export function MarketStrip({ onOpen }: { onOpen: (coin: { id: string; symbol: string }) => void }) {
  const [data, setData] = useState<MarketOverview | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/market", { signal: controller.signal })
      .then((response) => response.json())
      .then((payload: MarketOverview | { error?: string }) => {
        if (payload && "trending" in payload) setData(payload);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return (
    <section
      data-market-strip
      aria-label="Market overview, derived from CoinGecko"
      className="mt-2 flex h-[78px] items-stretch gap-1.5 overflow-x-auto sm:h-[84px] sm:gap-2"
    >
      {data ? <Strip data={data} onOpen={onOpen} /> : <div className="h-full w-full animate-pulse rounded-2xl border border-line bg-paper" />}
    </section>
  );
}

function Strip({ data, onOpen }: { data: MarketOverview; onOpen: (coin: { id: string; symbol: string }) => void }) {
  const { derivatives } = data;
  const showDerivatives = derivatives.openInterestUsd != null || derivatives.volume24hUsd != null;
  return (
    <>
      <article className="flex h-full w-[148px] shrink-0 items-center gap-2 rounded-2xl border border-line bg-paper px-2.5" title={data.mood.note}>
        <MoodGauge score={data.mood.score} />
        <div className="min-w-0">
          <p className="font-mono text-[9px] tracking-wide text-faint uppercase">Market mood</p>
          <p className="font-serif text-sm leading-none">{data.mood.label}</p>
          <p className="font-mono text-[9px] text-muted">{data.mood.score} · from CoinGecko</p>
        </div>
      </article>
      <Stat label="Market cap" value={formatCompact(data.marketCapUsd)} hint={formatPct(data.marketCapChange24hPct)} hintUp={data.marketCapChange24hPct >= 0} />
      <Stat label="BTC dominance" value={`${data.btcDominancePct.toFixed(1)}%`} />
      <Stat
        label="Top 100 up"
        value={`${data.top100Up}/${data.top100Counted || "—"}`}
        hint={data.top100Counted ? formatPct((100 * data.top100Up) / data.top100Counted, 0) : undefined}
        hintUp={!data.top100Counted || data.top100Up / data.top100Counted >= 0.5}
      />
      {data.trending.map((coin) => (
        <TrendingChip key={coin.id} coin={coin} onOpen={onOpen} />
      ))}
      {showDerivatives ? (
        <article className="flex h-full shrink-0 flex-col justify-center rounded-2xl border border-line bg-paper px-2.5">
          <p className="font-mono text-[9px] tracking-wide text-faint uppercase">Derivatives</p>
          <p className="font-mono text-[11px] leading-tight text-ink">OI {formatCompact(derivatives.openInterestUsd)}</p>
          <p className="font-mono text-[11px] leading-tight text-muted">Vol {formatCompact(derivatives.volume24hUsd)}</p>
        </article>
      ) : null}
    </>
  );
}

function Stat({ label, value, hint, hintUp }: { label: string; value: string; hint?: string; hintUp?: boolean }) {
  return (
    <article className="flex h-full shrink-0 flex-col justify-center rounded-2xl border border-line bg-paper px-2.5">
      <p className="font-mono text-[9px] tracking-wide text-faint uppercase">{label}</p>
      <p className="font-serif text-sm leading-none">{value}</p>
      {hint ? <p className={`font-mono text-[10px] ${hintUp ? "text-up" : "text-down"}`}>{hint}</p> : <p className="h-3" aria-hidden="true" />}
    </article>
  );
}

function TrendingChip({ coin, onOpen }: { coin: TrendingCoin; onOpen: (coin: { id: string; symbol: string }) => void }) {
  const up = coin.change24hPct >= 0;
  return (
    <button
      type="button"
      className="flex h-full w-[92px] shrink-0 flex-col justify-center rounded-2xl border border-line bg-paper px-2 text-left hover:border-lavender"
      onClick={() => onOpen({ id: coin.id, symbol: coin.symbol })}
    >
      <span className="font-mono text-[10px] text-faint">{coin.symbol}</span>
      <span className="truncate font-serif text-sm leading-none">{formatPrice(coin.priceUsd)}</span>
      <span className={`font-mono text-[10px] ${up ? "text-up" : "text-down"}`}>{formatPct(coin.change24hPct)}</span>
    </button>
  );
}

function MoodGauge({ score }: { score: number }) {
  const sweep = Math.min(100, Math.max(0, score)) / 100;
  const length = Math.PI * 16;
  return (
    <svg width="40" height="24" viewBox="0 0 40 24" aria-hidden="true" className="shrink-0">
      <path d="M4 20 A16 16 0 0 1 36 20" fill="none" stroke="var(--line)" strokeWidth="3" />
      <path
        d="M4 20 A16 16 0 0 1 36 20"
        fill="none"
        stroke={score >= 50 ? "var(--up)" : "var(--down)"}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={`${sweep * length} ${length}`}
      />
    </svg>
  );
}
