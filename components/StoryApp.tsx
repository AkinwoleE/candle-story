"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import JSZip from "jszip";
import { AccountBar } from "@/components/account/AccountBar";
import { AccountProvider } from "@/components/account/AccountProvider";
import { ProPanel } from "@/components/account/ProPanel";
import { MarketStrip } from "@/components/dashboard/MarketStrip";
import { SparkGuide } from "@/components/spark/SparkGuide";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ClueFeed } from "@/components/play/ClueFeed";
import { Confetti } from "@/components/play/Confetti";
import { CountUp } from "@/components/play/CountUp";
import { GuessTrigger } from "@/components/play/GuessTrigger";
import { HeatGrid } from "@/components/play/HeatGrid";
import { ScoreGauge } from "@/components/play/ScoreGauge";
import { DeskBoard } from "@/components/dashboard/DeskBoard";
import { StoryProgress } from "@/components/play/StoryProgress";
import { Timeline } from "@/components/play/Timeline";
import { WhaleBoard } from "@/components/play/WhaleBoard";
import { downloadBlob, slugFile } from "@/lib/export/download";
import { renderCard, type CardKind } from "@/lib/export/cards";
import { recordStory, videoSize, type Aspect, type FrameView } from "@/lib/export/video";
import { buildMarkup, PRO_VIEW, type ChartMarkup, type OverlayToggles } from "@/lib/analysis/markup";
import { formatCompact, formatMultiple, formatPct, formatPrice, shortWallet } from "@/lib/format";
import { scoreMove } from "@/lib/analysis/score";
import type { RangePreset, SearchHit, Story } from "@/lib/types";

const RANGES: RangePreset[] = ["24h", "7d", "30d", "custom"];
const CARD_KINDS: CardKind[] = ["headline", "chart", "sellers", "news", "moved", "post"];

