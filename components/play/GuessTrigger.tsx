"use client";

import { useMemo, useState } from "react";
import type { Moment } from "@/lib/types";

function sharpest(moments: Moment[]): Moment | null {
  const candles = moments.filter((moment) => moment.kind === "drop" || moment.kind === "pump");
  const pool = candles.length ? candles : moments;
  return pool.reduce<Moment | null>((best, moment) => {
    if (!best || Math.abs(moment.changePct) > Math.abs(best.changePct)) return moment;
    return best;
  }, null);
}

export function GuessTrigger({ moments }: { moments: Moment[] }) {
  const answer = useMemo(() => sharpest(moments), [moments]);
  const [pick, setPick] = useState<string | null>(null);
  if (!answer || moments.length < 2) return null;
  const hit = pick === answer.id;
  return (
    <div className="mb-4 rounded-2xl border border-magenta/40 bg-magenta/10 px-4 py-3">
      <p className="font-mono text-[11px] tracking-[0.2em] text-magenta uppercase">Guess the sharpest print</p>
      {pick == null ? (
        <>
          <p className="mt-1 text-sm text-ink">Which marked candle do you think moved the most? It is a reading of the tape, not a cause.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {moments.map((moment) => (
              <button key={moment.id} type="button" className="btn" onClick={() => setPick(moment.id)}>
                {moment.title}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="mt-1 text-sm text-ink">
          {hit ? "You read the sharpest candle." : "Different print."} The largest candle move here is {answer.title.toLowerCase()}, {Math.abs(answer.changePct).toFixed(1)}%.
        </p>
      )}
    </div>
  );
}
