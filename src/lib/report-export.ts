import { CONCEPT_CARD, PRACTICE_ARRAY, PRACTICE_TARGET } from "@/lib/concept-card";
import {
  CHECKPOINT_IDS,
  CHECKPOINT_STATUS_LABELS,
  MISCONCEPTION_LABELS,
  type CheckpointStatesMap,
  type TutorPublicState,
} from "@/lib/tutor-schemas";

function buildReportCheckpointStates(
  state: TutorPublicState
): CheckpointStatesMap {
  if (state.summary?.checkpointStates) {
    return state.summary.checkpointStates;
  }
  if (state.checkpointStates) {
    return state.checkpointStates;
  }
  const demo = new Set(
    state.summary?.demonstratedCheckpoints ?? state.demonstratedCheckpoints
  );
  const result = {} as CheckpointStatesMap;
  for (const cp of CHECKPOINT_IDS) {
    result[cp] = demo.has(cp)
      ? { status: "demonstrated", evidenceQuote: null, misconception: null }
      : { status: "incomplete", evidenceQuote: null, misconception: null };
  }
  return result;
}

export function buildAuthorizedLearningReportMarkdown(
  state: TutorPublicState,
  options?: { generatedAt?: string }
): string {
  if (!state.completed || !state.summary) {
    throw new Error("Learning report is only available after run completion.");
  }
  if (state.summary.runId && state.summary.runId !== state.runId) {
    throw new Error("Summary run does not match the active tutoring run.");
  }

  const checkpointStates = buildReportCheckpointStates(state);
  const checkpointMap = new Map<string, string>(
    CONCEPT_CARD.requiredExplanations.map((c) => [c.id, c.label])
  );

  const demonstratedCheckpoints = CHECKPOINT_IDS.filter(
    (id) => checkpointStates[id].status === "demonstrated"
  );

  const checkpointLines = CHECKPOINT_IDS.map((id) => {
    const label = checkpointMap.get(id) ?? id;
    const cpState = checkpointStates[id];
    const statusText = CHECKPOINT_STATUS_LABELS[cpState.status];
    const quoteText =
      cpState.status === "demonstrated" && cpState.evidenceQuote
        ? ` — Evidence: "${cpState.evidenceQuote.replace(/\s+/g, " ").trim()}"`
        : "";
    const misconceptionText =
      cpState.status !== "demonstrated" && cpState.misconception
        ? ` (${MISCONCEPTION_LABELS[cpState.misconception]})`
        : "";
    return `- **${label}:** ${statusText}${misconceptionText}${quoteText}`;
  }).join("\n");

  const demonstratedLines =
    demonstratedCheckpoints.length > 0
      ? demonstratedCheckpoints
          .map((id) => {
            const label = checkpointMap.get(id) ?? id;
            const quote = checkpointStates[id].evidenceQuote;
            return quote
              ? `- ${label} — "${quote.replace(/\s+/g, " ").trim()}"`
              : `- ${label}`;
          })
          .join("\n")
      : "- None independently demonstrated by learner before completion.";

  const correctedList = state.summary.correctedMisconceptions ?? [];
  const correctedLines =
    correctedList.length > 0
      ? correctedList
          .map((m) => `- ${MISCONCEPTION_LABELS[m]} (corrected by learner)`)
          .join("\n")
      : "- None.";

  const gapLines =
    state.summary.unresolvedMisconceptions.length > 0
      ? state.summary.unresolvedMisconceptions
          .map((m) => `- ${MISCONCEPTION_LABELS[m]}`)
          .join("\n")
      : "- None observed.";

  const timestampLine =
    options?.generatedAt ?? new Date().toLocaleString();

  const lines: string[] = [
    "# MIDWAY — Learning Outcome Report",
    "",
    "**Tagline:** Discover, Don't Memorize. Every answer begins with a better question.",
    `**Generated (Local):** ${timestampLine}`,
    `**Run ID:** ${state.runId.slice(0, 8)}`,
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
    "## Learner-Demonstrated Reasoning vs. Assessment Status",
    checkpointLines,
    "",
    "### Independently Demonstrated Checkpoints",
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

  // Include worked solution ONLY if authorized in state, cleanly separated from learner reasoning
  if (state.solutionRevealed && state.canonicalExplanation) {
    lines.push(
      "",
      "## Authorized Worked Solution (Tutor-Revealed, Not Learner-Demonstrated)",
      state.canonicalExplanation
    );
  }

  if (state.replayTrace && state.replayTrace.length > 0) {
    lines.push("", "## Authorized Trace Steps");
    for (const step of state.replayTrace) {
      const cleanedExplanation = step.explanation.replace(
        /^Iteration\s+\d+:\s*/i,
        ""
      );
      lines.push(`- **Iteration ${step.iteration}:** ${cleanedExplanation}`);
    }
  }

  return lines.join("\n");
}
