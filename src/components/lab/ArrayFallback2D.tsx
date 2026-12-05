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
          "bg-[var(--mw-surface-container)] border-[var(--mw-outline-variant)]";
        let valClass = "text-[var(--mw-on-surface)]";
        let idxClass = "text-[var(--mw-on-surface-muted)]";

        if (isFoundInReplay || isFoundInSummary || isMid) {
          containerClass =
            "bg-[var(--mw-secondary-container)] border-[var(--mw-secondary)]";
          valClass = "text-[var(--mw-on-secondary-container)]";
          idxClass = "text-[var(--mw-secondary)]";
        } else if (isBoundary) {
          containerClass =
            "bg-[var(--mw-surface-container)] border-[var(--mw-primary)]";
          valClass = "text-[var(--mw-on-surface)]";
          idxClass = "text-[var(--mw-primary)]";
        } else if (isInRange) {
          containerClass =
            "bg-[var(--mw-surface-container)] border-[var(--mw-outline)]";
          valClass = "text-[var(--mw-on-surface)]";
          idxClass = "text-[var(--mw-on-surface-muted)]";
        } else if (isEliminated) {
          containerClass =
            "bg-[var(--mw-surface)] border-[var(--mw-outline-variant)] opacity-55";
          valClass = "text-[var(--mw-on-surface-muted)]";
          idxClass = "text-[var(--mw-on-surface-muted)]";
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
            <span
              className={`font-mono-num text-[18px] leading-[22px] font-medium ${valClass}`}
            >
              {val}
            </span>
            <span
              className={`font-mono-num mt-1 text-[11px] leading-[16px] font-medium tracking-[0.3px] ${idxClass}`}
            >
              {indexLabel}
            </span>
          </div>
        );
      })}
    </div>
  );
}
