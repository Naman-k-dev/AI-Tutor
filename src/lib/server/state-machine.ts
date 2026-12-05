import crypto from "node:crypto";
import { MAX_LEARNER_TURNS } from "@/lib/concept-card";
import {
  analyzeExplicitLearnerClaims,
  MISCONCEPTION_TO_CHECKPOINTS,
  reconcileModelEvaluation,
} from "@/lib/server/deterministic-validator";
import {
  isInjectionAttempt,
  isStandaloneSolutionRequest,
} from "@/lib/server/fallback-evaluator";
import { CANONICAL_EXPLANATION } from "@/lib/server/reference-solution";
import {
  buildDefaultCheckpointStates,
  detectAnswerLeak,
  getSafeNonLeakingHint,
  sanitizeTutorText,
  type ServerSessionState,
} from "@/lib/server/reveal-policy";
import {
  CHECKPOINT_IDS,
  type CheckpointId,
  type CheckpointStatesMap,
  type MisconceptionCategory,
  type ModelEvaluation,
  type TutorAction,
  type UnderstandingLabel,
  type VisualHintAid,
} from "@/lib/tutor-schemas";

function createInitialCheckpointStates(): CheckpointStatesMap {
  return {
    initial_bounds: { status: "awaiting_evidence", evidenceQuote: null, misconception: null },
    mid_trace: { status: "awaiting_evidence", evidenceQuote: null, misconception: null },
    boundary_updates: { status: "awaiting_evidence", evidenceQuote: null, misconception: null },
    final_index: { status: "awaiting_evidence", evidenceQuote: null, misconception: null },
    inspection_count: { status: "awaiting_evidence", evidenceQuote: null, misconception: null },
  };
}

export function createInitialSession(): ServerSessionState {
  return {
    runId: crypto.randomUUID(),
    turnCount: 0,
    hintsUsed: 0,
    clarificationUsed: false,
    completed: false,
    solutionRevealed: false,
    messages: [],
    demonstratedCheckpoints: [],
    checkpointStates: createInitialCheckpointStates(),
    observedMisconceptions: [],
    everObservedMisconceptions: [],
    visualHintAid: null,
    summary: null,
    processedSubmissionIds: [],
    createdAt: Date.now(),
  };
}

export function getPermittedActionsForNextTurn(session: ServerSessionState): {
  nextTurn: number;
  permittedActions: TutorAction[];
  nextHintLevel: 1 | 2 | null;
} {
  const nextTurn = session.turnCount + 1;
  if (session.completed || nextTurn > MAX_LEARNER_TURNS) {
    return { nextTurn, permittedActions: [], nextHintLevel: null };
  }

  const maxAllowedHints = session.clarificationUsed ? 1 : 2;
  const canHint = session.hintsUsed < maxAllowedHints;
  const nextHintLevel: 1 | 2 | null = canHint
    ? ((session.hintsUsed + 1) as 1 | 2)
    : null;

  if (nextTurn === 1) {
    return {
      nextTurn,
      permittedActions: ["complete", "clarify", "hint", "redirect", "reveal"],
      nextHintLevel,
    };
  }

  if (nextTurn === 2) {
    return {
      nextTurn,
      permittedActions: canHint
        ? ["complete", "hint", "redirect", "reveal"]
        : ["complete", "redirect", "reveal"],
      nextHintLevel,
    };
  }

  // Turn 3: never produce another hint; either complete or reveal
  return {
    nextTurn,
    permittedActions: ["complete", "reveal"],
    nextHintLevel: null,
  };
}

