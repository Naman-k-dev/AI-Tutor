"use client";

import dynamic from "next/dynamic";
import React, { useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import type { LearnerArrayDraft } from "@/components/lab/ArrayFallback2D";
import { CompanionStage } from "@/components/lab/CompanionStage";
import { LiveSpeechCaptions } from "@/components/lab/LiveSpeechCaptions";
import type { MentorInteractionState } from "@/components/lab/MentorPointCloud";
import { MisconceptionJourney } from "@/components/lab/MisconceptionJourney";
import { ReasoningUniverse } from "@/components/lab/ReasoningUniverse";
import { ReplayControls } from "@/components/lab/ReplayControls";
import { UnderstandingSummaryPanel } from "@/components/lab/UnderstandingSummaryPanel";
import type { ActiveSpeechState } from "@/hooks/useSpeechSynthesis";
import type {
  CompanionPreference,
  MidwayPreferences,
} from "@/lib/preferences";
import type { ReplayStep, TutorPublicState } from "@/lib/tutor-schemas";

const LabCanvas = dynamic(
  () => import("@/components/lab/LabCanvas").then((m) => m.LabCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[220px] items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-xs text-[var(--mw-on-surface-muted)]">
        Loading Holographic 3D Array...
      </div>
    ),
  }
);

interface CopilotOverlayProps {
  open: boolean;
  onClose: () => void;
  restoreFocusRef?: React.RefObject<HTMLElement | null>;
  tutorState: TutorPublicState | null;
  preferences: MidwayPreferences;
  resolvedTheme: "light" | "dark";
  effectiveReducedMotion: boolean;
  mentorState: MentorInteractionState;
  mentorStatusLabel: string;
  micLevel: number | null;
  speechBoundaryTick: number;
  focusIndex: number | null;
  activeReplayStep: ReplayStep | null;
  canShowFoundSummary: boolean;
  isReplayView: boolean;
  replayIndex: number;
  isReplaying: boolean;
  playbackSpeed: 0.5 | 1 | 2;
  narrationEnabled: boolean;
  isNarrating: boolean;
  inputValue: string;
  isStarting: boolean;
  isSubmitting: boolean;
  learnerDraft: LearnerArrayDraft;
  onChangeDraft: (next: LearnerArrayDraft) => void;
  onChangeInput: (val: string) => void;
  onSubmit: () => void;
  onRevealSolution: () => void;
  onStartNewRun: () => void;
  onToggleReplayView: () => void;
  onToggleAutoSpeak: () => void;
  onToggleDictation: () => void;
  onCancelDictation: () => void;
  onUndoDictation: () => void;
  dictationIsListening: boolean;
  dictationInterim: string;
  dictationElapsed: number;
  dictationCanUndo: boolean;
  onChangeSpeed: (s: 0.5 | 1 | 2) => void;
  onPrevReplay: () => void;
  onNextReplay: () => void;
  onSelectReplayStep: (idx: number) => void;
  onToggleReplayPlay: () => void;
  onResetReplay: () => void;
  onToggleNarration: () => void;
  onStopNarration: () => void;
  onActionNotice: (msg: string) => void;
  onSwitchCompanion: (companion: CompanionPreference) => void;
  openingQuestionText: string;
  activeSpeech: ActiveSpeechState | null;
  wordRange: { start: number; end: number } | null;
  speechIsPaused: boolean;
  onPauseSpeech: () => void;
  onResumeSpeech: () => void;
  onStopSpeech: () => void;
}

