"use client";

import type { ReactNode } from "react";
import { Actions } from "@/components/Actions";
import { OverlayChart } from "@/components/chart/OverlayChart";
import { ProChart } from "@/components/chart/ProChart";
import type { ChartMarkup, OverlayToggles } from "@/lib/analysis/markup";
import { ClueFeed } from "@/components/play/ClueFeed";
import { CountUp } from "@/components/play/CountUp";
import { HeatGrid } from "@/components/play/HeatGrid";
import { ScoreGauge } from "@/components/play/ScoreGauge";
import { StoryProgress } from "@/components/play/StoryProgress";
import { Timeline } from "@/components/play/Timeline";
import { WhaleBoard } from "@/components/play/WhaleBoard";
import { StoryPreview, usePreviewAspect } from "@/components/StoryPreview";
import { CardDeck } from "@/components/dashboard/CardDeck";
import { formatCompact, formatMultiple, formatPct, formatPrice } from "@/lib/format";
import type { MoveScore } from "@/lib/analysis/score";
import type { Aspect } from "@/lib/export/video";
import type { Story } from "@/lib/types";

export function DeskBoard(props: {
  story: Story;
  score: MoveScore;
  down: boolean;
  selectedId: string | null;
  selected: Story["moments"][number] | null;
  focusNonce: number;
  categories: { id: string; name: string }[];
  heatCells: { id: string; label: string; changePct: number | null; hint?: string }[];
  unlocked: Set<string>;
  playing: boolean;
  seen: Set<string>;
  badges: string[];
  previewKey: number;
  zipping: string | null;
  openTurn: (id: string) => void;
  setPlaying: (value: boolean | ((current: boolean) => boolean)) => void;
  onVideo: (aspect: Aspect) => void;
  onZip: () => void;
  onExported: () => void;
  toggles: OverlayToggles;
  onToggles: (next: OverlayToggles) => void;
  onMarkup: (markup: ChartMarkup) => void;
  markup: ChartMarkup | null;
}) {
  const {
    story, score, down, selectedId, selected, focusNonce, categories, heatCells,
    unlocked, playing, seen, badges, previewKey, zipping, openTurn, setPlaying, onVideo, onZip, onExported,
    toggles, onToggles, onMarkup, markup,
  } = props;
  const aspect = usePreviewAspect();
  const other = aspect === "16:9" ? "9:16" : "16:9";

  const categoriesLine = story.movedWith.categories.slice(0, 3);

  return (
    <main className="mt-3 pb-28">
      <div>
        <CardDeck
          focusId="export"
          focusToken={previewKey}
          cards={[
            {
              id: "chart",
              title: "The path",
              span: "full",
              lift: false,
              preview: (
                <ProChart
                  candles={story.candles}
                  moments={story.moments}
                  symbol={story.token.symbol}
                  selectedId={selectedId}
                  focusNonce={focusNonce}
                  onSelect={openTurn}
                  toggles={toggles}
                  onToggles={onToggles}
                  onMarkup={onMarkup}
                  news={newsContext(story)}
                  heightClass="h-[min(58vh,620px)] min-h-[380px] w-full"
                />
              ),
              detail: (
                <ChartDetail
                  story={story}
                  selectedId={selectedId}
                  selected={selected}
                  focusNonce={focusNonce}
                  unlocked={unlocked}
                  playing={playing}
                  openTurn={openTurn}
                  setPlaying={setPlaying}
                  onVideo={onVideo}
                  onExported={onExported}
                  aspect={aspect}
                  other={other}
                  toggles={toggles}
                  onToggles={onToggles}
                  onMarkup={onMarkup}
                />
              ),
            },
            {
              id: "headline",
              title: "The score",
              preview: (
                <div>
                  <p className={`font-serif text-3xl leading-none ${down ? "text-down" : "text-up"}`}>{formatPct(story.headline.changePct)}</p>
                  <p className="mt-1 text-muted">{story.token.symbol} · {score.tier} · rank {score.rank}</p>
                  <Sparkline candles={story.candles} down={down} />
                  <dl className="mt-1 grid grid-cols-2 gap-x-3 gap-y-1">
                    <Mini label="Close" value={formatPrice(story.headline.price)} />
                    <Mini label="Vol vs prior" value={formatMultiple(story.headline.volumeRatio)} />
                    <Mini label="Mcap" value={formatCompact(story.headline.marketCap)} />
                    <Mini label="From ATH" value={formatPct(story.headline.athDistancePct)} />
                  </dl>
                </div>
              ),
              detail: <Headline story={story} score={score} down={down} onExported={onExported} />,
            },
            {
              id: "sellers",
              title: "Whale board",
              preview: (
                <ul className="space-y-1">
                  {story.sellers.rows.slice(0, 3).map((row, index) => (
                    <li key={row.wallet} className="flex items-baseline justify-between gap-2">
                      <span className="text-muted">#{index + 1}</span>
                      <span className="text-down">{formatCompact(row.soldUsd)} · {row.pctOfVolume.toFixed(0)}%</span>
                    </li>
                  ))}
                  {!story.sellers.rows.length ? <li className="text-muted">{story.sellers.reason}</li> : null}
                </ul>
              ),
              detail: <Sellers story={story} onExported={onExported} />,
            },
            {
              id: "news",
              title: "Clues",
              preview: (
                <ul className="space-y-1 text-muted">
                  {story.news.items.slice(0, 3).map((item) => <li key={item.title} className="line-clamp-2">{item.title}</li>)}
                  {!story.news.items.length ? <li>{story.news.reason}</li> : null}
                </ul>
              ),
              detail: <Clues story={story} selected={selected} onExported={onExported} />,
            },
            {
              id: "moved",
              title: "What moved with it",
              preview: (
                <ul className="space-y-1">
                  <li className="flex justify-between gap-2"><span>{story.token.symbol}</span><span className={down ? "text-down" : "text-up"}>{formatPct(story.headline.changePct)}</span></li>
                  <li className="flex justify-between gap-2"><span>{story.movedWith.benchmark.symbol}</span><span>{formatPct(story.movedWith.benchmark.changePct)}</span></li>
                  {categoriesLine.map((category) => (
                    <li key={category.id} className="flex justify-between gap-2">
                      <span className="truncate text-muted">{category.name}</span>
                      <span>{formatPct(category.changePct)}</span>
                    </li>
                  ))}
                </ul>
              ),
              detail: <Moved story={story} categories={categories} heatCells={heatCells} onExported={onExported} />,
            },
            {
              id: "post",
              title: "Auto post",
              preview: (
                <ol className="space-y-1 text-muted">
                  {story.post.thread.slice(0, 2).map((line, index) => <li key={index} className="line-clamp-3">{index + 1}. {line}</li>)}
                </ol>
              ),
              detail: <Post story={story} onExported={onExported} />,
            },
            {
              id: "export",
              title: "Export all",
              preview: <p className="text-muted">Preview plays in {aspect}. Downloads keep the overlays that are switched on. Data by CoinGecko.</p>,
              detail: (
                <div>
                  <StoryPreview story={story} playToken={previewKey} toggles={toggles} markup={markup} />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" className="cta" onClick={() => onVideo(aspect)}>Save {aspect}</button>
                    <button type="button" className="btn" onClick={() => onVideo(other)}>Save {other}</button>
                  </div>
                  <p className="mt-3 text-sm text-muted">One zip of every card, both videos, and the post. Data by CoinGecko is on every file.</p>
                  <button type="button" onClick={onZip} className="cta mt-3" disabled={Boolean(zipping)}>
                    {zipping ?? "Download the desk"}
                  </button>
                </div>
              ),
            },
            {
              id: "credit",
              title: "Data by CoinGecko",
              preview: <p className="text-muted">Prices, categories, and the CoinGecko credit stay on the page and on every export.</p>,
              detail: <p className="text-muted">Data by CoinGecko. Seller rows appear when an on-chain mint is available. Headlines are context from around the same time. Liquidation marks are estimated unless an exchange print lands on this window.</p>,
            },
          ]}
        />
      </div>
      <div className="mt-3">
        <StoryProgress seen={seen} badges={badges} />
      </div>
    </main>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="font-mono text-[10px] tracking-widest text-faint uppercase">{label}</dt>
      <dd className="font-serif text-base leading-tight">{value}</dd>
    </div>
  );
}