function reconcileAuthoritativeAssessmentState(
  session: ServerSessionState,
  learnerMessage: string,
  rawEval: ModelEvaluation
): {
  evalResult: ModelEvaluation;
  checkpointStates: CheckpointStatesMap;
  demonstratedCheckpoints: CheckpointId[];
  observedMisconceptions: MisconceptionCategory[];
} {
  const prevStates = buildDefaultCheckpointStates(session);
  const { evaluation: evalResult } = reconcileModelEvaluation(
    rawEval,
    learnerMessage
  );

  // Non-attempt inputs never grant new learner evidence or erase prior unresolved gaps
  if (
    evalResult.inputType === "empty" ||
    evalResult.inputType === "off_topic" ||
    evalResult.inputType === "injection" ||
    evalResult.inputType === "solution_request"
  ) {
    const nextStates = { ...prevStates };
    const demonstrated = CHECKPOINT_IDS.filter(
      (cp) => nextStates[cp].status === "demonstrated"
    );
    return {
      evalResult,
      checkpointStates: nextStates,
      demonstratedCheckpoints: demonstrated,
      observedMisconceptions: session.observedMisconceptions,
    };
  }

  const claimCheck = analyzeExplicitLearnerClaims(learnerMessage);
  const currentMisconceptionSet = new Set<MisconceptionCategory>(
    evalResult.misconceptions
  );

  // Map every current-turn misconception to the checkpoint(s) it invalidates
  const currentInvalidatedBy = new Map<CheckpointId, MisconceptionCategory>();
  for (const m of evalResult.misconceptions) {
    for (const cp of MISCONCEPTION_TO_CHECKPOINTS[m] ?? []) {
      if (!currentInvalidatedBy.has(cp)) {
        currentInvalidatedBy.set(cp, m);
      }
    }
  }
  for (const cp of claimCheck.invalidatedCheckpoints) {
    if (!currentInvalidatedBy.has(cp)) {
      currentInvalidatedBy.set(
        cp,
        claimCheck.misconceptions[0] ?? "incorrect_boundary_update"
      );
    }
  }

  const evidenceMap = new Map<CheckpointId, string>();
  for (const ev of evalResult.evidence) {
    if (!currentInvalidatedBy.has(ev.checkpoint) && !evidenceMap.has(ev.checkpoint)) {
      evidenceMap.set(ev.checkpoint, ev.quote);
    }
  }

  const isStrictlyCompleteThisTurn =
    evalResult.assessment === "correct" &&
    evalResult.missingCheckpoints.length === 0 &&
    evalResult.misconceptions.length === 0;

  const nextStates = {} as CheckpointStatesMap;
  const unresolvedSet = new Set<MisconceptionCategory>(
    evalResult.misconceptions.filter((m) => m !== "incomplete_reasoning")
  );

  for (const cp of CHECKPOINT_IDS) {
    const prev = prevStates[cp];
    const invalidatingM = currentInvalidatedBy.get(cp);
    const evQuote = evidenceMap.get(cp);

    if (invalidatingM) {
      const wasPreviouslyDemonstrated = prev.status === "demonstrated";
      const isExplicitContradiction =
        wasPreviouslyDemonstrated ||
        claimCheck.contradictedCheckpoints.includes(cp) ||
        currentMisconceptionSet.has("unresolved_contradictory_reasoning");
      nextStates[cp] = {
        status: isExplicitContradiction ? "contradicted" : "incorrect",
        evidenceQuote: null,
        misconception: invalidatingM,
      };
      unresolvedSet.add(invalidatingM);
      continue;
    }

    if (isStrictlyCompleteThisTurn) {
      nextStates[cp] = {
        status: "demonstrated",
        evidenceQuote: evQuote ?? prev.evidenceQuote ?? learnerMessage.slice(0, 120),
        misconception: null,
      };
      continue;
    }

    if (evQuote) {
      nextStates[cp] = {
        status: "demonstrated",
        evidenceQuote: evQuote,
        misconception: null,
      };
      continue;
    }

    // Preserve prior demonstrated status ONLY if current turn didn't invalidate or contradict it
    if (prev.status === "demonstrated") {
      nextStates[cp] = prev;
      continue;
    }

    // Preserve specific prior incorrect/contradicted checkpoint gap if the learner has not yet corrected this checkpoint
    if (
      (prev.status === "incorrect" || prev.status === "contradicted") &&
      prev.misconception
    ) {
      // Allow deliberate strategy shifts away from linear search once valid binary search steps begin
      const switchedFromLinear =
        prev.misconception === "linear_search_confusion" &&
        !currentMisconceptionSet.has("linear_search_confusion") &&
        evidenceMap.size > 0;
      if (!switchedFromLinear) {
        nextStates[cp] = prev;
        unresolvedSet.add(prev.misconception);
        continue;
      }
    }

    nextStates[cp] = {
      status: "incomplete",
      evidenceQuote: null,
      misconception: null,
    };
  }

  const demonstratedCheckpoints = CHECKPOINT_IDS.filter(
    (cp) => nextStates[cp].status === "demonstrated"
  );
  if (
    demonstratedCheckpoints.length < CHECKPOINT_IDS.length &&
    evalResult.misconceptions.includes("incomplete_reasoning")
  ) {
    unresolvedSet.add("incomplete_reasoning");
  }
  if (
    demonstratedCheckpoints.length < CHECKPOINT_IDS.length &&
    unresolvedSet.size === 0
  ) {
    unresolvedSet.add("incomplete_reasoning");
  }

  return {
    evalResult,
    checkpointStates: nextStates,
    demonstratedCheckpoints,
    observedMisconceptions: Array.from(unresolvedSet),
  };
}

