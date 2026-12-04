"use client";

import { useEffect, useMemo, useState } from "react";
import JSZip from "jszip";
import { Actions } from "@/components/Actions";
import { OverlayChart } from "@/components/OverlayChart";
import { PriceChart } from "@/components/PriceChart";
import { downloadBlob, slugFile } from "@/lib/export/download";
import { renderCard, type CardKind } from "@/lib/export/cards";
import { recordStory, videoSize, type Aspect } from "@/lib/export/video";
import { formatCompact, formatMultiple, formatPct, formatPrice, formatStamp, shortWallet } from "@/lib/format";
import type { RangePreset, SearchHit, Story } from "@/lib/types";

const RANGES: RangePreset[] = ["24h", "7d", "30d", "custom"];
const CARD_KINDS: CardKind[] = ["headline", "chart", "sellers", "news", "moved", "post"];

export function StoryApp() {
  const [query, setQuery] = useState("BONK");
  const [pickedId, setPickedId] = useState<string | null>("bonk");
  const [range, setRange] = useState<RangePreset>("7d");
  const [from, setFrom] = useState("2024-12-03");
  const [to, setTo] = useState("2024-12-10");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [openHits, setOpenHits] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const [video, setVideo] = useState<{ aspect: Aspect; progress: number; error?: string } | null>(null);
  const [zipping, setZipping] = useState<string | null>(null);

  async function loadStory(next?: { q?: string; id?: string | null; range?: RangePreset }) {
    const q = (next?.q ?? query).trim();
    const id = next && "id" in next ? next.id : pickedId;
    const preset = next?.range ?? range;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ q, range: preset });
    if (id) params.set("id", id);
    if (preset === "custom") {
      if (from) params.set("from", `${from}T00:00:00.000Z`);
      if (to) params.set("to", `${to}T23:59:59.000Z`);
    }
    try {
      const response = await fetch(`/api/story?${params.toString()}`);
      const payload = (await response.json()) as Story | { error: string };
      if (!response.ok || !("headline" in payload)) {
        throw new Error("error" in payload ? payload.error : "The story failed.");
      }
      setStory(payload);
      setSelectedId(payload.moments[0]?.id ?? null);
      setQuery(payload.token.symbol);
      setPickedId(payload.token.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The story failed.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadStory({ q: "BONK", id: "bonk", range: "7d" });
    // The first tape is the sample BONK week. Later loads are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setHits([]);
      return;
    }
    const handle = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const payload = (await response.json()) as { hits?: SearchHit[] };
        setHits(payload.hits ?? []);
      } catch {
        setHits([]);
      }
    }, 220);
    return () => window.clearTimeout(handle);
  }, [query]);

  const selected = story?.moments.find((moment) => moment.id === selectedId) ?? null;
  const categories = useMemo(
    () => story?.movedWith.categories.map((category) => ({ id: category.id, name: category.name })) ?? [],
    [story],
  );

  async function saveVideo(aspect: Aspect) {
    if (!story) return;
    setVideo({ aspect, progress: 0 });
    await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve(null))));
    const canvas = document.getElementById("story-video-canvas") as HTMLCanvasElement | null;
    if (!canvas) {
      setVideo({ aspect, progress: 0, error: "The canvas didn't mount." });
      return;
    }
    const size = videoSize(aspect);
    canvas.width = size.w;
    canvas.height = size.h;
    try {
      const result = await recordStory(canvas, story, (progress) => setVideo({ aspect, progress }));
      downloadBlob(result.blob, `${slugFile(story.token.symbol, story.window.preset)}-${aspect === "16:9" ? "16x9" : "9x16"}.${result.ext}`);
      setVideo(null);
    } catch (err) {
      setVideo({ aspect, progress: 0, error: err instanceof Error ? err.message : "Recording failed." });
    }
  }

  async function exportAll() {
    if (!story) return;
    setZipping("Drawing cards…");
    try {
      const zip = new JSZip();
      const folder = zip.folder(slugFile(story.token.symbol, story.window.preset)) ?? zip;
      for (const kind of CARD_KINDS) {
        for (const size of ["square", "landscape"] as const) {
          const blob = await renderCard(story, kind, size);
          const suffix = size === "square" ? "1080" : "1200x675";
          folder.file(`${kind}-${suffix}.png`, blob);
        }
      }
      const videos: { name: string; blob: Blob }[] = [];
      for (const aspect of ["16:9", "9:16"] as const) {
        setZipping(aspect === "16:9" ? "Recording 16:9…" : "Recording 9:16…");
        setVideo({ aspect, progress: 0 });
        await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve(null))));
        const canvas = document.getElementById("story-video-canvas") as HTMLCanvasElement | null;
        if (!canvas) throw new Error("The canvas didn't mount.");
        const size = videoSize(aspect);
        canvas.width = size.w;
        canvas.height = size.h;
        const result = await recordStory(canvas, story, (progress) => setVideo({ aspect, progress }));
        videos.push({ name: `chart-${aspect === "16:9" ? "16x9" : "9x16"}.${result.ext}`, blob: result.blob });
      }
      for (const file of videos) folder.file(file.name, file.blob);
      const post = [`${story.post.caption}`, "", ...story.post.thread.map((line, index) => `${index + 1}. ${line}`), "", "Data by CoinGecko."].join("\n");
      folder.file("post.txt", post);
      setZipping("Packing zip…");
      const archive = await zip.generateAsync({ type: "blob" });
      downloadBlob(archive, `${slugFile(story.token.symbol, story.window.preset)}-candle-story.zip`);
      setVideo(null);
      setZipping(null);
    } catch (err) {
      setZipping(null);
      setVideo((current) =>
        current ? { ...current, error: err instanceof Error ? err.message : "Export failed." } : { aspect: "16:9", progress: 0, error: err instanceof Error ? err.message : "Export failed." },
      );
    }
  }

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-line pb-8">
        <div>
          <p className="font-mono text-[11px] tracking-[0.28em] text-gold uppercase">Analytics desk</p>
          <h1 className="mt-3 font-serif text-5xl leading-none text-ink sm:text-7xl">Candle Story</h1>
          <p className="mt-4 max-w-xl text-base text-muted sm:text-lg">
            Search a token and a window. Get the move on one page: price, the turns, who sold, what printed around the same time, and whether the basket moved too.
          </p>
        </div>
        <p className="font-mono text-xs tracking-[0.18em] text-faint uppercase">Data by CoinGecko</p>
      </header>

      <form
        className="z-20 -mx-4 mt-6 border-b border-line bg-bg/90 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-3xl sm:border sm:px-5 lg:static sticky top-0"
        onSubmit={(event) => {
          event.preventDefault();
          setOpenHits(false);
          void loadStory();
        }}
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <label className="font-mono text-[11px] tracking-widest text-faint uppercase" htmlFor="token">
              Token
            </label>
            <input
              id="token"
              value={query}
              autoComplete="off"
              placeholder="Name, symbol, or Solana mint"
              className="mt-1 w-full rounded-2xl border border-line bg-paper px-4 py-3 text-ink outline-none placeholder:text-faint focus:border-gold"
              onFocus={() => setOpenHits(true)}
              onChange={(event) => {
                setQuery(event.target.value);
                setPickedId(null);
                setOpenHits(true);
              }}
            />
            {openHits && hits.length > 0 ? (
              <ul className="absolute z-30 mt-2 max-h-72 w-full overflow-auto rounded-2xl border border-line bg-paper p-1 shadow-2xl">
                {hits.map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left hover:bg-paper-2"
                      onClick={() => {
                        setQuery(hit.symbol);
                        setPickedId(hit.id);
                        setOpenHits(false);
                        void loadStory({ q: hit.symbol, id: hit.id });
                      }}
                    >
                      <span>
                        <span className="font-mono text-sm text-ink">{hit.symbol}</span>
                        <span className="ml-2 text-sm text-muted">{hit.name}</span>
                      </span>
                      <span className="font-mono text-[11px] text-faint">{hit.marketCapRank ? `#${hit.marketCapRank}` : hit.mint ? "mint" : ""}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <fieldset className="flex flex-wrap gap-2">
            <legend className="sr-only">Time range</legend>
            {RANGES.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={range === item}
                className={`rounded-full px-3 py-2 font-mono text-xs tracking-wide uppercase ${range === item ? "bg-ink text-bg" : "border border-line text-muted"}`}
                onClick={() => setRange(item)}
              >
                {item}
              </button>
            ))}
          </fieldset>
          <button type="submit" className="rounded-full bg-gold px-5 py-3 text-sm font-medium text-bg">
            {loading ? "Setting type…" : "Build the story"}
          </button>
        </div>
        {range === "custom" ? (
          <div className="mt-3 flex flex-wrap gap-3">
            <label className="text-sm text-muted">
              From
              <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="ml-2 rounded-xl border border-line bg-paper px-3 py-2 text-ink" />
            </label>
            <label className="text-sm text-muted">
              To
              <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="ml-2 rounded-xl border border-line bg-paper px-3 py-2 text-ink" />
            </label>
          </div>
        ) : null}
      </form>

      {story?.notice ? (
        <p className="mt-4 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold">{story.notice}</p>
      ) : null}
      {error ? <p className="mt-4 rounded-2xl border border-down/40 bg-down/10 px-4 py-3 text-sm text-down">{error}</p> : null}

      {story ? <Desk story={story} selectedId={selectedId} selected={selected} focusNonce={focusNonce} categories={categories} onSelect={(id) => { setSelectedId(id); setFocusNonce((n) => n + 1); }} onVideo={saveVideo} onZip={exportAll} zipping={zipping} /> : null}

      {video ? (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label="Video export">
          <div className="w-full max-w-3xl rounded-3xl border border-line bg-bg p-4 sm:p-6">
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="font-mono text-xs tracking-widest text-gold uppercase">
                {video.aspect} · {Math.round(video.progress * 100)}%
              </p>
              <button type="button" className="btn" onClick={() => setVideo(null)}>
                Close
              </button>
            </div>
            <canvas
              id="story-video-canvas"
              className={video.aspect === "9:16" ? "mx-auto h-[68vh] w-auto max-w-full rounded-2xl bg-black" : "w-full rounded-2xl bg-black"}
            />
            {video.error ? <p className="mt-3 text-sm text-down">{video.error}</p> : <p className="mt-3 text-sm text-muted">The line draws across the window and holds on each marked turn. Data by CoinGecko stays on the frame.</p>}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Desk({
  story,
  selectedId,
  selected,
  focusNonce,
  categories,
  onSelect,
  onVideo,
  onZip,
  zipping,
}: {
  story: Story;
  selectedId: string | null;
  selected: Story["moments"][number] | null;
  focusNonce: number;
  categories: { id: string; name: string }[];
  onSelect: (id: string) => void;
  onVideo: (aspect: Aspect) => void;
  onZip: () => void;
  zipping: string | null;
}) {
  const down = story.headline.changePct < 0;
  return (
    <main className="mt-8 space-y-6">
      <section id="headline" className="desk-card p-6 sm:p-8">
        <p className="font-mono text-[11px] tracking-[0.22em] text-gold uppercase">{story.window.label}</p>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-5xl leading-none sm:text-6xl">
              {story.token.symbol}{" "}
              <span className={down ? "text-down" : "text-up"}>{formatPct(story.headline.changePct)}</span>
            </h2>
            <p className="mt-3 text-muted">
              {story.token.name}
              {story.token.mint ? <span className="ml-2 font-mono text-xs text-faint">{shortWallet(story.token.mint)}</span> : null}
            </p>
          </div>
          <p className="max-w-xl text-sm leading-relaxed text-muted sm:text-base">{story.blurbs.headline}</p>
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-5">
          <Stat label="Close" value={formatPrice(story.headline.price)} />
          <Stat label="Open of window" value={formatPrice(story.headline.priceStart)} />
          <Stat label="Vol vs prior" value={formatMultiple(story.headline.volumeRatio)} detail={formatCompact(story.headline.volume)} />
          <Stat label="Market cap" value={formatCompact(story.headline.marketCap)} />
          <Stat label="From ATH" value={formatPct(story.headline.athDistancePct)} detail={formatPrice(story.headline.ath)} />
        </dl>
        <Actions story={story} kind="headline" blurb={story.blurbs.headline} />
      </section>

      <section id="chart" className="desk-card p-4 sm:p-6">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3 px-2">
          <div>
            <h2 className="font-serif text-3xl">The path</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted">Scroll to zoom, drag to pan, and hover for the crosshair. Markers are the largest candles, the volume spike, and the start of the drawdown.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => onVideo("16:9")}>
              Save 16:9
            </button>
            <button type="button" className="btn" onClick={() => onVideo("9:16")}>
              Save 9:16
            </button>
          </div>
        </div>
        <PriceChart
          candles={story.candles}
          moments={story.moments}
          selectedId={selectedId}
          focusNonce={focusNonce}
          onSelect={onSelect}
        />
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {story.moments.map((moment) => (
            <button
              key={moment.id}
              type="button"
              onClick={() => onSelect(moment.id)}
              className={`rounded-2xl border px-4 py-3 text-left ${selectedId === moment.id ? "border-gold bg-gold/10" : "border-line hover:border-gold/50"}`}
            >
              <span className="font-mono text-[11px] tracking-widest text-gold uppercase">{moment.title}</span>
              <span className="mt-1 block text-sm text-ink">{formatStamp(moment.time * 1000)}</span>
              <span className="mt-1 block text-sm text-muted">{moment.detail}</span>
            </button>
          ))}
        </div>
        {selected ? <p className="mt-3 px-1 text-sm text-muted">Focused: {selected.title}. {selected.detail}</p> : null}
        <div className="px-2">
          <Actions story={story} kind="chart" blurb={story.blurbs.chart} />
        </div>
      </section>

      <section id="sellers" className="desk-card p-6 sm:p-8">
        <h2 className="font-serif text-3xl">Top sellers</h2>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          {story.sellers.reason} {story.token.chain === "solana" ? "Wallets link to Solscan." : ""} Shares are of the parsed sell flow, not a claim about the whole market.
        </p>
        {story.sellers.rows.length ? (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="font-mono text-[11px] tracking-widest text-faint uppercase">
                <tr>
                  <th className="py-2 pr-3 font-normal">Wallet</th>
                  <th className="py-2 pr-3 font-normal">Sold</th>
                  <th className="py-2 pr-3 font-normal">USD</th>
                  <th className="py-2 pr-3 font-normal">% of volume</th>
                  <th className="py-2 font-normal">Swaps</th>
                </tr>
              </thead>
              <tbody>
                {story.sellers.rows.map((row) => (
                  <tr key={row.wallet} className="border-t border-line">
                    <td className="py-3 pr-3">
                      <a className="font-mono text-gold underline-offset-4 hover:underline" href={`https://solscan.io/account/${row.wallet}`} target="_blank" rel="noreferrer">
                        {shortWallet(row.wallet)}
                      </a>
                    </td>
                    <td className="py-3 pr-3 font-mono">{formatCompact(row.sold).replace("$", "")}</td>
                    <td className="py-3 pr-3 font-mono text-down">{formatCompact(row.soldUsd)}</td>
                    <td className="py-3 pr-3 font-mono">{row.pctOfVolume.toFixed(1)}%</td>
                    <td className="py-3 font-mono">{row.txCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-5 text-ink">{story.sellers.reason}</p>
        )}
        <Actions story={story} kind="sellers" blurb={story.blurbs.sellers} />
      </section>

      <section id="news" className="desk-card p-6 sm:p-8">
        <h2 className="font-serif text-3xl">Around the same time</h2>
        <p className="mt-2 max-w-3xl text-sm text-muted">
          Headlines that published in or near this window. They sit beside the move. {story.news.sourceLabel ? `Source: ${story.news.sourceLabel}.` : ""} {story.news.reason}
        </p>
        <ol className="mt-6 space-y-4 border-l border-line pl-5">
          {story.news.items.map((item) => (
            <li key={`${item.publishedAt}-${item.title}`} className="relative">
              <span className="absolute top-1.5 -left-[23px] h-2.5 w-2.5 rounded-full bg-gold" />
              <p className="font-mono text-[11px] tracking-widest text-faint uppercase">
                {formatStamp(item.publishedAt)} · {item.placement === "inside" ? "inside the window" : "near the window"} · {item.source}
              </p>
              {item.url ? (
                <a href={item.url} target="_blank" rel="noreferrer" className="mt-1 block font-serif text-xl text-ink hover:text-gold">
                  {item.title}
                </a>
              ) : (
                <p className="mt-1 font-serif text-xl">{item.title}</p>
              )}
            </li>
          ))}
        </ol>
        {!story.news.items.length ? <p className="mt-4 text-ink">{story.news.reason}</p> : null}
        <Actions story={story} kind="news" blurb={story.blurbs.news} />
      </section>

      <section id="moved" className="desk-card p-6 sm:p-8">
        <h2 className="font-serif text-3xl">What moved with it</h2>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-muted sm:text-base">{story.movedWith.read}</p>
        <p className="mt-2 font-mono text-xs text-faint">
          Benchmark {story.movedWith.benchmark.symbol} {formatPct(story.movedWith.benchmark.changePct)} over the same window. Lines are normalised to the open.
        </p>
        <div className="mt-4">
          <OverlayChart points={story.movedWith.overlay} benchmark={story.movedWith.benchmark.symbol} categories={categories} />
        </div>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-2"><i className="inline-block h-2 w-4 bg-ink" /> Token</span>
          <span className="inline-flex items-center gap-2"><i className="inline-block h-2 w-4 bg-gold" /> {story.movedWith.benchmark.symbol}</span>
          {story.movedWith.categories.slice(0, 3).map((category, index) => (
            <span key={category.id} className="inline-flex items-center gap-2">
              <i className="inline-block h-2 w-4" style={{ background: ["#ffb088", "#7eb6ff", "#d2a4ff"][index] }} />
              {category.name}
            </span>
          ))}
        </div>
        <div className="mt-6 grid gap-4 lg:grid-cols-3">
          {story.movedWith.categories.map((category) => (
            <article key={category.id} className="rounded-2xl border border-line p-4">
              <h3 className="font-serif text-2xl">{category.name}</h3>
              <p className={`mt-1 font-mono text-2xl ${ (category.changePct ?? 0) < 0 ? "text-down" : "text-up"}`}>{formatPct(category.changePct)}</p>
              <p className="mt-1 text-xs text-faint">{category.method}{category.correlation != null ? ` · r ${category.correlation.toFixed(2)} with the token` : ""}</p>
              <ul className="mt-3 space-y-1 text-sm">
                {category.peers.map((peer) => (
                  <li key={peer.id} className="flex justify-between gap-3">
                    <span>{peer.symbol}</span>
                    <span className="font-mono text-muted">{formatPct(peer.changePct)}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
        <Actions story={story} kind="moved" blurb={story.blurbs.moved} />
      </section>

      <section id="post" className="desk-card p-6 sm:p-8">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 className="font-serif text-3xl">Auto post</h2>
          <p className="font-mono text-[11px] tracking-widest text-faint uppercase">{story.post.engine === "openai" ? "Model draft" : "Template draft"}</p>
        </div>
        <p className="mt-2 text-sm text-muted">A thread you can paste. Numbers come from the desk above. Data by CoinGecko.</p>
        <ol className="mt-5 space-y-3">
          {story.post.thread.map((line, index) => (
            <li key={index} className="rounded-2xl border border-line px-4 py-3">
              <span className="font-mono text-[11px] text-faint">{index + 1} / {line.length}</span>
              <p className="mt-1 text-sm leading-relaxed text-ink">{line}</p>
            </li>
          ))}
        </ol>
        <Actions story={story} kind="post" blurb={story.post.thread.join("\n\n")} />
      </section>

      <section id="export" className="desk-card p-6 sm:p-8">
        <h2 className="font-serif text-3xl">Export all</h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          One zip: every card in both sizes, the 16:9 and 9:16 videos, and the post as text. Recording runs in the browser and takes a few seconds. Data by CoinGecko is on every file.
        </p>
        <button type="button" onClick={onZip} className="mt-5 rounded-full bg-ink px-5 py-3 text-sm font-medium text-bg disabled:opacity-60" disabled={Boolean(zipping)}>
          {zipping ?? "Download the desk"}
        </button>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 pt-4 pb-10 text-xs text-faint">
        <p>Data by CoinGecko. Solana seller rows, when live, come from Helius. Headlines are context from around the same time.</p>
        <p>Candle Story · MIT</p>
      </footer>
    </main>
  );
}

function Stat({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <div>
      <dt className="font-mono text-[11px] tracking-widest text-faint uppercase">{label}</dt>
      <dd className="mt-1 font-serif text-2xl text-ink sm:text-3xl">{value}</dd>
      {detail ? <dd className="font-mono text-xs text-muted">{detail}</dd> : null}
    </div>
  );
}
