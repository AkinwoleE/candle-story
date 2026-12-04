"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

const COLORS = ["#3ee0ff", "#ff3d8a", "#e4b15a", "#1fbf8f", "#ff4d2e", "#f6f1e7"];

export function Confetti({ burst }: { burst: number }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!burst || reduce) return;
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    const pieces = Array.from({ length: 70 }, () => ({
      x: width * (0.3 + Math.random() * 0.4),
      y: height * 0.35,
      vx: (Math.random() - 0.5) * 14,
      vy: -8 - Math.random() * 8,
      size: 4 + Math.random() * 6,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      spin: Math.random() * 0.3,
      angle: Math.random() * Math.PI,
    }));
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      ctx.clearRect(0, 0, width, height);
      for (const piece of pieces) {
        piece.vy += 0.28;
        piece.x += piece.vx;
        piece.y += piece.vy;
        piece.angle += piece.spin;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.angle);
        ctx.fillStyle = piece.color;
        ctx.fillRect(-piece.size / 2, -piece.size / 2, piece.size, piece.size * 0.6);
        ctx.restore();
      }
      if (elapsed < 1400) frame = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [burst, reduce]);

  if (!burst || reduce) return null;
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-50" aria-hidden />;
}
