"use client";

import { PRACTICE_ARRAY } from "@/lib/concept-card";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ArrayFallback2DProps {
  replayStep: ReplayStep | null;
}

export function ArrayFallback2D({ replayStep }: ArrayFallback2DProps) {
  return (
    <div
      className="w-full py-2"
      role="region"
      aria-label="Binary Search Array Representation"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#9BA490]">
        <span className="font-mono-num uppercase tracking-wider">
          Sorted Array · Zero-Based
        </span>
        {replayStep ? (
          <span className="font-mono-num text-[#7FA8A3]">
            Iter {replayStep.iteration} · low={replayStep.low} · high=
            {replayStep.high} · mid={replayStep.mid} · Inspected:{" "}
            {replayStep.inspectedCount}
          </span>
        ) : (
          <span className="font-mono-num text-[#9BA490]/80">
            Neutral Exploration
          </span>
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
          const isEliminated = replayStep !== null && !isInRange;

          let blockClass =
            "border-b-2 border-[#C9D4B8]/20 bg-[#20251D] text-[#F0E5C8] shadow-[inset_0_1px_0_rgba(240,229,200,0.08)]";
          if (isFound) {
            blockClass =
              "border-b-2 border-[#7FA8A3] bg-[#7FA8A3]/20 text-[#F0E5C8] ring-1 ring-[#7FA8A3]/80 shadow-[inset_0_1px_0_rgba(127,168,163,0.3)]";
          } else if (isMid) {
            blockClass =
              "border-b-2 border-[#F0E5C8] bg-[#20251D] text-[#F0E5C8] ring-1 ring-[#F0E5C8]/70 shadow-[inset_0_1px_0_rgba(240,229,200,0.22)]";
          } else if (isInRange) {
            blockClass =
              "border-b-2 border-[#7FA8A3]/60 bg-[#20251D] text-[#F0E5C8] shadow-[inset_0_1px_0_rgba(201,212,184,0.12)]";
          } else if (isEliminated) {
            blockClass =
              "border-b border-[#C9D4B8]/10 bg-[#151812] text-[#9BA490]/40 opacity-45";
          }

          return (
            <div
              key={idx}
              className={`flex flex-col items-center justify-between rounded-sm px-1 py-2.5 transition-all duration-200 sm:py-3 ${blockClass}`}
            >
              <span className="font-mono-num text-sm font-medium sm:text-base">
                {val}
              </span>
              <span className="font-mono-num mt-1 text-[11px] text-[#9BA490]">
                [{idx}]
              </span>
              {replayStep && (
                <span className="font-mono-num mt-1 h-4 text-[10px] font-semibold uppercase tracking-wider text-[#7FA8A3]">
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
