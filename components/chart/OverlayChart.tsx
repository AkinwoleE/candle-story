"use client";

import { useEffect, useRef } from "react";
import type { OverlayPoint } from "@/lib/types";

const COLORS = ["#ffb088", "#7eb6ff", "#d2a4ff"];

interface Props {
  points: OverlayPoint[];
  benchmark: string;
  categories: { id: string; name: string }[];
}

export function OverlayChart({ points, benchmark, categories }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = ref.current;
    if (!host || points.length < 2) return;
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
        crosshair: { mode: lc.CrosshairMode.Normal },
        rightPriceScale: { borderColor: "rgba(246,241,231,0.12)" },
        timeScale: { borderColor: "rgba(246,241,231,0.12)", timeVisible: true, secondsVisible: false },
        handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { mouseWheel: false, pinch: true, axisPressedMouseMove: true },
      });
      const percent = {
        type: "custom" as const,
        formatter: (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(1)}%`,
        minMove: 0.1,
      };
      const token = chart.addSeries(lc.LineSeries, {
        color: "#f6f1e7",
        lineWidth: 2,
        priceFormat: percent,
        title: "Token",
      });
      token.setData(points.map((point) => ({ time: point.time as import("lightweight-charts").UTCTimestamp, value: point.token })));
      const bench = chart.addSeries(lc.LineSeries, {
        color: "#e4b15a",
        lineWidth: 2,
        priceFormat: percent,
        title: benchmark,
      });
      bench.setData(points.map((point) => ({ time: point.time as import("lightweight-charts").UTCTimestamp, value: point.benchmark })));
      categories.slice(0, 3).forEach((category, index) => {
        const series = chart.addSeries(lc.LineSeries, {
          color: COLORS[index % COLORS.length],
          lineWidth: 2,
          priceFormat: percent,
          title: category.name,
        });
        series.setData(
          points.map((point) => ({
            time: point.time as import("lightweight-charts").UTCTimestamp,
            value: point.categories[category.id] ?? 0,
          })),
        );
      });
      chart.timeScale().fitContent();
      cleanup = () => chart.remove();
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, [points, benchmark, categories]);

  return <div ref={ref} className="h-[280px] w-full sm:h-[340px]" role="img" aria-label="Normalised comparison of the token, its categories, and the benchmark" />;
}
