"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { MoveScore } from "@/lib/analysis/score";

export function ScoreGauge({ score }: { score: MoveScore }) {
  const reduce = useReducedMotion();
  const turn = Math.round((score.value / 100) * 180);
  const hot = score.direction === "dump";
  return (
    <motion.div
      className="score-gauge relative overflow-hidden rounded-3xl border border-line bg-paper/80 p-5"
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 220, damping: 24 }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[11px] tracking-[0.22em] text-neon uppercase">{score.label}</p>
        <span className={`rank-badge ${hot ? "rank-hot" : "rank-cool"}`} aria-label={`Rank ${score.rank}`}>
          {score.rank}
        </span>
      </div>
      <div className="relative mx-auto mt-2 h-28 w-52">
        <svg viewBox="0 0 200 110" className="h-full w-full" role="img" aria-label={`${score.label} ${score.value}, ${score.tier}`}>
          <path d="M16 100 A84 84 0 0 1 184 100" fill="none" stroke="rgba(246,241,231,0.12)" strokeWidth="14" strokeLinecap="round" />
          <motion.path
            d="M16 100 A84 84 0 0 1 184 100"
            fill="none"
            stroke={hot ? "#ff4d2e" : "#1fbf8f"}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray="264"
            initial={{ strokeDashoffset: reduce ? 264 - (264 * score.value) / 100 : 264 }}
            animate={{ strokeDashoffset: 264 - (264 * score.value) / 100 }}
            transition={{ duration: reduce ? 0 : 1.1, ease: "easeOut" }}
          />
        </svg>
        <motion.div
          className="absolute bottom-3 left-1/2 h-12 w-1 origin-bottom rounded-full bg-ink"
          style={{ translateX: "-50%" }}
          initial={{ rotate: reduce ? turn - 90 : -90 }}
          animate={{ rotate: turn - 90 }}
          transition={{ type: "spring", stiffness: 80, damping: 14 }}
        />
      </div>
      <p className="text-center">
        <span className="font-serif text-4xl text-ink">{score.value}</span>
        <span className="ml-3 font-mono text-xs tracking-[0.28em] text-neon uppercase">{score.tier}</span>
      </p>
      <p className="mt-2 text-center text-xs text-muted">A reading of the window. Not a forecast.</p>
    </motion.div>
  );
}
