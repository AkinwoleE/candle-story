"use client";

import { motion, useReducedMotion } from "framer-motion";
import { formatCompact, shortWallet } from "@/lib/format";
import { shareGap, walletTier } from "@/lib/analysis/score";
import type { SellerRow } from "@/lib/types";

function Identicon({ seed }: { seed: string }) {
  const cells = Array.from({ length: 25 }, (_, index) => {
    const code = seed.charCodeAt(index % seed.length) || 1;
    return (code + index * 13) % 5 > 1;
  });
  const hue = seed.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  return (
    <svg viewBox="0 0 5 5" className="h-10 w-10 rounded-xl" aria-hidden>
      {cells.map((on, index) =>
        on ? <rect key={index} x={index % 5} y={Math.floor(index / 5)} width="1" height="1" fill={`hsl(${hue} 80% 62%)`} /> : null,
      )}
    </svg>
  );
}

export function WhaleBoard({ rows }: { rows: SellerRow[] }) {
  const reduce = useReducedMotion();
  const leader = rows[0]?.pctOfVolume ?? 0;
  return (
    <ol className="mt-5 space-y-2">
      {rows.map((row, index) => {
        const tier = walletTier(row.pctOfVolume);
        const gap = shareGap(row.pctOfVolume, leader);
        return (
          <motion.li
            key={row.wallet}
            className="play-card flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-bg/40 px-3 py-3"
            initial={reduce ? false : { opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: reduce ? 0 : index * 0.05, type: "spring", stiffness: 260, damping: 22 }}
            whileHover={reduce ? undefined : { y: -2 }}
          >
            <span className="w-8 font-mono text-sm text-neon">{String(index + 1).padStart(2, "0")}</span>
            <Identicon seed={row.wallet} />
            <div className="min-w-36 flex-1">
              <a className="font-mono text-sm text-gold underline-offset-4 hover:underline" href={`https://solscan.io/account/${row.wallet}`} target="_blank" rel="noreferrer">
                {shortWallet(row.wallet)}
              </a>
              <p className="font-mono text-[10px] tracking-[0.18em] text-faint uppercase">{tier}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm text-down">{formatCompact(row.soldUsd)}</p>
              <p className="font-mono text-[11px] text-muted">{row.pctOfVolume.toFixed(1)}% of volume · {row.txCount} swaps</p>
            </div>
            <p className="w-full font-mono text-[11px] text-neon sm:w-auto sm:text-right">
              {index === 0 ? "▲ board lead" : `▼ ${gap} pts behind #1`}
            </p>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div className="h-full rounded-full bg-down" style={{ width: `${Math.max(4, row.pctOfVolume)}%` }} />
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}