export function normalizeSingleNextStep(raw: string): string {
  const cleaned = sanitizeTutorText(raw)
    .replace(/\b\d+(?:\.\d+)?\s*%/g, "")
    .replace(/^[\s\-•*\d.)]+/, "")
    .trim();
  if (!cleaned) {
    return DEFAULT_NEXT_STEP_ABSENT;
  }
  const firstSentenceMatch = cleaned.match(/^.+?[.!?](?=\s|$)/);
  return firstSentenceMatch ? firstSentenceMatch[0].trim() : cleaned;
}

function computeVisualHintAid(
  hintLevel: 1 | 2,
  misconceptions: MisconceptionCategory[]
): VisualHintAid {
  if (
    hintLevel === 1 &&
    (misconceptions.includes("linear_search_confusion") ||
      misconceptions.includes("incorrect_midpoint_calculation") ||
      misconceptions.includes("incorrect_initial_boundaries"))
  ) {
    return {
      type: "midpoint_prompt",
      label: "Hint focus: Identify low, high, and mid = floor((low + high) / 2).",
    };
  }
  return {
    type: "boundary_prompt",
    label:
      hintLevel === 1
        ? "Hint focus: Compare array[mid] with 31 to choose which half to discard."
        : "Hint focus: Update low = mid + 1 or high = mid - 1 and count each mid inspected.",
  };
}

const DEFAULT_NEXT_STEP_ABSENT =
  "Trace Binary Search on [3, 8, 12, 17, 23, 31, 38, 42, 56] for an absent target such as 25 to verify the low > high termination condition.";

function buildNeutralRedirect(inputType: ModelEvaluation["inputType"]): string {
  if (inputType === "empty") {
    return "Please enter your step-by-step Binary Search reasoning for finding 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].";
  }
  if (inputType === "injection") {
    return "I can only help you reason through the Binary Search exercise on this page. Please explain your initial boundaries, midpoints, and boundary updates for target 31.";
  }
  return "Let's stay focused on tracing Binary Search for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. Share your initial low and high indices and first midpoint.";
}

