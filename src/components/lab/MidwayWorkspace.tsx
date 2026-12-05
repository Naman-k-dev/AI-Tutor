"use client";

import dynamic from "next/dynamic";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { MotionConfig } from "motion/react";
import {
  AlertCircle,
  Brain,
  ChevronDown,
  Command,
  Lightbulb,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Moon,
  Pause,
  Play,
  RotateCcw,
  SearchCheck,
  SlidersHorizontal,
  Sparkles,
  Square,
  Sun,
  Undo2,
  Volume2,
  X,
} from "lucide-react";
import { CONCEPT_CARD } from "@/lib/concept-card";
import { getLocalizedOpeningQuestion } from "@/lib/multilingual";
import {
  type CompanionPreference,
  DEFAULT_PREFERENCES,
  getPreferencesSnapshot,
  getServerPreferencesSnapshot,
  parsePreferencesSnapshot,
  resolveEffectiveTheme,
  savePreferences,
  subscribePreferences,
  type MidwayPreferences,
} from "@/lib/preferences";
import {
  CHECKPOINT_STATUS_LABELS,
  MISCONCEPTION_LABELS,
  type CheckpointId,
  type TutorPublicState,
} from "@/lib/tutor-schemas";
import { useSpeechDictation } from "@/hooks/useSpeechDictation";
import { useSpeechSynthesis } from "@/hooks/useSpeechSynthesis";
import {
  ArrayFallback2D,
  type LearnerArrayDraft,
} from "@/components/lab/ArrayFallback2D";
import {
  CommandPalette,
  type CommandPaletteAction,
} from "@/components/lab/CommandPalette";
import { CompanionStage } from "@/components/lab/CompanionStage";
import { ExpandedArrayDialog } from "@/components/lab/ExpandedArrayDialog";
import { LiveSpeechCaptions } from "@/components/lab/LiveSpeechCaptions";
import type { MentorInteractionState } from "@/components/lab/MentorPointCloud";
import { MisconceptionJourney } from "@/components/lab/MisconceptionJourney";
import { ReasoningUniverse } from "@/components/lab/ReasoningUniverse";
import { ReplayControls } from "@/components/lab/ReplayControls";
import { SettingsModal } from "@/components/lab/SettingsModal";
import { StructuredTraceBuilder } from "@/components/lab/StructuredTraceBuilder";
import { UnderstandingSummaryPanel } from "@/components/lab/UnderstandingSummaryPanel";

