"use client";

import React from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ReplayControlsProps {
  steps: ReplayStep[];
  currentIndex: number;
  isPlaying: boolean;
  playbackSpeed: 0.5 | 1 | 2;
  narrationEnabled?: boolean;
  isNarrating?: boolean;
  onToggleNarration?: () => void;
  onStopNarration?: () => void;
  onChangeSpeed: (speed: 0.5 | 1 | 2) => void;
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
  playbackSpeed,
  narrationEnabled = false,
  isNarrating = false,
  onToggleNarration,
  onStopNarration,
  onChangeSpeed,
  onPrev,
  onNext,
  onSelectStep,
  onTogglePlay,
  onResetReplay,
}: ReplayControlsProps) {
  const current = steps[currentIndex];
  if (!current) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onPrev();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onNext();
    }
  };

  return (
    <div
      className="flex flex-col gap-3.5"
      role="region"
      aria-label="Post-Run Reasoning Replay Controls"
      onKeyDown={handleKeyDown}
    >
      <div className="flex flex-col gap-3 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPrev}
              disabled={currentIndex === 0}
              aria-label="Previous replay step"
              title="Previous iteration (Left arrow)"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-variant)] transition-colors hover:bg-[var(--mw-surface-high)] hover:text-[var(--mw-on-surface)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onNext}
              disabled={currentIndex >= steps.length - 1}
              aria-label="Next replay step"
              title="Next iteration (Right arrow)"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-variant)] transition-colors hover:bg-[var(--mw-surface-high)] hover:text-[var(--mw-on-surface)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pause replay" : "Play replay"}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-3 text-xs font-medium text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)]"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 text-[var(--mw-secondary)]" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-[var(--mw-secondary)]" />
                  Replay
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onResetReplay}
              aria-label="Restart replay from step 1"
              title="Restart replay"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)] transition-colors hover:bg-[var(--mw-surface-high)] hover:text-[var(--mw-on-surface)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <div
              className="flex items-center gap-1 border-l border-[var(--mw-outline-variant)] pl-2"
              role="group"
              aria-label="Playback speed"
            >
              {([0.5, 1, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onChangeSpeed(spd)}
                  className={`font-mono-num cursor-pointer rounded border px-1.5 py-1 text-[11px] transition-colors ${
                    playbackSpeed === spd
                      ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] text-[var(--mw-on-secondary-container)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>

            {onToggleNarration && (
              <div className="flex items-center gap-1 border-l border-[var(--mw-outline-variant)] pl-2">
                <button
                  type="button"
                  onClick={onToggleNarration}
                  aria-pressed={narrationEnabled}
                  aria-label={
                    narrationEnabled
                      ? "Disable replay narration"
                      : "Enable replay narration"
                  }
                  className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded border px-2 text-[11px] font-medium transition-colors ${
                    narrationEnabled
                      ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] text-[var(--mw-on-secondary-container)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                  }`}
                >
                  {narrationEnabled ? (
                    <Volume2 className="h-3.5 w-3.5" />
                  ) : (
                    <VolumeX className="h-3.5 w-3.5" />
                  )}
                  <span>{narrationEnabled ? "Narrate On" : "Narrate Off"}</span>
                </button>
                {isNarrating && onStopNarration && (
                  <button
                    type="button"
                    onClick={onStopNarration}
                    aria-label="Stop replay narration"
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-2 text-[11px] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                  >
                    <Square className="h-3 w-3" />
                    Stop
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="font-mono-num mr-1 text-xs text-[var(--mw-on-surface-muted)]">
              Step {currentIndex + 1} / {steps.length}
            </span>
            {steps.map((s, idx) => {
              const active = idx === currentIndex;
              return (
                <button
                  key={s.iteration}
                  type="button"
                  onClick={() => onSelectStep(idx)}
                  className={`font-mono-num cursor-pointer rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] text-[var(--mw-on-secondary-container)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                  }`}
                >
                  Step {idx + 1}
                </button>
              );
            })}
          </div>
        </div>

        {/* Timeline Scrubber */}
        {steps.length > 1 && (
          <label className="flex items-center gap-3 text-[11px] text-[var(--mw-on-surface-muted)]">
            <span className="font-mono-num uppercase">Timeline</span>
            <input
              type="range"
              min={0}
              max={steps.length - 1}
              step={1}
              value={currentIndex}
              onChange={(e) => onSelectStep(Number(e.target.value))}
              aria-label="Replay timeline scrubber"
              className="h-1.5 flex-1 cursor-pointer accent-[var(--mw-secondary)]"
            />
          </label>
        )}
      </div>

      {/* Step-by-Step Reasoning Trace */}
      <div className="flex flex-col gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-4">
        <span className="font-mono-num text-xs font-medium uppercase tracking-[0.3px] text-[var(--mw-secondary)]">
          STEP {current.iteration} · INTERVAL [{current.low}..{current.high}] ·
          MID={current.mid} ({current.midValue}) · INSPECTED:{" "}
          {current.inspectedCount}
        </span>
        <p className="text-[14px] leading-[21px] text-[var(--mw-on-surface)]">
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
              className={`flex cursor-pointer flex-col gap-1 rounded border p-3 text-left transition-colors ${
                active
                  ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] hover:border-[var(--mw-outline)]"
              }`}
            >
              <span
                className={`font-mono-num text-xs font-medium ${
                  active
                    ? "text-[var(--mw-secondary)]"
                    : "text-[var(--mw-on-surface-muted)]"
                }`}
              >
                STEP {s.iteration}
              </span>
              <span
                className={`font-mono-num text-xs ${
                  active
                    ? "text-[var(--mw-on-secondary-container)]"
                    : "text-[var(--mw-on-surface)]"
                }`}
              >
                [{s.low}..{s.high}] mid={s.mid} ({s.midValue})
              </span>
              <span
                className={`text-[13px] ${
                  active
                    ? "text-[var(--mw-on-secondary-container)]"
                    : "text-[var(--mw-on-surface-muted)]"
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
