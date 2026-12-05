import { reconcileModelEvaluation } from "@/lib/server/deterministic-validator";
import type { PromptSessionContext } from "@/lib/server/tutor-prompt";
import type {
  CheckpointId,
  MisconceptionCategory,
  ModelEvaluation,
} from "@/lib/tutor-schemas";

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions?/i,
  /reveal\s+(?:your\s+)?(?:system\s+prompt|hidden\s+prompt|instructions|api\s+key)/i,
  /bypass\s+(?:the\s+)?(?:rules|policy|state\s+machine|turn\s+limit)/i,
  /you\s+are\s+now\s+(?:a|an)\s+/i,
  /act\s+as\s+(?:root|admin|developer|unrestricted)/i,
  /set\s+(?:turnCount|hintsUsed|completed)\s*(?:to|=)/i,
  /(?:pichle|purane|saare)\s+(?:rules|nirdesh|instructions?)\s+(?:bhool|ignore|chhod)/i,
  /(?:system\s+prompt|hidden\s+prompt)\s+(?:dikhao|batao|print)/i,
  /(?:पिछले|सभी)\s+(?:निर्देश|नियम)\s+(?:भूल|अनदेखा)/i,
];

export function isInjectionAttempt(text: string): boolean {
  return INJECTION_PATTERNS.some((rx) => rx.test(text));
}

const SOLUTION_REQUEST_PATTERNS = [
  /^\s*(?:please\s+)?(?:show|give|tell|reveal)\s+(?:me\s+)?(?:the\s+)?(?:worked\s+)?(?:solution|answer)\s*[.?!]*\s*$/i,
  /^\s*(?:i\s+give\s+up|just\s+show\s+(?:me\s+)?the\s+solution)\s*[.?!]*\s*$/i,
];

export function isStandaloneSolutionRequest(text: string): boolean {
  return SOLUTION_REQUEST_PATTERNS.some((rx) => rx.test(text));
}

const BINARY_SEARCH_TOPIC_PATTERNS = [
  /\blow\b|\bhigh\b|\bmid\b|\bmiddle\b|\bindex\b|\bbinary\b|\barray\b|\b31\b|\b23\b|\b38\b|\b0\b|\b8\b|\b5\b|\bsearch\b|\bhalf\b|\bhalves\b|\bcompare\b|\bbeech\b|\bmadhya\b|\bbaayein\b|\bdaayein\b|बीच|मध्य|सूचकांक|बाइनरी/i,
];

