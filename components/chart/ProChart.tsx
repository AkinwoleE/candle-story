"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { candlePriceFormat, formatCompact, formatPrice, formatStamp } from "@/lib/format";
import {
  buildMarkup,
  CLEAN_VIEW,
  liquidationLabel,
  pickLiquidationMarks,
  PRO_VIEW,
  type ChartMarkup,
  type LiquidationMap,
  type OverlayToggles,
} from "@/lib/analysis/markup";
import { matchNewsToDumps } from "@/lib/analysis/newsPins";
import type { Candle, Moment, NewsItem } from "@/lib/types";

const TOGGLES: { key: keyof OverlayToggles; label: string }[] = [
  { key: "blocks", label: "Price boxes" },
  { key: "resistance", label: "Ceiling" },
  { key: "support", label: "Floor" },
  { key: "liquidations", label: "Forced exits" },
  { key: "news", label: "Headlines" },
  { key: "moves", label: "Turns" },
  { key: "volume", label: "Volume" },
];

export function ProChart({
  candles,
  moments,
  symbol,
  selectedId,
  focusNonce,
  onSelect,
  toggles,
  onToggles,
  onMarkup,
  news,
  heightClass = "h-[340px] w-full",
}: {
  candles: Candle[];
  moments: Moment[];
  symbol: string;
  selectedId: string | null;
  focusNonce: number;
  onSelect: (id: string) => void;
  toggles: OverlayToggles;
  onToggles: (next: OverlayToggles) => void;
  onMarkup?: (markup: ChartMarkup) => void;
  news?: { items: NewsItem[]; name: string; categories: string[]; windowMs: number };
  heightClass?: string;
}) {
  const frameRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const [full, setFull] = useState(false);
  const [bar, setBar] = useState<{ open: number; high: number; low: number; close: number; volume: number } | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [feed, setFeed] = useState<LiquidationMap | null>(null);
  const [openPin, setOpenPin] = useState<number | null>(null);
  const [spots, setSpots] = useState<{ time: number; x: number; y: number }[]>([]);
  const [stage, setStage] = useState({ w: 0, h: 0 });
  const pins = useMemo(
    () =>
      news
        ? matchNewsToDumps({
            candles,
            moments,
            news: news.items,
            symbol,
            name: news.name,
            categories: news.categories,
            windowMs: news.windowMs,
          })
        : [],
    [candles, moments, news, symbol],
  );
  const markup = useMemo(() => buildMarkup(candles, feed ?? undefined), [candles, feed]);

  useEffect(() => {
    onMarkup?.(markup);
  }, [markup, onMarkup]);

  useEffect(() => {
    const controller = new AbortController();
    setFeed(null);
    void fetch("/api/liquidations", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ symbol, candles }),
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then((payload: LiquidationMap & { reason?: string }) => {
        if (payload?.source === "okx" && payload.bins) setFeed(payload);
        else if (payload?.reason) {
          setFeed({
            ...buildMarkup(candles).liquidations,
            note: `${buildMarkup(candles).liquidations.note} ${payload.reason}`,
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [symbol, candles]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || candles.length < 2) return;
    let disposed = false;
    let cleanup = () => {};
    const active = markup;

    (async () => {
      const lc = await import("lightweight-charts");
      if (disposed || !hostRef.current) return;
      const chart = lc.createChart(hostRef.current, {
        autoSize: true,
        layout: {
          background: { type: lc.ColorType.Solid, color: "transparent" },
          textColor: "#a39b8e",
          fontFamily: getComputedStyle(document.body).getPropertyValue("--font-plex") || "monospace",
        },
        grid: {
          vertLines: { color: "rgba(246,241,231,0.05)" },
          horzLines: { color: "rgba(246,241,231,0.05)" },
        },
        crosshair: {
          mode: lc.CrosshairMode.Normal,
          vertLine: { color: "rgba(228,177,90,0.75)", labelBackgroundColor: "#1c1a17" },
          horzLine: { color: "rgba(228,177,90,0.75)", labelBackgroundColor: "#1c1a17" },
        },
        rightPriceScale: { borderColor: "rgba(246,241,231,0.12)" },
        timeScale: { borderColor: "rgba(246,241,231,0.12)", timeVisible: true, secondsVisible: false },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
      });
      const series = chart.addSeries(lc.CandlestickSeries, {
        upColor: "#1fbf8f",
        downColor: "#ff4d6a",
        borderUpColor: "#1fbf8f",
        borderDownColor: "#ff4d6a",
        wickUpColor: "#1fbf8f",
        wickDownColor: "#ff4d6a",
        priceFormat: candlePriceFormat(candles[candles.length - 1]?.close ?? 1),
      });
      series.setData(
        candles.map((candle) => ({
          time: candle.time as import("lightweight-charts").UTCTimestamp,
          open: candle.open,
          high: candle.high,
          low: candle.low,
          close: candle.close,
        })),
      );
      if (toggles.volume) {
        const volume = chart.addSeries(lc.HistogramSeries, { priceScaleId: "vol", priceFormat: { type: "volume" } });
        chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.08, bottom: 0.22 } });
        chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
        volume.setData(
          candles.map((candle) => ({
            time: candle.time as import("lightweight-charts").UTCTimestamp,
            value: candle.volume,
            color: candle.close >= candle.open ? "rgba(31,191,143,0.45)" : "rgba(255,77,106,0.4)",
          })),
        );
      }
      if (toggles.moves) {
        lc.createSeriesMarkers(
          series,
          moments.map((moment) => ({
            time: moment.time as import("lightweight-charts").UTCTimestamp,
            position: moment.kind === "pump" ? "belowBar" : "aboveBar",
            color: moment.kind === "pump" ? "#1fbf8f" : moment.kind === "volume" ? "#e4b15a" : "#ff4d6a",
            shape: moment.kind === "pump" ? "arrowUp" : moment.kind === "volume" ? "circle" : "arrowDown",
            text: moment.title,
          })),
        );
      }
      const line = (price: number, color: string, title: string) => {
        series.createPriceLine({
          price,
          color,
          lineWidth: 2,
          lineStyle: lc.LineStyle.Dashed,
          axisLabelVisible: true,
          title,
        });
      };
      if (toggles.resistance && active.resistance) line(active.resistance.price, "#ff4d6a", `Resistance ${formatPrice(active.resistance.price)}`);
      if (toggles.support && active.support) line(active.support.price, "#1fbf8f", `Support ${formatPrice(active.support.price)}`);
      const liqMarks = toggles.liquidations
        ? pickLiquidationMarks(active.liquidations.bins, candles[candles.length - 1].close, toggles.moreLiquidations)
        : [];
      for (const mark of liqMarks) {
        line(mark.price, mark.side === "above" ? "#e4b15a" : "#c4b5fd", liquidationLabel(active.liquidations.source, mark.side, mark.price));
      }

      const paint = () => {
        const canvas = overlayRef.current;
        if (!canvas) return;
        const width = host.clientWidth;
        const height = host.clientHeight;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = Math.max(1, Math.floor(width * dpr));
        canvas.height = Math.max(1, Math.floor(height * dpr));
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        for (const mark of liqMarks) {
          const y = series.priceToCoordinate(mark.price);
          if (y == null) continue;
          const bandW = Math.min(width * 0.32, 220);
          ctx.fillStyle = mark.side === "above" ? "rgba(228,177,90,0.4)" : "rgba(196,181,253,0.4)";
          ctx.fillRect(width - bandW - 72, y - 8, bandW, 16);
        }
        setStage((current) => (current.w === width && current.h === height ? current : { w: width, h: height }));
        if (toggles.news) {
          const next = pins.flatMap((pin) => {
            const x = chart.timeScale().timeToCoordinate(pin.time as import("lightweight-charts").UTCTimestamp);
            const y = series.priceToCoordinate(pin.price);
            return x == null || y == null ? [] : [{ time: pin.time, x, y }];
          });
          setSpots((current) => {
            if (current.length === next.length && current.every((spot, index) => spot.time === next[index].time && Math.abs(spot.x - next[index].x) < 0.5 && Math.abs(spot.y - next[index].y) < 0.5)) {
              return current;
            }
            return next;
          });
        } else {
          setSpots((current) => (current.length ? [] : current));
        }
        if (toggles.blocks) {
          for (const block of active.blocks) {
            const x1 = chart.timeScale().timeToCoordinate(block.time as import("lightweight-charts").UTCTimestamp);
            const x2 = chart.timeScale().timeToCoordinate(block.endTime as import("lightweight-charts").UTCTimestamp);
            const y1 = series.priceToCoordinate(block.high);
            const y2 = series.priceToCoordinate(block.low);
            if (x1 == null || y1 == null || y2 == null) continue;
            const left = x1;
            const right = x2 ?? width - 56;
            ctx.fillStyle = block.side === "bull" ? "rgba(31,191,143,0.20)" : "rgba(255,77,106,0.20)";
            ctx.strokeStyle = block.side === "bull" ? "rgba(31,191,143,0.9)" : "rgba(255,77,106,0.9)";
            ctx.lineWidth = 1;
            const top = Math.min(y1, y2);
            const boxW = Math.max(6, right - left);
            const boxH = Math.max(4, Math.abs(y2 - y1));
            ctx.fillRect(left, top, boxW, boxH);
            ctx.strokeRect(left, top, boxW, boxH);
          }
        }
      };
      paint();
      chart.timeScale().subscribeVisibleTimeRangeChange(paint);
      const observer = new ResizeObserver(paint);
      observer.observe(host);
      chart.timeScale().fitContent();
      const gap = Math.max(60, (candles[candles.length - 1].time - candles[0].time) / candles.length);
      const byTime = new Map(candles.map((candle) => [candle.time, candle]));
      chart.subscribeCrosshairMove((param) => {
        const time = typeof param.time === "number" ? param.time : null;
        const candle = time == null ? undefined : byTime.get(time);
        setBar(candle ? { open: candle.open, high: candle.high, low: candle.low, close: candle.close, volume: candle.volume } : null);
      });
      chart.subscribeClick((param) => {
        if (param.time == null || typeof param.time !== "number") return;
        let best: Moment | null = null;
        let dist = Infinity;
        for (const moment of moments) {
          const next = Math.abs(moment.time - param.time);
          if (next < dist) {
            best = moment;
            dist = next;
          }
        }
        if (best && dist <= gap * 2) onSelectRef.current(best.id);
      });
      const api = { chart, gap };
      (host as HTMLDivElement & { __chart?: typeof api }).__chart = api;
      cleanup = () => {
        observer.disconnect();
        delete (host as HTMLDivElement & { __chart?: typeof api }).__chart;
        chart.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [candles, moments, toggles, markup, pins]);

  useEffect(() => {
    const host = hostRef.current as (HTMLDivElement & { __chart?: { chart: { timeScale: () => { setVisibleRange: (range: { from: number; to: number }) => void } }; gap: number } }) | null;
    if (!host?.__chart || !selectedId || focusNonce === 0) return;
    const moment = moments.find((item) => item.id === selectedId);
    if (!moment) return;
    const pad = host.__chart.gap * 8;
    host.__chart.chart.timeScale().setVisibleRange({ from: moment.time - pad, to: moment.time + pad });
  }, [focusNonce, moments, selectedId]);

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === frameRef.current);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFull(false);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  async function toggleFull() {
    const node = frameRef.current;
    if (!node) return;
    const active = document.fullscreenElement === node || full;
    if (active) {
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
      setFull(false);
      return;
    }
    try {
      if (document.fullscreenEnabled && node.requestFullscreen) {
        await node.requestFullscreen();
      } else {
        setFull(true);
      }
    } catch {
      setFull(true);
    }
  }

  const liqMarks = toggles.liquidations
    ? pickLiquidationMarks(markup.liquidations.bins, candles[candles.length - 1]?.close ?? 0, toggles.moreLiquidations)
    : [];

  return (
    <div ref={frameRef} data-keep className={full ? "fixed inset-0 z-[90] flex flex-col overflow-auto bg-bg p-3" : ""}>
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {TOGGLES.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={toggles[item.key]}
            className={`rounded-full px-2.5 py-1 text-[11px] ${toggles[item.key] ? "bg-lavender text-white" : "border border-line text-muted"}`}
            onClick={() => onToggles({ ...toggles, [item.key]: !toggles[item.key] })}
          >
            {item.label}
          </button>
        ))}
        {toggles.liquidations ? (
          <button
            type="button"
            aria-pressed={toggles.moreLiquidations}
            className={`rounded-full px-2.5 py-1 text-[11px] ${toggles.moreLiquidations ? "bg-gold text-bg" : "border border-line text-muted"}`}
            onClick={() => onToggles({ ...toggles, moreLiquidations: !toggles.moreLiquidations })}
          >
            Extra lines
          </button>
        ) : null}
        <button type="button" className="rounded-full border border-line px-2.5 py-1 text-[11px] text-ink" onClick={() => onToggles({ ...PRO_VIEW, moreLiquidations: toggles.moreLiquidations })}>
          All marks
        </button>
        <button type="button" className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted" onClick={() => onToggles(CLEAN_VIEW)}>
          Bare
        </button>
        <button type="button" className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted" onClick={() => window.dispatchEvent(new Event("spark-overlays"))}>
          Help
        </button>
        <button type="button" className="rounded-full bg-ink px-3 py-1 text-[11px] font-medium text-bg" onClick={() => void toggleFull()}>
          {full ? "Exit full screen" : "Full screen"}
        </button>
      </div>
      {bar ? (
        <p className="mb-1 font-mono text-[11px] text-ink" data-ohlc>
          O {formatPrice(bar.open)} · H {formatPrice(bar.high)} · L {formatPrice(bar.low)} · C {formatPrice(bar.close)} · Vol {formatCompact(bar.volume)}
        </p>
      ) : (
        <p className="mb-1 font-mono text-[11px] text-faint">Hover or tap a candle for open, high, low, close, and volume.</p>
      )}
      <div className={full ? "relative min-h-0 flex-1" : "relative overflow-hidden"}>
        <div ref={hostRef} className={full ? "h-full min-h-[70vh] w-full" : heightClass} role="img" aria-label="Price chart. Scroll to zoom, drag to move." />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0" />
        {toggles.news ? <NewsCards pins={pins} spots={spots} stage={stage} openPin={openPin} setOpenPin={setOpenPin} /> : null}
        <button
          type="button"
          className="absolute top-2 left-2 z-10 rounded-full border border-line bg-bg/90 px-3 py-1 font-mono text-[11px] tracking-wide text-ink uppercase"
          onClick={() => {
            const host = hostRef.current as HTMLDivElement & { __chart?: { chart: { timeScale: () => { fitContent: () => void } } } };
            host?.__chart?.chart.timeScale().fitContent();
          }}
        >
          Reset zoom
        </button>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer font-mono text-[11px] tracking-widest text-muted uppercase">Read the story</summary>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted" data-level-labels>
        {toggles.blocks
          ? markup.blocks.map((block) => (
              <li key={`${block.side}-${block.time}`} data-level="order-block">
                {block.side === "bull" ? "Buyers' box" : "Sellers' box"} {formatPrice(block.low)}–{formatPrice(block.high)}
              </li>
            ))
          : null}
        {toggles.resistance && markup.resistance ? <li data-level="resistance">Ceiling {formatPrice(markup.resistance.price)}</li> : null}
        {toggles.support && markup.support ? <li data-level="support">Floor {formatPrice(markup.support.price)}</li> : null}
        {liqMarks.map((mark) => (
          <li key={`${mark.side}-${mark.price}`} data-level="liquidation">
            {liquidationLabel(markup.liquidations.source, mark.side, mark.price)}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs leading-relaxed text-muted" data-analyst-notes>
        {markup.notes}
      </p>
      {toggles.liquidations ? <p className="mt-1 text-[11px] text-faint">{markup.liquidations.note}</p> : null}
      </details>
    </div>
  );
}

function NewsCards({
  pins,
  spots,
  stage,
  openPin,
  setOpenPin,
}: {
  pins: { time: number; price: number; headline: NewsItem }[];
  spots: { time: number; x: number; y: number }[];
  stage: { w: number; h: number };
  openPin: number | null;
  setOpenPin: (time: number | null) => void;
}) {
  const boundsW = stage.w || 640;
  const boundsH = stage.h || 340;
  const placed: { pin: (typeof pins)[number]; x: number; y: number; left: number; top: number; width: number }[] = [];
  for (const pin of pins) {
    const spot = spots.find((item) => item.time === pin.time);
    if (!spot) continue;
    const open = openPin === pin.time;
    const width = Math.min(open ? 240 : 160, Math.max(120, boundsW - 16));
    const height = open ? 132 : 84;
    let left = spot.x + 12;
    if (left + width > boundsW - 8) left = spot.x - width - 12;
    left = Math.max(8, Math.min(left, boundsW - width - 8));
    let top = spot.y - height - 10;
    let guard = 0;
    while (placed.some((item) => Math.abs(item.left - left) < width - 8 && Math.abs(item.top - top) < height - 6) && guard < 4) {
      top -= height + 8;
      guard += 1;
    }
    top = Math.max(8, Math.min(top, boundsH - height - 8));
    placed.push({ pin, x: spot.x, y: spot.y, left, top, width });
  }
  return (
    <>
      <svg className="pointer-events-none absolute inset-0 z-[6] h-full w-full" aria-hidden>
        {placed.map((item) => (
          <line
            key={item.pin.time}
            x1={item.x}
            y1={item.y}
            x2={item.left < item.x ? item.left + item.width : item.left}
            y2={item.top + 28}
            stroke="rgba(228,177,90,0.9)"
            strokeWidth="1"
          />
        ))}
      </svg>
      {placed.map((item) => {
        const open = openPin === item.pin.time;
        return (
          <div
            key={item.pin.time}
            data-keep
            data-news-card
            className={`absolute z-[7] rounded-xl border border-gold/70 bg-paper/95 p-2 shadow-lg ${open ? "z-[8]" : ""}`}
            style={{ left: item.left, top: item.top, width: item.width, maxHeight: Math.max(72, boundsH - item.top - 8), overflow: "auto" }}
            onMouseEnter={() => setOpenPin(item.pin.time)}
            onMouseLeave={() => setOpenPin(null)}
          >
            <button type="button" className="w-full text-left" onClick={() => setOpenPin(open ? null : item.pin.time)}>
              <p className={open ? "text-xs leading-snug text-ink" : "line-clamp-3 text-[11px] leading-snug text-ink"}>{item.pin.headline.title}</p>
              <p className="mt-1 text-[10px] text-faint">
                {item.pin.headline.source} · {formatStamp(item.pin.headline.publishedAt)}
              </p>
            </button>
            {open ? (
              <div className="mt-2">
                <p className="text-[10px] text-muted">Around the same time. Not a cause.</p>
                {item.pin.headline.url ? (
                  <a href={item.pin.headline.url} target="_blank" rel="noreferrer" className="mt-1 inline-block text-[11px] text-gold">
                    Open article
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </>
  );
}
