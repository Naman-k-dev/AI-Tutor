"use client";

import { PRACTICE_ARRAY } from "@/lib/concept-card";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ArrayFallback2DProps {
  replayStep: ReplayStep | null;
}

export function ArrayFallback2D({ replayStep }: ArrayFallback2DProps) {
  return (
    <div
      className="w-full rounded-lg border border-slate-700/50 bg-[#0D1524] p-4"
      role="region"
      aria-label="Binary Search Array Representation"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
        <span>Zero-Based Indexed Array (9 elements)</span>
        {replayStep ? (
          <span className="font-mono-num text-[#5EEAD4]">
            Iteration {replayStep.iteration} · low={replayStep.low} · high=
            {replayStep.high} · mid={replayStep.mid} · Inspected:{" "}
            {replayStep.inspectedCount}
          </span>
        ) : (
          <span>Neutral exploration mode</span>
        )}
      </div>

      <div className="grid grid-cols-9 gap-1.5 sm:gap-2">
        {PRACTICE_ARRAY.map((val, idx) => {
          const isMid = replayStep?.mid === idx;
          const isFound = isMid && replayStep?.comparison === "eq";
          const isInRange =
            replayStep !== null &&
            idx >= replayStep.low &&
            idx <= replayStep.high;
          const isEliminated =
            replayStep !== null && !isInRange;

          let cardClass =
            "border-slate-700/60 bg-[#111C2D] text-[#F1F5F9]";
          if (isFound) {
            cardClass =
              "border-[#5EEAD4] bg-[#5EEAD4]/15 text-[#5EEAD4] ring-1 ring-[#5EEAD4]";
          } else if (isMid) {
            cardClass =
              "border-[#FBBF24] bg-[#FBBF24]/15 text-[#FBBF24] ring-1 ring-[#FBBF24]";
          } else if (isInRange) {
            cardClass =
              "border-[#5EEAD4]/50 bg-[#111C2D] text-[#F1F5F9]";
          } else if (isEliminated) {
            cardClass =
              "border-slate-800 bg-[#080D17] text-slate-600 opacity-50";
          }

          return (
            <div
              key={idx}
              className={`flex flex-col items-center justify-between rounded border px-1 py-2.5 transition-colors sm:py-3 ${cardClass}`}
            >
              <span className="font-mono-num text-sm font-semibold sm:text-base">
                {val}
              </span>
              <span className="font-mono-num mt-1 text-[11px] text-[#94A3B8]">
                [{idx}]
              </span>
              {replayStep && (
                <span className="mt-1 h-4 text-[10px] font-semibold uppercase tracking-wider">
                  {isFound
                    ? "FOUND"
                    : isMid
                      ? "MID"
                      : idx === replayStep.low && idx === replayStep.high
                        ? "L/H"
                        : idx === replayStep.low
                          ? "LOW"
                          : idx === replayStep.high
                            ? "HIGH"
                            : ""}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