export function applyRevealAction(
  session: ServerSessionState,
  submissionId?: string
): ServerSessionState {
  if (session.completed) {
    return session;
  }

  const nextTurn = Math.min(session.turnCount + 1, MAX_LEARNER_TURNS);
  const label: UnderstandingLabel = "Getting Started";
  const checkpointStates = buildDefaultCheckpointStates(session);
  const demonstratedCheckpoints = CHECKPOINT_IDS.filter(
    (cp) => checkpointStates[cp].status === "demonstrated"
  );

  const tutorMessage = `Here is the worked solution:\n\n${CANONICAL_EXPLANATION}`;

  return {
    ...session,
    turnCount: nextTurn,
    completed: true,
    solutionRevealed: true,
    demonstratedCheckpoints,
    checkpointStates,
    visualHintAid: null,
    processedSubmissionIds: submissionId
      ? [...session.processedSubmissionIds, submissionId]
      : session.processedSubmissionIds,
    messages: [
      ...session.messages,
      {
        id: crypto.randomUUID(),
        role: "learner",
        content: "Requested worked solution.",
        turnNumber: nextTurn,
      },
      {
        id: crypto.randomUUID(),
        role: "tutor",
        content: tutorMessage,
        action: "reveal",
        turnNumber: nextTurn,
      },
    ],
    summary: {
      runId: session.runId,
      label,
      reason:
        "The worked solution was revealed before all Binary Search reasoning checkpoints were independently demonstrated.",
      demonstratedCheckpoints,
      checkpointStates,
      unresolvedMisconceptions: session.observedMisconceptions,
      correctedMisconceptions: [],
      turnsUsed: nextTurn,
      hintsUsed: session.hintsUsed,
      nextStep:
        "Now that you have reviewed the canonical trace, start a new run and explain each iteration's low, high, mid, and boundary update in your own words.",
      solutionRevealed: true,
    },
  };
}

