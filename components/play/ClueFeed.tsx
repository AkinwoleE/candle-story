"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { formatStamp } from "@/lib/format";
import type { NewsItem } from "@/lib/types";

function placementLabel(placement: NewsItem["placement"]): string {
  if (placement === "inside") return "inside the window";
  if (placement === "wider") return "wider span, around the same time";
  if (placement === "sector") return "sector, around the same time";
  return "near the window";
}

export function ClueFeed({ items, playhead }: { items: NewsItem[]; playhead: number | null }) {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState<Set<number>>(() => new Set(items[0] ? [0] : []));

  useEffect(() => {
    setOpen(new Set(items[0] ? [0] : []));
  }, [items]);

  useEffect(() => {
    if (playhead == null) return;
    setOpen((current) => {
      const next = new Set(current);
      items.forEach((item, index) => {
        if (item.publishedAt <= playhead) next.add(index);
      });
      return next;
    });
  }, [playhead, items]);

  return (
    <ol className="mt-6 space-y-3">
      {items.map((item, index) => {
        const revealed = open.has(index);
        return (
          <motion.li
            key={`${item.publishedAt}-${item.title}`}
            className="play-card rounded-2xl border border-line px-4 py-3"
            initial={reduce ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: reduce ? 0 : index * 0.04 }}
          >
            <p className="font-mono text-[11px] tracking-widest text-neon uppercase">
              Clue {String(index + 1).padStart(2, "0")} · {placementLabel(item.placement)}
            </p>
            {revealed ? (
              <>
                <p className="mt-1 font-mono text-[11px] text-faint">
                  {formatStamp(item.publishedAt)} · {item.source}
                </p>
                {item.url ? (
                  <a href={item.url} target="_blank" rel="noreferrer" className="mt-1 block font-serif text-xl text-ink hover:text-gold">
                    {item.title}
                  </a>
                ) : (
                  <p className="mt-1 font-serif text-xl">{item.title}</p>
                )}
              </>
            ) : (
              <button type="button" className="mt-2 text-left" onClick={() => setOpen((current) => new Set(current).add(index))}>
                <span className="block font-serif text-xl text-muted">Sealed</span>
                <span className="mt-1 block text-sm text-gold">Open this clue</span>
              </button>
            )}
          </motion.li>
        );
      })}
    </ol>
  );
}
