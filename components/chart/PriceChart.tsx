"use client";

import { useEffect, useRef } from "react";
import { candlePriceFormat } from "@/lib/format";
import type { Candle, Moment } from "@/lib/types";

interface Props {
  candles: Candle[];
  moments: Moment[];
  selectedId: string | null;
  focusNonce: number;
  onSelect: (id: string) => void;
  heightClass?: string;
}

export function PriceChart({ candles, moments, selectedId, focusNonce, onSelect, heightClass = "h-[360px] w-full sm:h-[460px]" }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    const host = ref.current;
    if (!host || candles.length < 2) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const lc = await import("lightweight-charts");
      if (disposed || !ref.current) return;
      const chart = lc.createChart(ref.current, {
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
          vertLine: { color: "rgba(228,177,90,0.7)", labelBackgroundColor: "#1c1a17" },
          horzLine: { color: "rgba(228,177,90,0.7)", labelBackgroundColor: "#1c1a17" },
        },
        rightPriceScale: { borderColor: "rgba(246,241,231,0.12)" },
        timeScale: { borderColor: "rgba(246,241,231,0.12)", timeVisible: true, secondsVisible: false },
        handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
      });

      const series = chart.addSeries(lc.CandlestickSeries, {
        upColor: "#1fbf8f",
        downColor: "#ff4d2e",
        borderUpColor: "#1fbf8f",
        borderDownColor: "#ff4d2e",
        wickUpColor: "#1fbf8f",
        wickDownColor: "#ff4d2e",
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

      const volume = chart.addSeries(lc.HistogramSeries, {
        priceScaleId: "vol",
        priceFormat: { type: "volume" },
      });
      chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.08, bottom: 0.28 } });
      chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });
      volume.setData(
        candles.map((candle) => ({
          time: candle.time as import("lightweight-charts").UTCTimestamp,
          value: candle.volume,
          color: candle.close >= candle.open ? "rgba(31,191,143,0.45)" : "rgba(255,77,46,0.4)",
        })),
      );

      lc.createSeriesMarkers(
        series,
        moments.map((moment) => ({
          time: moment.time as import("lightweight-charts").UTCTimestamp,
          position: moment.kind === "pump" ? "belowBar" : "aboveBar",
          color: moment.kind === "pump" ? "#1fbf8f" : moment.kind === "volume" ? "#e4b15a" : "#ff4d2e",
          shape: moment.kind === "pump" ? "arrowUp" : moment.kind === "volume" ? "circle" : "arrowDown",
          text: moment.title,
        })),
      );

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
      host.dataset.ready = "1";
      (host as HTMLDivElement & { __chart?: typeof api }).__chart = api;

      cleanup = () => {
        delete (host as HTMLDivElement & { __chart?: typeof api }).__chart;
        chart.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [candles, moments]);

  useEffect(() => {
    const host = ref.current as (HTMLDivElement & { __chart?: { chart: { timeScale: () => { setVisibleRange: (range: { from: number; to: number }) => void }; fitContent: () => void }; gap: number } }) | null;
    if (!host?.__chart || !selectedId || focusNonce === 0) return;
    const moment = moments.find((item) => item.id === selectedId);
    if (!moment) return;
    const pad = host.__chart.gap * 8;
    host.__chart.chart.timeScale().setVisibleRange({ from: moment.time - pad, to: moment.time + pad });
  }, [focusNonce, moments, selectedId]);

  return (
    <div className="relative">
      <div ref={ref} className={heightClass} role="img" aria-label="Interactive price and volume chart" />
      <button
        type="button"
        className="absolute top-2 left-2 z-10 rounded-full border border-line bg-bg/80 px-3 py-1 font-mono text-[11px] tracking-wide text-muted uppercase hover:text-ink"
        onClick={() => {
          const host = ref.current as HTMLDivElement & { __chart?: { chart: { timeScale: () => { fitContent: () => void } } } };
          host?.__chart?.chart.timeScale().fitContent();
        }}
      >
        Reset zoom
      </button>
    </div>
  );
}
