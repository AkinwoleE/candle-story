"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { frameAt, momentFractions, totalMs } from "@/lib/export/plan";
import { drawFrame, videoSize, type Aspect } from "@/lib/export/video";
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

export function StoryPreview({ story, playToken }: { story: Story; playToken: number }) {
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
    const size = videoSize(aspect);
    canvas.width = size.w;
    canvas.height = size.h;
    const fractions = momentFractions(
      story.candles.map((candle) => candle.time),
      story.moments.map((moment) => moment.time),
    );
    const total = totalMs(fractions.length);
    if (!playing) {
      drawFrame(canvas, story, frameAt(reduce ? total - 50 : 0, fractions));
      return;
    }
    const started = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const state = frameAt(now - started, fractions);
      drawFrame(canvas, story, state);
      if (state.done) {
        setPlaying(false);
        return;
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [playing, aspect, story, reduce]);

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
