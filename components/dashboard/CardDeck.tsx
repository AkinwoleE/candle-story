"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";

export interface DeckCard {
  id: string;
  title: string;
  preview: ReactNode;
  detail: ReactNode;
}

export interface DeckPage {
  id: string;
  label: string;
  cards: DeckCard[];
}

export function CardDeck({
  pages,
  focusId,
  focusToken,
}: {
  pages: DeckPage[];
  focusId?: string | null;
  focusToken?: number;
}) {
  const reduce = useReducedMotion();
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const [fine, setFine] = useState(false);
  const current = pages[page] ?? pages[0];

  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine)");
    const apply = () => setFine(query.matches);
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!focusId || !focusToken) return;
    const index = pages.findIndex((entry) => entry.cards.some((card) => card.id === focusId));
    if (index >= 0) setPage(index);
    setOpenId(focusId);
    // Only when a new story is built. `pages` is a fresh array each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusToken]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openCard = current?.cards.find((card) => card.id === openId) ?? null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {pages.map((entry, index) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={index === page}
            className={`rounded-full px-4 py-2 font-serif text-sm ${index === page ? "bg-lavender text-white" : "border border-line text-muted"}`}
            onClick={() => {
              setPage(index);
              setOpenId(null);
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div className="relative grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-2 md:grid-rows-2">
        {current.cards.map((card) => {
          const open = openId === card.id;
          return (
            <motion.article
              key={card.id}
              id={card.id}
              className={`soft-card bg-paper p-4 ${open ? "fixed inset-3 z-40 overflow-y-auto md:inset-10" : "min-h-52 overflow-hidden"}`}
              onMouseEnter={() => {
                if (fine) setOpenId(card.id);
              }}
              onMouseLeave={() => {
                if (fine && openId === card.id) setOpenId(null);
              }}
              onFocus={() => setOpenId(card.id)}
              animate={reduce ? undefined : { scale: open ? 1 : 1 }}
              whileHover={reduce || open ? undefined : { scale: 1.03, zIndex: 5 }}
              transition={{ type: "spring", stiffness: 260, damping: 24 }}
            >
              {open ? (
                <div>
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h2 className="font-serif text-2xl">{card.title}</h2>
                    <button type="button" className="btn" aria-label="Close card" onClick={() => setOpenId(null)}>
                      X
                    </button>
                  </div>
                  {card.detail}
                </div>
              ) : (
                <button type="button" className="h-full w-full text-left" onClick={() => setOpenId(card.id)}>
                  <p className="font-serif text-xl">{card.title}</p>
                  <div className="mt-2">{card.preview}</div>
                </button>
              )}
            </motion.article>
          );
        })}
      </div>
      {openCard ? (
        <button type="button" className="fixed inset-0 z-30 bg-black/35" aria-label="Close card" onClick={() => setOpenId(null)} />
      ) : null}
    </div>
  );
}
