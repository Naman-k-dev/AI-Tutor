import {
  MAX_CLARIFICATIONS,
  MAX_HINTS,
  MAX_LEARNER_TURNS,
} from "@/lib/concept-card";
import {
  CANONICAL_EXPLANATION,
  CANONICAL_TRACE,
} from "@/lib/server/reference-solution";
import {
  CHECKPOINT_IDS,
  type ChatMessage,
  type CheckpointId,
  type CheckpointStatesMap,
  type MisconceptionCategory,
  type TutorAction,
  type TutorPublicState,
  type UnderstandingSummary,
  type VisualHintAid,
} from "@/lib/tutor-schemas";

export interface ServerSessionState {
  runId: string;
  turnCount: number;
  hintsUsed: number;
  clarificationUsed: boolean;
  completed: boolean;
  solutionRevealed: boolean;
  messages: ChatMessage[];
  demonstratedCheckpoints: CheckpointId[];
  checkpointStates?: CheckpointStatesMap;
  observedMisconceptions: MisconceptionCategory[];
  everObservedMisconceptions?: MisconceptionCategory[];
  visualHintAid: VisualHintAid | null;
  summary: UnderstandingSummary | null;
  processedSubmissionIds: string[];
  createdAt: number;
}

const ALWAYS_FORBIDDEN_PRE_REVEAL_PATTERNS: RegExp[] = [
  /\b(?:final\s+)?(?:index|position)\s*(?:is|=|:|at|of)?\s*5\b/i,
  /\b31\s+(?:is\s+)?at\s+(?:index\s+)?5\b/i,
  /\b6th\s+element\b/i,
  /\bmid\s*(?:=|is|:)\s*5\b/i,
  /\barray\[5\]/i,
  /\bmid\s*(?:=|is|:)\s*6\b/i,
  /\barray\[6\]/i,
  /\bhigh\s*(?:=|becomes|updates?\s+to)\s*5\b/i,
  /\b(?:3|three)\s+(?:middle\s+)?(?:elements?|inspections?|iterations?|steps?|comparisons?)\b/i,
  /\binspected\s+(?:3|three)\b/i,
  /\b23\s*(?:,|->|then|and)\s*38\s*(?:,|->|then|and)\s*31\b/i,
];

const HINT_1_AND_CLARIFY_FORBIDDEN_PATTERNS: RegExp[] = [
  ...ALWAYS_FORBIDDEN_PRE_REVEAL_PATTERNS,
  /\blow\s*(?:=|becomes|updates?\s+to)\s*5\b/i,
  /\bmid\s*(?:=|is|:)\s*4\b/i,
  /\barray\[4\]/i,
];

export function sanitizeTutorText(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function detectAnswerLeak(
  text: string,
  action: TutorAction,
  hintLevel?: 1 | 2
): boolean {
  if (action === "reveal" || action === "complete") {
    return false;
  }

  const patterns =
    action === "hint" && hintLevel === 2
      ? ALWAYS_FORBIDDEN_PRE_REVEAL_PATTERNS
      : HINT_1_AND_CLARIFY_FORBIDDEN_PATTERNS;

  return patterns.some((rx) => rx.test(text));
}

export function getSafeNonLeakingHint(
  hintLevel: 1 | 2,
  misconceptions: MisconceptionCategory[]
): string {
  if (misconceptions.includes("linear_search_confusion")) {
    return hintLevel === 1
      ? "Binary Search doesn't scan one element at a time from the start. Using the initial low and high indices, how do you find the first middle position?"
      : "Once you compare the middle element with the target 31, which boundary (low or high) should move so you discard half the array, and how do you repeat that?";
  }
  if (misconceptions.includes("incorrect_initial_boundaries")) {
    return hintLevel === 1
      ? "Check the zero-based indices of the 9-element array: what are the exact starting values for low and high?"
      : "With zero-based bounds from the first index to the last index, compute mid = floor((low + high) / 2) and trace how low or high updates after comparing with 31.";
  }
  if (
    misconceptions.includes("incorrect_search_direction") ||
    misconceptions.includes("incorrect_boundary_update")
  ) {
    return hintLevel === 1
      ? "When array[mid] is smaller than 31, which half of the array can no longer contain 31, and how should low or high update?"
      : "Remember to exclude mid itself when updating a boundary (low = mid + 1 or high = mid - 1). Trace the remaining steps and count each middle element you inspect.";
  }
  if (hintLevel === 1) {
    return "Start by stating the initial zero-based low and high indices, then compute mid = floor((low + high) / 2) and compare array[mid] with 31.";
  }
  return "After each comparison with 31, update either low = mid + 1 or high = mid - 1, then recompute mid until low <= high finds 31—and state the final index and total middle elements inspected.";
}

export function buildDefaultCheckpointStates(
  session: ServerSessionState
): CheckpointStatesMap {
  const result = {} as CheckpointStatesMap;
  const demoSet = new Set(session.demonstratedCheckpoints);
  for (const cp of CHECKPOINT_IDS) {
    if (session.checkpointStates?.[cp]) {
      result[cp] = session.checkpointStates[cp];
    } else if (demoSet.has(cp)) {
      result[cp] = { status: "demonstrated", evidenceQuote: null, misconception: null };
    } else if (session.turnCount === 0) {
      result[cp] = { status: "awaiting_evidence", evidenceQuote: null, misconception: null };
    } else {
      result[cp] = { status: "incomplete", evidenceQuote: null, misconception: null };
    }
  }
  return result;
}

export function toPublicState(
  session: ServerSessionState,
  providerStatus: "live" | "fallback"
): TutorPublicState {
  const canRevealTrace =
    session.solutionRevealed ||
    (session.completed &&
      session.summary !== null &&
      session.summary.label !== "Getting Started");

  const checkpointStates = buildDefaultCheckpointStates(session);
  const demonstratedCheckpoints = CHECKPOINT_IDS.filter(
    (cp) => checkpointStates[cp].status === "demonstrated"
  );

  const everObserved = session.everObservedMisconceptions ?? session.observedMisconceptions;
  const correctedMisconceptions = session.solutionRevealed
    ? []
    : everObserved.filter((m) => !session.observedMisconceptions.includes(m));

  return {
    runId: session.runId,
    turnCount: session.turnCount,
    maxTurns: MAX_LEARNER_TURNS,
    hintsUsed: session.hintsUsed,
    maxHints: session.clarificationUsed ? 1 : MAX_HINTS,
    clarificationUsed: session.clarificationUsed,
    maxClarifications: MAX_CLARIFICATIONS,
    completed: session.completed,
    solutionRevealed: session.solutionRevealed,
    messages: session.messages,
    demonstratedCheckpoints,
    checkpointStates,
    observedMisconceptions: session.observedMisconceptions,
    correctedMisconceptions,
    visualHintAid: session.completed ? null : session.visualHintAid,
    summary: session.summary
      ? {
          ...session.summary,
          runId: session.runId,
          checkpointStates,
          demonstratedCheckpoints,
        }
      : null,
    replayTrace: canRevealTrace ? [...CANONICAL_TRACE] : null,
    canonicalExplanation: session.solutionRevealed ? CANONICAL_EXPLANATION : null,
    providerStatus,
  };
}
