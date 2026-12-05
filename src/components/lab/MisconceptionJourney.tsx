"use client";

import React from "react";
import {
  MISCONCEPTION_LABELS,
  type TutorPublicState,
} from "@/lib/tutor-schemas";

interface MisconceptionJourneyProps {
  tutorState: TutorPublicState;
}

export function MisconceptionJourney({ tutorState }: MisconceptionJourneyProps) {
  if (!tutorState.completed || !tutorState.summary) {
    return null;
  }

  const turns = [1, 2, 3]
    .map((turnNum) => {
      const learnerMsg = tutorState.messages.find(
        (m) => m.role === "learner" && m.turnNumber === turnNum
      );
      const tutorMsg = tutorState.messages.find(
        (m) => m.role === "tutor" && m.turnNumber === turnNum
      );
      if (!learnerMsg && !tutorMsg) return null;
      return { turnNum, learnerMsg, tutorMsg };
    })
    .filter(
      (
        t
      ): t is {
        turnNum: number;
        learnerMsg: TutorPublicState["messages"][number] | undefined;
        tutorMsg: TutorPublicState["messages"][number] | undefined;
      } => t !== null
    );

  const corrected = tutorState.solutionRevealed
    ? []
    : (tutorState.summary.correctedMisconceptions ??
      tutorState.correctedMisconceptions ??
      []);
  const unresolved = tutorState.summary.unresolvedMisconceptions;

  return (
    <section
      aria-label="Misconception Journey Timeline"
      className="flex flex-col gap-3 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono-num text-[11px] font-medium uppercase tracking-wider text-[var(--mw-secondary)]">
          Misconception Journey · Turn Timeline
        </span>
        <span className="font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
          Final Assessment: {tutorState.summary.label}
        </span>
      </div>

      <ol className="flex flex-col gap-2">
        {turns.map(({ turnNum, learnerMsg, tutorMsg }) => {
          const actionLabel =
            tutorMsg?.action === "hint"
              ? `Progressive Hint ${tutorMsg.hintLevel ?? ""}`
              : tutorMsg?.action === "clarify"
                ? "Neutral Clarification"
                : tutorMsg?.action === "redirect"
                  ? "Neutral Redirect"
                  : tutorMsg?.action === "reveal"
                    ? "Tutor-Revealed Worked Solution"
                    : tutorMsg?.action === "complete"
                      ? "Completed Independently"
                      : "Response";
          return (
            <li
              key={turnNum}
              className="flex flex-col gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num font-medium text-[var(--mw-on-surface)]">
                  Turn {turnNum}
                </span>
                <span className="font-mono-num text-[11px] text-[var(--mw-secondary)]">
                  {actionLabel}
                </span>
              </div>
              {learnerMsg && (
                <p className="line-clamp-2 text-[12px] text-[var(--mw-on-surface-variant)]">
                  <strong className="font-medium">Learner:</strong>{" "}
                  {learnerMsg.content}
                </p>
              )}
              {tutorMsg && (
                <p className="line-clamp-2 text-[12px] text-[var(--mw-on-surface-muted)]">
                  <strong className="font-medium">Mentor:</strong>{" "}
                  {tutorMsg.content}
                </p>
              )}
            </li>
          );
        })}
      </ol>

      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--mw-outline-variant)] pt-2 text-[11px]">
        {corrected.length > 0 && (
          <span className="rounded border border-[var(--mw-primary)] bg-[var(--mw-primary-container)] px-2 py-0.5 text-[var(--mw-on-primary-container)]">
            Corrected by Learner:{" "}
            {corrected.map((m) => MISCONCEPTION_LABELS[m]).join(", ")}
          </span>
        )}
        {unresolved.length > 0 && (
          <span className="rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-2 py-0.5 text-[var(--mw-on-surface)]">
            Unresolved Gaps:{" "}
            {unresolved.map((m) => MISCONCEPTION_LABELS[m]).join(", ")}
          </span>
        )}
        {tutorState.solutionRevealed && (
          <span className="italic text-[var(--mw-on-surface-muted)]">
            Worked solution was revealed by tutor (does not resolve learner gaps automatically).
          </span>
        )}
      </div>
    </section>
  );
}
