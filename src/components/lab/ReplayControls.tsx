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
      className="border-t border-[#C9D4B8]/15 bg-[#20251D]/70 p-3.5"
      role="region"
      aria-label="Post-Run Reasoning Replay Controls"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="font-mono-num text-xs font-medium uppercase tracking-wider text-[#7FA8A3]">
            Reasoning Replay
          </span>
          <span className="font-mono-num bg-[#0F110D] px-2 py-0.5 text-xs text-[#9BA490]">
            Step {currentIndex + 1} / {steps.length}
          </span>
          <span className="font-mono-num text-xs text-[#9BA490]">
            Inspected: {current.inspectedCount}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onPrev}
            disabled={currentIndex === 0}
            aria-label="Previous replay step"
            className="inline-flex h-8 items-center gap-1 border border-[#C9D4B8]/20 bg-[#0F110D] px-2.5 text-xs font-medium text-[#F0E5C8] transition hover:border-[#C9D4B8]/45 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause replay" : "Play replay"}
            className="inline-flex h-8 items-center gap-1 border border-[#7FA8A3]/60 bg-[#7FA8A3]/15 px-3 text-xs font-medium text-[#F0E5C8] transition hover:bg-[#7FA8A3]/25"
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
            className="inline-flex h-8 items-center gap-1 border border-[#C9D4B8]/20 bg-[#0F110D] px-2.5 text-xs font-medium text-[#F0E5C8] transition hover:border-[#C9D4B8]/45 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onResetReplay}
            aria-label="Restart replay from step 1"
            className="inline-flex h-8 items-center gap-1 border border-[#C9D4B8]/20 bg-[#0F110D] px-2.5 text-xs font-medium text-[#9BA490] transition hover:border-[#C9D4B8]/45 hover:text-[#F0E5C8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-2.5 text-sm leading-relaxed text-[#F0E5C8]/90">
        {current.explanation}
      </p>
    </div>
  );
}