export function StoryApp() {
  const [query, setQuery] = useState("BTC");
  const [pickedId, setPickedId] = useState<string | null>("bitcoin");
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
  const [burst, setBurst] = useState(0);
  const [previewKey, setPreviewKey] = useState(0);
  const [toggles, setToggles] = useState<OverlayToggles>(PRO_VIEW);
  const [markup, setMarkup] = useState<ChartMarkup | null>(null);
  const [togglesReady, setTogglesReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("candle-overlays");
      if (raw) setToggles({ ...PRO_VIEW, ...JSON.parse(raw) });
    } catch {
      /* keep the pro view */
    }
    setTogglesReady(true);
  }, []);

  useEffect(() => {
    if (togglesReady) localStorage.setItem("candle-overlays", JSON.stringify(toggles));
  }, [toggles, togglesReady]);

  function frameView(current: Story): FrameView {
    return { toggles, markup: markup ?? buildMarkup(current.candles) };
  }

  function celebrate() {
    setBurst((count) => count + 1);
  }

  async function loadStory(next?: { q?: string; id?: string | null; range?: RangePreset; from?: string; to?: string }) {
    const q = (next?.q ?? query).trim();
    const id = next && "id" in next ? next.id : pickedId;
    const preset = next?.range ?? range;
    const start = next?.from ?? from;
    const end = next?.to ?? to;
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ q, range: preset });
    if (id) params.set("id", id);
    if (preset === "custom") {
      if (start) params.set("from", `${start}T00:00:00.000Z`);
      if (end) params.set("to", `${end}T23:59:59.000Z`);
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
    if (localStorage.getItem("candle-spark-pro") === "1") return;
    if (localStorage.getItem("candle-spark-tour") !== "done" && localStorage.getItem("candle-spark-off") !== "1") return;
    const timer = window.setTimeout(() => {
      window.dispatchEvent(new Event("spark-pro"));
      localStorage.setItem("candle-spark-pro", "1");
    }, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    void loadStory({ q: "BTC", id: "bitcoin", range: "7d" });
    // The first tape is the sample Bitcoin week. Later loads are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const handle = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: controller.signal });
        const payload = (await response.json()) as { hits?: SearchHit[] };
        if (!controller.signal.aborted) setHits(payload.hits ?? []);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        if (!controller.signal.aborted) setHits([]);
      }
    }, 300);
    return () => {
      window.clearTimeout(handle);
      controller.abort();
    };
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
      const result = await recordStory(canvas, story, (progress) => setVideo({ aspect, progress }), frameView(story));
      downloadBlob(result.blob, `${slugFile(story.token.symbol, story.window.preset)}-${aspect === "16:9" ? "16x9" : "9x16"}.${result.ext}`);
      celebrate();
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
          const blob = await renderCard(story, kind, size, frameView(story));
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
        const result = await recordStory(canvas, story, (progress) => setVideo({ aspect, progress }), frameView(story));
        videos.push({ name: `chart-${aspect === "16:9" ? "16x9" : "9x16"}.${result.ext}`, blob: result.blob });
      }
      for (const file of videos) folder.file(file.name, file.blob);
      const post = [`${story.post.caption}`, "", ...story.post.thread.map((line, index) => `${index + 1}. ${line}`), "", "Data by CoinGecko."].join("\n");
      folder.file("post.txt", post);
      setZipping("Packing zip…");
      const archive = await zip.generateAsync({ type: "blob" });
      downloadBlob(archive, `${slugFile(story.token.symbol, story.window.preset)}-candle-story.zip`);
      celebrate();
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
    <MotionConfig reducedMotion="user">
    <AccountProvider>
    <div className="mx-auto min-h-screen max-w-[1500px] px-3 py-3 sm:px-6">
      <Confetti burst={burst} />
      <header className="pill-nav flex shrink-0 items-center justify-between gap-1.5 px-2 py-1.5 sm:gap-3 sm:px-3 sm:py-2">
        <Link href="/" className="flex shrink-0 items-center gap-1.5 font-serif text-base whitespace-nowrap sm:gap-2 sm:text-lg">
          <img src="/logo/logo-icon.svg" alt="" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" />
          Candle Story
        </Link>
        <p className="hidden font-mono text-[11px] tracking-[0.18em] text-faint uppercase sm:block">Data by CoinGecko</p>
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <AccountBar
            token={story ? { id: story.token.id, symbol: story.token.symbol, name: story.token.name } : null}
            range={range}
            from={from}
            to={to}
            onOpen={(item) => {
              setQuery(item.symbol);
              setPickedId(item.id);
              setRange(item.range);
              if (item.from) setFrom(item.from);
              if (item.to) setTo(item.to);
              setOpenHits(false);
              setPreviewKey((value) => value + 1);
              void loadStory({ q: item.symbol, id: item.id, range: item.range, from: item.from, to: item.to });
            }}
          />
          <button type="button" className="btn h-9 w-9 shrink-0 px-0! sm:h-auto sm:w-auto sm:px-[0.85rem]!" aria-label="Ask Spark for help" onClick={() => window.dispatchEvent(new Event("spark-help"))}>
            ?
          </button>
          <ThemeToggle />
        </div>
      </header>

      <MarketStrip
        onOpen={(coin) => {
          setQuery(coin.symbol);
          setPickedId(coin.id);
          setOpenHits(false);
          setPreviewKey((value) => value + 1);
          void loadStory({ q: coin.symbol, id: coin.id });
        }}
      />

      <form
        className="z-20 mt-3 shrink-0 rounded-3xl border border-line bg-bg/90 px-4 py-3 backdrop-blur"
        onSubmit={(event) => {
          event.preventDefault();
          setOpenHits(false);
          setPreviewKey((value) => value + 1);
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
              placeholder="Bitcoin, ETH, or a mint address"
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

      <ProPanel />

      {story?.notice ? (
        <p className="mt-4 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-sm text-gold">{story.notice}</p>
      ) : null}
      {error ? <p className="mt-4 rounded-2xl border border-down/40 bg-down/10 px-4 py-3 text-sm text-down">{error}</p> : null}

      {story ? <Desk story={story} selectedId={selectedId} selected={selected} focusNonce={focusNonce} categories={categories} burst={burst} previewKey={previewKey} onSelect={(id) => { setSelectedId(id); setFocusNonce((n) => n + 1); }} onVideo={saveVideo} onZip={exportAll} onExported={celebrate} zipping={zipping} toggles={toggles} onToggles={setToggles} markup={markup} onMarkup={setMarkup} /> : null}
      <SparkGuide
        loading={loading}
        severity={story ? scoreMove({ changePct: story.headline.changePct, volumeRatio: story.headline.volumeRatio, highToEndPct: story.headline.highToEndPct, athDistancePct: story.headline.athDistancePct }).value : 0}
        dump={Boolean(story && story.headline.changePct < 0)}
        burst={burst}
      />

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
    </AccountProvider>
    </MotionConfig>
  );
}

