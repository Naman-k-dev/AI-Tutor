"use client";

import dynamic from "next/dynamic";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig } from "motion/react";
import {
  AlertCircle,
  Brain,
  ChevronDown,
  Lightbulb,
  Play,
  RotateCcw,
  SearchCheck,
  X,
} from "lucide-react";
import { CONCEPT_CARD } from "@/lib/concept-card";
import {
  MISCONCEPTION_LABELS,
  type CheckpointId,
  type TutorPublicState,
} from "@/lib/tutor-schemas";
import { ArrayFallback2D } from "@/components/lab/ArrayFallback2D";
import { ReplayControls } from "@/components/lab/ReplayControls";
import { UnderstandingSummaryPanel } from "@/components/lab/UnderstandingSummaryPanel";

const MentorPointCloud = dynamic(
  () =>
    import("@/components/lab/MentorPointCloud").then((m) => m.MentorPointCloud),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-xs text-[#A8ADA1]">
        Initializing Mentor...
      </div>
    ),
  }
);

function generateSubmissionId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

const CHECKPOINT_DISPLAY: Array<{ id: CheckpointId; label: string }> = [
  { id: "initial_bounds", label: "Initial Bounds" },
  { id: "mid_trace", label: "Midpoint & Value" },
  { id: "boundary_updates", label: "Boundary Update" },
  { id: "final_index", label: "Target Index" },
  { id: "inspection_count", label: "Inspected Mids" },
];

