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
      <div className="flex h-[240px] w-full items-center justify-center rounded-lg border border-slate-700/50 bg-[#080D17] text-xs text-[#94A3B8]">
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
      <div className="flex h-full w-full items-center justify-center text-xs text-[#94A3B8]">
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

  // Replay state (active only after completion / authorized reveal)
  const [replayIndex, setReplayIndex] = useState(0);
  const [isReplaying, setIsReplaying] = useState(false);

  // Refs for single-flight and stale runId rejection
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

  // Auto-advance replay timer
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
      // Reject stale response if user started a new run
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
      <div className="relative min-h-screen bg-[#080D17] text-[#F1F5F9]">
        {/* Subtle film-grain atmosphere */}
        <div
          aria-hidden="true"
          className="film-grain-overlay pointer-events-none fixed inset-0 z-0"
        />

        {/* Compact Brand Header */}
        <header className="relative z-10 border-b border-slate-800/90 bg-[#080D17]/95">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex items-baseline gap-3">
              <h1 className="text-lg font-bold tracking-tight text-[#F1F5F9]">
                MIDWAY
              </h1>
              <span className="hidden text-xs text-[#94A3B8] sm:inline">
                Discover, Don&apos;t Memorize · Every answer begins with a
                better question.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div
                data-testid="turn-counter"
                className="font-mono-num rounded border border-slate-700/70 bg-[#111C2D] px-2.5 py-1 text-xs text-[#F1F5F9]"
              >
                Turn {tutorState?.turnCount ?? 0} /{" "}
                {tutorState?.maxTurns ?? 3}
              </div>
              <div
                data-testid="hint-counter"
                className="font-mono-num rounded border border-slate-700/70 bg-[#111C2D] px-2.5 py-1 text-xs text-[#FBBF24]"
              >
                Hints {tutorState?.hintsUsed ?? 0} /{" "}
                {tutorState?.maxHints ?? 2}
              </div>

              {tutorState && !tutorState.completed && (
                <button
                  type="button"
                  onClick={handleRevealSolution}
                  disabled={isSubmitting || isStarting}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-600 bg-[#111C2D] px-3 py-1 text-xs font-medium text-[#F1F5F9] transition hover:border-[#5EEAD4]/60 hover:text-[#5EEAD4] disabled:cursor-not-allowed disabled:opacity-40"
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
                  className="inline-flex items-center gap-1.5 rounded bg-[#5EEAD4] px-3 py-1 text-xs font-semibold text-[#080D17] transition hover:bg-[#5EEAD4]/90 disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Start New Run
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Persistent Practice Problem Bar */}
        <section
          aria-label="Practice Problem"
          className="relative z-10 border-b border-slate-800/80 bg-[#0D1524]"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#5EEAD4]">
                Binary Search Lab
              </span>
              <span className="font-mono-num text-xs text-[#F1F5F9] sm:text-sm">
                Array: [{PRACTICE_ARRAY.join(", ")}]
              </span>
              <span className="font-mono-num rounded border border-[#5EEAD4]/40 bg-[#5EEAD4]/10 px-2 py-0.5 text-xs font-semibold text-[#5EEAD4]">
                Target: {PRACTICE_TARGET}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setViewMode((prev) => (prev === "2d" ? "3d" : "2d"))
                }
                className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#111C2D] px-2.5 py-1 text-xs text-[#94A3B8] transition hover:border-slate-500 hover:text-[#F1F5F9]"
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

              <button
                type="button"
                onClick={() => setShowConceptDrawer((v) => !v)}
                aria-expanded={showConceptDrawer}
                className="inline-flex items-center gap-1 rounded border border-slate-700 bg-[#111C2D] px-2.5 py-1 text-xs text-[#94A3B8] transition hover:border-slate-500 hover:text-[#F1F5F9]"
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
          </div>

          <AnimatePresence>
            {showConceptDrawer && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18 }}
                className="overflow-hidden border-t border-slate-800/80 bg-[#080D17]"
              >
                <div className="mx-auto grid max-w-7xl gap-4 px-4 py-3 text-xs text-[#94A3B8] sm:grid-cols-2 sm:px-6">
                  <div>
                    <p className="mb-1.5 font-semibold text-[#F1F5F9]">
                      Authoritative Rules
                    </p>
                    <ul className="space-y-1">
                      {CONCEPT_CARD.facts.slice(0, 6).map((f) => (
                        <li key={f}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="mb-1.5 font-semibold text-[#F1F5F9]">
                      Update &amp; Complexity Rules
                    </p>
                    <ul className="space-y-1">
                      {CONCEPT_CARD.facts.slice(6).map((f) => (
                        <li key={f}>• {f}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* Provider Fallback Notice */}
        {tutorState?.providerStatus === "fallback" && (
          <div
            role="status"
            className="border-b border-[#FBBF24]/30 bg-[#FBBF24]/10 px-4 py-1.5 text-center text-xs font-medium text-[#FBBF24]"
          >
            AI temporarily unavailable — fallback guidance.
          </div>
        )}

        {/* Main Workspace Grid */}
        <main className="relative z-10 mx-auto grid max-w-7xl gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
          {/* Left / Centerpiece Column: Point-Cloud AI Mentor + Array + Replay */}
          <div className="space-y-4 lg:col-span-7">
            {/* Immersive 3D Point-Cloud Mentor Stage */}
            <div
              className="relative h-[280px] w-full overflow-hidden rounded-lg border border-slate-800/90 bg-[radial-gradient(ellipse_at_center,rgba(94,234,212,0.06)_0%,rgba(8,13,23,1)_72%)] sm:h-[360px] lg:h-[400px]"
              role="region"
              aria-label="MIDWAY 3D Point-Cloud AI Mentor"
            >
              <MentorPointCloud
                reducedMotion={reducedMotion}
                isEvaluating={isSubmitting}
                isCompleted={Boolean(tutorState?.completed)}
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-[#080D17]/95 via-[#080D17]/55 to-transparent px-4 pb-3 pt-8">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#5EEAD4]/80">
                    Socratic Companion
                  </p>
                  <p className="text-xs text-[#F5EFE6]/80">
                    Every answer begins with a better question.
                  </p>
                </div>
                <span className="hidden text-[11px] text-[#94A3B8] sm:inline">
                  Move cursor to illuminate
                </span>
              </div>
            </div>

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
              <div className="flex items-center gap-2 rounded-lg border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-3.5 py-2.5 text-xs text-[#FBBF24]">
                <Lightbulb className="h-4 w-4 shrink-0" />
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

            {/* Reasoning Evidence & Misconception Map (collapsible on mobile) */}
            <section
              aria-label="Reasoning Evidence and Misconception Map"
              className="rounded-lg border border-slate-700/50 bg-[#111C2D] p-3.5 sm:p-4"
            >
              <button
                type="button"
                onClick={() => setShowMobileCheckpoints((v) => !v)}
                aria-expanded={showMobileCheckpoints}
                className="flex w-full items-center justify-between text-left lg:pointer-events-none"
              >
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Reasoning Checkpoints &amp; Misconception Map
                </h2>
                <span className="inline-flex items-center gap-1 text-xs text-[#94A3B8] lg:hidden">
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
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {CONCEPT_CARD.requiredExplanations.map((cp) => {
                    const done =
                      tutorState?.demonstratedCheckpoints.includes(cp.id) ??
                      false;
                    return (
                      <div
                        key={cp.id}
                        className={`flex items-center gap-2 rounded border px-2.5 py-2 text-xs ${
                          done
                            ? "border-[#5EEAD4]/50 bg-[#5EEAD4]/10 text-[#F1F5F9]"
                            : "border-slate-700/50 bg-[#080D17] text-[#94A3B8]"
                        }`}
                      >
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            done ? "text-[#5EEAD4]" : "text-slate-600"
                          }`}
                        />
                        <span>{cp.label}</span>
                      </div>
                    );
                  })}
                </div>

                {tutorState && tutorState.observedMisconceptions.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-700/50 pt-3">
                    <span className="mr-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#FBBF24]">
                      <ShieldAlert className="h-3.5 w-3.5" />
                      Observed Gaps:
                    </span>
                    {tutorState.observedMisconceptions.map((m) => (
                      <span
                        key={m}
                        className="rounded border border-[#FBBF24]/40 bg-[#FBBF24]/10 px-2 py-0.5 text-[11px] text-[#FBBF24]"
                      >
                        {MISCONCEPTION_LABELS[m]}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: AI Mentor Conversation + Composer + Summary */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <section
              aria-label="Socratic Tutor Conversation"
              className="flex flex-1 flex-col rounded-lg border border-slate-700/60 bg-[#111C2D]"
            >
              <div className="border-b border-slate-700/50 px-4 py-3">
                <h2 className="text-sm font-semibold text-[#F1F5F9]">
                  Explain Your Binary Search Trace
                </h2>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Include initial <code className="font-mono-num">low</code>/
                  <code className="font-mono-num">high</code>, every{" "}
                  <code className="font-mono-num">mid</code> index &amp; value,
                  boundary updates, final index, and middle elements inspected.
                </p>
              </div>

              {/* Messages */}
              <div className="max-h-[340px] min-h-[200px] flex-1 space-y-3 overflow-y-auto p-4">
                {(!tutorState || tutorState.messages.length === 0) && (
                  <div className="rounded border border-slate-700/50 bg-[#080D17] p-3 text-xs leading-relaxed text-[#94A3B8]">
                    Welcome to MIDWAY. Trace how Binary Search locates{" "}
                    <span className="font-mono-num font-semibold text-[#5EEAD4]">
                      31
                    </span>{" "}
                    in{" "}
                    <span className="font-mono-num text-[#F1F5F9]">
                      [3, 8, 12, 17, 23, 31, 38, 42, 56]
                    </span>
                    . You have up to 3 turns.
                  </div>
                )}

                {tutorState?.messages.map((msg) => (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16 }}
                    className={`rounded-lg border p-3 text-sm leading-relaxed ${
                      msg.role === "learner"
                        ? "ml-6 border-slate-700/60 bg-[#080D17] text-[#F1F5F9]"
                        : "mr-4 border-[#5EEAD4]/30 bg-[#0D1524] text-[#F1F5F9]"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[11px] text-[#94A3B8]">
                      <span className="font-semibold uppercase tracking-wider">
                        {msg.role === "learner"
                          ? `You · Turn ${msg.turnNumber}`
                          : msg.action === "hint"
                            ? `MIDWAY · Hint ${msg.hintLevel ?? ""}`
                            : msg.action === "clarify"
                              ? "MIDWAY · Clarification"
                              : msg.action === "reveal"
                                ? "MIDWAY · Canonical Solution"
                                : "MIDWAY"}
                      </span>
                      {msg.fallbackUsed && (
                        <span className="text-[10px] text-[#FBBF24]">
                          Fallback guidance
                        </span>
                      )}
                    </div>
                    <p className="whitespace-pre-wrap">{msg.content}</p>
                  </motion.div>
                ))}
                <div ref={chatEndRef} />
              </div>

              {/* Accessible Live Region */}
              <div className="sr-only" aria-live="polite">
                {lastTutorMessage ? lastTutorMessage.content : ""}
                {tutorState?.summary
                  ? ` Run complete. Assessment: ${tutorState.summary.label}.`
                  : ""}
              </div>

              {/* Error Banner */}
              {errorMsg && (
                <div
                  role="alert"
                  className="mx-4 mb-2 flex items-center gap-2 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Composer */}
              <form
                onSubmit={handleSubmit}
                className="border-t border-slate-700/50 p-3"
              >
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
                  className="w-full resize-none rounded border border-slate-700 bg-[#080D17] p-2.5 text-sm text-[#F1F5F9] placeholder:text-slate-500 focus:border-[#5EEAD4] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />

                <div className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#94A3B8]">
                    Do not enter personal information.
                  </span>

                  <button
                    type="submit"
                    disabled={
                      isStarting ||
                      isSubmitting ||
                      Boolean(tutorState?.completed)
                    }
                    className="inline-flex items-center gap-1.5 rounded bg-[#5EEAD4] px-3.5 py-1.5 text-xs font-semibold text-[#080D17] transition hover:bg-[#5EEAD4]/90 disabled:cursor-not-allowed disabled:opacity-40"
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
                initial={{ opacity: 0, y: 8 }}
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
          </div>
        </main>
      </div>
    </MotionConfig>
  );
}
