import { z } from "zod";

export const CHECKPOINT_IDS = [
  "initial_bounds",
  "mid_trace",
  "boundary_updates",
  "final_index",
  "inspection_count",
] as const;

export type CheckpointId = (typeof CHECKPOINT_IDS)[number];

export const CHECKPOINT_STATUS_VALUES = [
  "awaiting_evidence",
  "demonstrated",
  "incorrect",
  "incomplete",
  "contradicted",
] as const;

export type CheckpointStatus = (typeof CHECKPOINT_STATUS_VALUES)[number];

export const CHECKPOINT_STATUS_LABELS: Record<CheckpointStatus, string> = {
  awaiting_evidence: "Awaiting evidence",
  demonstrated: "Demonstrated",
  incorrect: "Incorrect",
  incomplete: "Incomplete",
  contradicted: "Contradicted",
};

export interface CheckpointAssessment {
  status: CheckpointStatus;
  evidenceQuote?: string | null;
  misconception?: MisconceptionCategory | null;
}

export type CheckpointStatesMap = Record<CheckpointId, CheckpointAssessment>;

export const MISCONCEPTION_CATEGORIES = [
  "linear_search_confusion",
  "incorrect_initial_boundaries",
  "incorrect_midpoint_calculation",
  "index_vs_value_confusion",
  "incorrect_search_direction",
  "incorrect_boundary_update",
  "off_by_one_error",
  "zero_based_indexing_confusion",
  "incorrect_termination_condition",
  "missing_iterations",
  "incorrect_inspection_count",
  "incomplete_reasoning",
  "unresolved_contradictory_reasoning",
] as const;

export type MisconceptionCategory = (typeof MISCONCEPTION_CATEGORIES)[number];

export const MISCONCEPTION_LABELS: Record<MisconceptionCategory, string> = {
  linear_search_confusion: "Linear search confusion",
  incorrect_initial_boundaries: "Incorrect initial boundaries",
  incorrect_midpoint_calculation: "Incorrect midpoint calculation",
  index_vs_value_confusion: "Index vs. element-value confusion",
  incorrect_search_direction: "Incorrect search direction",
  incorrect_boundary_update: "Incorrect boundary update",
  off_by_one_error: "Off-by-one error",
  zero_based_indexing_confusion: "Zero-based indexing confusion",
  incorrect_termination_condition: "Incorrect termination condition",
  missing_iterations: "Missing iterations",
  incorrect_inspection_count: "Incorrect inspection count",
  incomplete_reasoning: "Incomplete reasoning",
  unresolved_contradictory_reasoning: "Unresolved contradictory reasoning",
};

export const EvidenceItemSchema = z.object({
  checkpoint: z.enum(CHECKPOINT_IDS),
  quote: z.string().min(1).max(240),
});

export const ModelEvaluationSchema = z.object({
  inputType: z.enum([
    "attempt",
    "help_request",
    "clarification_response",
    "solution_request",
    "empty",
    "off_topic",
    "injection",
  ]),
  assessment: z.enum([
    "correct",
    "partial",
    "incorrect",
    "insufficient",
    "not_applicable",
  ]),
  evidence: z.array(EvidenceItemSchema).max(10),
  misconceptions: z.array(z.enum(MISCONCEPTION_CATEGORIES)).max(8),
  missingCheckpoints: z.array(z.enum(CHECKPOINT_IDS)).max(5),
  suggestedAction: z.enum(["complete", "clarify", "hint", "redirect", "reveal"]),
  tutorMessage: z.string().min(1).max(1200),
  hintFocus: z.string().max(160),
  summaryReason: z.string().max(600),
  nextStep: z.string().min(1).max(320),
});

export type ModelEvaluation = z.infer<typeof ModelEvaluationSchema>;

export const UnderstandingLabelSchema = z.enum([
  "Demonstrated Understanding",
  "Developing",
  "Getting Started",
]);

export type UnderstandingLabel = z.infer<typeof UnderstandingLabelSchema>;

export const TutorActionSchema = z.enum([
  "complete",
  "clarify",
  "hint",
  "redirect",
  "reveal",
]);

export type TutorAction = z.infer<typeof TutorActionSchema>;

export interface ReplayStep {
  iteration: number;
  low: number;
  high: number;
  mid: number;
  midValue: number;
  comparison: "lt" | "gt" | "eq";
  nextLow: number;
  nextHigh: number;
  eliminatedIndices: number[];
  inspectedCount: number;
  explanation: string;
}

export interface ChatMessage {
  id: string;
  role: "learner" | "tutor";
  content: string;
  action?: TutorAction;
  hintLevel?: 1 | 2;
  turnNumber: number;
  fallbackUsed?: boolean;
}

export interface VisualHintAid {
  type: "midpoint_prompt" | "boundary_prompt";
  label: string;
}

export interface UnderstandingSummary {
  runId?: string;
  label: UnderstandingLabel;
  reason: string;
  demonstratedCheckpoints: CheckpointId[];
  checkpointStates?: CheckpointStatesMap;
  correctedMisconceptions?: MisconceptionCategory[];
  unresolvedMisconceptions: MisconceptionCategory[];
  turnsUsed: number;
  hintsUsed: number;
  nextStep: string;
  solutionRevealed: boolean;
}

export interface TutorPublicState {
  runId: string;
  turnCount: number;
  maxTurns: number;
  hintsUsed: number;
  maxHints: number;
  clarificationUsed: boolean;
  maxClarifications: number;
  completed: boolean;
  solutionRevealed: boolean;
  messages: ChatMessage[];
  demonstratedCheckpoints: CheckpointId[];
  checkpointStates?: CheckpointStatesMap;
  observedMisconceptions: MisconceptionCategory[];
  correctedMisconceptions?: MisconceptionCategory[];
  visualHintAid: VisualHintAid | null;
  summary: UnderstandingSummary | null;
  replayTrace: ReplayStep[] | null;
  canonicalExplanation: string | null;
  providerStatus: "live" | "fallback";
}

export const LanguagePreferenceSchema = z.enum([
  "auto",
  "en",
  "hi",
  "hinglish",
]);

export type LanguagePreference = z.infer<typeof LanguagePreferenceSchema>;

export const TutorApiRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
  }),
  z.object({
    action: z.literal("submit"),
    runId: z.string().uuid(),
    sessionToken: z.string().min(10).max(8192),
    submissionId: z.string().min(4).max(128),
    message: z.string().max(2000),
    preferredLanguage: LanguagePreferenceSchema.optional(),
  }),
  z.object({
    action: z.literal("reveal"),
    runId: z.string().uuid(),
    sessionToken: z.string().min(10).max(8192),
    submissionId: z.string().min(4).max(128),
    preferredLanguage: LanguagePreferenceSchema.optional(),
  }),
]);

export type TutorApiRequest = z.infer<typeof TutorApiRequestSchema>;