function newsContext(story: Story) {
  return {
    items: story.news.items,
    name: story.token.name,
    categories: story.movedWith.categories.map((category) => category.name),
    windowMs: story.window.to - story.window.from,
  };
}

function Sparkline({ candles, down }: { candles: Story["candles"]; down: boolean }) {
  if (candles.length < 2) return null;
  const closes = candles.map((candle) => candle.close);
  const min = Math.min(...closes);
  const max = Math.max(...closes);
  const d = closes
    .map((value, index) => {
      const x = (index / (closes.length - 1)) * 160;
      const y = 42 - ((value - min) / (max - min || 1)) * 36;
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox="0 0 160 48" className={`mt-2 h-14 w-full ${down ? "text-down" : "text-up"}`} aria-hidden>
      <path d={d} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
    </svg>
  );
}

function Headline({ story, score, down, onExported }: { story: Story; score: MoveScore; down: boolean; onExported: () => void }) {
  return (
    <div>
      <p className="font-mono text-[11px] tracking-[0.22em] text-gold uppercase">{story.window.label}</p>
      <h2 className="mt-2 font-serif text-4xl">
        {story.token.symbol} <span className={down ? "text-down" : "text-up"}><CountUp value={story.headline.changePct} format={formatPct} /></span>
      </h2>
      <div className="mt-4 max-w-sm"><ScoreGauge score={score} /></div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        <Stat label="Close" value={<CountUp value={story.headline.price} format={formatPrice} />} />
        <Stat label="Vol vs prior" value={<CountUp value={story.headline.volumeRatio ?? 0} format={(value) => formatMultiple(story.headline.volumeRatio == null ? null : value)} />} />
        <Stat label="Market cap" value={<CountUp value={story.headline.marketCap} format={formatCompact} />} />
        <Stat label="From ATH" value={<CountUp value={story.headline.athDistancePct} format={formatPct} />} />
      </dl>
      <p className="mt-3 text-sm text-muted">{story.blurbs.headline}</p>
      <Actions story={story} kind="headline" blurb={story.blurbs.headline} onExported={onExported} />
    </div>
  );
}

function ChartDetail(props: {
  story: Story;
  selectedId: string | null;
  selected: Story["moments"][number] | null;
  focusNonce: number;
  unlocked: Set<string>;
  playing: boolean;
  openTurn: (id: string) => void;
  setPlaying: (value: boolean | ((current: boolean) => boolean)) => void;
  onVideo: (aspect: Aspect) => void;
  onExported: () => void;
  aspect: Aspect;
  other: Aspect;
  toggles: OverlayToggles;
  onToggles: (next: OverlayToggles) => void;
  onMarkup: (markup: ChartMarkup) => void;
}) {
  const { story, selectedId, selected, focusNonce, unlocked, playing, openTurn, setPlaying, onVideo, onExported, aspect, other, toggles, onToggles, onMarkup } = props;
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-2">
        <button type="button" className="cta" onClick={() => onVideo(aspect)}>Save {aspect}</button>
        <button type="button" className="btn" onClick={() => onVideo(other)}>Save {other}</button>
      </div>
      <ProChart
        candles={story.candles}
        moments={story.moments}
        symbol={story.token.symbol}
        selectedId={selectedId}
        focusNonce={focusNonce}
        onSelect={openTurn}
        toggles={toggles}
        onToggles={onToggles}
        onMarkup={onMarkup}
        news={newsContext(story)}
        heightClass="h-[min(70vh,760px)] min-h-[420px] w-full"
      />
      <Timeline
        moments={story.moments}
        selectedId={selectedId}
        unlocked={unlocked}
        playing={playing}
        onToggle={() => {
          if (!playing && story.moments[0] && !selectedId) openTurn(story.moments[0].id);
          setPlaying((current) => !current);
        }}
        onPick={openTurn}
      />
      <details className="mt-3">
        <summary className="cursor-pointer font-mono text-[11px] tracking-widest text-muted uppercase">Read the story</summary>
        {selected && unlocked.has(selected.id) ? <p className="mt-2 text-sm text-muted">{selected.title}. {selected.detail}</p> : <p className="mt-2 text-sm text-muted">Open a turn on the tape to read that moment.</p>}
        <p className="mt-2 text-sm text-muted">{story.blurbs.chart}</p>
      </details>
      <Actions story={story} kind="chart" blurb={story.blurbs.chart} onExported={onExported} />
    </div>
  );
}

