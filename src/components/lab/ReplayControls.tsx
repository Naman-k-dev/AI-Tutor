"use client";

import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ReplayControlsProps {
  steps: ReplayStep[];
  currentIndex: number;
  isPlaying: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onResetReplay: () => void;
}

export function ReplayControls({
  steps,
  currentIndex,
  isPlaying,
  onPrev,
  onNext,
  onTogglePlay,
  onResetReplay,
}: ReplayControlsProps) {
  const current = steps[currentIndex];
  if (!current) return null;

  return (
    <div
      className="rounded-lg border border-slate-700/60 bg-[#111C2D] p-3.5"
      role="region"
      aria-label="Post-Run Reasoning Replay Controls"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#5EEAD4]">
            Reasoning Replay
          </span>
          <span className="font-mono-num rounded bg-[#080D17] px-2 py-0.5 text-xs text-[#94A3B8]">
            Step {currentIndex + 1} / {steps.length}
          </span>
          <span className="font-mono-num text-xs text-[#94A3B8]">
            Inspected: {current.inspectedCount}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={currentIndex === 0}
            aria-label="Previous replay step"
            className="inline-flex h-8 items-center gap-1 rounded border border-slate-700 bg-[#080D17] px-2.5 text-xs font-medium text-[#F1F5F9] transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause replay" : "Play replay"}
            className="inline-flex h-8 items-center gap-1 rounded border border-[#5EEAD4]/50 bg-[#5EEAD4]/10 px-3 text-xs font-medium text-[#5EEAD4] transition hover:bg-[#5EEAD4]/20"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                Replay
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={currentIndex >= steps.length - 1}
            aria-label="Next replay step"
            className="inline-flex h-8 items-center gap-1 rounded border border-slate-700 bg-[#080D17] px-2.5 text-xs font-medium text-[#F1F5F9] transition hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onResetReplay}
            aria-label="Restart replay from step 1"
            className="inline-flex h-8 items-center gap-1 rounded border border-slate-700 bg-[#080D17] px-2.5 text-xs font-medium text-[#94A3B8] transition hover:border-slate-500 hover:text-[#F1F5F9]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-[#F1F5F9]">
        {current.explanation}
      </p>
    </div>
  );
}
