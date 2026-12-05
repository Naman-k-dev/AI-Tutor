import { CONCEPT_CARD, PRACTICE_ARRAY, PRACTICE_TARGET } from "@/lib/concept-card";
import {
  MISCONCEPTION_LABELS,
  type TutorPublicState,
} from "@/lib/tutor-schemas";

export function buildAuthorizedLearningReportMarkdown(
  state: TutorPublicState
): string {
  if (!state.completed || !state.summary) {
    throw new Error("Learning report is only available after run completion.");
  }

  const checkpointMap = new Map<string, string>(
    CONCEPT_CARD.requiredExplanations.map((c) => [c.id, c.label])
  );

  const demonstratedLines =
    state.summary.demonstratedCheckpoints.length > 0
      ? state.summary.demonstratedCheckpoints
          .map((id) => `- ${checkpointMap.get(id) ?? id}`)
          .join("\n")
      : "- None independently demonstrated before completion.";

  const correctedLines =
    state.summary.correctedMisconceptions &&
    state.summary.correctedMisconceptions.length > 0
      ? state.summary.correctedMisconceptions
          .map((m) => `- ${MISCONCEPTION_LABELS[m]} (corrected by learner)`)
          .join("\n")
      : "- None.";

  const gapLines =
    state.summary.unresolvedMisconceptions.length > 0
      ? state.summary.unresolvedMisconceptions
          .map((m) => `- ${MISCONCEPTION_LABELS[m]}`)
          .join("\n")
      : "- None observed.";

  const lines: string[] = [
    "# MIDWAY — Learning Outcome Report",
    "",
    "**Tagline:** Discover, Don't Memorize. Every answer begins with a better question.",
    "",
    "## Practice Objective",
    `- **Topic:** ${CONCEPT_CARD.title}`,
    `- **Objective:** ${CONCEPT_CARD.learningObjective}`,
    `- **Practice Array:** [${PRACTICE_ARRAY.join(", ")}]`,
    `- **Target:** ${PRACTICE_TARGET}`,
    "",
    "## Understanding Assessment",
    `- **Understanding Label:** ${state.summary.label}`,
    `- **Turns Used:** ${state.summary.turnsUsed} / ${state.maxTurns}`,
    `- **Hints Used:** ${state.summary.hintsUsed} / ${state.maxHints}`,
    `- **Summary:** ${state.summary.reason}`,
    "",
    "## Demonstrated Reasoning Evidence",
    demonstratedLines,
    "",
    "## Corrected Misconceptions",
    correctedLines,
    "",
    "## Unresolved Reasoning Gaps",
    gapLines,
    "",
    "## Personalized Next Step",
    state.summary.nextStep,
  ];

  // Include worked solution ONLY if authorized in state
  if (state.solutionRevealed && state.canonicalExplanation) {
    lines.push("", "## Authorized Worked Solution", state.canonicalExplanation);
  }

  if (state.replayTrace && state.replayTrace.length > 0) {
    lines.push("", "## Authorized Trace Steps");
    for (const step of state.replayTrace) {
      lines.push(`- **Iteration ${step.iteration}:** ${step.explanation}`);
    }
  }

  return lines.join("\n");
}
