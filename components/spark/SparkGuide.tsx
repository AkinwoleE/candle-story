"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";

type Pose = "wave" | "point" | "think" | "shocked" | "celebrate" | "peek";
type Edge = "left" | "right" | "bottom" | "corner";

interface Step {
  id: string;
  pose: Pose;
  edge: Edge;
  text: string;
}

const STEPS: Step[] = [
  { id: "hello", pose: "wave", edge: "left", text: "I'm Spark. I'll walk the tape with you, one card at a time." },
  { id: "score", pose: "point", edge: "right", text: "Dump Score is how violent the window was. Ripple is quiet. Tsunami is a big move. It is a reading, not a forecast." },
  { id: "chart", pose: "point", edge: "bottom", text: "Play the tape to step through the marked turns. The chart opens already marked up." },
  { id: "blocks", pose: "point", edge: "left", text: "Order blocks are the last opposite candle before a strong push. Green boxes are where buyers last printed. Red boxes are where sellers did. A box stops when price trades back through it." },
  { id: "levels", pose: "point", edge: "right", text: "Resistance is the strongest shelf of old highs above the last price. Support is the nearest major shelf below. A crowded volume price can set that shelf." },
  { id: "liq", pose: "think", edge: "bottom", text: "The heat is where leveraged longs and shorts would be forced out. If it says estimated, it is a model from this window's volume, not an exchange feed." },
  { id: "news", pose: "peek", edge: "right", text: "News cards sit on the big drops. Each one is a headline published around that same time. It is not a cause." },
  { id: "whales", pose: "point", edge: "left", text: "The whale board ranks wallets that sold the most in the sampled hours. Tiers follow their share of that sell flow." },
  { id: "clues", pose: "think", edge: "right", text: "Clues are headlines from around the same time. They sit beside the move. They are not a cause." },
  { id: "moved", pose: "point", edge: "bottom", text: "What moved with it compares the token with its baskets and a benchmark, so you can see a solo move or a sector move." },
  { id: "export", pose: "celebrate", edge: "corner", text: "Export saves cards and a video. Data by CoinGecko stays on every file." },
];

const POSE_SRC: Record<Pose, string> = {
  wave: "/mascot/spark-wave.png",
  point: "/mascot/spark-point.png",
  think: "/mascot/spark-think.png",
  shocked: "/mascot/spark-shocked.png",
  celebrate: "/mascot/spark-celebrate.png",
  peek: "/mascot/spark-peek.png",
};

const EDGE: Record<Edge, string> = {
  left: "bottom-4 left-3 sm:left-6",
  right: "bottom-4 right-3 sm:right-6",
  bottom: "bottom-3 left-1/2 -translate-x-1/2",
  corner: "bottom-16 right-3 sm:right-8",
};

