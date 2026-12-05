"use client";

import { ArrowRight, Download } from "lucide-react";
import { buildAuthorizedLearningReportMarkdown } from "@/lib/report-export";
import {
  MISCONCEPTION_LABELS,
  type TutorPublicState,
  type UnderstandingLabel,
  type UnderstandingSummary,
} from "@/lib/tutor-schemas";

interface UnderstandingSummaryPanelProps {
  summary: UnderstandingSummary;
  tutorState: TutorPublicState;
}

const RUBRIC_TIERS: readonly UnderstandingLabel[] = [
  "Getting Started",
  "Developing",
  "Demonstrated Understanding",
];

export function UnderstandingSummaryPanel({
  summary,
  tutorState,
}: UnderstandingSummaryPanelProps) {
  const handleDownloadReport = () => {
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
  };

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

        <button
          type="button"
          onClick={handleDownloadReport}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-3 py-1.5 text-xs font-medium text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download Learning Report
        </button>
      </div>
    </section>
  );
}
