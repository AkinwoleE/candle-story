"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";

export interface DeckCard {
  id: string;
  title: string;
  span?: "full";
  /** The chart card stays still. Other cards still scale on hover. */
  lift?: boolean;
  preview: ReactNode;
  detail: ReactNode;
}

export function CardDeck({
  cards,
  focusId,
  focusToken,
}: {
  cards: DeckCard[];
  focusId?: string | null;
  focusToken?: number;
}) {
  const reduce = useReducedMotion();
  const [openId, setOpenId] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const openCard = cards.find((card) => card.id === openId) ?? null;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!focusId || !focusToken) return;
    setOpenId(focusId);
  }, [focusId, focusToken]);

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
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const lifted = card.lift !== false && hovered === card.id && !reduce;
          return (
            <motion.article
              key={card.id}
              id={card.id}
              className={`soft-card bg-paper p-3 ${card.span === "full" ? "xl:col-span-4" : ""}`}
              style={{ zIndex: lifted ? 5 : 1, boxShadow: lifted ? "0 18px 40px color-mix(in srgb, var(--lavender) 32%, transparent)" : undefined }}
              onMouseEnter={() => setHovered(card.id)}
              onMouseLeave={() => setHovered((currentId) => (currentId === card.id ? null : currentId))}
              onClick={(event) => {
                const target = event.target as HTMLElement;
                if (target.closest("[data-keep], a, button")) return;
                setOpenId(card.id);
              }}
              animate={{ scale: lifted ? 1.06 : 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 22 }}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-serif text-lg leading-none">{card.title}</h2>
                <button type="button" className="btn px-2 py-1 text-xs" onClick={() => setOpenId(card.id)}>
                  Open
                </button>
              </div>
              <div className="text-[13px] leading-snug">{card.preview}</div>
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
                className="relative z-10 max-h-[min(88vh,900px)] w-full max-w-5xl overflow-y-auto rounded-[2rem] border border-line bg-paper p-5 shadow-2xl sm:p-7"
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