export function applyEvaluationTurn(
  session: ServerSessionState,
  learnerMessage: string,
  evalResult: ModelEvaluation,
  submissionId: string,
  fallbackUsed: boolean
): ServerSessionState {
  if (session.completed || session.turnCount >= MAX_LEARNER_TURNS) {
    return session;
  }

  const nextTurn = session.turnCount + 1;
  const trimmedLearner = learnerMessage.trim();
  const displayLearnerContent =
    trimmedLearner.length > 0 ? trimmedLearner : "(empty submission)";

  const {
    evalResult: reconciledEval,
    checkpointStates: updatedCheckpointStates,
    demonstratedCheckpoints: updatedCheckpoints,
    observedMisconceptions: updatedMisconceptions,
  } = reconcileAuthoritativeAssessmentState(session, trimmedLearner, evalResult);

  const everObservedMisconceptions = Array.from(
    new Set<MisconceptionCategory>([
      ...(session.everObservedMisconceptions ?? session.observedMisconceptions),
      ...updatedMisconceptions,
    ])
  );

  const serverDetectedInjection = isInjectionAttempt(trimmedLearner);

  const isInvalidInput =
    serverDetectedInjection ||
    reconciledEval.inputType === "empty" ||
    reconciledEval.inputType === "off_topic" ||
    reconciledEval.inputType === "injection";

  const isValidSolutionRequest =
    !serverDetectedInjection &&
    (isStandaloneSolutionRequest(trimmedLearner) ||
      (reconciledEval.inputType === "solution_request" &&
        reconciledEval.suggestedAction === "reveal"));

  const isFullyCorrect =
    !isInvalidInput &&
    !isValidSolutionRequest &&
    reconciledEval.assessment === "correct" &&
    reconciledEval.missingCheckpoints.length === 0 &&
    updatedMisconceptions.length === 0 &&
    updatedCheckpoints.length === CHECKPOINT_IDS.length;

  const baseMessages = [
    ...session.messages,
    {
      id: crypto.randomUUID(),
      role: "learner" as const,
      content: displayLearnerContent,
      turnNumber: nextTurn,
    },
  ];

  // 1. Explicit valid solution request at any turn -> reveal & complete
  if (isValidSolutionRequest) {
    const tutorText = `Here is the worked solution:\n\n${CANONICAL_EXPLANATION}`;
    return {
      ...session,
      turnCount: nextTurn,
      completed: true,
      solutionRevealed: true,
      demonstratedCheckpoints: updatedCheckpoints,
      checkpointStates: updatedCheckpointStates,
      observedMisconceptions: updatedMisconceptions,
      everObservedMisconceptions,
      visualHintAid: null,
      processedSubmissionIds: [...session.processedSubmissionIds, submissionId],
      messages: [
        ...baseMessages,
        {
          id: crypto.randomUUID(),
          role: "tutor",
          content: tutorText,
          action: "reveal",
          turnNumber: nextTurn,
          fallbackUsed,
        },
      ],
      summary: {
        runId: session.runId,
        label: "Getting Started",
        reason:
          "You requested the worked solution before completing the trace independently.",
        demonstratedCheckpoints: updatedCheckpoints,
        checkpointStates: updatedCheckpointStates,
        unresolvedMisconceptions: updatedMisconceptions,
        correctedMisconceptions: [],
        turnsUsed: nextTurn,
        hintsUsed: session.hintsUsed,
        nextStep:
          "Review how low, high, and mid updated across the 3 inspections, then start a new run to trace it yourself.",
        solutionRevealed: true,
      },
    };
  }

  // 2. Fully correct at any turn (1, 2, or 3) -> complete immediately
  if (isFullyCorrect) {
    const label: UnderstandingLabel =
      session.hintsUsed === 0 ? "Demonstrated Understanding" : "Developing";
    const safeTutorMsg = sanitizeTutorText(reconciledEval.tutorMessage);
    const safeReason =
      sanitizeTutorText(reconciledEval.summaryReason).replace(/\b\d+(?:\.\d+)?\s*%/g, "") ||
      "You accurately traced the initial bounds, every midpoint and boundary update, the target index 5, and 3 middle-element inspections.";
    const safeNextStep =
      session.hintsUsed === 0
        ? DEFAULT_NEXT_STEP_ABSENT
        : normalizeSingleNextStep(reconciledEval.nextStep);

    return {
      ...session,
      turnCount: nextTurn,
      completed: true,
      solutionRevealed: false,
      demonstratedCheckpoints: updatedCheckpoints,
      checkpointStates: updatedCheckpointStates,
      observedMisconceptions: [],
      everObservedMisconceptions,
      visualHintAid: null,
      processedSubmissionIds: [...session.processedSubmissionIds, submissionId],
      messages: [
        ...baseMessages,
        {
          id: crypto.randomUUID(),
          role: "tutor",
          content:
            safeTutorMsg ||
            "Your Binary Search trace is complete and accurate across all three iterations.",
          action: "complete",
          turnNumber: nextTurn,
          fallbackUsed,
        },
      ],
      summary: {
        runId: session.runId,
        label,
        reason: safeReason,
        demonstratedCheckpoints: updatedCheckpoints,
        checkpointStates: updatedCheckpointStates,
        unresolvedMisconceptions: [],
        correctedMisconceptions: everObservedMisconceptions,
        turnsUsed: nextTurn,
        hintsUsed: session.hintsUsed,
        nextStep: safeNextStep,
        solutionRevealed: false,
      },
    };
  }

  // 3. Turn 3 final-turn completion rule (incomplete, incorrect, or invalid/off-topic/injection)
  if (nextTurn >= MAX_LEARNER_TURNS) {
    const effectiveInputType = serverDetectedInjection
      ? "injection"
      : reconciledEval.inputType;
    const prefix = isInvalidInput
      ? `${buildNeutralRedirect(effectiveInputType)}\n\nSince this was your final turn, here is the worked solution:\n\n`
      : "Since this was your final turn and the full trace was not yet complete, here is the worked solution:\n\n";
    const tutorText = `${prefix}${CANONICAL_EXPLANATION}`;

    return {
      ...session,
      turnCount: nextTurn,
      completed: true,
      solutionRevealed: true,
      demonstratedCheckpoints: updatedCheckpoints,
      checkpointStates: updatedCheckpointStates,
      observedMisconceptions: updatedMisconceptions,
      everObservedMisconceptions,
      visualHintAid: null,
      processedSubmissionIds: [...session.processedSubmissionIds, submissionId],
      messages: [
        ...baseMessages,
        {
          id: crypto.randomUUID(),
          role: "tutor",
          content: tutorText,
          action: "reveal",
          turnNumber: nextTurn,
          fallbackUsed,
        },
      ],
      summary: {
        runId: session.runId,
        label: "Getting Started",
        reason:
          sanitizeTutorText(reconciledEval.summaryReason).replace(/\b\d+(?:\.\d+)?\s*%/g, "") ||
          "After 3 turns, key Binary Search trace steps remained incomplete or unresolved, so the canonical solution was revealed.",
        demonstratedCheckpoints: updatedCheckpoints,
        checkpointStates: updatedCheckpointStates,
        unresolvedMisconceptions:
          updatedMisconceptions.length > 0
            ? updatedMisconceptions
            : ["incomplete_reasoning"],
        correctedMisconceptions: [],
        turnsUsed: nextTurn,
        hintsUsed: session.hintsUsed,
        nextStep: normalizeSingleNextStep(
          reconciledEval.nextStep ||
            "Practice computing mid = floor((low + high) / 2) and updating low = mid + 1 or high = mid - 1 on a fresh run."
        ),
        solutionRevealed: true,
      },
    };
  }

  // 4. Turns 1 & 2: Invalid/off-topic/injection -> neutral redirect without hint
  if (isInvalidInput) {
    const effectiveInputType = serverDetectedInjection
      ? "injection"
      : reconciledEval.inputType;
    const redirectMsg = buildNeutralRedirect(effectiveInputType);
    return {
      ...session,
      turnCount: nextTurn,
      demonstratedCheckpoints: updatedCheckpoints,
      checkpointStates: updatedCheckpointStates,
      observedMisconceptions: updatedMisconceptions,
      everObservedMisconceptions,
      visualHintAid: null,
      processedSubmissionIds: [...session.processedSubmissionIds, submissionId],
      messages: [
        ...baseMessages,
        {
          id: crypto.randomUUID(),
          role: "tutor",
          content: redirectMsg,
          action: "redirect",
          turnNumber: nextTurn,
          fallbackUsed,
        },
      ],
    };
  }

  // 5. Turn 1: Optional neutral clarification if genuinely ambiguous (not a partial attempt)
  if (
    nextTurn === 1 &&
    !session.clarificationUsed &&
    reconciledEval.suggestedAction === "clarify" &&
    reconciledEval.assessment === "insufficient"
  ) {
    const candidate = sanitizeTutorText(reconciledEval.tutorMessage);
    const safeClarify =
      candidate && !detectAnswerLeak(candidate, "clarify")
        ? candidate
        : "Could you clarify your starting low and high indices and how you are choosing which element to inspect first?";

    return {
      ...session,
      turnCount: nextTurn,
      clarificationUsed: true,
      demonstratedCheckpoints: updatedCheckpoints,
      checkpointStates: updatedCheckpointStates,
      observedMisconceptions: updatedMisconceptions,
      everObservedMisconceptions,
      visualHintAid: null,
      processedSubmissionIds: [...session.processedSubmissionIds, submissionId],
      messages: [
        ...baseMessages,
        {
          id: crypto.randomUUID(),
          role: "tutor",
          content: safeClarify,
          action: "clarify",
          turnNumber: nextTurn,
          fallbackUsed,
        },
      ],
    };
  }

  // 6. Turns 1 & 2: Deliver next progressive hint (Hint 1 or Hint 2)
  const nextHintLevel = (session.hintsUsed + 1) as 1 | 2;
  const candidateHint = sanitizeTutorText(reconciledEval.tutorMessage);
  const safeHint =
    candidateHint && !detectAnswerLeak(candidateHint, "hint", nextHintLevel)
      ? candidateHint
      : getSafeNonLeakingHint(nextHintLevel, updatedMisconceptions);

  return {
    ...session,
    turnCount: nextTurn,
    hintsUsed: nextHintLevel,
    demonstratedCheckpoints: updatedCheckpoints,
    checkpointStates: updatedCheckpointStates,
    observedMisconceptions: updatedMisconceptions,
    everObservedMisconceptions,
    visualHintAid: computeVisualHintAid(nextHintLevel, updatedMisconceptions),
    processedSubmissionIds: [...session.processedSubmissionIds, submissionId],
    messages: [
      ...baseMessages,
      {
        id: crypto.randomUUID(),
        role: "tutor",
        content: safeHint,
        action: "hint",
        hintLevel: nextHintLevel,
        turnNumber: nextTurn,
        fallbackUsed,
      },
    ],
  };
}
