export const PRACTICE_ARRAY = [3, 8, 12, 17, 23, 31, 38, 42, 56] as const;
export const PRACTICE_TARGET = 31 as const;

export const MAX_LEARNER_TURNS = 3 as const;
export const MAX_HINTS = 2 as const;
export const MAX_CLARIFICATIONS = 1 as const;

export const CONCEPT_CARD = {
  title: "Binary Search on a Sorted Array",
  learningObjective:
    "Explain Binary Search on a sorted array, trace changes to the search boundaries, and identify the target position.",
  facts: [
    "Input is sorted in ascending order.",
    "Elements are distinct.",
    "Zero-based indexing.",
    "Initialize low to the first index and high to the last index.",
    "Calculate mid = floor((low + high) / 2).",
    "If array[mid] equals target, terminate successfully.",
    "If array[mid] is smaller than target, update low = mid + 1.",
    "If array[mid] is greater than target, update high = mid - 1.",
    "Continue while low <= high.",
    "If low > high, the target is absent.",
    "Time complexity: O(log n).",
    "Iterative auxiliary space: O(1).",
  ],
  requiredExplanations: [
    { id: "initial_bounds", label: "Initial low and high boundaries" },
    { id: "mid_trace", label: "Mid index and element for each iteration" },
    { id: "boundary_updates", label: "Boundary updates after each comparison" },
    { id: "final_index", label: "Final target index" },
    { id: "inspection_count", label: "Number of middle elements inspected" },
  ],
} as const;