export function SparkGuide({
  loading,
  severity,
  dump,
  burst,
}: {
  loading: boolean;
  severity: number;
  dump: boolean;
  burst: number;
}) {
  const reduce = useReducedMotion();
  const [hidden, setHidden] = useState(true);
  const [off, setOff] = useState(false);
  const [step, setStep] = useState(0);
  const [mode, setMode] = useState<"tour" | "celebrate" | "peek" | "help" | "pro">("tour");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem("candle-spark-off") === "1";
    const done = localStorage.getItem("candle-spark-tour") === "done";
    setOff(dismissed);
    if (!dismissed && !done) {
      setHidden(false);
      setMode("tour");
    }
    setReady(true);
  }, []);

  useEffect(() => {
    const open = () => {
      setHidden(false);
      setMode("help");
      setStep(0);
    };
    const overlays = () => {
      const index = STEPS.findIndex((item) => item.id === "blocks");
      setHidden(false);
      setMode("tour");
      setStep(index >= 0 ? index : 0);
    };
    const pro = () => {
      setHidden(false);
      setMode("pro");
    };
    window.addEventListener("spark-help", open);
    window.addEventListener("spark-overlays", overlays);
    window.addEventListener("spark-pro", pro);
    return () => {
      window.removeEventListener("spark-help", open);
      window.removeEventListener("spark-overlays", overlays);
      window.removeEventListener("spark-pro", pro);
    };
  }, []);

  useEffect(() => {
    if (!ready || off) return;
    if (localStorage.getItem("candle-spark-tour") !== "done") return;
    const timer = window.setTimeout(() => {
      setHidden(false);
      setMode("peek");
    }, 14000);
    return () => window.clearTimeout(timer);
  }, [ready, off]);

  useEffect(() => {
    if (!burst) return;
    setHidden(false);
    setMode("celebrate");
  }, [burst, off]);

  if (!ready || hidden) {
    if (loading && !off) {
      return (
        <div className={`fixed z-50 ${EDGE.corner}`}>
          <Sprite pose="think" edge="corner" popKey="loading" reduce={Boolean(reduce)} />
        </div>
      );
    }
    return null;
  }

  const current = STEPS[step] ?? STEPS[0];
  const pose: Pose = mode === "celebrate" ? "celebrate" : mode === "pro" ? "point" : mode === "peek" ? "peek" : loading ? "think" : current.id === "score" && dump && severity >= 60 ? "shocked" : current.pose;
  const edge: Edge = mode === "peek" ? "corner" : mode === "pro" || mode === "celebrate" ? "right" : current.edge;
  const text = mode === "celebrate"
    ? "Saved. Data by CoinGecko is on the file."
    : mode === "pro"
      ? "Go Pro is the panel under the search. Connect a Solana wallet to sign in. Pro raises your limits and keeps a watchlist in this browser."
    : mode === "peek"
      ? "Still here if you want a hint. Press ? anytime."
      : loading
        ? "I'm thinking through the candles."
        : current.text;

  function finish() {
    localStorage.setItem("candle-spark-tour", "done");
    setHidden(true);
    setMode("tour");
  }

  return (
    <div className={`fixed z-50 flex items-end gap-2 ${EDGE[edge]} ${edge === "right" ? "flex-row-reverse" : ""}`}>
      <Sprite pose={pose} edge={edge} popKey={`${mode}-${step}-${pose}-${edge}`} reduce={Boolean(reduce)} />
      <div className="mb-16 max-w-xs rounded-[1.5rem] border border-line bg-paper p-4 shadow-xl">
        <p className="text-sm leading-relaxed text-ink">{text}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {mode === "tour" ? (
            <>
              <button
                type="button"
                className="cta px-3 py-1.5 text-sm"
                onClick={() => {
                  if (step >= STEPS.length - 1) finish();
                  else setStep((value) => value + 1);
                }}
              >
                {step >= STEPS.length - 1 ? "Done" : "Next"}
              </button>
              <button type="button" className="btn" onClick={finish}>
                Skip
              </button>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setHidden(true)}>
              Close
            </button>
          )}
          <button
            type="button"
            className="btn"
            onClick={() => {
              localStorage.setItem("candle-spark-off", "1");
              localStorage.setItem("candle-spark-tour", "done");
              setOff(true);
              setHidden(true);
            }}
          >
            Don't show again
          </button>
        </div>
      </div>
    </div>
  );
}

const ENTER: Record<Edge, { x: number; y: number; rotate: number }> = {
  left: { x: -90, y: 24, rotate: -8 },
  right: { x: 90, y: 24, rotate: 8 },
  bottom: { x: 0, y: 100, rotate: 0 },
  corner: { x: 70, y: 40, rotate: 6 },
};

function mix(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function Sprite({ pose, edge, popKey, reduce }: { pose: Pose; edge: Edge; popKey: string; reduce: boolean }) {
  const enter = ENTER[edge];
  const [frame, setFrame] = useState(reduce ? { x: 0, y: 0, rotate: 0, opacity: 1 } : { ...enter, opacity: 0 });

  useEffect(() => {
    if (reduce) {
      setFrame({ x: 0, y: 0, rotate: 0, opacity: 1 });
      return;
    }
    const started = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - started) / 2000);
      const wave = pose === "wave";
      let x = 0;
      let y = 0;
      let rotate = 0;
      if (t < 0.45) {
        const u = t / 0.45;
        x = mix(enter.x, wave ? 8 : 0, u);
        y = mix(enter.y, wave ? -16 : -8, u);
        rotate = mix(enter.rotate, wave ? 16 : 8, u);
      } else if (t < 0.8) {
        const u = (t - 0.45) / 0.35;
        x = mix(wave ? 8 : 0, 0, u);
        y = mix(wave ? -16 : -8, wave ? 5 : 2, u);
        rotate = mix(wave ? 16 : 8, wave ? -10 : -4, u);
      } else {
        const u = (t - 0.8) / 0.2;
        y = mix(wave ? 5 : 2, 0, u);
        rotate = mix(wave ? -10 : -4, 0, u);
      }
      setFrame({ x, y, rotate, opacity: Math.min(1, t / 0.2) });
      if (t < 1) raf = requestAnimationFrame(tick);
      else setFrame({ x: 0, y: 0, rotate: 0, opacity: 1 });
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pose, edge, popKey, reduce, enter.x, enter.y, enter.rotate]);

  return (
    <img
      key={popKey}
      src={POSE_SRC[pose]}
      alt=""
      data-spark-sprite=""
      className="spark-outline h-36 w-auto sm:h-44"
      style={{ transform: `translate(${frame.x}px, ${frame.y}px) rotate(${frame.rotate}deg)`, opacity: frame.opacity }}
    />
  );
}
