"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { candlePriceFormat, formatPrice } from "@/lib/format";
import {
  buildMarkup,
  CLEAN_VIEW,
  liquidationLabel,
  pickLiquidationMarks,
  PRO_VIEW,
  type ChartMarkup,
  type LiquidationMap,
  type OverlayToggles,
} from "@/lib/markup";
import type { Candle, Moment } from "@/lib/types";

const TOGGLES: { key: keyof OverlayToggles; label: string }[] = [
  { key: "blocks", label: "Order blocks" },
  { key: "resistance", label: "Resistance" },
  { key: "support", label: "Support" },
  { key: "liquidations", label: "Liquidation levels" },
  { key: "moves", label: "Big moves" },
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
  heightClass?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const [feed, setFeed] = useState<LiquidationMap | null>(null);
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
        rightPriceScale: { borderColor: "rgba(246,241,231,0.12)" },
        timeScale: { borderColor: "rgba(246,241,231,0.12)", timeVisible: true, secondsVisible: false },
        handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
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
  }, [candles, moments, toggles, markup]);

  useEffect(() => {
    const host = hostRef.current as (HTMLDivElement & { __chart?: { chart: { timeScale: () => { setVisibleRange: (range: { from: number; to: number }) => void } }; gap: number } }) | null;
    if (!host?.__chart || !selectedId || focusNonce === 0) return;
    const moment = moments.find((item) => item.id === selectedId);
    if (!moment) return;
    const pad = host.__chart.gap * 8;
    host.__chart.chart.timeScale().setVisibleRange({ from: moment.time - pad, to: moment.time + pad });
  }, [focusNonce, moments, selectedId]);

  const liqMarks = toggles.liquidations
    ? pickLiquidationMarks(markup.liquidations.bins, candles[candles.length - 1]?.close ?? 0, toggles.moreLiquidations)
    : [];

  return (
    <div data-keep>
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
            More levels
          </button>
        ) : null}
        <button type="button" className="rounded-full border border-line px-2.5 py-1 text-[11px] text-ink" onClick={() => onToggles({ ...PRO_VIEW, moreLiquidations: toggles.moreLiquidations })}>
          Pro view
        </button>
        <button type="button" className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted" onClick={() => onToggles(CLEAN_VIEW)}>
          Clean
        </button>
        <button type="button" className="rounded-full border border-line px-2.5 py-1 text-[11px] text-muted" onClick={() => window.dispatchEvent(new Event("spark-overlays"))}>
          Explain
        </button>
      </div>
      <div className="relative">
        <div ref={hostRef} className={heightClass} role="img" aria-label="Annotated price chart with order blocks, levels, and liquidation marks" />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0" />
        <button
          type="button"
          className="absolute top-2 left-2 z-10 rounded-full border border-line bg-bg/80 px-3 py-1 font-mono text-[11px] tracking-wide text-muted uppercase hover:text-ink"
          onClick={() => {
            const host = hostRef.current as HTMLDivElement & { __chart?: { chart: { timeScale: () => { fitContent: () => void } } } };
            host?.__chart?.chart.timeScale().fitContent();
          }}
        >
          Reset zoom
        </button>
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted" data-level-labels>
        {toggles.blocks
          ? markup.blocks.map((block) => (
              <li key={`${block.side}-${block.time}`} data-level="order-block">
                {block.side === "bull" ? "Bullish" : "Bearish"} order block {formatPrice(block.low)}–{formatPrice(block.high)}
              </li>
            ))
          : null}
        {toggles.resistance && markup.resistance ? <li data-level="resistance">Resistance {formatPrice(markup.resistance.price)}</li> : null}
        {toggles.support && markup.support ? <li data-level="support">Support {formatPrice(markup.support.price)}</li> : null}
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
    </div>
  );
}