function Sellers({ story, onExported }: { story: Story; onExported: () => void }) {
  return (
    <div>
      <p className="text-sm text-muted">
        {story.sellers.rows.length
          ? `${story.sellers.reason ?? ""} The arrow is the gap to the leader.`
          : story.sellers.reason}
      </p>
      {story.sellers.rows.length ? <WhaleBoard rows={story.sellers.rows} /> : null}
      <Actions story={story} kind="sellers" blurb={story.blurbs.sellers} onExported={onExported} />
    </div>
  );
}

function Clues({ story, selected, onExported }: { story: Story; selected: Story["moments"][number] | null; onExported: () => void }) {
  return (
    <div>
      <p className="text-sm text-muted">
        Headlines from around the same time. They are not a cause. {story.news.sourceLabel ? `Source: ${story.news.sourceLabel}.` : ""}
      </p>
      {story.news.reason ? <p className="mt-2 text-sm text-muted">{story.news.reason}</p> : null}
      {story.news.items.length ? <ClueFeed items={story.news.items} playhead={selected ? selected.time * 1000 : null} /> : null}
      <Actions story={story} kind="news" blurb={story.blurbs.news} onExported={onExported} />
    </div>
  );
}

function Moved({
  story,
  categories,
  heatCells,
  onExported,
}: {
  story: Story;
  categories: { id: string; name: string }[];
  heatCells: { id: string; label: string; changePct: number | null; hint?: string }[];
  onExported: () => void;
}) {
  return (
    <div>
      <p className="text-sm text-muted">{story.movedWith.read}</p>
      <HeatGrid token={{ id: story.token.id, label: story.token.symbol, changePct: story.headline.changePct, hint: "this tape" }} cells={heatCells} />
      <div className="mt-3">
        <OverlayChart points={story.movedWith.overlay} benchmark={story.movedWith.benchmark.symbol} categories={categories} />
      </div>
      <Actions story={story} kind="moved" blurb={story.blurbs.moved} onExported={onExported} />
    </div>
  );
}

function Post({ story, onExported }: { story: Story; onExported: () => void }) {
  return (
    <div>
      <p className="text-sm text-muted">A thread you can paste. Data by CoinGecko.</p>
      <ol className="mt-3 space-y-2">
        {story.post.thread.map((line, index) => (
          <li key={index} className="rounded-2xl border border-line px-3 py-2 text-sm">{line}</li>
        ))}
      </ol>
      <Actions story={story} kind="post" blurb={story.post.thread.join("\n\n")} onExported={onExported} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="font-mono text-[11px] tracking-widest text-faint uppercase">{label}</dt>
      <dd className="font-serif text-2xl">{value}</dd>
    </div>
  );
}
