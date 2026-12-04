"use client";

import { motion, useReducedMotion } from "framer-motion";
import { formatPct } from "@/lib/format";

export interface HeatCell {
  id: string;
  label: string;
  changePct: number | null;
  hint?: string;
}

function heat(change: number | null): string {
  if (change == null) return "rgba(246,241,231,0.06)";
  const mag = Math.min(1, Math.abs(change) / 40);
  return change < 0 ? `rgba(255, 61, 138, ${0.18 + mag * 0.72})` : `rgba(62, 224, 255, ${0.18 + mag * 0.72})`;
}

export function HeatGrid({ token, cells }: { token: HeatCell; cells: HeatCell[] }) {
  const reduce = useReducedMotion();
  const all = [token, ...cells];
  return (
    <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {all.map((cell, index) => (
        <motion.div
          key={cell.id}
          className="play-card rounded-2xl border border-line p-3"
          style={{ background: heat(cell.changePct) }}
          initial={reduce ? false : { scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: reduce ? 0 : index * 0.04, type: "spring", stiffness: 260, damping: 20 }}
          whileHover={reduce ? undefined : { y: -3 }}
        >
          <p className="font-mono text-[10px] tracking-widest text-ink/80 uppercase">{index === 0 ? "Token" : "Versus"}</p>
          <p className="mt-1 font-serif text-lg leading-tight">{cell.label}</p>
          <p className={`mt-1 font-mono text-xl ${(cell.changePct ?? 0) < 0 ? "text-down" : "text-up"}`}>{formatPct(cell.changePct)}</p>
          {cell.hint ? <p className="mt-1 text-[11px] text-ink/70">{cell.hint}</p> : null}
        </motion.div>
      ))}
    </div>
  );
}
