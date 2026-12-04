"use client";

const SECTIONS = [
  ["headline", "Tape"],
  ["chart", "Path"],
  ["sellers", "Whales"],
  ["news", "Clues"],
  ["moved", "Versus"],
  ["post", "Post"],
  ["export", "Export"],
] as const;

export function StoryProgress({ seen, badges }: { seen: Set<string>; badges: string[] }) {
  const uncovered = SECTIONS.filter(([id]) => seen.has(id)).length;
  return (
    <div className="mt-4 rounded-2xl border border-neon/30 bg-neon/5 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[11px] tracking-[0.22em] text-neon uppercase">Story {uncovered}/7 uncovered</p>
        <p className="font-mono text-[11px] tracking-widest text-faint uppercase">Data by CoinGecko</p>
      </div>
      <div className="mt-2 flex gap-1.5" aria-hidden>
        {SECTIONS.map(([id]) => (
          <span key={id} className={`h-1.5 flex-1 rounded-full ${seen.has(id) ? "bg-neon" : "bg-line"}`} />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} className={`rounded-full px-2 py-1 font-mono text-[10px] tracking-wide uppercase ${seen.has(id) ? "bg-neon/15 text-neon" : "text-faint"}`}>
            {label}
          </a>
        ))}
      </div>
      {badges.length ? (
        <p className="mt-2 font-mono text-[11px] text-gold">{badges.join("  ·  ")}</p>
      ) : null}
    </div>
  );
}
