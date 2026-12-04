"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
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
  const [hovered, setHovered] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const current = pages[page] ?? pages[0];
  const openCard = current?.cards.find((card) => card.id === openId) ?? pages.flatMap((entry) => entry.cards).find((card) => card.id === openId) ?? null;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!focusId || !focusToken) return;
    const index = pages.findIndex((entry) => entry.cards.some((card) => card.id === focusId));
    if (index >= 0) setPage(index);
    setOpenId(focusId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusToken]);

  useEffect(() => {
    if (!openId) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const root = dialogRef.current;
    const focusable = () =>
      [...(root?.querySelectorAll<HTMLElement>("button, a[href], input, textarea, select, [tabindex]:not([tabindex='-1'])") ?? [])].filter(
        (element) => !element.hasAttribute("disabled"),
      );
    focusable()[0]?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenId(null);
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-2">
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
          const lifted = hovered === card.id && !reduce;
          return (
            <motion.article
              key={card.id}
              id={card.id}
              className="soft-card min-h-52 overflow-hidden bg-paper p-4"
              style={{ zIndex: lifted ? 5 : 1, boxShadow: lifted ? "0 22px 50px color-mix(in srgb, var(--lavender) 35%, transparent)" : undefined }}
              onMouseEnter={() => setHovered(card.id)}
              onMouseLeave={() => setHovered((currentId) => (currentId === card.id ? null : currentId))}
              animate={{ scale: lifted ? 1.08 : 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
            >
              <button
                type="button"
                className="flex h-full w-full flex-col text-left"
                onClick={() => setOpenId(card.id)}
                onFocus={() => setHovered(card.id)}
                onBlur={() => setHovered((currentId) => (currentId === card.id ? null : currentId))}
              >
                <p className="font-serif text-xl">{card.title}</p>
                <div className="mt-2">{card.preview}</div>
                {lifted ? <p className="mt-auto pt-3 text-xs text-lavender">Click to open</p> : null}
              </button>
            </motion.article>
          );
        })}
      </div>
      {mounted && openCard
        ? createPortal(
            <div className="fixed inset-0 z-[80] flex items-center justify-center p-4 sm:p-8" role="presentation">
              <button type="button" className="absolute inset-0 bg-black/55 backdrop-blur-md" aria-label="Close card" onClick={() => setOpenId(null)} />
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label={openCard.title}
                className="relative z-10 max-h-[min(88vh,900px)] w-full max-w-4xl overflow-y-auto rounded-[2rem] border border-line bg-paper p-5 shadow-2xl sm:p-7"
              >
                <div className="mb-4 flex items-center justify-between gap-3">
                  <h2 className="font-serif text-2xl">{openCard.title}</h2>
                  <button type="button" className="btn" aria-label="Close" onClick={() => setOpenId(null)}>
                    X
                  </button>
                </div>
                {openCard.detail}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
