import { formatCompact, formatPct, formatPrice } from "@/lib/format";
import { buildMarkup } from "@/lib/markup";
import type { Candle, Story } from "@/lib/types";

export function FeaturedTape({ story }: { story: Story }) {
  const markup = buildMarkup(story.candles);
  const down = story.headline.changePct < 0;
  const clues = story.news.items.slice(0, 3);
  return (
    <div className="soft-card bg-paper p-4 sm:p-5" data-featured-token="BTC">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] tracking-[0.18em] text-lavender uppercase">Featured tape · 7 days</p>
          <h2 className="mt-1 font-serif text-3xl leading-none">
            Bitcoin <span className="text-muted">BTC</span>
          </h2>
        </div>
        <p className={`font-serif text-3xl leading-none ${down ? "text-down" : "text-up"}`}>{formatPct(story.headline.changePct)}</p>
      </div>
      <p className="mt-2 text-sm text-muted">
        {formatPrice(story.headline.priceStart)} → {formatPrice(story.headline.price)} · mcap {formatCompact(story.headline.marketCap)}
      </p>
      <TapeChart candles={story.candles} markup={markup} down={down} />
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted" data-featured-levels>
        {markup.blocks.slice(0, 2).map((block) => (
          <li key={`${block.side}-${block.time}`}>
            {block.side === "bull" ? "Bullish" : "Bearish"} order block {formatPrice((block.high + block.low) / 2)}
          </li>
        ))}
        {markup.resistance ? <li>Resistance {formatPrice(markup.resistance.price)}</li> : null}
        {markup.support ? <li>Support {formatPrice(markup.support.price)}</li> : null}
        {markup.liquidations.source === "estimated" ? (
          <li>
            Estimated liquidation levels
            {markup.liquidations.above ? ` · above ${formatPrice(markup.liquidations.above.price)}` : ""}
            {markup.liquidations.below ? ` · below ${formatPrice(markup.liquidations.below.price)}` : ""}
          </li>
        ) : (
          <li>Liquidation levels from the perp feed</li>
        )}
      </ul>
      <p className="mt-2 text-xs leading-relaxed text-muted">{markup.notes}</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <article className="rounded-2xl border border-line bg-paper-2 p-3">
          <h3 className="font-serif text-lg">What moved with BTC</h3>
          <ul className="mt-2 space-y-1 text-sm">
            <li className="flex justify-between gap-2">
              <span>BTC</span>
              <span className={down ? "text-down" : "text-up"}>{formatPct(story.headline.changePct)}</span>
            </li>
            <li className="flex justify-between gap-2">
              <span>{story.movedWith.benchmark.symbol}</span>
              <span>{formatPct(story.movedWith.benchmark.changePct)}</span>
            </li>
            {story.movedWith.categories.slice(0, 2).map((category) => (
              <li key={category.id} className="flex justify-between gap-2">
                <span className="text-muted">{category.name}</span>
                <span>{formatPct(category.changePct)}</span>
              </li>
            ))}
          </ul>
        </article>
        <article className="rounded-2xl border border-line bg-paper-2 p-3">
          <h3 className="font-serif text-lg">Bitcoin clues</h3>
          <ul className="mt-2 space-y-1 text-sm text-muted">
            {clues.map((item) => (
              <li key={item.title} className="line-clamp-2">
                {item.title}
              </li>
            ))}
            {!clues.length ? <li>{story.news.reason}</li> : null}
          </ul>
        </article>
        <article className="rounded-2xl border border-line bg-paper-2 p-3">
          <h3 className="font-serif text-lg">Sellers</h3>
          <p className="mt-2 text-sm text-muted" data-featured-sellers>
            {story.sellers.reason}
          </p>
        </article>
      </div>
      <p className="mt-3 font-mono text-[11px] tracking-widest text-faint uppercase">
        {story.source === "live" ? "Live Bitcoin · Data by CoinGecko" : "Sample Bitcoin · Data by CoinGecko"}
      </p>
    </div>
  );
}

function TapeChart({
  candles,
  markup,
  down,
}: {
  candles: Candle[];
  markup: ReturnType<typeof buildMarkup>;
  down: boolean;
}) {
  if (candles.length < 2) return null;
  const width = 640;
  const height = 220;
  const pad = 18;
  const low = Math.min(...candles.map((candle) => candle.low), markup.support?.price ?? Infinity, markup.liquidations.below?.price ?? Infinity);
  const high = Math.max(...candles.map((candle) => candle.high), markup.resistance?.price ?? 0, markup.liquidations.above?.price ?? 0);
  const span = high - low || 1;
  const xAt = (index: number) => pad + (index / (candles.length - 1)) * (width - pad * 2);
  const yAt = (price: number) => pad + ((high - price) / span) * (height - pad * 2);
  const indexAt = (time: number) => {
    let best = 0;
    let dist = Infinity;
    candles.forEach((candle, index) => {
      const next = Math.abs(candle.time - time);
      if (next < dist) {
        dist = next;
        best = index;
      }
    });
    return best;
  };
  const path = candles
    .map((candle, index) => `${index === 0 ? "M" : "L"}${xAt(index).toFixed(1)} ${yAt(candle.close).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="mt-3 h-48 w-full" role="img" aria-label="Bitcoin price for the last 7 days, with order blocks, support, resistance, and estimated liquidation levels">
      {markup.liquidations.bins.map((bin) => {
        const max = Math.max(...markup.liquidations.bins.map((item) => item.weight), 1);
        const y = yAt(bin.price);
        return <rect key={bin.price} x={pad} y={y - 3} width={width - pad * 2} height={6} fill={`rgba(228,177,90,${0.08 + 0.28 * (bin.weight / max)})`} />;
      })}
      {markup.blocks.map((block) => {
        const x = xAt(indexAt(block.time));
        const x2 = xAt(indexAt(block.endTime));
        const y = yAt(block.high);
        const y2 = yAt(block.low);
        return (
          <rect
            key={`${block.side}-${block.time}`}
            x={x}
            y={Math.min(y, y2)}
            width={Math.max(8, x2 - x)}
            height={Math.max(6, Math.abs(y2 - y))}
            fill={block.side === "bull" ? "rgba(31,191,143,0.28)" : "rgba(255,77,106,0.28)"}
            stroke={block.side === "bull" ? "#1fbf8f" : "#ff4d6a"}
          />
        );
      })}
      {markup.resistance ? <line x1={pad} x2={width - pad} y1={yAt(markup.resistance.price)} y2={yAt(markup.resistance.price)} stroke="#ff4d6a" strokeDasharray="5 4" /> : null}
      {markup.support ? <line x1={pad} x2={width - pad} y1={yAt(markup.support.price)} y2={yAt(markup.support.price)} stroke="#1fbf8f" strokeDasharray="5 4" /> : null}
      <path d={path} fill="none" stroke={down ? "var(--down)" : "var(--up)"} strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}
