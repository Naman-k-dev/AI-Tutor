"use client";

import { PRACTICE_ARRAY } from "@/lib/concept-card";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ArrayFallback2DProps {
  replayStep: ReplayStep | null;
  completedFoundIndex?: number | null;
}

export function ArrayFallback2D({
  replayStep,
  completedFoundIndex = null,
}: ArrayFallback2DProps) {
  return (
    <div
      className="grid grid-cols-5 gap-1.5 sm:grid-cols-9 sm:gap-2"
      role="region"
      aria-label="Binary Search Array Representation"
    >
      {PRACTICE_ARRAY.map((val, idx) => {
        const isMid = replayStep?.mid === idx;
        const isFoundInReplay = isMid && replayStep?.comparison === "eq";
        const isFoundInSummary =
          replayStep === null && completedFoundIndex === idx;
        const isInRange =
          replayStep !== null &&
          idx >= replayStep.low &&
          idx <= replayStep.high;
        const isBoundary =
          replayStep !== null &&
          isInRange &&
          !isMid &&
          (idx === replayStep.low || idx === replayStep.high);
        const isEliminated =
          (replayStep !== null && !isInRange) ||
          (replayStep === null &&
            completedFoundIndex !== null &&
            completedFoundIndex !== idx);

        let containerClass =
          "bg-[#20251D] border-[#2D3229] text-[#F0E5C8]";
        let valClass = "text-[#F0E5C8]";
        let idxClass = "text-[#A8ADA1]";

        if (isFoundInReplay || isFoundInSummary || isMid) {
          containerClass = "bg-[#0A3633] border-[#7FA8A3]";
          valClass = "text-[#C0EBE5]";
          idxClass = "text-[#7FA8A3]";
        } else if (isBoundary) {
          containerClass = "bg-[#20251D] border-[#C9D4B8]";
          valClass = "text-[#F0E5C8]";
          idxClass = "text-[#C9D4B8]";
        } else if (isInRange) {
          containerClass = "bg-[#20251D] border-[#5D6258]";
          valClass = "text-[#F0E5C8]";
          idxClass = "text-[#A8ADA1]";
        } else if (isEliminated) {
          containerClass = "bg-[#0F110D] border-[#2D3229]";
          valClass = "text-[#A8ADA1]";
          idxClass = "text-[#A8ADA1]";
        }

        let indexLabel = String(idx);
        if (replayStep) {
          if (isFoundInReplay) indexLabel = `${idx} · FOUND`;
          else if (isMid) indexLabel = `${idx} · M`;
          else if (
            idx === replayStep.low &&
            idx === replayStep.high &&
            isInRange
          )
            indexLabel = `${idx} · L/H`;
          else if (idx === replayStep.low && isInRange)
            indexLabel = `${idx} · L`;
          else if (idx === replayStep.high && isInRange)
            indexLabel = `${idx} · H`;
        }

        return (
          <div
            key={idx}
            className={`flex flex-col items-center justify-between rounded border px-1 py-2.5 transition-colors duration-150 sm:py-3.5 ${containerClass}`}
          >
            <span className={`font-mono-num text-[18px] leading-[22px] font-medium ${valClass}`}>
              {val}
            </span>
            <span className={`font-mono-num mt-1 text-[11px] leading-[16px] font-medium tracking-[0.3px] ${idxClass}`}>
              {indexLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}
