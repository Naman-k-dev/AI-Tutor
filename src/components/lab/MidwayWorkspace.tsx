"use client";

import dynamic from "next/dynamic";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { MotionConfig, motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  BookOpen,
  Box,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  Grid2x2,
  Lightbulb,
  RotateCcw,
  Send,
  ShieldAlert,
} from "lucide-react";
import {
  CONCEPT_CARD,
  PRACTICE_ARRAY,
  PRACTICE_TARGET,
} from "@/lib/concept-card";
import {
  MISCONCEPTION_LABELS,
  type TutorPublicState,
} from "@/lib/tutor-schemas";
import { ArrayFallback2D } from "@/components/lab/ArrayFallback2D";
import { ReplayControls } from "@/components/lab/ReplayControls";
import { UnderstandingSummaryPanel } from "@/components/lab/UnderstandingSummaryPanel";

const LabCanvas = dynamic(
  () => import("@/components/lab/LabCanvas").then((m) => m.LabCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[220px] w-full items-center justify-center border-y border-[#C9D4B8]/15 bg-[#0F110D] text-xs text-[#9BA490]">
        Loading 3D Array Blocks...
      </div>
    ),
  }
);

const MentorPointCloud = dynamic(
  () =>
    import("@/components/lab/MentorPointCloud").then((m) => m.MentorPointCloud),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-xs text-[#9BA490]">
        Initializing AI Mentor...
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

export function MidwayWorkspace() {
  const [tutorState, setTutorState] = useState<TutorPublicState | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isStarting, setIsStarting] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"2d" | "3d">("2d");
  const [showConceptDrawer, setShowConceptDrawer] = useState(false);
  const [showMobileCheckpoints, setShowMobileCheckpoints] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  const [replayIndex, setReplayIndex] = useState(0);
  const [isReplaying, setIsReplaying] = useState(false);

  const activeRunIdRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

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
    setReplayIndex(0);
    setInputValue("");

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
    chatEndRef.current?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }, [tutorState?.messages.length, reducedMotion]);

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
    inFlightRef.current = true;
    setIsSubmitting(true);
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
          message: inputValue,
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
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Error revealing solution."
      );
    } finally {
      inFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  const activeReplayStep =
    tutorState?.replayTrace && tutorState.replayTrace.length > 0
      ? (tutorState.replayTrace[replayIndex] ?? null)
      : null;

  const lastTutorMessage = [...(tutorState?.messages ?? [])]
    .reverse()
    .find((m) => m.role === "tutor");

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen overflow-x-hidden bg-[#0F110D] text-[#F0E5C8]">
        {/* Fine film-grain atmosphere */}
        <div
          aria-hidden="true"
          className="film-grain-overlay pointer-events-none fixed inset-0 z-0"
        />

        {/* Minimal Brand Header */}
        <header className="relative z-10 border-b border-[#C9D4B8]/12 bg-[#0F110D]/90">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-baseline gap-3">
              <span className="font-mono-num text-sm font-semibold tracking-[0.22em] text-[#F0E5C8]">
                MIDWAY
              </span>
              <span className="hidden text-xs text-[#9BA490] sm:inline">
                Discover, don&apos;t memorize.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div
                data-testid="turn-counter"
                className="font-mono-num border border-[#C9D4B8]/20 bg-[#20251D]/70 px-2.5 py-1 text-xs text-[#F0E5C8]"
              >
                Turn {tutorState?.turnCount ?? 0} /{" "}
                {tutorState?.maxTurns ?? 3}
              </div>
              <div
                data-testid="hint-counter"
                className="font-mono-num border border-[#7FA8A3]/35 bg-[#20251D]/70 px-2.5 py-1 text-xs text-[#7FA8A3]"
              >
                Hints {tutorState?.hintsUsed ?? 0} /{" "}
                {tutorState?.maxHints ?? 2}
              </div>

              {tutorState && !tutorState.completed && (
                <button
                  type="button"
                  onClick={handleRevealSolution}
                  disabled={isSubmitting || isStarting}
                  className="inline-flex items-center gap-1.5 border border-[#C9D4B8]/25 bg-transparent px-3 py-1 text-xs font-medium text-[#F0E5C8] transition hover:border-[#7FA8A3] hover:text-[#7FA8A3] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Show Solution
                </button>
              )}

              {tutorState?.completed && (
                <button
                  type="button"
                  onClick={startNewRun}
                  disabled={isStarting}
                  className="inline-flex items-center gap-1.5 bg-[#F0E5C8] px-3 py-1 text-xs font-medium text-[#0F110D] transition hover:bg-[#C9D4B8] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Start New Run
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Provider Fallback Notice */}
        {tutorState?.providerStatus === "fallback" && (
          <div
            role="status"
            className="relative z-10 border-b border-[#C9D4B8]/20 bg-[#20251D] px-4 py-1.5 text-center text-xs font-medium text-[#F0E5C8]"
          >
            AI temporarily unavailable — fallback guidance.
          </div>
        )}

        {/* Cohesive Editorial Workspace */}
        <main className="relative z-10 mx-auto grid max-w-7xl gap-6 px-4 py-5 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:py-6">
          {/* Left Stage: Editorial Title + 66k Point-Cloud Mentor + Dimensional Array */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-serif-editorial text-3xl leading-none tracking-tight text-[#F0E5C8] sm:text-4xl">
                  Think in halves.
                </h1>
                <p className="mt-1.5 text-xs text-[#9BA490]">
                  Discover, don&apos;t memorize. Explain your Binary Search
                  reasoning before revealing the trace.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setViewMode((prev) => (prev === "2d" ? "3d" : "2d"))
                  }
                  className="inline-flex items-center gap-1.5 border border-[#C9D4B8]/20 bg-[#20251D]/60 px-2.5 py-1 text-xs text-[#9BA490] transition hover:border-[#C9D4B8]/40 hover:text-[#F0E5C8]"
                >
                  {viewMode === "2d" ? (
                    <>
                      <Box className="h-3.5 w-3.5" />
                      3D Array
                    </>
                  ) : (
                    <>
                      <Grid2x2 className="h-3.5 w-3.5" />
                      2D Array
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Immersive Point-Cloud Male Mentor Stage */}
            <div
              className="relative h-[280px] w-full overflow-hidden bg-[radial-gradient(ellipse_at_center,rgba(201,212,184,0.06)_0%,rgba(15,17,13,0)_70%)] sm:h-[360px] lg:h-[410px]"
              role="region"
              aria-label="MIDWAY 3D Point-Cloud AI Mentor"
            >
              <MentorPointCloud
                reducedMotion={reducedMotion}
                isEvaluating={isSubmitting}
                isCompleted={Boolean(tutorState?.completed)}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#0F110D] via-[#0F110D]/55 to-transparent px-4 pb-2.5 pt-8">
                <span className="font-mono-num text-[11px] uppercase tracking-[0.18em] text-[#7FA8A3]">
                  Socratic Mentor
                </span>
                <span className="hidden text-[11px] text-[#9BA490] sm:inline">
                  Move cursor to illuminate
                </span>
              </div>
            </div>

            {/* Dimensional Array Strip */}
            {viewMode === "3d" ? (
              <LabCanvas
                replayStep={activeReplayStep}
                reducedMotion={reducedMotion}
              />
            ) : (
              <ArrayFallback2D replayStep={activeReplayStep} />
            )}

            {/* Non-spoiling Visual Hint Aid */}
            {tutorState?.visualHintAid && !tutorState.completed && (
              <div className="flex items-center gap-2 border-l-2 border-[#7FA8A3] bg-[#20251D]/60 px-3.5 py-2 text-xs text-[#F0E5C8]">
                <Lightbulb className="h-4 w-4 shrink-0 text-[#7FA8A3]" />
                <span>{tutorState.visualHintAid.label}</span>
              </div>
            )}

            {/* Post-Run Replay Controls */}
            {tutorState?.completed &&
              tutorState.replayTrace &&
              tutorState.replayTrace.length > 0 && (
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
              )}
          </div>

          {/* Right Workspace: Practice Problem + Adaptive Conversation + Composer + Checkpoints */}
          <div className="flex flex-col gap-5 lg:col-span-5">
            {/* Persistent Practice Problem */}
            <section
              aria-label="Practice Problem"
              className="border-b border-[#C9D4B8]/15 pb-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-num text-[11px] uppercase tracking-wider text-[#7FA8A3]">
                  Practice Problem
                </span>
                <button
                  type="button"
                  onClick={() => setShowConceptDrawer((v) => !v)}
                  aria-expanded={showConceptDrawer}
                  className="inline-flex items-center gap-1 text-xs text-[#9BA490] transition hover:text-[#F0E5C8]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Concept Card
                  {showConceptDrawer ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                <span className="font-mono-num text-xs text-[#F0E5C8] sm:text-sm">
                  Array: [{PRACTICE_ARRAY.join(", ")}]
                </span>
                <span className="font-mono-num border border-[#7FA8A3]/50 bg-[#20251D] px-2 py-0.5 text-xs font-medium text-[#7FA8A3]">
                  Target: {PRACTICE_TARGET}
                </span>
              </div>

              <AnimatePresence>
                {showConceptDrawer && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    className="mt-3 overflow-hidden border-t border-[#C9D4B8]/10 pt-2.5 text-xs text-[#9BA490]"
                  >
                    <ul className="grid gap-1 sm:grid-cols-2">
                      {CONCEPT_CARD.facts.map((f) => (
                        <li key={f}>· {f}</li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            {/* Adaptive Conversation & Composer */}
            <section
              aria-label="Socratic Tutor Conversation"
              className="flex flex-col gap-3"
            >
              <div>
                <h2 className="font-serif-editorial text-xl text-[#F0E5C8]">
                  Explain your trace
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-[#9BA490]">
                  State initial <code className="font-mono-num">low</code>/
                  <code className="font-mono-num">high</code>, every{" "}
                  <code className="font-mono-num">mid</code> index &amp; value,
                  boundary updates, final index, and middle elements inspected.
                </p>
              </div>

              {/* Adaptive Conversation Stream (grows with messages, no empty box) */}
              {tutorState && tutorState.messages.length > 0 && (
                <div className="max-h-[280px] space-y-2.5 overflow-y-auto pr-1">
                  {tutorState.messages.map((msg) => {
                    const isLearner = msg.role === "learner";
                    const tag = isLearner
                      ? `You · Turn ${msg.turnNumber}`
                      : msg.action === "hint"
                        ? `MIDWAY · Hint ${msg.hintLevel ?? ""}`
                        : msg.action === "clarify"
                          ? "MIDWAY · Clarification"
                          : msg.action === "redirect"
                            ? "MIDWAY · Redirect"
                            : msg.action === "reveal"
                              ? "MIDWAY · Canonical Solution"
                              : "MIDWAY";

                    return (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16 }}
                        className={`border-l-2 py-2 pl-3 text-sm leading-relaxed ${
                          isLearner
                            ? "border-[#9BA490]/40 bg-[#20251D]/35 text-[#F0E5C8]"
                            : msg.action === "hint"
                              ? "border-[#7FA8A3] bg-[#20251D]/70 text-[#F0E5C8]"
                              : msg.action === "redirect"
                                ? "border-[#C9D4B8]/50 bg-[#20251D]/50 text-[#F0E5C8]/90"
                                : "border-[#F0E5C8]/70 bg-[#20251D]/60 text-[#F0E5C8]"
                        }`}
                      >
                        <div className="font-mono-num mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-[#9BA490]">
                          <span>{tag}</span>
                          {msg.fallbackUsed && (
                            <span className="text-[10px] text-[#C9D4B8]">
                              Fallback guidance
                            </span>
                          )}
                        </div>
                        <p className="whitespace-pre-wrap">{msg.content}</p>
                      </motion.div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
              )}

              {/* Accessible Live Region */}
              <div className="sr-only" aria-live="polite">
                {lastTutorMessage ? lastTutorMessage.content : ""}
                {tutorState?.summary
                  ? ` Run complete. Assessment: ${tutorState.summary.label}.`
                  : ""}
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-center gap-2 border-l-2 border-red-400 bg-[#20251D] px-3 py-2 text-xs text-red-200"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Composer */}
              <form onSubmit={handleSubmit} className="space-y-2.5">
                <label htmlFor="learner-input" className="sr-only">
                  Your Binary Search explanation
                </label>
                <textarea
                  id="learner-input"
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
                  placeholder={
                    tutorState?.completed
                      ? "Run completed. Click Start New Run to practice again."
                      : "Explain initial low/high, each mid index & value, boundary updates, final index, and inspection count..."
                  }
                  className="w-full resize-none border border-[#C9D4B8]/25 bg-[#20251D]/55 p-3 text-sm text-[#F0E5C8] placeholder:text-[#9BA490]/65 focus:border-[#7FA8A3] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#9BA490]">
                    Do not enter personal information.
                  </span>

                  <button
                    type="submit"
                    disabled={
                      isStarting ||
                      isSubmitting ||
                      Boolean(tutorState?.completed)
                    }
                    className="inline-flex items-center gap-1.5 bg-[#F0E5C8] px-4 py-2 text-xs font-medium text-[#0F110D] transition hover:bg-[#C9D4B8] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {isSubmitting ? "Evaluating..." : "Submit Reasoning"}
                  </button>
                </div>
              </form>
            </section>

            {/* Completion Understanding Summary */}
            {tutorState?.completed && tutorState.summary && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
              >
                <UnderstandingSummaryPanel
                  summary={tutorState.summary}
                  onStartNewRun={startNewRun}
                  isStarting={isStarting}
                />
              </motion.div>
            )}

            {/* Reasoning Checkpoints & Misconception Map (collapsible on mobile) */}
            <section
              aria-label="Reasoning Evidence and Misconception Map"
              className="border-t border-[#C9D4B8]/15 pt-3.5"
            >
              <button
                type="button"
                onClick={() => setShowMobileCheckpoints((v) => !v)}
                aria-expanded={showMobileCheckpoints}
                className="flex w-full items-center justify-between text-left lg:pointer-events-none"
              >
                <h2 className="font-mono-num text-[11px] uppercase tracking-wider text-[#9BA490]">
                  Reasoning Checkpoints
                </h2>
                <span className="inline-flex items-center gap-1 text-xs text-[#9BA490] lg:hidden">
                  <span className="font-mono-num">
                    {tutorState?.demonstratedCheckpoints.length ?? 0}/5
                  </span>
                  {showMobileCheckpoints ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </span>
              </button>

              <div
                className={`${
                  showMobileCheckpoints ? "block" : "hidden"
                } lg:block`}
              >
                <ul className="mt-2.5 space-y-1.5">
                  {CONCEPT_CARD.requiredExplanations.map((cp) => {
                    const done =
                      tutorState?.demonstratedCheckpoints.includes(cp.id) ??
                      false;
                    return (
                      <li
                        key={cp.id}
                        className={`flex items-center gap-2 text-xs ${
                          done ? "text-[#F0E5C8]" : "text-[#9BA490]"
                        }`}
                      >
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            done ? "text-[#7FA8A3]" : "text-[#9BA490]/35"
                          }`}
                        />
                        <span>{cp.label}</span>
                      </li>
                    );
                  })}
                </ul>

                {tutorState && tutorState.observedMisconceptions.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#C9D4B8]/10 pt-2.5">
                    <span className="font-mono-num mr-1 flex items-center gap-1 text-[11px] uppercase tracking-wider text-[#C9D4B8]">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Gaps:
                    </span>
                    {tutorState.observedMisconceptions.map((m) => (
                      <span
                        key={m}
                        className="border border-[#C9D4B8]/30 bg-[#20251D] px-2 py-0.5 text-[11px] text-[#F0E5C8]"
                      >
                        {MISCONCEPTION_LABELS[m]}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
