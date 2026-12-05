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
      ? "border-[#5EEAD4]/60 bg-[#5EEAD4]/15 text-[#5EEAD4]"
      : summary.label === "Developing"
        ? "border-[#FBBF24]/60 bg-[#FBBF24]/15 text-[#FBBF24]"
        : "border-slate-500/60 bg-slate-700/30 text-[#F1F5F9]";

  const checkpointLabelMap = new Map<string, string>(
    CONCEPT_CARD.requiredExplanations.map((c) => [c.id, c.label])
  );

  return (
    <section
      aria-label="Understanding Summary"
      className="rounded-lg border border-slate-700/70 bg-[#111C2D] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/50 pb-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
            Understanding Assessment
          </p>
          <span
            data-testid="understanding-label"
            className={`mt-1.5 inline-block rounded border px-2.5 py-1 text-sm font-semibold ${badgeStyle}`}
          >
            {summary.label}
          </span>
        </div>

        <div className="font-mono-num flex items-center gap-3 text-xs text-[#94A3B8]">
          <span>Turns: {summary.turnsUsed} / 3</span>
          <span>Hints: {summary.hintsUsed}</span>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-[#F1F5F9]">
        {summary.reason}
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded border border-slate-700/50 bg-[#080D17] p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5EEAD4]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Demonstrated Checkpoints
          </p>
          {summary.demonstratedCheckpoints.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">
              None independently demonstrated before completion.
            </p>
          ) : (
            <ul className="space-y-1 text-xs text-[#F1F5F9]">
              {summary.demonstratedCheckpoints.map((cp) => (
                <li key={cp}>• {checkpointLabelMap.get(cp) ?? cp}</li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded border border-slate-700/50 bg-[#080D17] p-3">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
            <AlertTriangle className="h-3.5 w-3.5" />
            Unresolved Misconceptions
          </p>
          {summary.unresolvedMisconceptions.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">None observed.</p>
          ) : (
            <ul className="space-y-1 text-xs text-[#F1F5F9]">
              {summary.unresolvedMisconceptions.map((m) => (
                <li key={m}>• {MISCONCEPTION_LABELS[m]}</li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-4 rounded border border-[#5EEAD4]/30 bg-[#5EEAD4]/5 p-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#5EEAD4]">
          <Compass className="h-3.5 w-3.5" />
          Recommended Next Step
        </p>
        <p className="mt-1 text-xs leading-relaxed text-[#F1F5F9]">
          {summary.nextStep}
        </p>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="button"
          onClick={onStartNewRun}
          disabled={isStarting}
          className="inline-flex items-center gap-2 rounded bg-[#5EEAD4] px-4 py-2 text-xs font-semibold text-[#080D17] transition hover:bg-[#5EEAD4]/90 disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Start New Run
        </button>
      </div>
    </section>
  );
}