export function MidwayWorkspace() {
  const [tutorState, setTutorState] = useState<TutorPublicState | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStarting, setIsStarting] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeParticleCount, setActiveParticleCount] = useState<number>(66000);
  const [dismissedHintMsgId, setDismissedHintMsgId] = useState<string | null>(
    null
  );
  const [isReplayView, setIsReplayView] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [isReplaying, setIsReplaying] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  const activeRunIdRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  const startNewRun = useCallback(async () => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setIsStarting(true);
    setErrorMsg(null);
    setIsReplaying(false);
    setIsReplayView(false);
    setReplayIndex(0);
    setInputValue("");
    setPendingMessage(null);
    setDismissedHintMsgId(null);

    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
      });
      const data = (await res.json()) as {
        state?: TutorPublicState;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.state || !data.sessionToken) {
        throw new Error(data.error || "Unable to initialize tutoring session.");
      }
      activeRunIdRef.current = data.state.runId;
      setTutorState(data.state);
      setSessionToken(data.sessionToken);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to connect to tutor."
      );
    } finally {
      inFlightRef.current = false;
      setIsStarting(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/tutor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "start" }),
        });
        const data = (await res.json()) as {
          state?: TutorPublicState;
          sessionToken?: string;
          error?: string;
        };
        if (cancelled) return;
        if (!res.ok || !data.state || !data.sessionToken) {
          throw new Error(
            data.error || "Unable to initialize tutoring session."
          );
        }
        activeRunIdRef.current = data.state.runId;
        setTutorState(data.state);
        setSessionToken(data.sessionToken);
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to connect to tutor."
          );
        }
      } finally {
        if (!cancelled) {
          setIsStarting(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isReplaying || !tutorState?.replayTrace) return;
    const steps = tutorState.replayTrace;
    const timer = setTimeout(() => {
      setReplayIndex((prev) => {
        const next = Math.min(prev + 1, steps.length - 1);
        if (next >= steps.length - 1) {
          setIsReplaying(false);
        }
        return next;
      });
    }, 1600);
    return () => clearTimeout(timer);
  }, [isReplaying, replayIndex, tutorState?.replayTrace]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (
      !tutorState ||
      !sessionToken ||
      tutorState.completed ||
      inFlightRef.current
    ) {
      return;
    }

    const requestRunId = tutorState.runId;
    const submissionId = generateSubmissionId();
    const submittedText = inputValue;
    inFlightRef.current = true;
    setIsSubmitting(true);
    setPendingMessage(submittedText.trim() || "(empty submission)");
    setErrorMsg(null);

    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          runId: requestRunId,
          sessionToken,
          submissionId,
          message: submittedText,
        }),
      });
      const data = (await res.json()) as {
        state?: TutorPublicState;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.state || !data.sessionToken) {
        throw new Error(data.error || "Submission failed.");
      }
      if (activeRunIdRef.current !== data.state.runId) {
        return;
      }
      setTutorState(data.state);
      setSessionToken(data.sessionToken);
      setInputValue("");
      setDismissedHintMsgId(null);
      if (data.state.replayTrace && data.state.replayTrace.length > 0) {
        setReplayIndex(0);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Network error while submitting."
      );
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
      setPendingMessage(null);
    }
  };

  const handleRevealSolution = async () => {
    if (
      !tutorState ||
      !sessionToken ||
      tutorState.completed ||
      inFlightRef.current
    ) {
      return;
    }

    const requestRunId = tutorState.runId;
    const submissionId = generateSubmissionId();
    inFlightRef.current = true;
    setIsSubmitting(true);
    setPendingMessage("Requested worked solution.");
    setErrorMsg(null);

    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reveal",
          runId: requestRunId,
          sessionToken,
          submissionId,
        }),
      });
      const data = (await res.json()) as {
        state?: TutorPublicState;
        sessionToken?: string;
        error?: string;
      };
      if (!res.ok || !data.state || !data.sessionToken) {
        throw new Error(data.error || "Unable to reveal solution.");
      }
      if (activeRunIdRef.current !== data.state.runId) {
        return;
      }
      setTutorState(data.state);
      setSessionToken(data.sessionToken);
      setReplayIndex(0);
      setIsReplayView(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error revealing solution."
      );
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
      setPendingMessage(null);
    }
  };

  const activeReplayStep =
    tutorState?.completed &&
    isReplayView &&
    tutorState.replayTrace &&
    tutorState.replayTrace.length > 0
      ? (tutorState.replayTrace[replayIndex] ?? null)
      : null;

  const canShowFoundSummary =
    Boolean(tutorState?.completed) &&
    Boolean(tutorState?.replayTrace) &&
    !isReplayView;

  const lastTutorMessage = [...(tutorState?.messages ?? [])]
    .reverse()
    .find((m) => m.role === "tutor");

  const leftStageStatus = isSubmitting
    ? "EVALUATING REASONING"
    : isReplayView
      ? "WORKED SOLUTION REPLAY"
      : tutorState?.completed
        ? "SESSION COMPLETE"
        : (tutorState?.hintsUsed ?? 0) > 0
          ? `HINT ${tutorState?.hintsUsed}/${tutorState?.maxHints} ACTIVE`
          : "SOCRATIC MODE";

  const evidenceCount = tutorState?.demonstratedCheckpoints.length ?? 0;
  const intelligenceStatus = isSubmitting
    ? "UPDATING CHECKPOINTS"
    : tutorState?.completed && evidenceCount === 5
      ? "5/5 EVIDENCE VERIFIED"
      : evidenceCount > 0 || (tutorState?.turnCount ?? 0) > 0
        ? "EVIDENCE IN PROGRESS"
        : "AWAITING EVIDENCE";

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen w-full bg-[#0F110D] text-[#F0E5C8]">
        {/* Subtle Film Grain */}
        <div
          aria-hidden="true"
          className="film-grain-overlay pointer-events-none fixed inset-0 z-0"
        />

        <div className="relative z-10 grid min-h-screen w-full grid-cols-1 lg:grid-cols-12">
          {/* LEFT STAGE: Stitch Editorial Branding + Real 3D Particle Mentor */}
          <aside className="flex flex-col justify-between border-b border-[#2D3229] bg-[#0F110D] p-4 sm:p-6 lg:col-span-5 lg:min-h-screen lg:border-b-0 lg:border-r lg:p-8">
            {/* Header (includes mobile Turn/Hint telemetry per Stitch mobile_workspace) */}
            <header className="flex items-center justify-between gap-4 border-b border-[#2D3229] pb-3 lg:border-b-0 lg:pb-0">
              <div className="flex flex-col lg:flex-row lg:items-baseline lg:gap-4">
                <span className="font-mono-num text-[13px] tracking-widest text-[#F0E5C8] uppercase">
                  MIDWAY
                </span>
                <span className="text-[13px] text-[#A8ADA1]">
                  Discover, Don&apos;t Memorize.
                </span>
              </div>

              <span className="font-mono-num hidden text-xs font-medium tracking-[0.3px] text-[#7FA8A3] lg:inline">
                {isReplayView ? "REPLAY" : "LAB 01"}
              </span>

              {/* Mobile Telemetry */}
              <div className="flex items-center gap-2 lg:hidden">
                <span className="font-mono-num text-xs text-[#C9D4B8]">
                  TURN {tutorState?.turnCount ?? 0}/{tutorState?.maxTurns ?? 3}
                </span>
                <span className="font-mono-num text-xs text-[#A8ADA1]">
                  HINTS {tutorState?.hintsUsed ?? 0}/{tutorState?.maxHints ?? 2}
                </span>
              </div>
            </header>

            {/* Editorial Headline + Reserved WebGL Canvas Region */}
            <div className="my-3 flex items-center gap-4 lg:my-6 lg:flex-col lg:items-stretch lg:gap-6">
              <div className="order-2 flex flex-col gap-1.5 lg:order-1 lg:gap-2">
                <h1 className="font-serif-editorial text-[32px] leading-[36px] tracking-[-0.25px] text-[#F0E5C8] lg:text-[56px] lg:leading-[60px] lg:tracking-[-0.5px]">
                  Think in halves.
                </h1>
                <p className="max-w-prose text-[13px] leading-[18px] text-[#C9D4B8] lg:text-[16px] lg:leading-[24px]">
                  Every answer begins with a better question.
                </p>
              </div>

              <div
                data-webgl-region="threejs-particle-mentor"
                className="relative order-1 h-28 w-24 shrink-0 overflow-hidden rounded border border-[#2D3229] bg-[#0F110D] lg:order-2 lg:aspect-[3/4] lg:h-auto lg:max-h-[460px] lg:w-full lg:rounded-none lg:border-0"
              >
                <MentorPointCloud
                  reducedMotion={reducedMotion}
                  isEvaluating={isSubmitting}
                  isCompleted={Boolean(tutorState?.completed)}
                  onParticleCountChange={setActiveParticleCount}
                />
              </div>
            </div>

            {/* Desktop Footer */}
            <footer className="hidden items-center justify-between border-t border-[#2D3229] pt-4 lg:flex">
              <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#A8ADA1]">
                MENTOR · {activeParticleCount.toLocaleString()} PARTICLES
              </span>
              <span
                className={`font-mono-num text-xs font-medium tracking-[0.3px] ${
                  tutorState?.completed ? "text-[#A5CFC9]" : "text-[#7FA8A3]"
                }`}
              >
                {leftStageStatus}
              </span>
            </footer>
          </aside>

          {/* RIGHT WORKSPACE: Telemetry, Practice Problem, Conversation, Composer & Reasoning Intelligence */}
          <main className="flex flex-col justify-between gap-4 bg-[#181D15] p-4 sm:p-6 lg:col-span-7 lg:gap-5 lg:p-8">
            {/* Desktop Top Telemetry & Actions */}
            <div className="hidden flex-wrap items-center justify-between gap-4 border-b border-[#2D3229] pb-4 lg:flex">
              <div className="flex items-center gap-6">
                {isReplayView && activeReplayStep ? (
                  <>
                    <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#7FA8A3]">
                      REPLAY · STEP {replayIndex + 1}/
                      {tutorState?.replayTrace?.length ?? 3}
                    </span>
                    <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#C9D4B8]">
                      low = {activeReplayStep.low} · mid ={" "}
                      {activeReplayStep.mid} · high = {activeReplayStep.high}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      data-testid="turn-counter"
                      className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#C9D4B8]"
                    >
                      TURN {tutorState?.turnCount ?? 0}/
                      {tutorState?.maxTurns ?? 3}
                    </span>
                    <span
                      data-testid="hint-counter"
                      className={`font-mono-num text-xs font-medium tracking-[0.3px] ${
                        (tutorState?.hintsUsed ?? 0) > 0
                          ? "text-[#7FA8A3]"
                          : "text-[#A8ADA1]"
                      }`}
                    >
                      HINTS {tutorState?.hintsUsed ?? 0}/
                      {tutorState?.maxHints ?? 2}
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tutorState && !tutorState.completed && (
                  <button
                    type="button"
                    onClick={handleRevealSolution}
                    disabled={isSubmitting || isStarting}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded border border-[#5D6258] bg-[#20251D] px-4 py-2 text-[14px] font-medium text-[#F0E5C8] transition-colors hover:border-[#C9D4B8] hover:bg-[#2D3229] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Show Solution
                  </button>
                )}

                {tutorState?.completed &&
                  tutorState.replayTrace &&
                  tutorState.replayTrace.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setIsReplayView((v) => !v)}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[#5D6258] bg-[#20251D] px-4 py-2 text-[14px] font-medium text-[#F0E5C8] transition-colors hover:border-[#C9D4B8] hover:bg-[#2D3229]"
                    >
                      <Play className="h-4 w-4" aria-hidden="true" />
                      {isReplayView ? "Back to Summary" : "Replay Solution"}
                    </button>
                  )}

                {tutorState?.completed && (
                  <button
                    type="button"
                    onClick={startNewRun}
                    disabled={isStarting}
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[#C9D4B8] bg-[#C9D4B8] px-5 py-2 text-[14px] font-medium text-[#151E0C] transition-colors hover:bg-[#EAF5D8] disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Start New Run
                  </button>
                )}
              </div>
            </div>

            {/* Provider Fallback Status Banner */}
            {tutorState?.providerStatus === "fallback" && (
              <div
                role="status"
                className="rounded border border-[#5D6258] bg-[#20251D] px-4 py-2 text-xs font-medium text-[#F0E5C8]"
              >
                AI temporarily unavailable — fallback guidance.
              </div>
            )}

            {/* Persistent Binary Search Practice Problem */}
            <section
              aria-label="Binary Search Practice Problem"
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="font-serif-editorial text-[26px] leading-[32px] text-[#F0E5C8]">
                    {isReplayView ? "Worked Solution" : "Sorted Array"}
                  </h2>
                  <span className="font-mono-num text-[13px] text-[#7FA8A3]">
                    {canShowFoundSummary
                      ? "TARGET: 31 · FOUND AT INDEX 5"
                      : "TARGET: 31"}
                  </span>
                </div>
                <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#A8ADA1]">
                  {canShowFoundSummary
                    ? "3 INSPECTIONS"
                    : isReplayView
                      ? "ACTIVE INTERVAL HIGHLIGHTED"
                      : "N = 9 · ZERO-BASED INDEX"}
                </span>
              </div>

              <ArrayFallback2D
                replayStep={activeReplayStep}
                completedFoundIndex={canShowFoundSummary ? 5 : null}
              />

              {/* Expandable Concept Card (hidden during replay to match Stitch) */}
              {!isReplayView && (
                <details className="group rounded border border-[#2D3229] bg-[#20251D]">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 transition-colors hover:bg-[#2D3229]">
                    <span className="text-[14px] font-medium text-[#F0E5C8]">
                      Concept Card: Binary Search Invariant
                    </span>
                    <ChevronDown
                      className="h-4 w-4 text-[#C9D4B8] transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="border-t border-[#2D3229] px-4 pb-3 pt-2.5 text-[13px] leading-[18px] text-[#A8ADA1]">
                    <p>
                      In a sorted array, comparing the target against the middle
                      element at{" "}
                      <span className="font-mono-num text-[#C9D4B8]">
                        mid = floor((low + high) / 2)
                      </span>{" "}
                      eliminates half of the remaining search space in one
                      comparison.
                    </p>
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {CONCEPT_CARD.facts.slice(0, 8).map((f) => (
                        <li key={f}>· {f}</li>
                      ))}
                    </ul>
                  </div>
                </details>
              )}
            </section>

            {/* CENTER DYNAMIC STATE: Replay | Summary | Processing | Active Conversation | Initial */}
            {tutorState?.completed &&
            isReplayView &&
            tutorState.replayTrace &&
            tutorState.replayTrace.length > 0 ? (
              <ReplayControls
                steps={tutorState.replayTrace}
                currentIndex={replayIndex}
                isPlaying={isReplaying}
                onPrev={() => {
                  setIsReplaying(false);
                  setReplayIndex((i) => Math.max(0, i - 1));
                }}
                onNext={() => {
                  setIsReplaying(false);
                  setReplayIndex((i) =>
                    Math.min(
                      (tutorState.replayTrace?.length ?? 1) - 1,
                      i + 1
                    )
                  );
                }}
                onSelectStep={(idx) => {
                  setIsReplaying(false);
                  setReplayIndex(idx);
                }}
                onTogglePlay={() => {
                  if (
                    replayIndex >=
                    (tutorState.replayTrace?.length ?? 1) - 1
                  ) {
                    setReplayIndex(0);
                    setIsReplaying(true);
                  } else {
                    setIsReplaying((p) => !p);
                  }
                }}
                onResetReplay={() => {
                  setIsReplaying(false);
                  setReplayIndex(0);
                }}
              />
            ) : tutorState?.completed && tutorState.summary ? (
              <div className="flex flex-col gap-3">
                <UnderstandingSummaryPanel summary={tutorState.summary} />

                {/* Mobile Completed Controls */}
                <div className="grid grid-cols-2 gap-2 lg:hidden">
                  {tutorState.replayTrace &&
                    tutorState.replayTrace.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsReplayView(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded border border-[#5D6258] bg-[#20251D] px-4 py-2.5 text-[14px] font-medium text-[#F0E5C8]"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                        Replay Solution
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={startNewRun}
                    disabled={isStarting}
                    className="inline-flex items-center justify-center gap-1.5 rounded border border-[#C9D4B8] bg-[#C9D4B8] px-4 py-2.5 text-[14px] font-medium text-[#151E0C]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Start New Run
                  </button>
                </div>
              </div>
            ) : (
              <section
                aria-label="Socratic Dialogue"
                aria-busy={isSubmitting}
                className="flex flex-col gap-3"
              >
                {/* Initial Neutral Opening Prompt (no uncounted clues) */}
                {(!tutorState || tutorState.messages.length === 0) &&
                  !isSubmitting && (
                    <div className="flex flex-col gap-2 rounded border border-[#2D3229] bg-[#20251D] p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[#7FA8A3]">
                          MIDWAY MENTOR · OPENING QUESTION
                        </span>
                        <span className="font-mono-num text-xs text-[#A8ADA1]">
                          STEP 1
                        </span>
                      </div>
                      <p className="text-[15px] leading-[22px] text-[#F0E5C8]">
                        Explain how Binary Search locates{" "}
                        <span className="font-mono-num text-[#7FA8A3]">31</span>{" "}
                        in this sorted array: state your initial{" "}
                        <span className="font-mono-num text-[#C9D4B8]">
                          low
                        </span>{" "}
                        and{" "}
                        <span className="font-mono-num text-[#C9D4B8]">
                          high
                        </span>{" "}
                        indices, every{" "}
                        <span className="font-mono-num text-[#C9D4B8]">
                          mid
                        </span>{" "}
                        index and value, boundary updates, final target index,
                        and number of middle elements inspected.
                      </p>
                    </div>
                  )}

                {/* Live Conversation Messages */}
                {tutorState && tutorState.messages.length > 0 && (
                  <div className="flex max-h-[240px] flex-col gap-2 overflow-y-auto pr-1">
                    {tutorState.messages.map((msg) => {
                      if (msg.role === "learner") {
                        return (
                          <div
                            key={msg.id}
                            className="flex flex-col gap-1 rounded border border-[#2D3229] bg-[#0F110D] p-3"
                          >
                            <span className="font-mono-num text-xs font-medium text-[#A8ADA1]">
                              YOU · TURN {msg.turnNumber}
                            </span>
                            <p className="whitespace-pre-wrap text-[14px] leading-[21px] text-[#C9D4B8]">
                              {msg.content}
                            </p>
                          </div>
                        );
                      }

                      if (
                        msg.action === "hint" &&
                        dismissedHintMsgId !== msg.id
                      ) {
                        return (
                          <div
                            key={msg.id}
                            role="alert"
                            className="flex items-start gap-2.5 rounded border border-[#2D3229] bg-[#0A3633] px-4 py-3 text-[#C0EBE5]"
                          >
                            <Lightbulb
                              className="mt-0.5 h-4 w-4 shrink-0 text-[#7FA8A3]"
                              aria-hidden="true"
                            />
                            <span className="flex-1 whitespace-pre-wrap text-[13px] leading-[19px]">
                              Progressive Hint {msg.hintLevel ?? 1}/
                              {tutorState.maxHints}: {msg.content}
                            </span>
                            <button
                              type="button"
                              onClick={() => setDismissedHintMsgId(msg.id)}
                              aria-label="Dismiss alert"
                              className="shrink-0 cursor-pointer text-[#C0EBE5] hover:text-[#F0E5C8]"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={msg.id}
                          className="flex flex-col gap-1 rounded border border-[#5D6258] bg-[#20251D] p-3.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-mono-num text-xs font-medium text-[#7FA8A3]">
                              MIDWAY MENTOR ·{" "}
                              {msg.action === "clarify"
                                ? "NEUTRAL CLARIFICATION"
                                : msg.action === "redirect"
                                  ? "REDIRECT"
                                  : "GUIDANCE"}
                            </span>
                            {msg.fallbackUsed && (
                              <span className="font-mono-num text-[11px] text-[#A8ADA1]">
                                FALLBACK
                              </span>
                            )}
                          </div>
                          <p className="whitespace-pre-wrap text-[14px] leading-[21px] text-[#F0E5C8]">
                            {msg.content}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* AI Processing State (matches midway_ai_processing/code.html) */}
                {isSubmitting && pendingMessage && (
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-col gap-1 rounded border border-[#2D3229] bg-[#0F110D] p-3">
                      <span className="font-mono-num text-xs font-medium text-[#A8ADA1]">
                        YOU · TURN {(tutorState?.turnCount ?? 0) + 1} SUBMITTED
                      </span>
                      <p className="text-[14px] leading-[21px] text-[#C9D4B8]">
                        {pendingMessage}
                      </p>
                    </div>

                    <div className="flex flex-col gap-2 rounded border border-[#5D6258] bg-[#20251D] p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Brain
                            className="h-4 w-4 animate-pulse text-[#7FA8A3]"
                            aria-hidden="true"
                          />
                          <span className="font-mono-num text-xs font-medium text-[#7FA8A3]">
                            MIDWAY MENTOR · ANALYZING REASONING
                          </span>
                        </div>
                        <span className="font-mono-num text-xs text-[#A8ADA1]">
                          TURN {(tutorState?.turnCount ?? 0) + 1}/
                          {tutorState?.maxTurns ?? 3}
                        </span>
                      </div>
                      <div className="flex flex-col gap-1.5 py-1">
                        <div className="h-3 w-3/4 animate-pulse rounded bg-[#2D3229]" />
                        <div className="h-3 w-1/2 animate-pulse rounded bg-[#2D3229]" />
                      </div>
                      <span className="text-[13px] text-[#A8ADA1]">
                        Evaluating midpoint arithmetic, boundary updates, and
                        evidence...
                      </span>
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded border border-[#FFB4AB]/50 bg-[#410002] px-3.5 py-2.5 text-xs text-[#FFDAD6]"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Accessible Live Region */}
                <div className="sr-only" aria-live="polite">
                  {lastTutorMessage ? lastTutorMessage.content : ""}
                </div>

                {/* Written Reasoning Form */}
                <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-[#C9D4B8]">
                      {(tutorState?.turnCount ?? 0) > 0
                        ? "Revise or continue your reasoning"
                        : "Written reasoning"}
                    </span>
                    <textarea
                      aria-label="Your Binary Search explanation"
                      rows={3}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          void handleSubmit();
                        }
                      }}
                      disabled={
                        isStarting ||
                        isSubmitting ||
                        Boolean(tutorState?.completed)
                      }
                      placeholder="Explain your initial low/high bounds, each midpoint index and value, boundary updates, final index, and middle elements inspected..."
                      className="w-full resize-none rounded border border-[#5D6258] bg-[#0F110D] px-4 py-2.5 text-[14px] leading-[21px] text-[#F0E5C8] placeholder:text-[#A8ADA1]/75 focus:border-[#C9D4B8] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <span className="text-[12px] text-[#A8ADA1]">
                      Do not enter personal information.
                    </span>
                  </label>

                  <div className="grid grid-cols-2 gap-2 lg:flex lg:items-center lg:justify-end">
                    <button
                      type="button"
                      onClick={handleRevealSolution}
                      disabled={
                        isStarting ||
                        isSubmitting ||
                        Boolean(tutorState?.completed)
                      }
                      className="inline-flex items-center justify-center rounded border border-[#5D6258] bg-[#20251D] px-4 py-2 text-[14px] font-medium text-[#F0E5C8] transition-colors hover:bg-[#2D3229] disabled:cursor-not-allowed disabled:opacity-40 lg:hidden"
                    >
                      Show Solution
                    </button>

                    <button
                      type="submit"
                      disabled={
                        isStarting ||
                        isSubmitting ||
                        Boolean(tutorState?.completed)
                      }
                      className="inline-flex cursor-pointer items-center justify-center rounded border border-[#C9D4B8] bg-[#C9D4B8] px-6 py-2 text-[14px] font-medium text-[#151E0C] transition-colors hover:bg-[#EAF5D8] disabled:cursor-not-allowed disabled:border-[#2D3229] disabled:bg-[#20251D] disabled:text-[#A8ADA1]"
                    >
                      Submit Reasoning
                    </button>
                  </div>
                </form>
              </section>
            )}

            {/* BOTTOM: Reasoning Intelligence Checkpoints & Misconception Monitor */}
            {isReplayView && tutorState?.replayTrace ? (
              <section
                aria-label="Reasoning Intelligence Checkpoints"
                className="flex items-center justify-between border-t border-[#2D3229] pt-3"
              >
                <span className="text-xs font-medium uppercase tracking-wider text-[#C9D4B8]">
                  Total Inspected Middle Elements
                </span>
                <span className="font-mono-num text-[13px] text-[#7FA8A3]">
                  3 (indices 4, 6, 5)
                </span>
              </section>
            ) : (
              <section
                aria-label="Reasoning Intelligence Checkpoints"
                className="flex flex-col gap-2.5 border-t border-[#2D3229] pt-3.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-medium uppercase tracking-wider text-[#C9D4B8]">
                    Reasoning Intelligence
                  </h3>
                  <span
                    className={`font-mono-num text-xs font-medium tracking-[0.3px] ${
                      evidenceCount === 5
                        ? "text-[#A5CFC9]"
                        : evidenceCount > 0 || isSubmitting
                          ? "text-[#7FA8A3]"
                          : "text-[#A8ADA1]"
                    }`}
                  >
                    {intelligenceStatus}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {CHECKPOINT_DISPLAY.map((cp, idx) => {
                    const verified =
                      tutorState?.demonstratedCheckpoints.includes(cp.id) ??
                      false;
                    return (
                      <div
                        key={cp.id}
                        className={`flex flex-col gap-0.5 rounded border px-2.5 py-2 ${
                          idx === 4 ? "col-span-2 sm:col-span-1" : ""
                        } ${
                          verified
                            ? "border-[#C9D4B8] bg-[#2A3320] text-[#EAF5D8]"
                            : "border-[#2D3229] bg-[#20251D] text-[#A8ADA1]"
                        }`}
                      >
                        <span className="text-[12px] leading-[16px]">
                          {cp.label}
                        </span>
                        <span className="font-mono-num text-[11px] font-medium">
                          {verified ? "Verified" : "—"}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {!tutorState?.completed && (
                  <div className="flex items-start gap-2 rounded border border-[#2D3229] bg-[#0F110D] px-3.5 py-2">
                    <SearchCheck
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        (tutorState?.observedMisconceptions.length ?? 0) > 0
                          ? "text-[#F0E5C8]"
                          : "text-[#A8ADA1]"
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-[13px] leading-[18px] text-[#A8ADA1]">
                      {tutorState &&
                      tutorState.observedMisconceptions.length > 0
                        ? `Reasoning Gap Detected: ${tutorState.observedMisconceptions
                            .map((m) => MISCONCEPTION_LABELS[m])
                            .join(", ")}.`
                        : "Misconception monitor: No reasoning gaps detected yet."}
                    </span>
                  </div>
                )}
              </section>
            )}
          </main>
        </div>
      </div>
    </MotionConfig>
  );
}
