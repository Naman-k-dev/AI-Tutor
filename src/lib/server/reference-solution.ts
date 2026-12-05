import type { ReplayStep } from "@/lib/tutor-schemas";

export const CANONICAL_FINAL_INDEX = 5 as const;
export const CANONICAL_INSPECTION_COUNT = 3 as const;

export const CANONICAL_TRACE: readonly ReplayStep[] = [
  {
    iteration: 1,
    low: 0,
    high: 8,
    mid: 4,
    midValue: 23,
    comparison: "lt",
    nextLow: 5,
    nextHigh: 8,
    eliminatedIndices: [0, 1, 2, 3, 4],
    inspectedCount: 1,
    explanation:
      "Iteration 1: low = 0, high = 8. mid = floor((0 + 8) / 2) = 4, array[4] = 23. Since 23 < 31, eliminate indices 0–4 and update low = 4 + 1 = 5.",
  },
  {
    iteration: 2,
    low: 5,
    high: 8,
    mid: 6,
    midValue: 38,
    comparison: "gt",
    nextLow: 5,
    nextHigh: 5,
    eliminatedIndices: [0, 1, 2, 3, 4, 6, 7, 8],
    inspectedCount: 2,
    explanation:
      "Iteration 2: low = 5, high = 8. mid = floor((5 + 8) / 2) = 6, array[6] = 38. Since 38 > 31, eliminate indices 6–8 and update high = 6 - 1 = 5.",
  },
  {
    iteration: 3,
    low: 5,
    high: 5,
    mid: 5,
    midValue: 31,
    comparison: "eq",
    nextLow: 5,
    nextHigh: 5,
    eliminatedIndices: [0, 1, 2, 3, 4, 6, 7, 8],
    inspectedCount: 3,
    explanation:
      "Iteration 3: low = 5, high = 5. mid = floor((5 + 5) / 2) = 5, array[5] = 31. Target 31 is found at zero-based index 5 after inspecting 3 middle elements.",
  },
] as const;

export const CANONICAL_EXPLANATION =
  "Canonical trace for [3, 8, 12, 17, 23, 31, 38, 42, 56] with target 31: " +
  "Iteration 1 starts with low = 0 and high = 8, giving mid = floor((0 + 8) / 2) = 4 (value 23 < 31), so low updates to 5. " +
  "Iteration 2 has low = 5 and high = 8, giving mid = floor((5 + 8) / 2) = 6 (value 38 > 31), so high updates to 5. " +
  "Iteration 3 has low = 5 and high = 5, giving mid = 5 (value 31 == 31), finding the target at zero-based index 5 after 3 middle-element inspections.";

export const CANONICAL_REFERENCE_SUMMARY_FOR_MODEL = `
AUTHORITATIVE REFERENCE SOLUTION (NEVER REVEAL BEFORE AUTHORIZED REVEAL):
- Array (zero-based, length 9): [3, 8, 12, 17, 23, 31, 38, 42, 56]
- Target: 31
- Iteration 1: low = 0, high = 8, mid = floor((0 + 8) / 2) = 4, array[4] = 23. Since 23 < 31, update low = 5.
- Iteration 2: low = 5, high = 8, mid = floor((5 + 8) / 2) = 6, array[6] = 38. Since 38 > 31, update high = 5.
- Iteration 3: low = 5, high = 5, mid = floor((5 + 5) / 2) = 5, array[5] = 31. Target found.
- Final zero-based index: 5
- Middle elements inspected: 3
`.trim();
