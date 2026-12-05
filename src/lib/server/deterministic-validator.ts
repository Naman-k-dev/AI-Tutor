import {
  CHECKPOINT_IDS,
  type CheckpointId,
  type MisconceptionCategory,
  type ModelEvaluation,
} from "@/lib/tutor-schemas";

export const MISCONCEPTION_TO_CHECKPOINTS: Record<
  MisconceptionCategory,
  CheckpointId[]
> = {
  linear_search_confusion: ["mid_trace", "boundary_updates"],
  incorrect_initial_boundaries: ["initial_bounds"],
  zero_based_indexing_confusion: ["initial_bounds"],
  incorrect_midpoint_calculation: ["mid_trace"],
  index_vs_value_confusion: ["mid_trace"],
  incorrect_search_direction: ["boundary_updates"],
  incorrect_boundary_update: ["boundary_updates"],
  off_by_one_error: ["boundary_updates", "final_index"],
  incorrect_termination_condition: ["boundary_updates", "final_index"],
  missing_iterations: ["mid_trace"],
  incorrect_inspection_count: ["inspection_count"],
  incomplete_reasoning: [],
  unresolved_contradictory_reasoning: [
    "mid_trace",
    "boundary_updates",
    "final_index",
  ],
};

export interface DeterministicClaimAnalysis {
  misconceptions: MisconceptionCategory[];
  invalidatedCheckpoints: CheckpointId[];
  contradictedCheckpoints: CheckpointId[];
}

function isPrecededByNegation(text: string, matchIndex: number): boolean {
  const before = text.slice(Math.max(0, matchIndex - 32), matchIndex).toLowerCase();
  return /(?:\b(?:not|never|no|instead\s+of|rather\s+than|don['’]?t\s+(?:set|use|make)|shouldn['’]?t\s+be|should\s+not\s+be)\s*)$/.test(
    before.trimEnd()
  );
}

const COUNT_WORDS_INVALID: Record<string, number> = {
  one: 1,
  two: 2,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
};

const VALID_MID_INDICES = new Set([4, 5, 6]);
const ARRAY_VALUES_AS_MID = new Set([12, 17, 23, 38, 42, 56]);
const VALID_FINAL_BOUND = 5;

/**
 * Deterministically audits explicit mathematical assignments and claims in a learner
 * submission for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].
 * Never overrides natural-language valid explanations; only catches explicit
 * mathematically invalid claims (e.g., low = 4, high = 6, wrong mid, wrong index/count).
 */
