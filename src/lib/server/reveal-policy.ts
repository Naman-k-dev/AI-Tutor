import {
  MAX_CLARIFICATIONS,
  MAX_HINTS,
  MAX_LEARNER_TURNS,
} from "@/lib/concept-card";
import { getLocalizedSafeHint } from "@/lib/multilingual";
import {
  CANONICAL_EXPLANATION,
  CANONICAL_TRACE,
} from "@/lib/server/reference-solution";
import {
  CHECKPOINT_IDS,
  type ChatMessage,
  type CheckpointId,
  type CheckpointStatesMap,
  type LanguagePreference,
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
  misconceptions: MisconceptionCategory[],
  preferredLanguage?: LanguagePreference
): string {
  return getLocalizedSafeHint(hintLevel, misconceptions, preferredLanguage);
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
