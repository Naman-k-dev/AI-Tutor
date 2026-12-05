"use client";

import { useState } from "react";
import { ArrowRight, Download, Printer } from "lucide-react";
import { CONCEPT_CARD } from "@/lib/concept-card";
import { buildAuthorizedLearningReportMarkdown } from "@/lib/report-export";
import {
  CHECKPOINT_IDS,
  CHECKPOINT_STATUS_LABELS,
  MISCONCEPTION_LABELS,
  type TutorPublicState,
  type UnderstandingLabel,
  type UnderstandingSummary,
} from "@/lib/tutor-schemas";

interface UnderstandingSummaryPanelProps {
  summary: UnderstandingSummary;
  tutorState: TutorPublicState;
  onActionNotice?: (notice: string) => void;
}

const RUBRIC_TIERS: readonly UnderstandingLabel[] = [
  "Getting Started",
  "Developing",
  "Demonstrated Understanding",
];

export function UnderstandingSummaryPanel({
  summary,
  tutorState,
  onActionNotice,
}: UnderstandingSummaryPanelProps) {
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  const handleDownloadReport = () => {
    if (!tutorState.completed || (summary.runId && summary.runId !== tutorState.runId)) {
      return;
    }
    const markdown = buildAuthorizedLearningReportMarkdown(tutorState);
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `midway-learning-report-${tutorState.runId.slice(0, 8)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const msg = "Report download started.";
    setDownloadFeedback(msg);
    onActionNotice?.(msg);
  };

  const handlePrintReport = () => {
    if (typeof window === "undefined" || typeof window.print !== "function") {
      const msg = "Print is unavailable in this browser.";
      setDownloadFeedback(msg);
      onActionNotice?.(msg);
      return;
    }
    window.print();
    onActionNotice?.("Print dialog opened for report / Save as PDF.");
  };

  const checkpointStates = summary.checkpointStates ?? tutorState.checkpointStates;
  const labelMap = new Map(
    CONCEPT_CARD.requiredExplanations.map((c) => [c.id, c.label])
  );

  return (
    <section
      aria-label="Understanding Summary"
      className="flex flex-col gap-4 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-secondary)]">
          UNDERSTANDING ASSESSMENT
        </span>

        {/* 3-Tier Rubric Scale (Strictly Deterministic, No Percentages) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {RUBRIC_TIERS.map((tier) => {
            const active = summary.label === tier;
            return (
              <span
                key={tier}
                className={`rounded border px-2 py-1 text-xs font-medium ${
                  active
                    ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                    : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)]"
                }`}
              >
                {tier}
              </span>
            );
          })}
        </div>
      </div>

      <h3
        data-testid="understanding-label"
        className="font-serif-editorial text-[30px] leading-[36px] text-[var(--mw-on-surface)] sm:text-[36px] sm:leading-[42px]"
      >
        {summary.label}
      </h3>

      <p className="text-[14px] leading-[21px] text-[var(--mw-on-surface-variant)]">
        {summary.reason}
      </p>

      {checkpointStates && (
        <div className="flex flex-col gap-1.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-3 text-xs">
          <span className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
            Learner-Demonstrated Evidence ({summary.demonstratedCheckpoints.length}/5)
          </span>
          <div className="grid gap-1 sm:grid-cols-2">
            {CHECKPOINT_IDS.map((cpId) => {
              const cp = checkpointStates[cpId];
              return (
                <div
                  key={cpId}
                  className="flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="text-[var(--mw-on-surface)]">
                    {labelMap.get(cpId) ?? cpId}
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      cp.status === "demonstrated"
                        ? "text-[var(--mw-success)]"
                        : cp.status === "incorrect" || cp.status === "contradicted"
                          ? "text-[var(--mw-error-fg)]"
                          : "text-[var(--mw-on-surface-muted)]"
                    }`}
                  >
                    {CHECKPOINT_STATUS_LABELS[cp.status]}
                  </span>
                </div>
              );
            })}
          </div>
          {summary.solutionRevealed && (
            <span className="text-[11px] italic text-[var(--mw-on-surface-muted)]">
              Note: Tutor-revealed worked solution is separate from independently demonstrated checkpoints above.
            </span>
          )}
        </div>
      )}

      {((summary.correctedMisconceptions?.length ?? 0) > 0 ||
        summary.unresolvedMisconceptions.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {summary.correctedMisconceptions?.map((m) => (
            <span
              key={`summary-corrected-${m}`}
              className="rounded border border-[var(--mw-primary)] bg-[var(--mw-primary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--mw-on-primary-container)]"
            >
              Corrected: {MISCONCEPTION_LABELS[m]}
            </span>
          ))}
          {summary.unresolvedMisconceptions.map((m) => (
            <span
              key={`summary-unresolved-${m}`}
              className="rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--mw-on-surface-muted)]"
            >
              Unresolved: {MISCONCEPTION_LABELS[m]}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end justify-between gap-3 border-t border-[var(--mw-outline-variant)] pt-3.5">
        <div className="flex flex-1 items-start gap-2.5">
          <ArrowRight
            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mw-secondary)]"
            aria-hidden="true"
          />
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-[var(--mw-on-surface)]">
              Personalized Next Step
            </span>
            <span className="text-[13px] leading-[18px] text-[var(--mw-on-surface-muted)]">
              {summary.nextStep}
            </span>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintReport}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-3 py-1.5 text-xs font-medium text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            Print / Save as PDF
          </button>

          <button
            type="button"
            onClick={handleDownloadReport}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-3 py-1.5 text-xs font-medium text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download Learning Report
          </button>
        </div>
      </div>

      {downloadFeedback && (
        <div
          role="status"
          className="no-print font-mono-num text-[11px] text-[var(--mw-secondary)]"
        >
          {downloadFeedback}
        </div>
      )}
    </section>
  );
}
