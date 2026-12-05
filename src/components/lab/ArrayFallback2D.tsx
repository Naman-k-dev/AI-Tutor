"use client";

import React, { useRef, useState } from "react";
import { PRACTICE_ARRAY } from "@/lib/concept-card";
import type { ReplayStep } from "@/lib/tutor-schemas";

export interface LearnerArrayDraft {
  low: number | null;
  high: number | null;
  mid: number | null;
}

interface ArrayFallback2DProps {
  replayStep: ReplayStep | null;
  completedFoundIndex?: number | null;
  activeTutoring?: boolean;
  draft?: LearnerArrayDraft;
  onChangeDraft?: (next: LearnerArrayDraft) => void;
  onInsertDraftToComposer?: (summary: string) => void;
}

const EMPTY_DRAFT: LearnerArrayDraft = { low: null, high: null, mid: null };
const NOOP_DRAFT_CHANGE = () => {};

export function ArrayFallback2D({
  replayStep,
  completedFoundIndex = null,
  activeTutoring = false,
  draft = EMPTY_DRAFT,
  onChangeDraft = NOOP_DRAFT_CHANGE,
  onInsertDraftToComposer,
}: ArrayFallback2DProps) {
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const isInteractiveDraftMode =
    activeTutoring && replayStep === null && completedFoundIndex === null;

  const handleKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = (idx + 1) % PRACTICE_ARRAY.length;
      setSelectedIdx(next);
      btnRefs.current[next]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = (idx - 1 + PRACTICE_ARRAY.length) % PRACTICE_ARRAY.length;
      setSelectedIdx(prev);
      btnRefs.current[prev]?.focus();
    }
  };

  const hasDraftMarkers =
    draft.low !== null || draft.high !== null || draft.mid !== null;

  const formatDraftNote = (): string => {
    const parts: string[] = [];
    if (draft.low !== null) parts.push(`low=${draft.low}`);
    if (draft.high !== null) parts.push(`high=${draft.high}`);
    if (draft.mid !== null) {
      parts.push(`mid=${draft.mid} (value ${PRACTICE_ARRAY[draft.mid]})`);
    }
    return parts.join(", ");
  };

  return (
    <div
      className="flex flex-col gap-2"
      role="region"
      aria-label="Binary Search Array Representation"
    >
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-9 sm:gap-2">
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

          // Learner-proposed draft markers (active tutoring only; strictly neutral/non-spoiling)
          const isDraftLow = isInteractiveDraftMode && draft.low === idx;
          const isDraftHigh = isInteractiveDraftMode && draft.high === idx;
          const isDraftMid = isInteractiveDraftMode && draft.mid === idx;
          const isInDraftRange =
            isInteractiveDraftMode &&
            draft.low !== null &&
            draft.high !== null &&
            idx >= Math.min(draft.low, draft.high) &&
            idx <= Math.max(draft.low, draft.high);
          const isSelected = isInteractiveDraftMode && selectedIdx === idx;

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
          } else if (isSelected || isDraftMid || isDraftLow || isDraftHigh) {
            containerClass =
              "bg-[var(--mw-surface-container)] border-dashed border-[var(--mw-primary)]";
          } else if (isInDraftRange) {
            containerClass =
              "bg-[var(--mw-surface-container)] border-[var(--mw-outline)]";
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
          } else if (isInteractiveDraftMode) {
            const tags: string[] = [];
            if (isDraftLow) tags.push("L?");
            if (isDraftMid) tags.push("M?");
            if (isDraftHigh) tags.push("H?");
            if (tags.length > 0) indexLabel = `${idx} · ${tags.join("/")}`;
          }

          return (
            <button
              key={idx}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              disabled={!isInteractiveDraftMode}
              onClick={() =>
                setSelectedIdx((prev) => (prev === idx ? null : idx))
              }
              onKeyDown={(e) => handleKeyDown(idx, e)}
              aria-pressed={isSelected}
              aria-label={`Array index ${idx}, value ${val}`}
              className={`flex flex-col items-center justify-between rounded border px-1 py-2.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--mw-secondary)] sm:py-3.5 ${
                isInteractiveDraftMode ? "cursor-pointer" : "cursor-default"
              } ${containerClass}`}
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
            </button>
          );
        })}
      </div>

      {/* Learner Draft Scratchpad Toolbar (active tutoring only, zero automatic hints) */}
      {isInteractiveDraftMode && (selectedIdx !== null || hasDraftMarkers) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-dashed border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-3 py-2 text-[11px]">
          <span className="font-mono-num text-[var(--mw-on-surface-muted)]">
            {selectedIdx !== null
              ? `Selected index ${selectedIdx} (value ${PRACTICE_ARRAY[selectedIdx]}) · Learner Draft`
              : `Learner Draft: ${formatDraftNote()}`}
          </span>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedIdx !== null && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDraft({ ...draft, low: selectedIdx })
                  }
                  className="cursor-pointer rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                >
                  Mark Draft L
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDraft({ ...draft, mid: selectedIdx })
                  }
                  className="cursor-pointer rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                >
                  Mark Draft M
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onChangeDraft({ ...draft, high: selectedIdx })
                  }
                  className="cursor-pointer rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                >
                  Mark Draft H
                </button>
              </>
            )}

            {hasDraftMarkers && onInsertDraftToComposer && (
              <button
                type="button"
                onClick={() => onInsertDraftToComposer(formatDraftNote())}
                className="cursor-pointer rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-2 py-0.5 font-medium text-[var(--mw-secondary)] hover:bg-[var(--mw-surface-high)]"
              >
                Add to Composer
              </button>
            )}

            {hasDraftMarkers && (
              <button
                type="button"
                onClick={() =>
                  onChangeDraft({ low: null, high: null, mid: null })
                }
                className="cursor-pointer rounded border border-[var(--mw-outline-variant)] px-2 py-0.5 text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
              >
                Reset Markers
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
