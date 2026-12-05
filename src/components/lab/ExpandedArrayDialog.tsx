"use client";

import React, { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import {
  ArrayFallback2D,
  type LearnerArrayDraft,
} from "@/components/lab/ArrayFallback2D";
import type { ReplayStep } from "@/lib/tutor-schemas";

interface ExpandedArrayDialogProps {
  open: boolean;
  onClose: () => void;
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
  replayStep: ReplayStep | null;
  completedFoundIndex: number | null;
  activeTutoring: boolean;
  draft: LearnerArrayDraft;
  onChangeDraft: (next: LearnerArrayDraft) => void;
  onInsertDraftToComposer: (summary: string) => void;
  isReplayView: boolean;
  replayIndex: number;
  replayStepsLength: number;
  onPrevReplay?: () => void;
  onNextReplay?: () => void;
}

export function ExpandedArrayDialog({
  open,
  onClose,
  restoreFocusRef,
  replayStep,
  completedFoundIndex,
  activeTutoring,
  draft,
  onChangeDraft,
  onInsertDraftToComposer,
  isReplayView,
  replayIndex,
  replayStepsLength,
  onPrevReplay,
  onNextReplay,
}: ExpandedArrayDialogProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      prevOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      closeBtnRef.current?.focus();

      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener("keydown", onKey);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener("keydown", onKey);
      };
    } else if (prevOpenRef.current) {
      prevOpenRef.current = false;
      restoreFocusRef?.current?.focus?.();
    }
  }, [open, onClose, restoreFocusRef]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expanded-array-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col gap-4 overflow-y-auto rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-low)] p-5 text-[var(--mw-on-surface)] shadow-2xl sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--mw-outline-variant)] pb-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h2
              id="expanded-array-title"
              className="font-serif-editorial text-[26px] leading-[32px] text-[var(--mw-on-surface)]"
            >
              {isReplayView ? "Worked Solution · Expanded View" : "Sorted Array · Expanded View"}
            </h2>
            <span className="font-mono-num text-[13px] text-[var(--mw-secondary)]">
              TARGET: 31
            </span>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Exit expanded array view"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-3 py-1.5 text-xs font-medium text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Expanded View
          </button>
        </div>

        <ArrayFallback2D
          replayStep={replayStep}
          completedFoundIndex={completedFoundIndex}
          activeTutoring={activeTutoring}
          draft={draft}
          onChangeDraft={onChangeDraft}
          onInsertDraftToComposer={(summary) => {
            onInsertDraftToComposer(summary);
            onClose();
          }}
        />

        {isReplayView && replayStep && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-3.5">
            <div className="flex flex-col gap-1">
              <span className="font-mono-num text-xs font-medium text-[var(--mw-secondary)]">
                STEP {replayIndex + 1} / {replayStepsLength} · LOW={replayStep.low} · MID=
                {replayStep.mid} ({replayStep.midValue}) · HIGH={replayStep.high}
              </span>
              <p className="text-[13px] leading-[19px] text-[var(--mw-on-surface)]">
                {replayStep.explanation}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrevReplay}
                disabled={replayIndex === 0}
                aria-label="Previous step in expanded view"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onNextReplay}
                disabled={replayIndex >= replayStepsLength - 1}
                aria-label="Next step in expanded view"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