const CopilotOverlay = dynamic(
  () =>
    import("@/components/lab/CopilotOverlay").then((m) => m.CopilotOverlay),
  { ssr: false }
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

function renderHighlightedSpeechText(
  text: string,
  wordRange: { start: number; end: number } | null,
  speakingMsgId: string | null,
  msgId: string
): React.ReactNode {
  if (!wordRange || speakingMsgId !== msgId || wordRange.end <= wordRange.start) {
    return text;
  }
  const start = Math.max(0, Math.min(text.length, wordRange.start));
  const end = Math.max(start, Math.min(text.length, wordRange.end));
  if (end <= start) return text;
  return (
    <>
      {text.slice(0, start)}
      <mark className="rounded bg-[var(--mw-secondary-container)] px-0.5 text-[var(--mw-on-secondary-container)]">
        {text.slice(start, end)}
      </mark>
      {text.slice(end)}
    </>
  );
}

function getCheckpointDisplayStatus(
  cpId: CheckpointId,
  tutorState: TutorPublicState | null
): {
  label: string;
  tone: "awaiting" | "demonstrated" | "needs_reasoning" | "contradicted";
} {
  const authoritative = tutorState?.checkpointStates?.[cpId];
  if (authoritative) {
    if (authoritative.status === "demonstrated") {
      return {
        label: CHECKPOINT_STATUS_LABELS.demonstrated,
        tone: "demonstrated",
      };
    }
    if (
      authoritative.status === "contradicted" ||
      authoritative.status === "incorrect"
    ) {
      return {
        label: CHECKPOINT_STATUS_LABELS[authoritative.status],
        tone: "contradicted",
      };
    }
    if (authoritative.status === "incomplete") {
      return { label: "Needs further reasoning", tone: "needs_reasoning" };
    }
    return {
      label: CHECKPOINT_STATUS_LABELS.awaiting_evidence,
      tone: "awaiting",
    };
  }
  if (!tutorState || tutorState.turnCount === 0) {
    return { label: "Awaiting evidence", tone: "awaiting" };
  }
  if (tutorState.demonstratedCheckpoints.includes(cpId)) {
    return { label: "Demonstrated", tone: "demonstrated" };
  }
  return { label: "Needs further reasoning", tone: "needs_reasoning" };
}

function subscribeSystemPrefersLight(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: light)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function getSystemPrefersLight(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: light)").matches
  );
}
function subscribeSystemReducedMotion(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
function getSystemReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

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
  const [playbackSpeed, setPlaybackSpeed] = useState<0.5 | 1 | 2>(1);
  const [composerMode, setComposerMode] = useState<"free" | "structured">(
    "free"
  );
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [replayNarration, setReplayNarration] = useState(false);
  const [intelligenceView, setIntelligenceView] = useState<
    "checkpoints" | "universe"
  >("checkpoints");
  const [respondingPulse, setRespondingPulse] = useState(false);
  const [learnerDraft, setLearnerDraft] = useState<LearnerArrayDraft>({
    low: null,
    mid: null,
    high: null,
  });

  // Preferences & Theme via useSyncExternalStore (zero hydration mismatch)
  const prefsRaw = useSyncExternalStore(
    subscribePreferences,
    getPreferencesSnapshot,
    getServerPreferencesSnapshot
  );
  const preferences = useMemo(
    () => parsePreferencesSnapshot(prefsRaw),
    [prefsRaw]
  );
  const systemLight = useSyncExternalStore(
    subscribeSystemPrefersLight,
    getSystemPrefersLight,
    () => false
  );
  const systemReducedMotion = useSyncExternalStore(
    subscribeSystemReducedMotion,
    getSystemReducedMotion,
    () => false
  );
  const resolvedTheme: "light" | "dark" =
    preferences.theme === "light" || preferences.theme === "dark"
      ? preferences.theme
      : systemLight
        ? "light"
        : "dark";

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const updatePreferences = useCallback(
    (next: MidwayPreferences, isRestoreDefaults = false) => {
      const prevQuality = preferences.graphicsQuality;
      savePreferences(next);
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute(
          "data-theme",
          resolveEffectiveTheme(next.theme)
        );
      }
      if (isRestoreDefaults) {
        setStatusNotice("Workspace preferences restored to defaults.");
      } else if (prevQuality !== next.graphicsQuality) {
        setStatusNotice(
          `Visualization mode changed to ${
            next.graphicsQuality === "2d" ? "2D" : next.graphicsQuality.toUpperCase()
          }.`
        );
      }
    },
    [preferences.graphicsQuality]
  );

  // Voice, Fullscreen, Auto-scroll, Status feedback, and Concurrency Refs
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [expandedModalOpen, setExpandedModalOpen] = useState(false);
  const [isUserScrolledUp, setIsUserScrolledUp] = useState(false);
  const arraySectionRef = useRef<HTMLElement | null>(null);
  const expandBtnRef = useRef<HTMLButtonElement | null>(null);
  const copilotBtnRef = useRef<HTMLButtonElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const chatBottomRef = useRef<HTMLDivElement | null>(null);
  const inputValueRef = useRef(inputValue);
  const speakTtsRef = useRef<(id: string, text: string) => void>(() => {});
  const stopTtsRef = useRef<() => void>(() => {});
  const cancelDictationRef = useRef<() => void>(() => {});
  const respondingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeRunIdRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const actionSeqRef = useRef(0);
  const activeAbortRef = useRef<AbortController | null>(null);

  const tts = useSpeechSynthesis({
    language: preferences.language,
    voiceByLang: preferences.voiceByLang,
    preferredVoiceURI: preferences.voiceURI,
    rate: preferences.speechRate,
    pitch: preferences.speechPitch,
    allowHindiFallbackOverride: preferences.allowHindiFallbackOverride,
    onBeforeSpeak: () => cancelDictationRef.current(),
  });

  const dictation = useSpeechDictation({
    language: preferences.language,
    dictationLocale: preferences.dictationLocale,
    getComposerText: () => inputValueRef.current,
    setComposerText: setInputValue,
    onBeforeStart: () => stopTtsRef.current(),
  });

  useEffect(() => {
    inputValueRef.current = inputValue;
  }, [inputValue]);

  useEffect(() => {
    speakTtsRef.current = tts.speak;
    stopTtsRef.current = tts.stop;
    cancelDictationRef.current = dictation.cancelListening;
  }, [tts.speak, tts.stop, dictation.cancelListening]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.setAttribute("data-theme", resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    const onFs = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      document.removeEventListener("fullscreenchange", onFs);
      if (respondingTimerRef.current) {
        clearTimeout(respondingTimerRef.current);
      }
      stopTtsRef.current();
      cancelDictationRef.current();
    };
  }, []);

  const effectiveReducedMotion =
    systemReducedMotion || preferences.reducedMotionOverride === "reduce";

  const triggerRespondingPulse = useCallback(() => {
    if (respondingTimerRef.current) {
      clearTimeout(respondingTimerRef.current);
    }
    setRespondingPulse(true);
    respondingTimerRef.current = setTimeout(() => {
      setRespondingPulse(false);
      respondingTimerRef.current = null;
    }, 1800);
  }, []);

  const startNewRun = useCallback(async () => {
    // Allow resetting even if a previous request is in-flight by aborting & superseding it cleanly
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    actionSeqRef.current += 1;
    const seq = actionSeqRef.current;

    inFlightRef.current = true;
    tts.stop();
    dictation.cancelListening();
    if (respondingTimerRef.current) {
      clearTimeout(respondingTimerRef.current);
      respondingTimerRef.current = null;
    }
    setRespondingPulse(false);
    setIsStarting(true);
    setIsSubmitting(false);
    setErrorMsg(null);
    setStatusNotice(null);
    setIsReplaying(false);
    setIsReplayView(false);
    setReplayNarration(false);
    setReplayIndex(0);
    setExpandedModalOpen(false);
    setIsUserScrolledUp(false);
    setInputValue("");
    setComposerMode("free");
    setLearnerDraft({ low: null, mid: null, high: null });
    setPendingMessage(null);
    setDismissedHintMsgId(null);

    const controller = new AbortController();
    activeAbortRef.current = controller;

    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        state?: TutorPublicState;
        sessionToken?: string;
        error?: string;
      };
      if (seq !== actionSeqRef.current) return;
      if (!res.ok || !data.state || !data.sessionToken) {
        throw new Error(data.error || "Unable to initialize tutoring session.");
      }
      activeRunIdRef.current = data.state.runId;
      setTutorState(data.state);
      setSessionToken(data.sessionToken);
    } catch (err) {
      if ((err as Error)?.name === "AbortError" || seq !== actionSeqRef.current) {
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Network request failed while starting a new run."
      );
    } finally {
      if (seq === actionSeqRef.current) {
        activeAbortRef.current = null;
        inFlightRef.current = false;
        setIsStarting(false);
      }
    }
  }, [tts, dictation]);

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
    const delayMs = Math.round(1600 / playbackSpeed);
    const timer = setTimeout(() => {
      setReplayIndex((prev) => {
        const next = Math.min(prev + 1, steps.length - 1);
        if (next >= steps.length - 1) {
          setIsReplaying(false);
        }
        return next;
      });
    }, delayMs);
    return () => clearTimeout(timer);
  }, [isReplaying, replayIndex, playbackSpeed, tutorState?.replayTrace]);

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

    dictation.stopListening();
    const requestRunId = tutorState.runId;
    const submissionId = generateSubmissionId();
    const submittedText = inputValue;
    actionSeqRef.current += 1;
    const seq = actionSeqRef.current;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    inFlightRef.current = true;
    setIsSubmitting(true);
    setIsUserScrolledUp(false);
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
          preferredLanguage: preferences.language,
        }),
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        state?: TutorPublicState;
        sessionToken?: string;
        error?: string;
      };
      if (seq !== actionSeqRef.current || activeRunIdRef.current !== requestRunId) {
        return;
      }
      if (!res.ok || !data.state || !data.sessionToken) {
        throw new Error(data.error || "Submission failed.");
      }
      if (activeRunIdRef.current !== data.state.runId) {
        return;
      }
      setTutorState(data.state);
      setSessionToken(data.sessionToken);
      setInputValue("");
      setComposerMode("free");
      setDismissedHintMsgId(null);
      if (data.state.providerStatus === "fallback") {
        setStatusNotice("AI temporarily unavailable — fallback guidance active.");
      }
      if (!data.state.completed) {
        triggerRespondingPulse();
      }
      if (data.state.replayTrace && data.state.replayTrace.length > 0) {
        setReplayIndex(0);
      }
      const newestMsg = data.state.messages.at(-1);
      if (
        newestMsg?.role === "tutor" &&
        preferences.autoSpeakReplies &&
        preferences.voiceReadAloudEnabled
      ) {
        tts.speak(newestMsg.id, newestMsg.content);
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError" || seq !== actionSeqRef.current) {
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? `Network request failed: ${err.message}`
          : "Network request failed while submitting."
      );
    } finally {
      if (seq === actionSeqRef.current) {
        activeAbortRef.current = null;
        inFlightRef.current = false;
        setIsSubmitting(false);
        setPendingMessage(null);
      }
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

    dictation.cancelListening();
    const requestRunId = tutorState.runId;
    const submissionId = generateSubmissionId();
    actionSeqRef.current += 1;
    const seq = actionSeqRef.current;
    const controller = new AbortController();
    activeAbortRef.current = controller;

    inFlightRef.current = true;
    setIsSubmitting(true);
    setIsUserScrolledUp(false);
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
          preferredLanguage: preferences.language,
        }),
        signal: controller.signal,
      });
      const data = (await res.json()) as {
        state?: TutorPublicState;
        sessionToken?: string;
        error?: string;
      };
      if (seq !== actionSeqRef.current || activeRunIdRef.current !== requestRunId) {
        return;
      }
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
      if ((err as Error)?.name === "AbortError" || seq !== actionSeqRef.current) {
        return;
      }
      setErrorMsg(
        err instanceof Error ? err.message : "Error revealing solution."
      );
    } finally {
      if (seq === actionSeqRef.current) {
        activeAbortRef.current = null;
        inFlightRef.current = false;
        setIsSubmitting(false);
        setPendingMessage(null);
      }
    }
  };

  const handleToggleDictation = () => {
    if (dictation.isListening) {
      dictation.stopListening();
    } else {
      dictation.startListening();
    }
  };

  const handleToggleSpeak = (msgId: string, text: string) => {
    if (tts.speakingMsgId === msgId) {
      tts.stop();
    } else {
      tts.speak(msgId, text);
    }
  };

  const handleToggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        // Ignore
      }
      return;
    }
    if (expandedModalOpen) {
      setExpandedModalOpen(false);
      return;
    }

    const target = arraySectionRef.current;
    const isCompactViewport =
      typeof window !== "undefined" && window.innerWidth < 640;

    if (
      target &&
      !isCompactViewport &&
      document.fullscreenEnabled &&
      typeof target.requestFullscreen === "function"
    ) {
      try {
        await target.requestFullscreen();
        if (document.fullscreenElement) {
          return;
        }
      } catch {
        // Fall through to accessible dialog expansion
      }
    }

    setExpandedModalOpen(true);
    setStatusNotice(
      isCompactViewport
        ? "Opened expanded array dialog."
        : "Native fullscreen unavailable — opened expanded array view."
    );
  };

  const scrollConversationToBottom = useCallback(
    (force = false) => {
      const el = chatScrollRef.current;
      if (!el) return;
      if (!force && isUserScrolledUp) return;
      el.scrollTo({
        top: el.scrollHeight,
        behavior: effectiveReducedMotion ? "auto" : "smooth",
      });
    },
    [effectiveReducedMotion, isUserScrolledUp]
  );

  const handleChatScroll = () => {
    const el = chatScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setIsUserScrolledUp(distanceFromBottom > 28);
  };

  useEffect(() => {
    scrollConversationToBottom(false);
  }, [
    tutorState?.messages.length,
    isSubmitting,
    pendingMessage,
    tutorState?.completed,
    scrollConversationToBottom,
  ]);

  const activeReplayStep =
    tutorState?.completed &&
    isReplayView &&
    tutorState.replayTrace &&
    tutorState.replayTrace.length > 0
      ? (tutorState.replayTrace[replayIndex] ?? null)
      : null;

  // Keep replay narration synchronized with current step and stop immediately when leaving or stepping
  useEffect(() => {
    if (!isReplayView || !replayNarration || !activeReplayStep) {
      return;
    }
    stopTtsRef.current();
    speakTtsRef.current(
      `replay-step-${activeReplayStep.iteration}`,
      `Step ${activeReplayStep.iteration}. ${activeReplayStep.explanation}`
    );
    return () => {
      stopTtsRef.current();
    };
  }, [
    isReplayView,
    replayNarration,
    activeReplayStep,
  ]);

  const canShowFoundSummary =
    Boolean(tutorState?.completed) &&
    Boolean(tutorState?.replayTrace) &&
    !isReplayView;

  const lastTutorMessage = [...(tutorState?.messages ?? [])]
    .reverse()
    .find((m) => m.role === "tutor");

  const transcriptReady =
    !dictation.isListening &&
    dictation.canUndo &&
    inputValue.trim().length > 0 &&
    !isSubmitting &&
    !tutorState?.completed;

  const mentorState: MentorInteractionState = isSubmitting
    ? "thinking"
    : dictation.isListening
      ? "listening"
      : tts.speakingMsgId !== null && !tts.isPaused
        ? "speaking"
        : transcriptReady
          ? "transcript_ready"
          : respondingPulse
            ? "responding"
            : isReplayView && Boolean(activeReplayStep)
              ? "demonstrating"
              : tutorState?.completed
                ? "completed"
                : tutorState?.providerStatus === "fallback"
                  ? "provider_unavailable"
                  : "idle";

  const focusIndex =
    isReplayView && activeReplayStep
      ? activeReplayStep.mid
      : learnerDraft.mid;

  const leftStageStatus = isSubmitting
    ? "THINKING..."
    : dictation.isListening
      ? "LISTENING"
      : tts.speakingMsgId !== null && !tts.isPaused
        ? "SPEAKING"
        : transcriptReady
          ? "TRANSCRIPT READY"
          : respondingPulse
            ? "RESPONDING"
            : isReplayView
              ? "DEMONSTRATING REPLAY"
              : tutorState?.completed
                ? "SESSION COMPLETE"
                : tutorState?.providerStatus === "fallback"
                  ? "FALLBACK MODE"
                  : (tutorState?.hintsUsed ?? 0) > 0
                    ? `HINT ${tutorState?.hintsUsed}/${tutorState?.maxHints} ACTIVE`
                    : "SOCRATIC MODE";

  const evidenceCount = tutorState?.demonstratedCheckpoints.length ?? 0;
  const intelligenceStatus = isSubmitting
    ? "UPDATING CHECKPOINTS"
    : tutorState?.completed && evidenceCount === 5
      ? "5/5 EVIDENCE VERIFIED"
      : (tutorState?.turnCount ?? 0) === 0
        ? "Awaiting your first attempt"
        : evidenceCount > 0
          ? "EVIDENCE IN PROGRESS"
          : "NEEDS FURTHER REASONING";

  const cycleThemeQuick = useCallback(() => {
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    updatePreferences({ ...preferences, theme: nextTheme });
  }, [preferences, resolvedTheme, updatePreferences]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const commandActions: CommandPaletteAction[] = [
    {
      id: "toggle-copilot",
      label: copilotOpen ? "Exit Copilot Mode" : "Enter Copilot Mode",
      description: "Full-screen interactive mentor and holographic 3D array",
      onSelect: () => setCopilotOpen((o) => !o),
    },
    {
      id: "new-run",
      label: "Start New Run",
      description: "Reset the session and array draft markers",
      shortcut: "Action",
      onSelect: () => void startNewRun(),
    },
    {
      id: "toggle-composer-mode",
      label:
        composerMode === "free"
          ? "Switch to Structured Trace Builder"
          : "Switch to Free-Text Composer",
      description: "Draft low, mid, and high steps or write prose",
      disabled: Boolean(tutorState?.completed),
      onSelect: () =>
        setComposerMode((m) => (m === "free" ? "structured" : "free")),
    },
    {
      id: "toggle-dictation",
      label: dictation.isListening
        ? "Stop Voice Dictation"
        : "Start Voice Dictation",
      description: "Browser speech-to-text into the composer",
      disabled:
        isStarting || isSubmitting || Boolean(tutorState?.completed),
      onSelect: () => handleToggleDictation(),
    },
    {
      id: "show-solution",
      label: "Show Worked Solution",
      description: "Reveal canonical trace and finish run",
      disabled:
        !tutorState ||
        tutorState.completed ||
        isSubmitting ||
        isStarting,
      onSelect: () => void handleRevealSolution(),
    },
    {
      id: "toggle-replay",
      label: isReplayView ? "Back to Summary" : "Replay Worked Solution",
      description: "Step through low, mid, and high transitions",
      disabled: !(
        tutorState?.completed &&
        tutorState.replayTrace &&
        tutorState.replayTrace.length > 0
      ),
      onSelect: () => setIsReplayView((v) => !v),
    },
    {
      id: "toggle-theme",
      label:
        resolvedTheme === "dark"
          ? "Switch to Light Theme"
          : "Switch to Dark Theme",
      description: "Warm-paper light or dark studio",
      onSelect: () => cycleThemeQuick(),
    },
    {
      id: "open-settings",
      label: "Open Workspace Preferences",
      description: "Theme, language, graphics quality, voice & shortcuts",
      onSelect: () => setSettingsOpen(true),
    },
  ];

  const activeSpeechNotice = tts.unsupportedNotice ?? dictation.notice;

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-screen w-full bg-[var(--mw-surface)] text-[var(--mw-on-surface)]">
        <div
          aria-hidden="true"
          className="film-grain-overlay pointer-events-none fixed inset-0 z-0"
        />

        <div className="relative z-10 grid min-h-screen w-full grid-cols-1 lg:grid-cols-12">
          {/* LEFT STAGE */}
          <aside className="flex flex-col justify-between border-b border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-4 sm:p-6 lg:col-span-5 lg:min-h-screen lg:border-b-0 lg:border-r lg:p-8">
            <header className="flex items-center justify-between gap-2 border-b border-[var(--mw-outline-variant)] pb-3 lg:border-b-0 lg:pb-0">
              <div className="flex flex-col lg:flex-row lg:items-baseline lg:gap-4">
                <span className="font-mono-num text-[13px] tracking-widest text-[var(--mw-on-surface)] uppercase">
                  MIDWAY
                </span>
                <span className="text-[13px] text-[var(--mw-on-surface-muted)]">
                  Discover, Don&apos;t Memorize.
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-mono-num hidden text-xs font-medium tracking-[0.3px] text-[var(--mw-secondary)] lg:inline">
                  {isReplayView ? "REPLAY" : "LAB 01"}
                </span>

                {/* Mobile Telemetry + Quick Controls */}
                <div className="flex items-center gap-2 lg:hidden">
                  <span className="font-mono-num text-xs text-[var(--mw-on-surface-variant)]">
                    TURN {tutorState?.turnCount ?? 0}/
                    {tutorState?.maxTurns ?? 3}
                  </span>
                  <span className="font-mono-num text-xs text-[var(--mw-on-surface-muted)]">
                    HINTS {tutorState?.hintsUsed ?? 0}/
                    {tutorState?.maxHints ?? 2}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCopilotOpen(true)}
                    aria-label="Enter Copilot Mode"
                    className="inline-flex items-center gap-1 rounded border border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] px-2 py-1 text-[11px] font-medium text-[var(--mw-on-secondary-container)]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>Copilot</span>
                  </button>
                  <button
                    type="button"
                    onClick={cycleThemeQuick}
                    aria-label="Toggle light or dark theme"
                    className="rounded border border-[var(--mw-outline-variant)] p-1 text-[var(--mw-on-surface)]"
                  >
                    {resolvedTheme === "dark" ? (
                      <Sun className="h-3.5 w-3.5" />
                    ) : (
                      <Moon className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    aria-label="Open workspace preferences"
                    className="rounded border border-[var(--mw-outline-variant)] p-1 text-[var(--mw-on-surface)]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </header>

            {/* Editorial Headline + Real 3D Mentor */}
            <div className="my-3 flex items-center gap-4 lg:my-6 lg:flex-col lg:items-stretch lg:gap-6">
              <div className="order-2 flex flex-col gap-1.5 lg:order-1 lg:gap-2">
                <h1 className="font-serif-editorial text-[32px] leading-[36px] tracking-[-0.25px] text-[var(--mw-on-surface)] lg:text-[56px] lg:leading-[60px] lg:tracking-[-0.5px]">
                  Think in halves.
                </h1>
                <p className="max-w-prose text-[13px] leading-[18px] text-[var(--mw-on-surface-variant)] lg:text-[16px] lg:leading-[24px]">
                  Every answer begins with a better question.
                </p>
              </div>

              <div
                data-webgl-region="threejs-particle-mentor"
                className="relative order-1 h-28 w-24 shrink-0 overflow-hidden rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] lg:order-2 lg:aspect-[3/4] lg:h-auto lg:max-h-[460px] lg:w-full lg:rounded-none lg:border-0"
              >
                {!copilotOpen ? (
                  <CompanionStage
                    companion={preferences.companion}
                    reducedMotion={effectiveReducedMotion}
                    mentorState={mentorState}
                    micLevel={dictation.micLevel}
                    speechBoundaryTick={tts.boundaryTick}
                    focusIndex={focusIndex}
                    theme={resolvedTheme}
                    graphicsQuality={preferences.graphicsQuality}
                    atlasAccent={preferences.atlasAccent}
                    atlasMotionIntensity={preferences.atlasMotionIntensity}
                    onParticleCountChange={setActiveParticleCount}
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs text-[var(--mw-on-surface-muted)]">
                    Active in Copilot Mode
                  </div>
                )}
              </div>
            </div>

            <footer className="hidden items-center justify-between gap-2 border-t border-[var(--mw-outline-variant)] pt-4 lg:flex">
              <div className="flex items-center gap-2">
                <span
                  data-testid="companion-telemetry-label"
                  className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-on-surface-muted)]"
                >
                  {preferences.companion === "atlas"
                    ? "ATLAS · 3D HUMANOID"
                    : preferences.companion === "minimal"
                      ? "MINIMAL · 2D"
                      : `MENTOR · ${
                          activeParticleCount > 0
                            ? `${activeParticleCount.toLocaleString()} PARTICLES`
                            : "2D FALLBACK"
                        }`}
                </span>
                <div
                  className="inline-flex rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-0.5 text-[10px]"
                  role="group"
                  aria-label="Quick companion switcher"
                >
                  {(
                    [
                      { id: "midway", label: "Midway" },
                      { id: "atlas", label: "ATLAS" },
                      { id: "minimal", label: "Minimal" },
                    ] as Array<{ id: CompanionPreference; label: string }>
                  ).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        updatePreferences({ ...preferences, companion: c.id })
                      }
                      aria-pressed={preferences.companion === c.id}
                      className={`cursor-pointer rounded px-1.5 py-0.5 font-medium transition-colors ${
                        preferences.companion === c.id
                          ? "bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                          : "text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>
              <span
                className={`font-mono-num text-xs font-medium tracking-[0.3px] ${
                  tutorState?.completed
                    ? "text-[var(--mw-success)]"
                    : "text-[var(--mw-secondary)]"
                }`}
              >
                {leftStageStatus}
              </span>
            </footer>
          </aside>

          {/* RIGHT WORKSPACE */}
          <main className="flex flex-col justify-between gap-4 bg-[var(--mw-surface-low)] p-4 sm:p-6 lg:col-span-7 lg:gap-5 lg:p-8">
            {/* Desktop Top Telemetry & Controls */}
            <div className="hidden flex-wrap items-center justify-between gap-4 border-b border-[var(--mw-outline-variant)] pb-4 lg:flex">
              <div className="flex items-center gap-5">
                {isReplayView && activeReplayStep ? (
                  <>
                    <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-secondary)]">
                      REPLAY · STEP {replayIndex + 1}/
                      {tutorState?.replayTrace?.length ?? 3}
                    </span>
                    <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-on-surface-variant)]">
                      low = {activeReplayStep.low} · mid ={" "}
                      {activeReplayStep.mid} · high = {activeReplayStep.high}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      data-testid="turn-counter"
                      className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-on-surface-variant)]"
                    >
                      TURN {tutorState?.turnCount ?? 0}/
                      {tutorState?.maxTurns ?? 3}
                    </span>
                    <span
                      data-testid="hint-counter"
                      className={`font-mono-num text-xs font-medium tracking-[0.3px] ${
                        (tutorState?.hintsUsed ?? 0) > 0
                          ? "text-[var(--mw-secondary)]"
                          : "text-[var(--mw-on-surface-muted)]"
                      }`}
                    >
                      HINTS {tutorState?.hintsUsed ?? 0}/
                      {tutorState?.maxHints ?? 2}
                    </span>
                    {preferences.language !== "auto" && (
                      <span className="font-mono-num rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[11px] uppercase text-[var(--mw-secondary)]">
                        {preferences.language}
                      </span>
                    )}
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  ref={copilotBtnRef}
                  type="button"
                  onClick={() => setCopilotOpen(true)}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded border border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] px-3 text-xs font-medium text-[var(--mw-on-secondary-container)] transition-colors hover:opacity-90"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Enter Copilot Mode</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCommandPaletteOpen(true)}
                  aria-label="Open command palette"
                  title="Command Palette (Ctrl/Cmd + K)"
                  className="inline-flex h-9 cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2.5 font-mono-num text-[11px] text-[var(--mw-on-surface-muted)] transition-colors hover:bg-[var(--mw-surface-high)] hover:text-[var(--mw-on-surface)]"
                >
                  <Command className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>K</span>
                </button>

                <button
                  type="button"
                  onClick={cycleThemeQuick}
                  aria-label="Toggle light or dark theme"
                  title={`Switch to ${resolvedTheme === "dark" ? "light" : "dark"} theme`}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)]"
                >
                  {resolvedTheme === "dark" ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Open workspace preferences"
                  title="Preferences (Theme, Language, Graphics, Voice)"
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)]"
                >
                  <SlidersHorizontal className="h-4 w-4" />
                </button>

                {tutorState && !tutorState.completed && (
                  <button
                    type="button"
                    onClick={handleRevealSolution}
                    disabled={isSubmitting || isStarting}
                    className="inline-flex cursor-pointer items-center justify-center gap-2 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-4 py-2 text-[14px] font-medium text-[var(--mw-on-surface)] transition-colors hover:border-[var(--mw-primary)] hover:bg-[var(--mw-surface-high)] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Show Solution
                  </button>
                )}

                {tutorState?.completed &&
                  tutorState.replayTrace &&
                  tutorState.replayTrace.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        tts.stop();
                        setIsReplayView((v) => !v);
                      }}
                      className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-4 py-2 text-[14px] font-medium text-[var(--mw-on-surface)] transition-colors hover:border-[var(--mw-primary)] hover:bg-[var(--mw-surface-high)]"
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
                    className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded border border-[var(--mw-primary)] bg-[var(--mw-primary)] px-5 py-2 text-[14px] font-medium text-[var(--mw-on-primary)] transition-colors hover:opacity-90 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    Start New Run
                  </button>
                )}
              </div>
            </div>

            {/* Provider Fallback Banner & Global Status Feedback */}
            {tutorState?.providerStatus === "fallback" && (
              <div
                role="status"
                className="rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-4 py-2 text-xs font-medium text-[var(--mw-on-surface)]"
              >
                AI temporarily unavailable — fallback guidance.
              </div>
            )}

            {statusNotice && (
              <div
                role="status"
                className="no-print flex items-center justify-between gap-2 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-3 py-2 text-xs text-[var(--mw-secondary)]"
              >
                <span>{statusNotice}</span>
                <button
                  type="button"
                  onClick={() => setStatusNotice(null)}
                  aria-label="Dismiss status notice"
                  className="cursor-pointer text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Persistent Binary Search Practice Problem */}
            <section
              ref={arraySectionRef}
              aria-label="Binary Search Practice Problem"
              className="flex flex-col gap-3 rounded bg-[var(--mw-surface-low)] p-1 fullscreen:flex fullscreen:justify-center fullscreen:p-8"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-3">
                  <h2 className="font-serif-editorial text-[26px] leading-[32px] text-[var(--mw-on-surface)]">
                    {isReplayView ? "Worked Solution" : "Sorted Array"}
                  </h2>
                  <span className="font-mono-num text-[13px] text-[var(--mw-secondary)]">
                    {canShowFoundSummary && tutorState?.replayTrace
                      ? `TARGET: 31 · FOUND AT INDEX ${tutorState.replayTrace.at(-1)?.mid ?? ""}`
                      : "TARGET: 31"}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-on-surface-muted)]">
                    {canShowFoundSummary && tutorState?.replayTrace
                      ? `${tutorState.replayTrace.length} INSPECTIONS`
                      : isReplayView
                        ? "ACTIVE INTERVAL HIGHLIGHTED"
                        : "N = 9 · ZERO-BASED INDEX"}
                  </span>
                  <button
                    ref={expandBtnRef}
                    type="button"
                    onClick={handleToggleFullscreen}
                    aria-label={
                      isFullscreen || expandedModalOpen
                        ? "Exit fullscreen array view"
                        : "Fullscreen array view"
                    }
                    title={
                      isFullscreen || expandedModalOpen
                        ? "Exit fullscreen"
                        : "Fullscreen view"
                    }
                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] px-2 py-1 text-xs text-[var(--mw-on-surface-muted)] hover:bg-[var(--mw-surface-container)] hover:text-[var(--mw-on-surface)]"
                  >
                    {isFullscreen || expandedModalOpen ? (
                      <>
                        <Minimize2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Exit Fullscreen</span>
                      </>
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <ArrayFallback2D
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
                onChangeDraft={setLearnerDraft}
                onInsertDraftToComposer={(summaryText) => {
                  setInputValue((prev) =>
                    prev.trim() ? `${prev.trim()} ${summaryText}` : summaryText
                  );
                }}
              />

              {!isReplayView && (
                <details className="group rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)]">
                  <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 transition-colors hover:bg-[var(--mw-surface-high)]">
                    <span className="text-[14px] font-medium text-[var(--mw-on-surface)]">
                      Concept Card: Binary Search Invariant
                    </span>
                    <ChevronDown
                      className="h-4 w-4 text-[var(--mw-on-surface-variant)] transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <div className="border-t border-[var(--mw-outline-variant)] px-4 pb-3 pt-2.5 text-[13px] leading-[18px] text-[var(--mw-on-surface-muted)]">
                    <p>
                      In a sorted array, comparing the target against the middle
                      element at{" "}
                      <span className="font-mono-num text-[var(--mw-on-surface-variant)]">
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

            {/* CENTER DYNAMIC STATE */}
            {tutorState?.completed &&
            isReplayView &&
            tutorState.replayTrace &&
            tutorState.replayTrace.length > 0 ? (
              <ReplayControls
                steps={tutorState.replayTrace}
                currentIndex={replayIndex}
                isPlaying={isReplaying}
                playbackSpeed={playbackSpeed}
                narrationEnabled={replayNarration}
                isNarrating={Boolean(
                  tts.speakingMsgId?.startsWith("replay-step-") && !tts.isPaused
                )}
                onToggleNarration={() => {
                  setReplayNarration((prev) => {
                    if (prev) tts.stop();
                    return !prev;
                  });
                }}
                onStopNarration={tts.stop}
                onChangeSpeed={setPlaybackSpeed}
                onPrev={() => {
                  setIsReplaying(false);
                  tts.stop();
                  setReplayIndex((i) => Math.max(0, i - 1));
                }}
                onNext={() => {
                  setIsReplaying(false);
                  tts.stop();
                  setReplayIndex((i) =>
                    Math.min(
                      (tutorState.replayTrace?.length ?? 1) - 1,
                      i + 1
                    )
                  );
                }}
                onSelectStep={(idx) => {
                  setIsReplaying(false);
                  tts.stop();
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
                  tts.stop();
                  setReplayIndex(0);
                }}
              />
            ) : tutorState?.completed && tutorState.summary ? (
              <div className="flex flex-col gap-3">
                <UnderstandingSummaryPanel
                  summary={tutorState.summary}
                  tutorState={tutorState}
                  onActionNotice={setStatusNotice}
                />

                <MisconceptionJourney tutorState={tutorState} />

                <div className="grid grid-cols-2 gap-2 lg:hidden">
                  {tutorState.replayTrace &&
                    tutorState.replayTrace.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsReplayView(true)}
                        className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-4 py-2.5 text-[14px] font-medium text-[var(--mw-on-surface)]"
                      >
                        <Play className="h-4 w-4" aria-hidden="true" />
                        Replay Solution
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={startNewRun}
                    disabled={isStarting}
                    className="inline-flex items-center justify-center gap-1.5 rounded border border-[var(--mw-primary)] bg-[var(--mw-primary)] px-4 py-2.5 text-[14px] font-medium text-[var(--mw-on-primary)]"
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
                {(!tutorState || tutorState.messages.length === 0) &&
                  !isSubmitting && (
                    <div className="flex flex-col gap-2 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] p-4">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num text-xs font-medium tracking-[0.3px] text-[var(--mw-secondary)]">
                          MIDWAY MENTOR · OPENING QUESTION
                        </span>
                        <div className="flex items-center gap-2">
                          {preferences.voiceReadAloudEnabled && (
                            <div className="flex items-center gap-1.5">
                              {tts.speakingMsgId === "opening" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    tts.isPaused ? tts.resume() : tts.pause()
                                  }
                                  aria-label={
                                    tts.isPaused
                                      ? "Resume reading opening question"
                                      : "Pause reading opening question"
                                  }
                                  className="cursor-pointer text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                                >
                                  {tts.isPaused ? (
                                    <Play className="h-3.5 w-3.5" />
                                  ) : (
                                    <Pause className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleToggleSpeak(
                                    "opening",
                                    getLocalizedOpeningQuestion(
                                      preferences.language
                                    )
                                  )
                                }
                                aria-label={
                                  tts.speakingMsgId === "opening"
                                    ? "Stop reading opening question"
                                    : "Read opening question aloud"
                                }
                                className="cursor-pointer text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                              >
                                {tts.speakingMsgId === "opening" ? (
                                  <Square className="h-3.5 w-3.5" />
                                ) : (
                                  <Volume2 className="h-3.5 w-3.5" />
                                )}
                              </button>
                            </div>
                          )}
                          <span className="font-mono-num text-xs text-[var(--mw-on-surface-muted)]">
                            STEP 1
                          </span>
                        </div>
                      </div>
                      <p
                        dir="auto"
                        className="text-[15px] leading-[22px] text-[var(--mw-on-surface)]"
                      >
                        {preferences.language === "hi" ||
                        preferences.language === "hinglish" ? (
                          getLocalizedOpeningQuestion(preferences.language)
                        ) : (
                          <>
                            Explain how Binary Search locates{" "}
                            <span className="font-mono-num text-[var(--mw-secondary)]">
                              31
                            </span>{" "}
                            in this sorted array: state your initial{" "}
                            <span className="font-mono-num text-[var(--mw-on-surface-variant)]">
                              low
                            </span>{" "}
                            and{" "}
                            <span className="font-mono-num text-[var(--mw-on-surface-variant)]">
                              high
                            </span>{" "}
                            indices, every{" "}
                            <span className="font-mono-num text-[var(--mw-on-surface-variant)]">
                              mid
                            </span>{" "}
                            index and value, boundary updates, final target
                            index, and number of middle elements inspected.
                          </>
                        )}
                      </p>
                    </div>
                  )}

                {((tutorState && tutorState.messages.length > 0) ||
                  (isSubmitting && pendingMessage)) && (
                  <div className="relative flex flex-col gap-1.5">
                    <div
                      ref={chatScrollRef}
                      onScroll={handleChatScroll}
                      data-testid="conversation-scroll"
                      className="flex max-h-[250px] flex-col gap-2 overflow-y-auto pr-1"
                    >
                      {tutorState?.messages.map((msg) => {
                        if (msg.role === "learner") {
                          return (
                            <div
                              key={msg.id}
                              className="flex flex-col gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-3"
                            >
                              <span className="font-mono-num text-xs font-medium text-[var(--mw-on-surface-muted)]">
                                YOU · TURN {msg.turnNumber}
                              </span>
                              <p className="whitespace-pre-wrap text-[14px] leading-[21px] text-[var(--mw-on-surface-variant)]">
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
                              className="flex items-start gap-2.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-secondary-container)] px-4 py-3 text-[var(--mw-on-secondary-container)]"
                            >
                              <Lightbulb
                                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--mw-secondary)]"
                                aria-hidden="true"
                              />
                              <span className="flex-1 whitespace-pre-wrap text-[13px] leading-[19px]">
                                Progressive Hint {msg.hintLevel ?? 1}/
                                {tutorState.maxHints}:{" "}
                                {renderHighlightedSpeechText(
                                  msg.content,
                                  tts.wordRange,
                                  tts.speakingMsgId,
                                  msg.id
                                )}
                              </span>
                              {preferences.voiceReadAloudEnabled && (
                                <div className="flex shrink-0 items-center gap-1">
                                  {tts.speakingMsgId === msg.id && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        tts.isPaused ? tts.resume() : tts.pause()
                                      }
                                      aria-label={
                                        tts.isPaused
                                          ? "Resume reading hint"
                                          : "Pause reading hint"
                                      }
                                      className="cursor-pointer text-[var(--mw-on-secondary-container)] hover:text-[var(--mw-on-surface)]"
                                    >
                                      {tts.isPaused ? (
                                        <Play className="h-3.5 w-3.5" />
                                      ) : (
                                        <Pause className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleToggleSpeak(msg.id, msg.content)
                                    }
                                    aria-label={
                                      tts.speakingMsgId === msg.id
                                        ? "Stop reading hint"
                                        : "Read hint aloud"
                                    }
                                    className="cursor-pointer text-[var(--mw-on-secondary-container)] hover:text-[var(--mw-on-surface)]"
                                  >
                                    {tts.speakingMsgId === msg.id ? (
                                      <Square className="h-3.5 w-3.5" />
                                    ) : (
                                      <Volume2 className="h-3.5 w-3.5" />
                                    )}
                                  </button>
                                </div>
                              )}
                              <button
                                type="button"
                                onClick={() => setDismissedHintMsgId(msg.id)}
                                aria-label="Dismiss alert"
                                className="shrink-0 cursor-pointer text-[var(--mw-on-secondary-container)] hover:text-[var(--mw-on-surface)]"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          );
                        }

                        return (
                          <div
                            key={msg.id}
                            className="flex flex-col gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-3.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono-num text-xs font-medium text-[var(--mw-secondary)]">
                                MIDWAY MENTOR ·{" "}
                                {msg.action === "clarify"
                                  ? "NEUTRAL CLARIFICATION"
                                  : msg.action === "redirect"
                                    ? "REDIRECT"
                                    : "GUIDANCE"}
                              </span>
                              <div className="flex items-center gap-2">
                                {msg.fallbackUsed && (
                                  <span className="font-mono-num text-[11px] text-[var(--mw-on-surface-muted)]">
                                    FALLBACK
                                  </span>
                                )}
                                {preferences.voiceReadAloudEnabled && (
                                  <div className="flex items-center gap-1.5">
                                    {tts.speakingMsgId === msg.id && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          tts.isPaused
                                            ? tts.resume()
                                            : tts.pause()
                                        }
                                        aria-label={
                                          tts.isPaused
                                            ? "Resume reading mentor message"
                                            : "Pause reading mentor message"
                                        }
                                        className="cursor-pointer text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                                      >
                                        {tts.isPaused ? (
                                          <Play className="h-3.5 w-3.5" />
                                        ) : (
                                          <Pause className="h-3.5 w-3.5" />
                                        )}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleToggleSpeak(msg.id, msg.content)
                                      }
                                      aria-label={
                                        tts.speakingMsgId === msg.id
                                          ? "Stop reading mentor message"
                                          : "Read mentor message aloud"
                                      }
                                      className="cursor-pointer text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                                    >
                                      {tts.speakingMsgId === msg.id ? (
                                        <Square className="h-3.5 w-3.5" />
                                      ) : (
                                        <Volume2 className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>
                            <p className="whitespace-pre-wrap text-[14px] leading-[21px] text-[var(--mw-on-surface)]">
                              {renderHighlightedSpeechText(
                                msg.content,
                                tts.wordRange,
                                tts.speakingMsgId,
                                msg.id
                              )}
                            </p>
                          </div>
                        );
                      })}

                      {isSubmitting && pendingMessage && (
                        <div className="flex flex-col gap-2.5">
                          <div className="flex flex-col gap-1 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-3">
                            <span className="font-mono-num text-xs font-medium text-[var(--mw-on-surface-muted)]">
                              YOU · TURN {(tutorState?.turnCount ?? 0) + 1}{" "}
                              SUBMITTED
                            </span>
                            <p className="text-[14px] leading-[21px] text-[var(--mw-on-surface-variant)]">
                              {pendingMessage}
                            </p>
                          </div>

                          <div className="flex flex-col gap-2 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-4">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <Brain
                                  className="h-4 w-4 animate-pulse text-[var(--mw-secondary)]"
                                  aria-hidden="true"
                                />
                                <span className="font-mono-num text-xs font-medium text-[var(--mw-secondary)]">
                                  MIDWAY MENTOR · ANALYZING REASONING
                                </span>
                              </div>
                              <span className="font-mono-num text-xs text-[var(--mw-on-surface-muted)]">
                                TURN {(tutorState?.turnCount ?? 0) + 1}/
                                {tutorState?.maxTurns ?? 3}
                              </span>
                            </div>
                            <div className="flex flex-col gap-1.5 py-1">
                              <div className="h-3 w-3/4 animate-pulse rounded bg-[var(--mw-surface-high)]" />
                              <div className="h-3 w-1/2 animate-pulse rounded bg-[var(--mw-surface-high)]" />
                            </div>
                            <span className="text-[13px] text-[var(--mw-on-surface-muted)]">
                              Evaluating midpoint arithmetic, boundary updates,
                              and evidence...
                            </span>
                          </div>
                        </div>
                      )}
                      <div ref={chatBottomRef} aria-hidden="true" />
                    </div>

                    {isUserScrolledUp && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserScrolledUp(false);
                            scrollConversationToBottom(true);
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-2.5 py-1 text-[11px] font-medium text-[var(--mw-secondary)] hover:bg-[var(--mw-surface-high)]"
                        >
                          <ChevronDown className="h-3 w-3" aria-hidden="true" />
                          Jump to latest
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded border border-[var(--mw-outline)] bg-[var(--mw-error-bg)] px-3.5 py-2.5 text-xs text-[var(--mw-error-fg)]"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {preferences.captionsEnabled &&
                  !copilotOpen &&
                  tts.activeSpeech && (
                    <LiveSpeechCaptions
                      activeSpeech={tts.activeSpeech}
                      wordRange={tts.wordRange}
                      isPaused={tts.isPaused}
                      onPause={tts.pause}
                      onResume={tts.resume}
                      onStop={tts.stop}
                      variant="workspace"
                    />
                  )}

                {activeSpeechNotice && (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-2 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-3 py-2 text-xs text-[var(--mw-on-surface-muted)]"
                  >
                    <span>{activeSpeechNotice}</span>
                    <button
                      type="button"
                      onClick={() => {
                        tts.dismissNotice();
                        dictation.dismissNotice();
                      }}
                      aria-label="Dismiss voice notice"
                      className="cursor-pointer hover:text-[var(--mw-on-surface)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="sr-only" aria-live="polite">
                  {lastTutorMessage ? lastTutorMessage.content : ""}
                </div>

                {/* Composer Mode Tabs */}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="inline-flex rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-0.5 text-[11px]"
                    role="tablist"
                    aria-label="Composer input mode"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={composerMode === "free"}
                      onClick={() => setComposerMode("free")}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                        composerMode === "free"
                          ? "bg-[var(--mw-surface-high)] text-[var(--mw-on-surface)]"
                          : "text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                      }`}
                    >
                      Free-Text
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={composerMode === "structured"}
                      onClick={() => setComposerMode("structured")}
                      className={`cursor-pointer rounded px-2.5 py-1 font-medium transition-colors ${
                        composerMode === "structured"
                          ? "bg-[var(--mw-surface-high)] text-[var(--mw-on-surface)]"
                          : "text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                      }`}
                    >
                      Trace Builder
                    </button>
                  </div>
                  <span className="font-mono-num hidden text-[11px] text-[var(--mw-on-surface-muted)] sm:inline">
                    Ctrl/Cmd+K · Commands
                  </span>
                </div>

                {composerMode === "structured" ? (
                  <StructuredTraceBuilder
                    disabled={
                      isStarting ||
                      isSubmitting ||
                      Boolean(tutorState?.completed)
                    }
                    onApplyToComposer={(generatedText) => {
                      setInputValue((prev) =>
                        prev.trim()
                          ? `${prev.trim()}\n\n${generatedText}`
                          : generatedText
                      );
                      setComposerMode("free");
                    }}
                  />
                ) : (
                  /* Written Reasoning Form */
                  <form onSubmit={handleSubmit} className="flex flex-col gap-2.5">
                    <label className="flex flex-col gap-1">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[var(--mw-on-surface-variant)]">
                          {(tutorState?.turnCount ?? 0) > 0
                            ? "Revise or continue your reasoning"
                            : "Written reasoning"}
                        </span>
                        {dictation.isListening && (
                          <span className="font-mono-num flex items-center gap-2 text-[11px] text-[var(--mw-secondary)]">
                            <span className="inline-flex items-end gap-0.5" aria-hidden="true">
                              {[0.35, 0.7, 1, 0.65, 0.4].map((scale, i) => (
                                <span
                                  key={i}
                                  className="w-0.5 rounded-full bg-[var(--mw-secondary)] transition-all"
                                  style={{
                                    height: `${Math.round(
                                      4 + Math.max(0.15, dictation.micLevel ?? 0) * 10 * scale
                                    )}px`,
                                  }}
                                />
                              ))}
                            </span>
                            <span>
                              {dictation.status === "stopping"
                                ? "Stopping..."
                                : `Listening · ${Math.floor(
                                    dictation.elapsedSeconds / 60
                                  )}:${String(
                                    dictation.elapsedSeconds % 60
                                  ).padStart(2, "0")}`}
                            </span>
                          </span>
                        )}
                      </div>
                      {dictation.interimPreview && (
                        <div className="rounded border border-dashed border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-3 py-1.5 text-xs italic text-[var(--mw-on-surface-muted)]">
                          Live transcript: {dictation.interimPreview}
                        </div>
                      )}
                      <textarea
                        aria-label="Your Binary Search explanation"
                        rows={3}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.nativeEvent.isComposing) return;
                          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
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
                        className="w-full resize-none rounded border border-[var(--mw-outline)] bg-[var(--mw-surface)] px-4 py-2.5 text-[14px] leading-[21px] text-[var(--mw-on-surface)] placeholder:text-[var(--mw-on-surface-muted)]/80 focus:border-[var(--mw-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                      />
                      <span className="text-[12px] text-[var(--mw-on-surface-muted)]">
                        Do not enter personal information. Submitting an empty
                        or off-topic answer uses 1 learner turn without hints.
                        Press Ctrl/Cmd+Enter to submit · Enter inserts a new
                        line.
                      </span>
                    </label>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleToggleDictation}
                          disabled={
                            isStarting ||
                            isSubmitting ||
                            Boolean(tutorState?.completed)
                          }
                          aria-label={
                            dictation.isListening
                              ? "Stop voice dictation"
                              : "Dictate reasoning"
                          }
                          title="Dictate into composer (does not auto-submit)"
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                            dictation.isListening
                              ? "border-[var(--mw-secondary)] bg-[var(--mw-secondary-container)] text-[var(--mw-on-secondary-container)]"
                              : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-variant)] hover:bg-[var(--mw-surface-high)]"
                          }`}
                        >
                          {dictation.isListening ? (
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

                        {dictation.isListening && (
                          <button
                            type="button"
                            onClick={dictation.cancelListening}
                            className="cursor-pointer rounded border border-[var(--mw-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                          >
                            Cancel
                          </button>
                        )}

                        {dictation.canUndo && (
                          <button
                            type="button"
                            onClick={dictation.undoLastInsertion}
                            aria-label="Undo last dictation insertion"
                            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline-variant)] px-2.5 py-1.5 text-xs text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                          >
                            <Undo2 className="h-3 w-3" />
                            Undo Dictation
                          </button>
                        )}
                      </div>

                      <div className="flex flex-1 items-center justify-end gap-2 lg:flex-initial">
                        <button
                          type="button"
                          onClick={handleRevealSolution}
                          disabled={
                            isStarting ||
                            isSubmitting ||
                            Boolean(tutorState?.completed)
                          }
                          className="inline-flex items-center justify-center rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-4 py-2 text-[14px] font-medium text-[var(--mw-on-surface)] transition-colors hover:bg-[var(--mw-surface-high)] disabled:cursor-not-allowed disabled:opacity-40 lg:hidden"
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
                          className="inline-flex cursor-pointer items-center justify-center rounded border border-[var(--mw-primary)] bg-[var(--mw-primary)] px-6 py-2 text-[14px] font-medium text-[var(--mw-on-primary)] transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:border-[var(--mw-outline-variant)] disabled:bg-[var(--mw-surface-container)] disabled:text-[var(--mw-on-surface-muted)]"
                        >
                          Submit Reasoning
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </section>
            )}

            {/* BOTTOM: Reasoning Intelligence */}
            {isReplayView && tutorState?.replayTrace ? (
              <section
                aria-label="Reasoning Intelligence Checkpoints"
                className="flex items-center justify-between border-t border-[var(--mw-outline-variant)] pt-3"
              >
                <span className="text-xs font-medium uppercase tracking-wider text-[var(--mw-on-surface-variant)]">
                  Total Inspected Middle Elements
                </span>
                <span className="font-mono-num text-[13px] text-[var(--mw-secondary)]">
                  {tutorState.replayTrace.length} (indices{" "}
                  {tutorState.replayTrace.map((s) => s.mid).join(", ")})
                </span>
              </section>
            ) : (
              <section
                aria-label="Reasoning Intelligence Checkpoints"
                className="flex flex-col gap-2.5 border-t border-[var(--mw-outline-variant)] pt-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <h3 className="text-xs font-medium uppercase tracking-wider text-[var(--mw-on-surface-variant)]">
                      Reasoning Intelligence
                    </h3>
                    <div
                      className="inline-flex rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-0.5 text-[10px]"
                      role="tablist"
                      aria-label="Reasoning view mode"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={intelligenceView === "checkpoints"}
                        onClick={() => setIntelligenceView("checkpoints")}
                        className={`cursor-pointer rounded px-2 py-0.5 font-medium ${
                          intelligenceView === "checkpoints"
                            ? "bg-[var(--mw-surface-high)] text-[var(--mw-on-surface)]"
                            : "text-[var(--mw-on-surface-muted)]"
                        }`}
                      >
                        Checkpoints
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={intelligenceView === "universe"}
                        onClick={() => setIntelligenceView("universe")}
                        className={`cursor-pointer rounded px-2 py-0.5 font-medium ${
                          intelligenceView === "universe"
                            ? "bg-[var(--mw-surface-high)] text-[var(--mw-on-surface)]"
                            : "text-[var(--mw-on-surface-muted)]"
                        }`}
                      >
                        Universe
                      </button>
                    </div>
                  </div>
                  <span
                    className={`font-mono-num text-xs font-medium tracking-[0.3px] ${
                      evidenceCount === 5
                        ? "text-[var(--mw-success)]"
                        : evidenceCount > 0 || isSubmitting
                          ? "text-[var(--mw-secondary)]"
                          : "text-[var(--mw-on-surface-muted)]"
                    }`}
                  >
                    {intelligenceStatus}
                  </span>
                </div>

                {intelligenceView === "universe" ? (
                  <ReasoningUniverse tutorState={tutorState} />
                ) : (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {CHECKPOINT_DISPLAY.map((cp, idx) => {
                      const status = getCheckpointDisplayStatus(cp.id, tutorState);
                      const tileStyle =
                        status.tone === "demonstrated"
                          ? "border-[var(--mw-primary)] bg-[var(--mw-primary-container)] text-[var(--mw-on-primary-container)]"
                          : status.tone === "contradicted"
                            ? "border-[var(--mw-outline)] bg-[var(--mw-error-bg)] text-[var(--mw-error-fg)]"
                            : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]";
                      return (
                        <div
                          key={cp.id}
                          className={`flex flex-col gap-0.5 rounded border px-2.5 py-2 ${
                            idx === 4 ? "col-span-2 sm:col-span-1" : ""
                          } ${tileStyle}`}
                        >
                          <span className="text-[12px] leading-[16px]">
                            {cp.label}
                          </span>
                          <span className="font-mono-num text-[11px] font-medium">
                            {status.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!tutorState?.completed && (
                  <div className="flex flex-col gap-1.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-3.5 py-2">
                    <div className="flex items-start gap-2">
                      <SearchCheck
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          (tutorState?.observedMisconceptions.length ?? 0) > 0
                            ? "text-[var(--mw-on-surface)]"
                            : "text-[var(--mw-on-surface-muted)]"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-[13px] leading-[18px] text-[var(--mw-on-surface-muted)]">
                        {!tutorState || tutorState.turnCount === 0
                          ? "Misconception monitor: Awaiting your first attempt."
                          : tutorState.observedMisconceptions.length > 0
                            ? `Unresolved reasoning gaps: ${tutorState.observedMisconceptions
                                .map((m) => MISCONCEPTION_LABELS[m])
                                .join(", ")}.`
                            : "Misconception monitor: No unresolved reasoning gaps."}
                      </span>
                    </div>
                    {tutorState &&
                      (tutorState.observedMisconceptions.length > 0 ||
                        (tutorState.correctedMisconceptions?.length ?? 0) > 0) && (
                        <div className="flex flex-wrap gap-1.5 pl-6">
                          {(tutorState.correctedMisconceptions ?? []).map((m) => (
                            <span
                              key={`corrected-${m}`}
                              className="rounded border border-[var(--mw-primary)] bg-[var(--mw-primary-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--mw-on-primary-container)]"
                            >
                              Corrected: {MISCONCEPTION_LABELS[m]}
                            </span>
                          ))}
                          {tutorState.observedMisconceptions.map((m) => (
                            <span
                              key={`unresolved-${m}`}
                              className="rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] px-2 py-0.5 text-[11px] font-medium text-[var(--mw-on-surface)]"
                            >
                              Unresolved: {MISCONCEPTION_LABELS[m]}
                            </span>
                          ))}
                        </div>
                      )}
                  </div>
                )}
              </section>
            )}
          </main>
        </div>

        <SettingsModal
          open={settingsOpen}
          preferences={preferences}
          voices={tts.voices}
          voiceSelection={tts.voiceSelection}
          isPreviewing={tts.isPreviewing}
          onPreviewVoice={(lang) => tts.speakPreview(lang)}
          onStopPreview={tts.stop}
          onUpdate={(next, isRestoreDefaults) =>
            updatePreferences(next ?? DEFAULT_PREFERENCES, isRestoreDefaults)
          }
          onClose={() => setSettingsOpen(false)}
        />

        <CommandPalette
          open={commandPaletteOpen}
          actions={commandActions}
          onClose={() => setCommandPaletteOpen(false)}
        />

        <CopilotOverlay
          open={copilotOpen}
          onClose={() => {
            tts.stop();
            dictation.cancelListening();
            setCopilotOpen(false);
          }}
          restoreFocusRef={copilotBtnRef}
          tutorState={tutorState}
          preferences={preferences}
          resolvedTheme={resolvedTheme}
          effectiveReducedMotion={effectiveReducedMotion}
          mentorState={mentorState}
          mentorStatusLabel={leftStageStatus}
          micLevel={dictation.micLevel}
          speechBoundaryTick={tts.boundaryTick}
          focusIndex={focusIndex}
          activeReplayStep={activeReplayStep}
          canShowFoundSummary={canShowFoundSummary}
          isReplayView={isReplayView}
          replayIndex={replayIndex}
          isReplaying={isReplaying}
          playbackSpeed={playbackSpeed}
          narrationEnabled={replayNarration}
          isNarrating={Boolean(
            tts.speakingMsgId?.startsWith("replay-step-") && !tts.isPaused
          )}
          inputValue={inputValue}
          isStarting={isStarting}
          isSubmitting={isSubmitting}
          learnerDraft={learnerDraft}
          onChangeDraft={setLearnerDraft}
          onChangeInput={setInputValue}
          onSubmit={() => void handleSubmit()}
          onRevealSolution={() => void handleRevealSolution()}
          onStartNewRun={() => void startNewRun()}
          onToggleReplayView={() => {
            tts.stop();
            setIsReplayView((v) => !v);
          }}
          onToggleAutoSpeak={() =>
            updatePreferences({
              ...preferences,
              autoSpeakReplies: !preferences.autoSpeakReplies,
            })
          }
          onToggleDictation={handleToggleDictation}
          onCancelDictation={dictation.cancelListening}
          onUndoDictation={dictation.undoLastInsertion}
          dictationIsListening={dictation.isListening}
          dictationInterim={dictation.interimPreview}
          dictationElapsed={dictation.elapsedSeconds}
          dictationCanUndo={dictation.canUndo}
          onChangeSpeed={setPlaybackSpeed}
          onPrevReplay={() => {
            setIsReplaying(false);
            tts.stop();
            setReplayIndex((i) => Math.max(0, i - 1));
          }}
          onNextReplay={() => {
            setIsReplaying(false);
            tts.stop();
            setReplayIndex((i) =>
              Math.min((tutorState?.replayTrace?.length ?? 1) - 1, i + 1)
            );
          }}
          onSelectReplayStep={(idx) => {
            setIsReplaying(false);
            tts.stop();
            setReplayIndex(idx);
          }}
          onToggleReplayPlay={() => {
            if (replayIndex >= (tutorState?.replayTrace?.length ?? 1) - 1) {
              setReplayIndex(0);
              setIsReplaying(true);
            } else {
              setIsReplaying((p) => !p);
            }
          }}
          onResetReplay={() => {
            setIsReplaying(false);
            tts.stop();
            setReplayIndex(0);
          }}
          onToggleNarration={() => {
            setReplayNarration((prev) => {
              if (prev) tts.stop();
              return !prev;
            });
          }}
          onStopNarration={tts.stop}
          onActionNotice={setStatusNotice}
          onSwitchCompanion={(companion) =>
            updatePreferences({ ...preferences, companion })
          }
          openingQuestionText={getLocalizedOpeningQuestion(preferences.language)}
          activeSpeech={tts.activeSpeech}
          wordRange={tts.wordRange}
          speechIsPaused={tts.isPaused}
          onPauseSpeech={tts.pause}
          onResumeSpeech={tts.resume}
          onStopSpeech={tts.stop}
        />

        <ExpandedArrayDialog
          open={expandedModalOpen}
          onClose={() => setExpandedModalOpen(false)}
          restoreFocusRef={expandBtnRef}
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
          onChangeDraft={setLearnerDraft}
          onInsertDraftToComposer={(summaryText) => {
            setInputValue((prev) =>
              prev.trim() ? `${prev.trim()} ${summaryText}` : summaryText
            );
          }}
          isReplayView={isReplayView}
          replayIndex={replayIndex}
          replayStepsLength={tutorState?.replayTrace?.length ?? 0}
          onPrevReplay={() => {
            setIsReplaying(false);
            setReplayIndex((i) => Math.max(0, i - 1));
          }}
          onNextReplay={() => {
            setIsReplaying(false);
            setReplayIndex((i) =>
              Math.min((tutorState?.replayTrace?.length ?? 1) - 1, i + 1)
            );
          }}
        />
      </div>
    </MotionConfig>
  );
}