export function CopilotOverlay({
  open,
  onClose,
  restoreFocusRef,
  tutorState,
  preferences,
  resolvedTheme,
  effectiveReducedMotion,
  mentorState,
  mentorStatusLabel,
  micLevel,
  speechBoundaryTick,
  focusIndex,
  activeReplayStep,
  canShowFoundSummary,
  isReplayView,
  replayIndex,
  isReplaying,
  playbackSpeed,
  narrationEnabled,
  isNarrating,
  inputValue,
  isStarting,
  isSubmitting,
  learnerDraft,
  onChangeDraft,
  onChangeInput,
  onSubmit,
  onRevealSolution,
  onStartNewRun,
  onToggleReplayView,
  onToggleAutoSpeak,
  onToggleDictation,
  onCancelDictation,
  onUndoDictation,
  dictationIsListening,
  dictationInterim,
  dictationElapsed,
  dictationCanUndo,
  onChangeSpeed,
  onPrevReplay,
  onNextReplay,
  onSelectReplayStep,
  onToggleReplayPlay,
  onResetReplay,
  onToggleNarration,
  onStopNarration,
  onActionNotice,
  onSwitchCompanion,
  openingQuestionText,
  activeSpeech,
  wordRange,
  speechIsPaused,
  onPauseSpeech,
  onResumeSpeech,
  onStopSpeech,
}: CopilotOverlayProps) {
  const exitBtnRef = useRef<HTMLButtonElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef(false);

  useEffect(() => {
    if (open) {
      prevOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      exitBtnRef.current?.focus();

      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
        }
      };
      window.addEventListener("keydown", onKey);
      return () => {
        document.body.style.overflow = prevOverflow;
        window.removeEventListener("keydown", onKey);
      };
    } else if (prevOpenRef.current) {
      prevOpenRef.current = false;
      restoreFocusRef?.current?.focus?.();
    }
  }, [open, onClose, restoreFocusRef]);

  useEffect(() => {
    if (!open) return;
    transcriptEndRef.current?.scrollIntoView({
      behavior: effectiveReducedMotion ? "auto" : "smooth",
      block: "nearest",
    });
  }, [open, tutorState?.messages.length, isSubmitting, effectiveReducedMotion]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-[var(--mw-surface)] text-[var(--mw-on-surface)]"
      role="dialog"
      aria-modal="true"
      aria-label="Immersive Copilot Mode"
    >
      {/* Top Copilot Bar */}
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--mw-outline-variant)] bg-[var(--mw-surface)]/95 px-4 py-2.5 backdrop-blur sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono-num text-xs font-medium uppercase tracking-widest text-[var(--mw-secondary)]">
            MIDWAY · COPILOT
          </span>
          <span className="font-mono-num rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[11px] text-[var(--mw-on-surface)]">
            {mentorStatusLabel}
          </span>
          <span className="font-mono-num text-xs text-[var(--mw-on-surface-variant)]">
            TURN {tutorState?.turnCount ?? 0}/{tutorState?.maxTurns ?? 3}
          </span>
          <span className="font-mono-num text-xs text-[var(--mw-on-surface-muted)]">
            HINTS {tutorState?.hintsUsed ?? 0}/{tutorState?.maxHints ?? 2}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={preferences.autoSpeakReplies}
            onClick={onToggleAutoSpeak}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
              preferences.autoSpeakReplies
                ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] text-[var(--mw-on-secondary-container)]"
                : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]"
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Auto-Speak {preferences.autoSpeakReplies ? "On" : "Off"}</span>
          </button>

          {tutorState && !tutorState.completed && (
            <button
              type="button"
              onClick={onRevealSolution}
              disabled={isStarting || isSubmitting}
              className="cursor-pointer rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-3 py-1 text-xs font-medium text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)] disabled:opacity-40"
            >
              Show Solution
            </button>
          )}

          {tutorState?.completed &&
            tutorState.replayTrace &&
            tutorState.replayTrace.length > 0 && (
              <button
                type="button"
                onClick={onToggleReplayView}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-3 py-1 text-xs font-medium text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
              >
                <Play className="h-3.5 w-3.5" />
                {isReplayView ? "Summary" : "Narrated Replay"}
              </button>
            )}

          {tutorState?.completed && (
            <button
              type="button"
              onClick={onStartNewRun}
              disabled={isStarting}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-primary)] bg-[var(--mw-primary)] px-3 py-1 text-xs font-medium text-[var(--mw-on-primary)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Start New Run
            </button>
          )}

          <button
            ref={exitBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Exit Copilot Mode"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-3 py-1 text-xs font-medium text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Copilot Mode
          </button>
        </div>
      </header>

      {/* Main Copilot Two-Column Spatial Grid */}
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 gap-5 p-4 sm:p-6 lg:grid-cols-12">
        {/* Embodied Mentor Stage */}
        <div className="flex flex-col gap-3 lg:col-span-5">
          <div className="flex items-center justify-between gap-2 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2.5 py-1.5">
            <span className="font-mono-num text-[10px] uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
              Companion
            </span>
            <div className="flex items-center gap-1" role="group" aria-label="Copilot companion switcher">
              {(
                [
                  { id: "midway", label: "MIDWAY" },
                  { id: "atlas", label: "ATLAS" },
                  { id: "minimal", label: "Minimal" },
                ] as Array<{ id: CompanionPreference; label: string }>
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSwitchCompanion(c.id)}
                  aria-pressed={preferences.companion === c.id}
                  className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    preferences.companion === c.id
                      ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[260px] w-full overflow-hidden rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] sm:h-[380px] lg:h-[440px]">
            <CompanionStage
              companion={preferences.companion}
              reducedMotion={effectiveReducedMotion}
              mentorState={mentorState}
              micLevel={micLevel}
              speechBoundaryTick={speechBoundaryTick}
              focusIndex={focusIndex}
              theme={resolvedTheme}
              graphicsQuality={preferences.graphicsQuality}
              atlasAccent={preferences.atlasAccent}
              atlasMotionIntensity={preferences.atlasMotionIntensity}
            />
          </div>

          {preferences.captionsEnabled && activeSpeech && (
            <LiveSpeechCaptions
              activeSpeech={activeSpeech}
              wordRange={wordRange}
              isPaused={speechIsPaused}
              onPause={onPauseSpeech}
              onResume={onResumeSpeech}
              onStop={onStopSpeech}
              variant="copilot"
            />
          )}

          <ReasoningUniverse tutorState={tutorState} />
        </div>

        {/* Holographic Teaching Lab + Conversation + Voice Composer */}
        <div className="flex flex-col gap-4 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-4 py-2.5">
            <div>
              <h2 className="font-serif-editorial text-xl text-[var(--mw-on-surface)]">
                Binary Search · Target: 31
              </h2>
              <p className="text-xs text-[var(--mw-on-surface-muted)]">
                Array: [3, 8, 12, 17, 23, 31, 38, 42, 56] (zero-based indices 0–8)
              </p>
            </div>
            <span className="font-mono-num text-xs text-[var(--mw-secondary)]">
              3D HOLOGRAPHIC STAGE
            </span>
          </div>

          <LabCanvas
            replayStep={activeReplayStep}
            completedFoundIndex={
              canShowFoundSummary
                ? (tutorState?.replayTrace?.at(-1)?.mid ?? null)
                : null
            }
            activeTutoring={Boolean(
              tutorState && !tutorState.completed && !isReplayView
            )}
            draft={learnerDraft}
            onChangeDraft={onChangeDraft}
            onInsertDraftToComposer={(note) =>
              onChangeInput(inputValue.trim() ? `${inputValue.trim()} ${note}` : note)
            }
            reducedMotion={effectiveReducedMotion}
            theme={resolvedTheme}
            graphicsQuality={preferences.graphicsQuality}
          />

          {/* Live Transcript */}
          <div
            className="flex max-h-[200px] flex-col gap-2 overflow-y-auto rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-low)] p-3"
            aria-label="Copilot Live Transcript"
          >
            {(!tutorState || tutorState.messages.length === 0) && (
              <p dir="auto" className="text-xs text-[var(--mw-on-surface-muted)]">
                Opening Prompt: {openingQuestionText}
              </p>
            )}
            {tutorState?.messages.map((m) => (
              <div
                key={m.id}
                className={`rounded border px-3 py-2 text-xs ${
                  m.role === "learner"
                    ? "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-variant)]"
                    : "border-[var(--mw-outline)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface)]"
                }`}
              >
                <span className="font-mono-num mr-2 text-[10px] uppercase text-[var(--mw-secondary)]">
                  {m.role === "learner" ? `YOU · T${m.turnNumber}` : "MENTOR"}:
                </span>
                <span className="whitespace-pre-wrap">{m.content}</span>
              </div>
            ))}
            {isSubmitting && (
              <span className="font-mono-num text-xs text-[var(--mw-secondary)]">
                Analyzing learner reasoning...
              </span>
            )}
            <div ref={transcriptEndRef} />
          </div>

          {tutorState?.completed &&
          isReplayView &&
          tutorState.replayTrace &&
          tutorState.replayTrace.length > 0 ? (
            <ReplayControls
              steps={tutorState.replayTrace}
              currentIndex={replayIndex}
              isPlaying={isReplaying}
              playbackSpeed={playbackSpeed}
              narrationEnabled={narrationEnabled}
              isNarrating={isNarrating}
              onToggleNarration={onToggleNarration}
              onStopNarration={onStopNarration}
              onChangeSpeed={onChangeSpeed}
              onPrev={onPrevReplay}
              onNext={onNextReplay}
              onSelectStep={onSelectReplayStep}
              onTogglePlay={onToggleReplayPlay}
              onResetReplay={onResetReplay}
            />
          ) : tutorState?.completed && tutorState.summary ? (
            <div className="flex flex-col gap-3">
              <UnderstandingSummaryPanel
                summary={tutorState.summary}
                tutorState={tutorState}
                onActionNotice={onActionNotice}
              />
              <MisconceptionJourney tutorState={tutorState} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {dictationIsListening && (
                <div className="font-mono-num flex items-center justify-between text-[11px] text-[var(--mw-secondary)]">
                  <span>
                    Listening · {Math.floor(dictationElapsed / 60)}:
                    {String(dictationElapsed % 60).padStart(2, "0")}
                  </span>
                  {dictationInterim && (
                    <span className="truncate italic text-[var(--mw-on-surface-muted)]">
                      {dictationInterim}
                    </span>
                  )}
                </div>
              )}

              <textarea
                aria-label="Copilot Binary Search explanation"
                rows={2}
                value={inputValue}
                onChange={(e) => onChangeInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return;
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                    e.preventDefault();
                    onSubmit();
                  }
                }}
                disabled={isStarting || isSubmitting || Boolean(tutorState?.completed)}
                placeholder="Speak via Dictate or type your step-by-step trace..."
                className="w-full resize-none rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-3 py-2 text-sm text-[var(--mw-on-surface)] focus:border-[var(--mw-primary)] focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleDictation}
                    disabled={isStarting || isSubmitting}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium ${
                      dictationIsListening
                        ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] text-[var(--mw-on-secondary-container)]"
                        : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface)]"
                    }`}
                  >
                    {dictationIsListening ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" />
                        Stop Mic
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" />
                        Dictate
                      </>
                    )}
                  </button>
                  {dictationIsListening && (
                    <button
                      type="button"
                      onClick={onCancelDictation}
                      className="cursor-pointer rounded border border-[var(--mw-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--mw-on-surface-muted)]"
                    >
                      Cancel
                    </button>
                  )}
                  {dictationCanUndo && (
                    <button
                      type="button"
                      onClick={onUndoDictation}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--mw-on-surface-muted)]"
                    >
                      <Undo2 className="h-3 w-3" />
                      Undo
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onSubmit}
                  disabled={isStarting || isSubmitting}
                  className="cursor-pointer rounded border border-[var(--mw-primary)] bg-[var(--mw-primary)] px-5 py-2 text-xs font-medium text-[var(--mw-on-primary)] hover:opacity-90 disabled:opacity-40"
                >
                  Submit Reasoning
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
