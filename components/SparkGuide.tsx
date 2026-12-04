"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";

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
  { id: "chart", pose: "point", edge: "bottom", text: "Play the tape to step through the marked turns. Each card unlocks when you reach it." },
  { id: "whales", pose: "point", edge: "left", text: "The whale board ranks wallets that sold the most in the sampled hours. Tiers follow their share of that sell flow." },
  { id: "clues", pose: "think", edge: "right", text: "Clues are headlines from around the same time. They sit beside the move. They are not a cause." },
  { id: "moved", pose: "point", edge: "bottom", text: "What moved with it compares the token with its baskets and SOL, so you can see a solo move or a sector move." },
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

const MOTION: Record<Pose, { x?: number[]; y?: number[]; rotate?: number[] }> = {
  wave: { y: [28, -8, 0], rotate: [0, 10, -6, 0] },
  point: { x: [24, -4, 0], rotate: [8, 0] },
  think: { rotate: [0, -10, 0], y: [16, 0] },
  shocked: { y: [18, -6, 0], rotate: [0, -4, 4, 0] },
  celebrate: { y: [30, -12, 0], rotate: [0, -6, 0] },
  peek: { x: [36, 0], y: [12, 0] },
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
  const [mode, setMode] = useState<"tour" | "celebrate" | "peek" | "help">("tour");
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
    window.addEventListener("spark-help", open);
    return () => window.removeEventListener("spark-help", open);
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
      return <Sprite pose="think" edge="corner" reduce={Boolean(reduce)} bubble="Setting the type…" />;
    }
    return null;
  }

  const current = STEPS[step] ?? STEPS[0];
  const pose: Pose = mode === "celebrate" ? "celebrate" : mode === "peek" ? "peek" : loading ? "think" : current.id === "score" && dump && severity >= 60 ? "shocked" : current.pose;
  const edge: Edge = mode === "peek" ? "corner" : mode === "celebrate" ? "right" : current.edge;
  const text = mode === "celebrate"
    ? "Saved. Data by CoinGecko is on the file."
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
      <Sprite pose={pose} edge={edge} reduce={Boolean(reduce)} />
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

function Sprite({ pose, reduce }: { pose: Pose; edge: Edge; reduce: boolean; bubble?: string }) {
  const shift = MOTION[pose];
  return (
    <motion.img
      key={pose}
      src={POSE_SRC[pose]}
      alt=""
      className="h-36 w-auto drop-shadow-xl sm:h-44"
      initial={false}
      animate={reduce ? { x: 0, y: 0, rotate: 0 } : { x: shift.x ?? 0, y: shift.y ?? 0, rotate: shift.rotate ?? 0 }}
      transition={{ duration: reduce ? 0 : 2, ease: "easeOut" }}
    />
  );
}