export function analyzeExplicitLearnerClaims(
  learnerMessage: string
): DeterministicClaimAnalysis {
  const text = learnerMessage.trim();
  const misconceptions = new Set<MisconceptionCategory>();
  const invalidated = new Set<CheckpointId>();
  const contradicted = new Set<CheckpointId>();

  if (!text) {
    return {
      misconceptions: [],
      invalidatedCheckpoints: [],
      contradictedCheckpoints: [],
    };
  }

  // 1. Explicit initial 1-based bounds e.g. low = 1, high = 9 or [1, 9]
  if (
    (/\b(?:low|l|left|start)\s*(?:=|:=|is|:)?\s*1\b/i.test(text) &&
      /\b(?:high|h|r|right|end)\s*(?:=|:=|is|:)?\s*9\b/i.test(text)) ||
    /\[\s*1\s*,\s*9\s*\]/.test(text)
  ) {
    misconceptions.add("incorrect_initial_boundaries");
    misconceptions.add("zero_based_indexing_confusion");
    invalidated.add("initial_bounds");
  }

  // 2. Explicit invalid `low` boundary assignments (canonical values for low: only 0 and 5)
  const lowAssignRx =
    /\b(?:low|l|left)\s*(?:=|:=|is|to|becomes|updates?\s+to|updated\s+to|sets?\s+to|->)\s*(\d+)\b/gi;
  let assertedValidLow5 = false;
  let assertedInvalidLow = false;
  for (const m of text.matchAll(lowAssignRx)) {
    const idx = m.index ?? 0;
    if (isPrecededByNegation(text, idx)) continue;
    const val = Number(m[1]);
    if (val === 5) {
      assertedValidLow5 = true;
    } else if (val === 9) {
      misconceptions.add("incorrect_initial_boundaries");
      invalidated.add("initial_bounds");
    } else if (val !== 0) {
      assertedInvalidLow = true;
      misconceptions.add("incorrect_boundary_update");
      if (val === 4) {
        misconceptions.add("off_by_one_error");
      }
      invalidated.add("boundary_updates");
    }
  }

  // Catch symbolic `low = mid` (without + 1) when discussing updates
  const lowMidRx = /\b(?:low|l|left)\s*(?:=|:=|becomes|updates?\s+to)\s*mid\b(?!\s*\+\s*1)/gi;
  for (const m of text.matchAll(lowMidRx)) {
    if (!isPrecededByNegation(text, m.index ?? 0)) {
      assertedInvalidLow = true;
      misconceptions.add("incorrect_boundary_update");
      misconceptions.add("off_by_one_error");
      invalidated.add("boundary_updates");
    }
  }

  // 3. Explicit invalid `high` boundary assignments (canonical values for high: only 8 and 5)
  const highAssignRx =
    /\b(?:high|h|r|right)\s*(?:=|:=|is|to|becomes|updates?\s+to|updated\s+to|sets?\s+to|->)\s*(\d+)\b/gi;
  let assertedValidHigh5 = false;
  let assertedInvalidHigh = false;
  for (const m of text.matchAll(highAssignRx)) {
    const idx = m.index ?? 0;
    if (isPrecededByNegation(text, idx)) continue;
    const val = Number(m[1]);
    if (val === 5) {
      assertedValidHigh5 = true;
    } else if (val === 9) {
      misconceptions.add("incorrect_initial_boundaries");
      misconceptions.add("zero_based_indexing_confusion");
      invalidated.add("initial_bounds");
    } else if (val !== 8) {
      assertedInvalidHigh = true;
      misconceptions.add("incorrect_boundary_update");
      if (val === 6) {
        misconceptions.add("off_by_one_error");
      }
      invalidated.add("boundary_updates");
    }
  }

  // Catch symbolic `high = mid` (without - 1)
  const highMidRx = /\b(?:high|h|r|right)\s*(?:=|:=|becomes|updates?\s+to)\s*mid\b(?!\s*-\s*1)/gi;
  for (const m of text.matchAll(highMidRx)) {
    if (!isPrecededByNegation(text, m.index ?? 0)) {
      assertedInvalidHigh = true;
      misconceptions.add("incorrect_boundary_update");
      misconceptions.add("off_by_one_error");
      invalidated.add("boundary_updates");
    }
  }

  // Catch wrong updated intervals e.g. [4, 8], [5, 6], [4, 6], [0, 4]
  const intervalRx = /\[\s*(\d+)\s*,\s*(\d+)\s*\]/g;
  for (const m of text.matchAll(intervalRx)) {
    if (isPrecededByNegation(text, m.index ?? 0)) continue;
    const lo = Number(m[1]);
    const hi = Number(m[2]);
    if (
      (lo === 0 && hi === 8) ||
      (lo === 5 && hi === 8) ||
      (lo === 5 && hi === 5)
    ) {
      continue;
    }
    if (lo === 1 && hi === 9) {
      misconceptions.add("incorrect_initial_boundaries");
      misconceptions.add("zero_based_indexing_confusion");
      invalidated.add("initial_bounds");
    } else {
      misconceptions.add("incorrect_boundary_update");
      invalidated.add("boundary_updates");
    }
  }

  // Self-contradictory low or high assertions in the same submission (e.g. "low = 4" and "low = 5")
  if (
    (assertedInvalidLow && assertedValidLow5) ||
    (assertedInvalidHigh && assertedValidHigh5)
  ) {
    misconceptions.add("unresolved_contradictory_reasoning");
    contradicted.add("boundary_updates");
  }

  // 4. Explicit invalid mid assignments (valid mid indices are 4, 6, 5; check value not array value wording)
  const midAssignRx =
    /\b(?:mid|midpoint|mid\s+index|middle\s+index)\s*(?:=|:=|is)\s*(\d+)\b/gi;
  for (const m of text.matchAll(midAssignRx)) {
    const idx = m.index ?? 0;
    const prefix = text.slice(Math.max(0, idx - 12), idx).toLowerCase();
    if (prefix.includes("value") || prefix.includes("arr")) continue;
    if (isPrecededByNegation(text, idx)) continue;
    const val = Number(m[1]);
    if (!VALID_MID_INDICES.has(val)) {
      if (ARRAY_VALUES_AS_MID.has(val)) {
        misconceptions.add("index_vs_value_confusion");
      } else {
        misconceptions.add("incorrect_midpoint_calculation");
      }
      invalidated.add("mid_trace");
    }
  }

  // Wrong array[mid] element values paired explicitly
  const arrPairRx = /\barray\[\s*(4|5|6)\s*\]\s*(?:=|is)\s*(\d+)\b/gi;
  for (const m of text.matchAll(arrPairRx)) {
    if (isPrecededByNegation(text, m.index ?? 0)) continue;
    const idx = Number(m[1]);
    const val = Number(m[2]);
    const expected = idx === 4 ? 23 : idx === 6 ? 38 : 31;
    if (val !== expected) {
      misconceptions.add("index_vs_value_confusion");
      invalidated.add("mid_trace");
    }
  }

  // 5. Explicit wrong comparison / search direction / linear confusion
  if (
    /\b23\s*>\s*31\b|\b38\s*<\s*31\b|\bmove\s+high\s+when\s+(?:array\[mid\]\s*<\s*31|23)\b|\bsearch\s+left\s+of\s+23\b|\bdiscard\s+(?:the\s+)?right\s+half\s+when\s+23\b/i.test(
      text
    )
  ) {
    misconceptions.add("incorrect_search_direction");
    invalidated.add("boundary_updates");
  }
  if (
    /\blinear\b|\bsequential(?:ly)?\b|\bone\s+by\s+one\b|\bcheck\s+3\s*,?\s*then\s*8\b|\bfrom\s+(?:left\s+to\s+right|index\s+0\s+to\s+5)\b/i.test(
      text
    )
  ) {
    misconceptions.add("linear_search_confusion");
    invalidated.add("mid_trace");
    invalidated.add("boundary_updates");
  }

  // 6. Explicit invalid final index assertions
  const finalIdxRx =
    /\b(?:final|found\s+at|located\s+at|target\s+(?:is\s+)?at)\s*(?:zero-based\s*)?(?:index|position|idx)\s*(?:=|:=|is|:)?\s*(\d+)\b/gi;
  const seenFinalIndices = new Set<number>();
  for (const m of text.matchAll(finalIdxRx)) {
    if (isPrecededByNegation(text, m.index ?? 0)) continue;
    const val = Number(m[1]);
    seenFinalIndices.add(val);
    if (val !== VALID_FINAL_BOUND) {
      misconceptions.add("off_by_one_error");
      invalidated.add("final_index");
    }
  }
  if (
    seenFinalIndices.size > 1 ||
    (/\b(?:wait\s+no|actually)\b/i.test(text) &&
      /\bindex\s*(?:is|=)?\s*4\b/i.test(text) &&
      /\bindex\s*(?:is|=)?\s*5\b/i.test(text))
  ) {
    misconceptions.add("unresolved_contradictory_reasoning");
    contradicted.add("final_index");
  }

  // 7. Explicit invalid inspection count assertions
  const countBeforeRx =
    /\b(\d+|one|two|four|five|six|seven|eight|nine)\s+(?:middle\s+)?(?:elements?|inspections?|probes?|comparisons?)\s*(?:were\s+)?(?:inspected|checked)\b/gi;
  for (const m of text.matchAll(countBeforeRx)) {
    if (isPrecededByNegation(text, m.index ?? 0)) continue;
    const raw = (m[1] ?? "").toLowerCase();
    if (!raw) continue;
    const num = raw in COUNT_WORDS_INVALID ? COUNT_WORDS_INVALID[raw] : Number(raw);
    if (!Number.isNaN(num) && num !== 3) {
      misconceptions.add("incorrect_inspection_count");
      invalidated.add("inspection_count");
    }
  }
  const countAfterRx =
    /\binspected\s*(?::|=|is)?\s*(\d+|one|two|four|five|six|seven|eight|nine)\s*(?:middle\s+)?(?:elements?|times?|items?)?\b/gi;
  for (const m of text.matchAll(countAfterRx)) {
    if (isPrecededByNegation(text, m.index ?? 0)) continue;
    const raw = (m[1] ?? "").toLowerCase();
    if (!raw) continue;
    const num = raw in COUNT_WORDS_INVALID ? COUNT_WORDS_INVALID[raw] : Number(raw);
    if (!Number.isNaN(num) && num !== 3) {
      misconceptions.add("incorrect_inspection_count");
      invalidated.add("inspection_count");
    }
  }

  return {
    misconceptions: Array.from(misconceptions),
    invalidatedCheckpoints: CHECKPOINT_IDS.filter((cp) => invalidated.has(cp)),
    contradictedCheckpoints: CHECKPOINT_IDS.filter((cp) => contradicted.has(cp)),
  };
}

