"use client";

import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from "lucide-react";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ReplayControlsProps {
  steps: ReplayStep[];
  currentIndex: number;
  isPlaying: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSelectStep: (index: number) => void;
  onTogglePlay: () => void;
  onResetReplay: () => void;
}

export function ReplayControls({
  steps,
  currentIndex,
  isPlaying,
  onPrev,
  onNext,
  onSelectStep,
  onTogglePlay,
  onResetReplay,
}: ReplayControlsProps) {
  const current = steps[currentIndex];
  if (!current) return null;

  return (
    <div
      className="flex flex-col gap-4"
      role="region"
      aria-label="Post-Run Reasoning Replay Controls"
    >
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#2D3229] bg-[#20251D] p-3.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={currentIndex === 0}
            aria-label="Previous replay step"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[#2D3229] bg-[#0F110D] text-[#C9D4B8] transition-colors hover:bg-[#2D3229] hover:text-[#F0E5C8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onNext}
            disabled={currentIndex >= steps.length - 1}
            aria-label="Next replay step"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[#2D3229] bg-[#0F110D] text-[#C9D4B8] transition-colors hover:bg-[#2D3229] hover:text-[#F0E5C8] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause replay" : "Play replay"}
            className="inline-flex h-9 items-center gap-1.5 rounded border border-[#5D6258] bg-[#0F110D] px-3 text-xs font-medium text-[#F0E5C8] transition-colors hover:bg-[#2D3229]"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 text-[#7FA8A3]" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[#7FA8A3]" />
                Replay
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onResetReplay}
            aria-label="Restart replay from step 1"
            className="inline-flex h-9 w-9 items-center justify-center rounded border border-[#2D3229] bg-[#0F110D] text-[#A8ADA1] transition-colors hover:bg-[#2D3229] hover:text-[#F0E5C8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-mono-num mr-2 text-xs text-[#A8ADA1]">
            Step {currentIndex + 1} / {steps.length}
          </span>
          {steps.map((s, idx) => {
            const active = idx === currentIndex;
            return (
              <button
                key={s.iteration}
                type="button"
                onClick={() => onSelectStep(idx)}
                className={`font-mono-num rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-[#7FA8A3] bg-[#0A3633] text-[#C0EBE5]"
                    : "border-[#2D3229] bg-[#0F110D] text-[#A8ADA1] hover:text-[#F0E5C8]"
                }`}
              >
                Step {idx + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step-by-Step Reasoning Trace */}
      <div className="flex flex-col gap-1.5 rounded border border-[#5D6258] bg-[#20251D] p-4">
        <span className="font-mono-num text-xs font-medium uppercase tracking-[0.3px] text-[#7FA8A3]">
          STEP {current.iteration} · INTERVAL [{current.low}..{current.high}] ·
          INSPECTED: {current.inspectedCount}
        </span>
        <p className="text-[14px] leading-[21px] text-[#F0E5C8]">
          {current.explanation}
        </p>
      </div>

      {/* 3-Column Step Summary */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {steps.map((s, idx) => {
          const active = idx === currentIndex;
          const opText =
            s.comparison === "lt"
              ? `${s.midValue} < 31 → low = ${s.nextLow}`
              : s.comparison === "gt"
                ? `${s.midValue} > 31 → high = ${s.nextHigh}`
                : `${s.midValue} == 31 → Found`;
          return (
            <button
              key={s.iteration}
              type="button"
              onClick={() => onSelectStep(idx)}
              className={`flex flex-col gap-1 rounded border p-3 text-left transition-colors ${
                active
                  ? "border-[#7FA8A3] bg-[#0A3633]"
                  : "border-[#2D3229] bg-[#0F110D] hover:border-[#5D6258]"
              }`}
            >
              <span
                className={`font-mono-num text-xs font-medium ${
                  active ? "text-[#7FA8A3]" : "text-[#A8ADA1]"
                }`}
              >
                STEP {s.iteration}
              </span>
              <span
                className={`font-mono-num text-xs ${
                  active ? "text-[#C0EBE5]" : "text-[#F0E5C8]"
                }`}
              >
                [{s.low}..{s.high}] mid={s.mid} ({s.midValue})
              </span>
              <span
                className={`text-[13px] ${
                  active ? "text-[#C0EBE5]" : "text-[#A8ADA1]"
                }`}
              >
                {opText}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
