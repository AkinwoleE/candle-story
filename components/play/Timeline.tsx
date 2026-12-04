"use client";

import { motion, useReducedMotion } from "framer-motion";
import { formatStamp } from "@/lib/format";
import type { Moment } from "@/lib/types";

export function Timeline({
  moments,
  selectedId,
  unlocked,
  playing,
  onToggle,
  onPick,
}: {
  moments: Moment[];
  selectedId: string | null;
  unlocked: Set<string>;
  playing: boolean;
  onToggle: () => void;
  onPick: (id: string) => void;
}) {
  const reduce = useReducedMotion();
  const index = Math.max(0, moments.findIndex((moment) => moment.id === selectedId));
  return (
    <div className="mt-4 rounded-2xl border border-line bg-bg/50 p-3">
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn neon-btn" onClick={onToggle} disabled={!moments.length} aria-pressed={playing}>
          {playing ? "Pause the tape" : "Play the tape"}
        </button>
        <label className="flex min-w-40 flex-1 items-center gap-3 text-xs text-muted">
          <span className="font-mono tracking-widest uppercase">Scrub</span>
          <input
            aria-label="Scrub the marked turns"
            type="range"
            min={0}
            max={Math.max(0, moments.length - 1)}
            value={moments.length ? index : 0}
            disabled={!moments.length}
            onChange={(event) => {
              const moment = moments[Number(event.target.value)];
              if (moment) onPick(moment.id);
            }}
            className="scrubber w-full"
          />
        </label>
        <span className="font-mono text-[11px] tracking-widest text-neon uppercase">
          Turn {moments.length ? index + 1 : 0}/{moments.length}
        </span>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {moments.map((moment, momentIndex) => {
          const open = unlocked.has(moment.id);
          const active = moment.id === selectedId;
          return (
            <motion.button
              key={moment.id}
              type="button"
              onClick={() => onPick(moment.id)}
              className={`rounded-2xl border px-4 py-3 text-left ${active ? "border-neon bg-neon/10" : "border-line"}`}
              whileHover={reduce ? undefined : { y: -2 }}
              transition={{ type: "spring", stiffness: 320, damping: 20 }}
              aria-pressed={active}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] tracking-widest text-gold uppercase">{moment.title}</span>
                <span className="font-mono text-[10px] text-faint">{open ? `0${momentIndex + 1}` : "LOCKED"}</span>
              </span>
              {open ? (
                <>
                  <span className="mt-1 block text-sm text-ink">{formatStamp(moment.time * 1000)}</span>
                  <span className="mt-1 block text-sm text-muted">{moment.detail}</span>
                </>
              ) : (
                <span className="mt-2 block text-sm text-muted">Reach this turn on the tape, or tap to open it.</span>
              )}
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