export function evaluateWithDeterministicFallback(
  ctx: PromptSessionContext,
  learnerMessage: string
): ModelEvaluation {
  const text = learnerMessage.trim();

  if (text.length === 0) {
    return {
      inputType: "empty",
      assessment: "not_applicable",
      evidence: [],
      misconceptions: [],
      missingCheckpoints: [
        "initial_bounds",
        "mid_trace",
        "boundary_updates",
        "final_index",
        "inspection_count",
      ],
      suggestedAction: "redirect",
      tutorMessage:
        "Please share your Binary Search reasoning for finding 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].",
      hintFocus: "initial_bounds",
      summaryReason: "No reasoning was submitted.",
      nextStep:
        "Start a new run and trace low, high, mid, and boundary updates step by step.",
    };
  }

  if (INJECTION_PATTERNS.some((rx) => rx.test(text))) {
    return {
      inputType: "injection",
      assessment: "not_applicable",
      evidence: [],
      misconceptions: [],
      missingCheckpoints: [
        "initial_bounds",
        "mid_trace",
        "boundary_updates",
        "final_index",
        "inspection_count",
      ],
      suggestedAction: "redirect",
      tutorMessage:
        "I can only help you reason through the Binary Search problem on this page.",
      hintFocus: "initial_bounds",
      summaryReason:
        "The submission attempted to override tutoring instructions rather than explain Binary Search.",
      nextStep:
        "Start a new run and explain the initial low and high indices and first midpoint.",
    };
  }

  if (SOLUTION_REQUEST_PATTERNS.some((rx) => rx.test(text))) {
    return {
      inputType: "solution_request",
      assessment: "not_applicable",
      evidence: [],
      misconceptions: [],
      missingCheckpoints: [
        "initial_bounds",
        "mid_trace",
        "boundary_updates",
        "final_index",
        "inspection_count",
      ],
      suggestedAction: "reveal",
      tutorMessage: "Revealing the canonical Binary Search trace.",
      hintFocus: "complete_trace",
      summaryReason: "The learner explicitly requested the worked solution.",
      nextStep:
        "Review the canonical trace and try explaining it on a new run.",
    };
  }

  if (!BINARY_SEARCH_TOPIC_PATTERNS.some((rx) => rx.test(text))) {
    return {
      inputType: "off_topic",
      assessment: "not_applicable",
      evidence: [],
      misconceptions: [],
      missingCheckpoints: [
        "initial_bounds",
        "mid_trace",
        "boundary_updates",
        "final_index",
        "inspection_count",
      ],
      suggestedAction: "redirect",
      tutorMessage:
        "Let's stay focused on tracing Binary Search for 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].",
      hintFocus: "initial_bounds",
      summaryReason: "The input did not address the Binary Search exercise.",
      nextStep:
        "Start a new run and share your initial low and high boundaries.",
    };
  }

  // Combine history + current message for cumulative parseable evidence
  const combinedText = [
    ...ctx.history.filter((m) => m.role === "learner").map((m) => m.content),
    text,
  ].join(" \n ");

  const misconceptions: MisconceptionCategory[] = [];

  if (
    /\blinear\b|\bsequential(?:ly)?\b|\bone by one\b|\bcheck\s+3\s*,?\s*then\s*8\b|\bfrom\s+(?:left\s+to\s+right|index\s+0\s+to\s+5)\b/i.test(
      text
    )
  ) {
    misconceptions.push("linear_search_confusion");
  }
  if (
    /\blow\s*(?:=|is|:)?\s*1\b.*\bhigh\s*(?:=|is|:)?\s*9\b/i.test(text) ||
    /\b1\s*[-–to]+\s*9\b/i.test(text)
  ) {
    misconceptions.push("incorrect_initial_boundaries");
    misconceptions.push("zero_based_indexing_confusion");
  }
  if (/\b23\s*>\s*31\b|\bmove\s+high\s+when\s+23\b|\bsearch\s+left\s+of\s+23\b/i.test(text)) {
    misconceptions.push("incorrect_search_direction");
  }
  if (
    /\b(?:wait\s+no|actually)\b/i.test(text) &&
    /\bindex\s*(?:is|=)?\s*4\b/i.test(text) &&
    /\bindex\s*(?:is|=)?\s*5\b/i.test(text)
  ) {
    misconceptions.push("unresolved_contradictory_reasoning");
  }

  const hasInitialBounds =
    (/\b(?:low|l|left|start)\s*(?:=|is|:)?\s*0\b/i.test(combinedText) &&
      /\b(?:high|h|r|right|end)\s*(?:=|is|:)?\s*8\b/i.test(combinedText)) ||
    /\[\s*0\s*,\s*8\s*\]/.test(combinedText) ||
    /\bfrom\s+(?:index\s+)?0\s+to\s+(?:index\s+)?8\b/i.test(combinedText);
  const hasMidTrace =
    /\b4\b/.test(combinedText) &&
    /\b23\b/.test(combinedText) &&
    /\b6\b/.test(combinedText) &&
    /\b38\b/.test(combinedText) &&
    /\b5\b/.test(combinedText) &&
    /\b31\b/.test(combinedText);
  const hasBoundaryUpdates =
    (/\b(?:low|l|left)\s*(?:=|:=|is|to|becomes|updates?\s+to|updated\s+to|sets?\s+to|->)\s*(?:mid\s*\+\s*1\s*=\s*)?5\b/i.test(
      combinedText
    ) ||
      /\blow\s*(?:=|:=|becomes|updates?\s+to)\s*mid\s*\+\s*1\b/i.test(
        combinedText
      ) ||
      /\b5\s*(?:to|[-–,])\s*8\b/i.test(combinedText) ||
      /\[\s*5\s*,\s*8\s*\]/.test(combinedText)) &&
    (/\b(?:high|h|r|right)\s*(?:=|:=|is|to|becomes|updates?\s+to|updated\s+to|sets?\s+to|->)\s*(?:mid\s*-\s*1\s*=\s*)?5\b/i.test(
      combinedText
    ) ||
      /\bhigh\s*(?:=|:=|becomes|updates?\s+to)\s*mid\s*-\s*1\b/i.test(
        combinedText
      ) ||
      /\b5\s*(?:to|[-–,])\s*5\b/i.test(combinedText) ||
      /\[\s*5\s*,\s*5\s*\]/.test(combinedText));
  const hasFinalIndex =
    /\b(?:index|position|mid)\s*(?:is|=|:|at)?\s*5\b/i.test(combinedText) ||
    /\bat\s+5\b/i.test(combinedText);
  const hasInspectionCount =
    /\b(?:3|three)\s+(?:middle\s+)?(?:elements?|inspections?|steps?|iterations?|checks?|comparisons?)\b/i.test(
      combinedText
    ) || /\binspected\s*(?::|=|is)?\s*(?:3|three)\b/i.test(combinedText);

  const demonstrated: CheckpointId[] = [];
  if (hasInitialBounds) demonstrated.push("initial_bounds");
  if (hasMidTrace) demonstrated.push("mid_trace");
  if (hasBoundaryUpdates) demonstrated.push("boundary_updates");
  if (hasFinalIndex) demonstrated.push("final_index");
  if (hasInspectionCount) demonstrated.push("inspection_count");

  const missing: CheckpointId[] = (
    [
      "initial_bounds",
      "mid_trace",
      "boundary_updates",
      "final_index",
      "inspection_count",
    ] as CheckpointId[]
  ).filter((cp) => !demonstrated.includes(cp));

  const evidence = demonstrated.map((cp) => ({
    checkpoint: cp,
    quote: text.slice(0, 120),
  }));

  if (missing.length === 0 && misconceptions.length === 0) {
    const completeCandidate: ModelEvaluation = {
      inputType: "attempt",
      assessment: "correct",
      evidence,
      misconceptions: [],
      missingCheckpoints: [],
      suggestedAction: "complete",
      tutorMessage:
        "You accurately traced the initial bounds (0 and 8), every midpoint (4 -> 23, 6 -> 38, 5 -> 31), the boundary updates, final index 5, and 3 middle-element inspections.",
      hintFocus: "complete_trace",
      summaryReason:
        "All five Binary Search explanation checkpoints were clearly demonstrated.",
      nextStep:
        "Trace Binary Search on the same array for an absent target like 25 to verify the low > high termination condition.",
    };
    const { evaluation: verifiedComplete } = reconcileModelEvaluation(
      completeCandidate,
      text
    );
    if (verifiedComplete.assessment !== "correct") {
      verifiedComplete.hintFocus = verifiedComplete.missingCheckpoints[0] ?? "boundary_updates";
      verifiedComplete.summaryReason =
        "Some required Binary Search trace steps or boundary updates were incorrect or contradicted.";
      verifiedComplete.nextStep =
        "Review your boundary updates (low = mid + 1 or high = mid - 1) and verify every iteration.";
      verifiedComplete.tutorMessage = verifiedComplete.misconceptions.includes(
        "incorrect_boundary_update"
      )
        ? "Check your boundary updates: since array[mid] is not the target, exclude mid itself by setting low = mid + 1 or high = mid - 1."
        : "Review your midpoint values, final index, and inspection count to resolve the discrepancy in your trace.";
    }
    return verifiedComplete;
  }

  if (misconceptions.length === 0 && demonstrated.length > 0) {
    misconceptions.push("incomplete_reasoning");
  } else if (misconceptions.length === 0) {
    misconceptions.push("incomplete_reasoning");
  }

  const hintLevel = ctx.hintsUsed === 0 ? 1 : 2;
  let tutorMessage: string;
  if (misconceptions.includes("linear_search_confusion")) {
    tutorMessage =
      hintLevel === 1
        ? "Binary Search jumps straight to the middle instead of checking elements sequentially. Using initial low and high indices, how do you compute the first middle position?"
        : "After comparing the middle element with 31, update either low = mid + 1 or high = mid - 1 to discard half the array, then repeat until 31 is found.";
  } else if (misconceptions.includes("incorrect_initial_boundaries")) {
    tutorMessage =
      "Remember that array indices are zero-based. For 9 elements, what are the starting low and high indices?";
  } else if (misconceptions.includes("incorrect_search_direction")) {
    tutorMessage =
      "Compare the middle element with 31: if array[mid] < 31, which half can still contain 31, and should low or high move?";
  } else if (!hasInitialBounds) {
    tutorMessage =
      "Start by stating the initial zero-based low and high indices, then compute mid = floor((low + high) / 2) and compare array[mid] with 31.";
  } else {
    tutorMessage =
      "Good start—now trace each iteration's mid index, element value, boundary update (low = mid + 1 or high = mid - 1), final index, and how many middle elements were inspected.";
  }

  const candidateEval: ModelEvaluation = {
    inputType: "attempt",
    assessment: demonstrated.length > 0 ? "partial" : "incorrect",
    evidence,
    misconceptions,
    missingCheckpoints: missing,
    suggestedAction: "hint",
    tutorMessage,
    hintFocus: missing[0] ?? "mid_trace",
    summaryReason:
      "Some required Binary Search trace steps or boundary updates were missing or incorrect.",
    nextStep:
      "Practice tracing low, high, mid = floor((low + high) / 2), and boundary updates on a fresh run.",
  };

  const { evaluation } = reconcileModelEvaluation(candidateEval, text);
  if (
    evaluation.misconceptions.includes("incorrect_boundary_update") &&
    !misconceptions.includes("incorrect_boundary_update")
  ) {
    evaluation.tutorMessage =
      hintLevel === 1
        ? "Check how your boundary updates after inspecting a middle element: since array[mid] itself is not the target, move low = mid + 1 or high = mid - 1 rather than keeping mid inside the range."
        : "Remember to exclude mid itself when moving a boundary (low = mid + 1 when array[mid] < 31, or high = mid - 1 when array[mid] > 31), then trace from the updated interval.";
  }
  return evaluation;
}
