"use client";

import { CheckCircle2, AlertTriangle, RotateCcw, Compass } from "lucide-react";
import { CONCEPT_CARD } from "@/lib/concept-card";
import {
  MISCONCEPTION_LABELS,
  type UnderstandingSummary,
} from "@/lib/tutor-schemas";

interface UnderstandingSummaryPanelProps {
  summary: UnderstandingSummary;
  onStartNewRun: () => void;
  isStarting: boolean;
}

export function UnderstandingSummaryPanel({
  summary,
  onStartNewRun,
  isStarting,
}: UnderstandingSummaryPanelProps) {
  const badgeStyle =
    summary.label === "Demonstrated Understanding"
      ? "border-[#7FA8A3]/70 bg-[#7FA8A3]/15 text-[#F0E5C8]"
      : summary.label === "Developing"
        ? "border-[#C9D4B8]/60 bg-[#C9D4B8]/10 text-[#F0E5C8]"
        : "border-[#9BA490]/40 bg-[#20251D] text-[#F0E5C8]";

  const checkpointLabelMap = new Map<string, string>(
    CONCEPT_CARD.requiredExplanations.map((c) => [c.id, c.label])
  );

  return (
    <section
      aria-label="Understanding Summary"
      className="border-t border-[#C9D4B8]/20 bg-[#20251D]/65 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C9D4B8]/12 pb-3">
        <div>
          <p className="font-mono-num text-[11px] uppercase tracking-wider text-[#9BA490]">
            Understanding Assessment
          </p>
          <span
            data-testid="understanding-label"
            className={`font-serif-editorial mt-1 inline-block border px-3 py-0.5 text-lg tracking-wide ${badgeStyle}`}
          >
            {summary.label}
          </span>
        </div>

        <div className="font-mono-num flex items-center gap-3 text-xs text-[#9BA490]">
          <span>Turns: {summary.turnsUsed} / 3</span>
          <span>Hints: {summary.hintsUsed}</span>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[#F0E5C8]/95">
        {summary.reason}
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="font-mono-num mb-2 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#7FA8A3]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Demonstrated
          </p>
          {summary.demonstratedCheckpoints.length === 0 ? (
            <p className="text-xs text-[#9BA490]">
              None independently demonstrated before completion.
            </p>
          ) : (
            <ul className="space-y-1 text-xs text-[#F0E5C8]/90">
              {summary.demonstratedCheckpoints.map((cp) => (
                <li key={cp}>· {checkpointLabelMap.get(cp) ?? cp}</li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <p className="font-mono-num mb-2 flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#C9D4B8]">
            <AlertTriangle className="h-3.5 w-3.5" />
            Unresolved Gaps
          </p>
          {summary.unresolvedMisconceptions.length === 0 ? (
            <p className="text-xs text-[#9BA490]">None observed.</p>
          ) : (
            <ul className="space-y-1 text-xs text-[#F0E5C8]/90">
              {summary.unresolvedMisconceptions.map((m) => (
                <li key={m}>· {MISCONCEPTION_LABELS[m]}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 border-l-2 border-[#7FA8A3] pl-3">
        <p className="font-mono-num flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-[#7FA8A3]">
          <Compass className="h-3.5 w-3.5" />
          Recommended Next Step
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[#F0E5C8]/90">
          {summary.nextStep}
        </p>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onStartNewRun}
          disabled={isStarting}
          className="inline-flex items-center gap-2 bg-[#F0E5C8] px-4 py-2 text-xs font-medium text-[#0F110D] transition hover:bg-[#C9D4B8] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Start New Run
        </button>
      </div>
    </section>
  );
}
