"use client";

import { useState } from "react";
import { downloadBlob, slugFile } from "@/lib/export/download";
import { renderCard, type CardKind, type CardSize } from "@/lib/export/cards";
import type { Story } from "@/lib/types";

export function Actions({ story, kind, blurb, onExported }: { story: Story; kind: CardKind; blurb: string; onExported?: () => void }) {
  const [note, setNote] = useState<string | null>(null);

  async function save(size: CardSize) {
    setNote("Drawing…");
    try {
      const blob = await renderCard(story, kind, size);
      const suffix = size === "square" ? "1080" : "1200x675";
      downloadBlob(blob, `${slugFile(story.token.symbol, story.window.preset)}-${kind}-${suffix}.png`);
      setNote("Saved");
      onExported?.();
    } catch (error) {
      setNote(error instanceof Error ? error.message : "Export failed");
    }
    window.setTimeout(() => setNote(null), 1600);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(blurb);
      setNote("Copied");
    } catch {
      setNote("Clipboard blocked");
    }
    window.setTimeout(() => setNote(null), 1600);
  }

  return (
    <div className="mt-5 flex flex-wrap items-center gap-2">
      <button type="button" onClick={copy} className="btn">
        Copy text
      </button>
      <button type="button" onClick={() => save("square")} className="btn">
        PNG 1080
      </button>
      <button type="button" onClick={() => save("landscape")} className="btn">
        PNG 1200×675
      </button>
      {note ? <span className="font-mono text-xs text-gold">{note}</span> : null}
    </div>
  );
}
