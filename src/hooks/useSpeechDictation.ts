"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DictationLocaleMode } from "@/lib/preferences";
import {
  closeDictationSession,
  createDictationSession,
  processRecognitionEvent,
  type DictationSessionState,
  type SpeechResultEventLike,
} from "@/lib/speech-controller";
import type { LanguagePreference } from "@/lib/tutor-schemas";

export type DictationStatus =
  | "idle"
  | "listening"
  | "stopping"
  | "denied"
  | "unsupported"
  | "error";

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives?: number;
  onresult: ((ev: SpeechResultEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor():
  | (new () => BrowserSpeechRecognition)
  | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => BrowserSpeechRecognition;
    webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function resolveDictationLangTag(
  lang: LanguagePreference,
  locale: DictationLocaleMode = "auto"
): string {
  if (locale === "en-IN" || locale === "hi-IN" || locale === "en-US") {
    return locale;
  }
  if (lang === "hi") return "hi-IN";
  if (lang === "hinglish") return "en-IN";
  return "en-IN";
}

export function mapSpeechLangTag(lang: LanguagePreference): string {
  return resolveDictationLangTag(lang, "auto");
}

export function useSpeechDictation(options: {
  language: LanguagePreference;
  dictationLocale?: DictationLocaleMode;
  getComposerText: () => string;
  setComposerText: (text: string) => void;
  onBeforeStart?: () => void;
}) {
  const [status, setStatus] = useState<DictationStatus>("idle");
  const [interimPreview, setInterimPreview] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [micLevel, setMicLevel] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [canUndo, setCanUndo] = useState(false);

  const recRef = useRef<BrowserSpeechRecognition | null>(null);
  const sessionRef = useRef<DictationSessionState | null>(null);
  const sessionCounterRef = useRef(0);
  const previousTextSnapshotRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Real optional AudioContext mic meter refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const getComposerRef = useRef(options.getComposerText);
  const setComposerRef = useRef(options.setComposerText);
  const onBeforeStartRef = useRef(options.onBeforeStart);

  useEffect(() => {
    getComposerRef.current = options.getComposerText;
    setComposerRef.current = options.setComposerText;
    onBeforeStartRef.current = options.onBeforeStart;
  }, [options.getComposerText, options.setComposerText, options.onBeforeStart]);

  const releaseAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(null);
  }, []);

  const stopTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const cleanupRecognition = useCallback(
    (mode: "stop" | "abort") => {
      stopTimer();
      releaseAudioMeter();
      const rec = recRef.current;
      recRef.current = null;
      if (rec) {
        if (mode === "abort") {
          rec.onresult = null;
          rec.onerror = null;
          rec.onend = null;
        }
        try {
          if (mode === "abort") rec.abort();
          else rec.stop();
        } catch {
          // Ignore browser state errors
        }
      }
    },
    [releaseAudioMeter, stopTimer]
  );

  useEffect(() => {
    return () => {
      if (sessionRef.current) {
        sessionRef.current = closeDictationSession(sessionRef.current);
      }
      cleanupRecognition("abort");
    };
  }, [cleanupRecognition]);

  const startAudioMeterIfPermitted = useCallback(async (sessionId: number) => {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof AudioContext === "undefined"
    ) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      if (
        !sessionRef.current ||
        sessionRef.current.sessionId !== sessionId ||
        sessionRef.current.closed
      ) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      mediaStreamRef.current = stream;
      const ctx = new AudioContext();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const sample = () => {
        if (
          !sessionRef.current ||
          sessionRef.current.sessionId !== sessionId ||
          sessionRef.current.closed
        ) {
          return;
        }
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) {
          const norm = ((data[i] ?? 128) - 128) / 128;
          sum += norm * norm;
        }
        const rms = Math.min(1, Math.sqrt(sum / data.length) * 3.2);
        setMicLevel(rms);
        rafRef.current = requestAnimationFrame(sample);
      };
      rafRef.current = requestAnimationFrame(sample);
    } catch {
      // Neutral animation fallback when mic analyser stream is unavailable
      setMicLevel(null);
    }
  }, []);

  const startListening = useCallback(() => {
    if (recRef.current || status === "listening" || status === "stopping") {
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setStatus("unsupported");
      setNotice(
        "Browser speech recognition is unavailable here. Please type your reasoning directly."
      );
      return;
    }

    onBeforeStartRef.current?.();

    const sessionId = ++sessionCounterRef.current;
    const baseText = getComposerRef.current();
    previousTextSnapshotRef.current = baseText;

    const initialSession = createDictationSession(sessionId, baseText);
    sessionRef.current = initialSession;

    const activeLangTag = resolveDictationLangTag(
      options.language,
      options.dictationLocale ?? "auto"
    );
    const hinglishDisclosure =
      options.language === "hinglish"
        ? ` Mixed Hindi-English speech recognition depends on browser support (currently using ${activeLangTag}; switch to hi-IN or en-IN in Settings if needed).`
        : "";

    setNotice(
      `Using native browser speech recognition (${activeLangTag}; may use your browser provider's speech service). Audio is never stored or auto-submitted.${hinglishDisclosure}`
    );
    setInterimPreview("");
    setElapsedSeconds(0);
    setStatus("listening");

    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);

    try {
      const rec = new Ctor();
      rec.lang = activeLangTag;
      rec.interimResults = true;
      rec.continuous = true;

      rec.onresult = (ev) => {
        const current = sessionRef.current;
        if (!current || current.sessionId !== sessionId || current.closed) {
          return;
        }
        const res = processRecognitionEvent(current, sessionId, ev, false);
        sessionRef.current = res.nextState;
        setInterimPreview(res.interimPreview);
        setComposerRef.current(res.committedComposerText);
        if (res.nextState.committedSegments.length > 0) {
          setCanUndo(true);
        }
      };

      rec.onerror = (ev) => {
        if (!sessionRef.current || sessionRef.current.sessionId !== sessionId) {
          return;
        }
        sessionRef.current = closeDictationSession(sessionRef.current);
        cleanupRecognition("abort");
        setInterimPreview("");
        if (
          ev.error === "not-allowed" ||
          ev.error === "service-not-allowed"
        ) {
          setStatus("denied");
          setNotice(
            "Microphone permission was denied. Enable mic access or type your reasoning directly."
          );
        } else if (ev.error === "aborted") {
          setStatus("idle");
        } else {
          setStatus("error");
          setNotice(`Speech recognition stopped (${ev.error}).`);
        }
      };

      rec.onend = () => {
        if (!sessionRef.current || sessionRef.current.sessionId !== sessionId) {
          return;
        }
        sessionRef.current = closeDictationSession(sessionRef.current);
        recRef.current = null;
        stopTimer();
        releaseAudioMeter();
        setInterimPreview("");
        setStatus("idle");
      };

      recRef.current = rec;
      rec.start();
      void startAudioMeterIfPermitted(sessionId);
    } catch {
      sessionRef.current = closeDictationSession(initialSession);
      cleanupRecognition("abort");
      setStatus("error");
      setNotice("Unable to start browser speech recognition.");
    }
  }, [
    cleanupRecognition,
    options.dictationLocale,
    options.language,
    releaseAudioMeter,
    startAudioMeterIfPermitted,
    status,
    stopTimer,
  ]);

  const stopListening = useCallback(() => {
    if (!recRef.current) {
      setStatus("idle");
      return;
    }
    setStatus("stopping");
    cleanupRecognition("stop");
    // Allow brief delayed final event, then finalize cleanly if onend didn't fire
    const stoppingSessionId = sessionRef.current?.sessionId;
    setTimeout(() => {
      if (
        sessionRef.current &&
        sessionRef.current.sessionId === stoppingSessionId &&
        !sessionRef.current.closed
      ) {
        sessionRef.current = closeDictationSession(sessionRef.current);
        setInterimPreview("");
        setStatus("idle");
      }
    }, 350);
  }, [cleanupRecognition]);

  const cancelListening = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current = closeDictationSession(sessionRef.current);
    }
    cleanupRecognition("abort");
    setInterimPreview("");
    if (previousTextSnapshotRef.current !== null) {
      setComposerRef.current(previousTextSnapshotRef.current);
      previousTextSnapshotRef.current = null;
      setCanUndo(false);
    }
    setStatus("idle");
  }, [cleanupRecognition]);

  const undoLastInsertion = useCallback(() => {
    if (previousTextSnapshotRef.current === null || status === "listening") {
      return;
    }
    setComposerRef.current(previousTextSnapshotRef.current);
    previousTextSnapshotRef.current = null;
    setCanUndo(false);
  }, [status]);

  const dismissNotice = useCallback(() => setNotice(null), []);

  // Safely cancel active recognition if language or dictation locale changes mid-dictation
  useEffect(() => {
    return () => {
      if (recRef.current && sessionRef.current && !sessionRef.current.closed) {
        sessionRef.current = closeDictationSession(sessionRef.current);
        cleanupRecognition("abort");
        queueMicrotask(() => {
          setInterimPreview("");
          setStatus("idle");
        });
      }
    };
  }, [cleanupRecognition, options.dictationLocale, options.language]);

  const activeLangTag = resolveDictationLangTag(
    options.language,
    options.dictationLocale ?? "auto"
  );

  return {
    status,
    isListening: status === "listening",
    activeLangTag,
    interimPreview,
    elapsedSeconds,
    micLevel,
    notice,
    canUndo,
    startListening,
    stopListening,
    cancelListening,
    undoLastInsertion,
    dismissNotice,
  };
}