function Desk({
  story,
  selectedId,
  selected,
  focusNonce,
  categories,
  burst,
  previewKey,
  onSelect,
  onVideo,
  onZip,
  onExported,
  zipping,
  toggles,
  onToggles,
  markup,
  onMarkup,
}: {
  story: Story;
  selectedId: string | null;
  selected: Story["moments"][number] | null;
  focusNonce: number;
  categories: { id: string; name: string }[];
  burst: number;
  previewKey: number;
  onSelect: (id: string) => void;
  onVideo: (aspect: Aspect) => void;
  onZip: () => void;
  onExported: () => void;
  zipping: string | null;
  toggles: OverlayToggles;
  onToggles: (next: OverlayToggles) => void;
  markup: ChartMarkup | null;
  onMarkup: (markup: ChartMarkup) => void;
}) {
  const down = story.headline.changePct < 0;
  const score = useMemo(
    () =>
      scoreMove({
        changePct: story.headline.changePct,
        volumeRatio: story.headline.volumeRatio,
        highToEndPct: story.headline.highToEndPct,
        athDistancePct: story.headline.athDistancePct,
      }),
    [story],
  );
  const [unlocked, setUnlocked] = useState<Set<string>>(() => new Set(story.moments[0] ? [story.moments[0].id] : []));
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState<Set<string>>(() => new Set(["headline"]));
  const [badges, setBadges] = useState<string[]>([]);

  function addBadge(label: string) {
    setBadges((current) => (current.includes(label) ? current : [...current, label]));
  }

  function openTurn(id: string) {
    setUnlocked((current) => {
      const next = new Set(current);
      next.add(id);
      return next;
    });
    onSelect(id);
  }

  useEffect(() => {
    setUnlocked(new Set(story.moments[0] ? [story.moments[0].id] : []));
    setPlaying(false);
    setSeen(new Set(["headline"]));
    setBadges([]);
  }, [story.token.id, story.window.from, story.window.to]);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      const moments = story.moments;
      if (!moments.length) {
        setPlaying(false);
        return;
      }
      const index = Math.max(0, moments.findIndex((moment) => moment.id === selectedId));
      if (index >= moments.length - 1) {
        setPlaying(false);
        addBadge("Tape played");
        return;
      }
      const next = moments[index + 1];
      setUnlocked((current) => new Set(current).add(next.id));
      onSelect(next.id);
    }, 1600);
    return () => window.clearInterval(timer);
  }, [playing, selectedId, story.moments, onSelect]);

  useEffect(() => {
    if (story.moments.length > 0 && unlocked.size >= story.moments.length) addBadge("All turns open");
  }, [unlocked, story.moments.length]);

  useEffect(() => {
    if (burst) addBadge("Export landed");
  }, [burst]);

  useEffect(() => {
    const ids = ["headline", "chart", "sellers", "news", "moved", "post", "export"];
    const observer = new IntersectionObserver(
      (entries) => {
        setSeen((current) => {
          const next = new Set(current);
          for (const entry of entries) {
            if (entry.isIntersecting && entry.target.id) next.add(entry.target.id);
          }
          return next.size === current.size ? current : next;
        });
      },
      { threshold: 0.35 },
    );
    for (const id of ids) {
      const node = document.getElementById(id);
      if (node) observer.observe(node);
    }
    return () => observer.disconnect();
  }, [story.token.id, story.window.from]);

  const heatCells = [
    {
      id: story.movedWith.benchmark.id,
      label: story.movedWith.benchmark.symbol,
      changePct: story.movedWith.benchmark.changePct,
      hint: "benchmark",
    },
    ...story.movedWith.categories.map((category) => ({
      id: category.id,
      label: category.name,
      changePct: category.changePct,
      hint: category.correlation != null ? `r ${category.correlation.toFixed(2)}` : undefined,
    })),
    ...story.movedWith.categories.flatMap((category) =>
      category.peers.slice(0, 2).map((peer) => ({
        id: `${category.id}-${peer.id}`,
        label: peer.symbol,
        changePct: peer.changePct,
        hint: category.name,
      })),
    ),
  ];

  return (
    <DeskBoard
      story={story}
      score={score}
      down={down}
      selectedId={selectedId}
      selected={selected}
      focusNonce={focusNonce}
      categories={categories}
      heatCells={heatCells}
      unlocked={unlocked}
      playing={playing}
      seen={seen}
      badges={badges}
      previewKey={previewKey}
      zipping={zipping}
      openTurn={openTurn}
      setPlaying={setPlaying}
      onVideo={onVideo}
      onZip={onZip}
      onExported={onExported}
      toggles={toggles}
      onToggles={onToggles}
      markup={markup}
      onMarkup={onMarkup}
    />
  );
}