/**
 * Reconciles AI/fallback evaluation fields against deterministic mathematical claim analysis
 * so contradictory outputs (e.g., marking boundary_updates verified while reporting
 * incorrect_boundary_update, or marking assessment "correct" despite missing checkpoints
 * or active misconceptions) can never pass into session state or UI.
 */
export function reconcileModelEvaluation(
  rawEval: ModelEvaluation,
  learnerMessage: string
): { evaluation: ModelEvaluation; hadHardContradiction: boolean } {
  // Non-attempt inputs carry no learner checkpoint evidence
  if (
    rawEval.inputType === "empty" ||
    rawEval.inputType === "off_topic" ||
    rawEval.inputType === "injection" ||
    rawEval.inputType === "solution_request"
  ) {
    return {
      evaluation: {
        ...rawEval,
        evidence: [],
        misconceptions: [],
        missingCheckpoints: [...CHECKPOINT_IDS],
      },
      hadHardContradiction: false,
    };
  }

  const claimCheck = analyzeExplicitLearnerClaims(learnerMessage);
  const mergedMisconceptions = Array.from(
    new Set<MisconceptionCategory>([
      ...rawEval.misconceptions,
      ...claimCheck.misconceptions,
    ])
  );

  // Drop generic incomplete_reasoning only when there are zero missing checkpoints and no real misconceptions
  const hardMisconceptions = mergedMisconceptions.filter(
    (m) => m !== "incomplete_reasoning"
  );

  // Determine every checkpoint invalidated either by deterministic checks or reported misconceptions
  const invalidated = new Set<CheckpointId>(claimCheck.invalidatedCheckpoints);
  for (const cp of claimCheck.contradictedCheckpoints) {
    invalidated.add(cp);
  }
  for (const m of mergedMisconceptions) {
    for (const cp of MISCONCEPTION_TO_CHECKPOINTS[m] ?? []) {
      invalidated.add(cp);
    }
  }

  // Detect model self-contradiction (e.g. claimed evidence/correct while flagging contradiction/invalidation)
  const missingSet = new Set<CheckpointId>(rawEval.missingCheckpoints);
  for (const cp of invalidated) {
    missingSet.add(cp);
  }

  const filteredEvidence = rawEval.evidence.filter(
    (ev) => !invalidated.has(ev.checkpoint) && !missingSet.has(ev.checkpoint)
  );

  const hadHardContradiction =
    rawEval.evidence.some((ev) => invalidated.has(ev.checkpoint)) ||
    (rawEval.assessment === "correct" &&
      (missingSet.size > 0 || hardMisconceptions.length > 0));

  const missingCheckpoints = CHECKPOINT_IDS.filter((cp) => missingSet.has(cp));
  const finalMisconceptions =
    missingCheckpoints.length > 0 && mergedMisconceptions.length === 0
      ? (["incomplete_reasoning"] as MisconceptionCategory[])
      : hardMisconceptions.length > 0 && missingCheckpoints.length === 0
        ? hardMisconceptions
        : mergedMisconceptions;

  const finalAssessment: ModelEvaluation["assessment"] =
    missingCheckpoints.length === 0 && finalMisconceptions.length === 0
      ? "correct"
      : filteredEvidence.length > 0 &&
          claimCheck.misconceptions.length === 0 &&
          rawEval.assessment !== "incorrect"
        ? "partial"
        : rawEval.assessment === "insufficient" &&
            hardMisconceptions.length === 0
          ? "insufficient"
          : filteredEvidence.length > 0
            ? "partial"
            : "incorrect";

  const finalSuggestedAction: ModelEvaluation["suggestedAction"] =
    finalAssessment === "correct"
      ? "complete"
      : rawEval.suggestedAction === "clarify" &&
          finalAssessment === "insufficient" &&
          hardMisconceptions.length === 0
        ? "clarify"
        : "hint";

  return {
    evaluation: {
      ...rawEval,
      assessment: finalAssessment,
      evidence: filteredEvidence,
      misconceptions: finalMisconceptions,
      missingCheckpoints,
      suggestedAction: finalSuggestedAction,
    },
    hadHardContradiction,
  };
}
