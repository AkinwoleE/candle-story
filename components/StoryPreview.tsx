"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { frameAt, momentFractions, totalMs } from "@/lib/export/plan";
import { loadBrandLogo } from "@/lib/export/canvas";
import { drawFrame, videoSize, type Aspect } from "@/lib/export/video";
import { matchNewsToDumps } from "@/lib/analysis/newsPins";
import { buildMarkup, type ChartMarkup, type OverlayToggles } from "@/lib/analysis/markup";
import type { Story } from "@/lib/types";

export function usePreviewAspect(): Aspect {
  const [aspect, setAspect] = useState<Aspect>("16:9");
  useEffect(() => {
    const query = window.matchMedia("(max-width: 800px), (orientation: portrait)");
    const apply = () => setAspect(query.matches ? "9:16" : "16:9");
    apply();
    query.addEventListener("change", apply);
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    return () => {
      query.removeEventListener("change", apply);
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
    };
  }, []);
  return aspect;
}

export function StoryPreview({ story, playToken, toggles, markup }: { story: Story; playToken: number; toggles: OverlayToggles; markup?: ChartMarkup | null }) {
  const aspect = usePreviewAspect();
  const reduce = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [playing, setPlaying] = useState(false);
  const seen = useRef(0);

  useEffect(() => {
    if (playToken === 0 || playToken === seen.current) return;
    seen.current = playToken;
    if (reduce) {
      setPlaying(false);
      return;
    }
    setPlaying(true);
  }, [playToken, reduce]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let frame = 0;
    const size = videoSize(aspect);
    canvas.width = size.w;
    canvas.height = size.h;
    const newsTimes = toggles.news
      ? matchNewsToDumps({
          candles: story.candles,
          moments: story.moments,
          news: story.news.items,
          symbol: story.token.symbol,
          name: story.token.name,
          categories: story.movedWith.categories.map((category) => category.name),
          windowMs: story.window.to - story.window.from,
        }).map((pin) => pin.time)
      : [];
    const fractions = momentFractions(
      story.candles.map((candle) => candle.time),
      [...story.moments.map((moment) => moment.time), ...newsTimes],
    );
    const total = totalMs(fractions.length);
    const view = { toggles, markup: markup ?? buildMarkup(story.candles) };
    void loadBrandLogo().then(() => {
      if (cancelled) return;
      if (!playing) {
        drawFrame(canvas, story, frameAt(reduce ? total - 50 : 0, fractions), view);
        return;
      }
      const started = performance.now();
      const step = (now: number) => {
        const state = frameAt(now - started, fractions);
        drawFrame(canvas, story, state, view);
        if (state.done) {
          setPlaying(false);
          return;
        }
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [playing, aspect, story, reduce, toggles, markup]);

  return (
    <div>
      <p className="font-mono text-[11px] tracking-widest text-faint uppercase">
        Live preview · {aspect === "9:16" ? "phone 9:16" : "desktop 16:9"} · muted
      </p>
      <canvas
        ref={canvasRef}
        className={
          aspect === "9:16"
            ? "mx-auto mt-3 h-auto max-h-[62vh] w-auto max-w-full rounded-[1.5rem] bg-black"
            : "mt-3 h-auto w-full rounded-[1.5rem] bg-black"
        }
      />
      <button type="button" className="btn mt-3" onClick={() => setPlaying(true)}>
        {reduce && !playing ? "Play preview" : "Replay"}
      </button>
    </div>
  );
}
