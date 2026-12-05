"use client";

import { ArrowRight } from "lucide-react";
import type { UnderstandingLabel, UnderstandingSummary } from "@/lib/tutor-schemas";

interface UnderstandingSummaryPanelProps {
  summary: UnderstandingSummary;
}

const RUBRIC_TIERS: readonly UnderstandingLabel[] = [
  "Getting Started",
  "Developing",
  "Demonstrated Understanding",
];

export function UnderstandingSummaryPanel({
  summary,
}: UnderstandingSummaryPanelProps) {
  return (
    <section
      aria-label="Understanding Summary"
      className="flex flex-col gap-4 rounded border border-[#5D6258] bg-[#20251D] p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#7FA8A3]">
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
                    ? "border-[#C9D4B8] bg-[#C9D4B8] text-[#151E0C]"
                    : "border-[#2D3229] bg-[#0F110D] text-[#A8ADA1]"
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
        className="font-serif-editorial text-[30px] leading-[36px] text-[#F0E5C8] sm:text-[36px] sm:leading-[42px]"
      >
        {summary.label}
      </h3>

      <p className="text-[14px] leading-[21px] text-[#C9D4B8]">
        {summary.reason}
      </p>

      <div className="flex items-start gap-2.5 border-t border-[#2D3229] pt-3.5">
        <ArrowRight
          className="mt-0.5 h-4 w-4 shrink-0 text-[#7FA8A3]"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-[#F0E5C8]">
            Personalized Next Step
          </span>
          <span className="text-[13px] leading-[18px] text-[#A8ADA1]">
            {summary.nextStep}
          </span>
        </div>
      </div>
    </section>
  );
}
