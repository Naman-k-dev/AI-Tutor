"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveEffectiveResponseLanguage } from "@/lib/multilingual";
import type { PerLanguageVoicePrefs } from "@/lib/preferences";
import type { LanguagePreference } from "@/lib/tutor-schemas";
import {
  type AvailableVoice,
  classifyVoiceGender,
  isHindiVoice,
  prepareSpeechPresentation,
  selectBestVoiceForLanguage,
  VOICE_PREVIEW_TEXT,
} from "@/lib/voice-engine";

export type { AvailableVoice };

export const VOICE_PREVIEW_MSG_ID = "__voice_preview__";

export interface ActiveSpeechState {
  msgId: string;
  displayText: string;
  speechText: string;
  usesTransliteration: boolean;
  currentCharIndex: number;
  activeVoiceName: string | null;
  activeLangTag: string;
}

export function useSpeechSynthesis(options: {
  language: LanguagePreference;
  voiceByLang: PerLanguageVoicePrefs;
  preferredVoiceURI?: string;
  rate: number;
  pitch?: number;
  allowHindiFallbackOverride?: boolean;
  onBeforeSpeak?: () => void;
}) {
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [boundaryTick, setBoundaryTick] = useState(0);
  const [wordRange, setWordRange] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [activeSpeech, setActiveSpeech] = useState<ActiveSpeechState | null>(
    null
  );
  const [voices, setVoices] = useState<AvailableVoice[]>([]);
  const [unsupportedNotice, setUnsupportedNotice] = useState<string | null>(
    null
  );

  // Guard stale callbacks after stop()/cancel()/new utter
  const speakSessionRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(
        list.map((v) => ({
          voiceURI: v.voiceURI,
          name: v.name,
          lang: v.lang,
          verifiedGender: classifyVoiceGender(v.name, v.voiceURI),
        }))
      );
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", loadVoices);
      window.speechSynthesis.cancel();
    };
  }, []);

  const stop = useCallback(() => {
    speakSessionRef.current += 1;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
    setIsPaused(false);
    setWordRange(null);
    setActiveSpeech(null);
  }, []);

  // Cancel active speech safely if primary language changes
  useEffect(() => {
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      speakSessionRef.current += 1;
      queueMicrotask(() => {
        setSpeakingMsgId(null);
        setIsPaused(false);
        setWordRange(null);
        setActiveSpeech(null);
      });
    };
  }, [options.language]);

  const pause = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      speakingMsgId
    ) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, [speakingMsgId]);

  const resume = useCallback(() => {
    if (
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      speakingMsgId
    ) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    }
  }, [speakingMsgId]);

  const dismissNotice = useCallback(() => setUnsupportedNotice(null), []);

  const effectiveDefaultLang = resolveEffectiveResponseLanguage(options.language);

  const voiceSelection = useMemo(() => {
    const langPrefs = options.voiceByLang[effectiveDefaultLang];
    return selectBestVoiceForLanguage(voices, options.language, {
      selectedVoiceURI: langPrefs?.voiceURI || options.preferredVoiceURI || "",
      genderPref: langPrefs?.gender ?? "auto",
      allowHindiFallbackOverride: options.allowHindiFallbackOverride,
    });
  }, [
    effectiveDefaultLang,
    options.allowHindiFallbackOverride,
    options.language,
    options.preferredVoiceURI,
    options.voiceByLang,
    voices,
  ]);

  const speakInternal = useCallback(
    (
      msgId: string,
      rawDisplayText: string,
      overrideLang?: LanguagePreference
    ) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setUnsupportedNotice("Read-aloud is unavailable in this browser.");
        return;
      }

      if (speakingMsgId === msgId && !isPaused) {
        stop();
        return;
      }

      options.onBeforeSpeak?.();
      window.speechSynthesis.cancel();

      const targetPreference = overrideLang ?? options.language;
      const effectiveLang = resolveEffectiveResponseLanguage(
        targetPreference,
        rawDisplayText
      );
      const langPrefs = options.voiceByLang[effectiveLang];

      // Refresh live voices snapshot synchronously so preview works immediately after voiceschanged
      const rawVoices = window.speechSynthesis.getVoices();
      const available: AvailableVoice[] = rawVoices.map((v) => ({
        voiceURI: v.voiceURI,
        name: v.name,
        lang: v.lang,
        verifiedGender: classifyVoiceGender(v.name, v.voiceURI),
      }));

      const selection = selectBestVoiceForLanguage(available, targetPreference, {
        selectedVoiceURI:
          langPrefs?.voiceURI || options.preferredVoiceURI || "",
        genderPref: langPrefs?.gender ?? "auto",
        allowHindiFallbackOverride: options.allowHindiFallbackOverride,
        textHint: rawDisplayText,
      });

      if (selection.missingHindiVoice && !selection.voice) {
        setUnsupportedNotice(
          selection.notice ??
            "No compatible Hindi (hi-IN) system voice was found in this browser."
        );
        setSpeakingMsgId(null);
        setIsPaused(false);
        setWordRange(null);
        setActiveSpeech(null);
        return;
      }

      setUnsupportedNotice(selection.notice);

      const hasHindiVoice = Boolean(
        selection.voice && isHindiVoice(selection.voice.lang)
      );
      const presentation = prepareSpeechPresentation(
        rawDisplayText,
        effectiveLang,
        hasHindiVoice
      );

      const utter = new SpeechSynthesisUtterance(presentation.speechText);
      utter.lang = selection.targetLangTag;
      utter.rate = Math.min(2, Math.max(0.5, options.rate || 1));
      utter.pitch = Math.min(2, Math.max(0.5, options.pitch ?? 1));

      if (selection.voice) {
        const matchedPlatformVoice = rawVoices.find(
          (v) => v.voiceURI === selection.voice?.voiceURI
        );
        if (matchedPlatformVoice) {
          utter.voice = matchedPlatformVoice;
        }
      }

      const sessionId = ++speakSessionRef.current;

      utter.onstart = () => {
        if (speakSessionRef.current !== sessionId) return;
        setIsPaused(false);
        setBoundaryTick((t) => t + 1);
      };
      utter.onpause = () => {
        if (speakSessionRef.current !== sessionId) return;
        setIsPaused(true);
      };
      utter.onresume = () => {
        if (speakSessionRef.current !== sessionId) return;
        setIsPaused(false);
      };
      utter.onboundary = (ev) => {
        if (speakSessionRef.current !== sessionId) return;
        if (typeof ev.charIndex === "number") {
          setBoundaryTick((t) => t + 1);
          setActiveSpeech((prev) =>
            prev
              ? {
                  ...prev,
                  currentCharIndex: ev.charIndex,
                }
              : prev
          );
          if (!presentation.usesTransliteration) {
            const len =
              typeof ev.charLength === "number" && ev.charLength > 0
                ? ev.charLength
                : (() => {
                    const rest = presentation.displayText.slice(ev.charIndex);
                    const m = rest.match(/^\S+/);
                    return m ? m[0].length : 0;
                  })();
            if (len > 0) {
              setWordRange({
                start: ev.charIndex,
                end: ev.charIndex + len,
              });
            }
          }
        }
      };
      utter.onend = () => {
        if (speakSessionRef.current !== sessionId) return;
        setSpeakingMsgId(null);
        setIsPaused(false);
        setWordRange(null);
        setActiveSpeech(null);
      };
      utter.onerror = () => {
        if (speakSessionRef.current !== sessionId) return;
        setSpeakingMsgId(null);
        setIsPaused(false);
        setWordRange(null);
        setActiveSpeech(null);
      };

      setSpeakingMsgId(msgId);
      setIsPaused(false);
      setWordRange(null);
      setActiveSpeech({
        msgId,
        displayText: presentation.displayText,
        speechText: presentation.speechText,
        usesTransliteration: presentation.usesTransliteration,
        currentCharIndex: 0,
        activeVoiceName: selection.voice?.name ?? null,
        activeLangTag: selection.targetLangTag,
      });

      window.speechSynthesis.speak(utter);
    },
    [
      isPaused,
      options,
      speakingMsgId,
      stop,
    ]
  );

  const speak = useCallback(
    (msgId: string, text: string) => {
      speakInternal(msgId, text);
    },
    [speakInternal]
  );

  const speakPreview = useCallback(
    (targetLang?: "en" | "hi" | "hinglish") => {
      const resolved =
        targetLang ?? resolveEffectiveResponseLanguage(options.language);
      speakInternal(
        VOICE_PREVIEW_MSG_ID,
        VOICE_PREVIEW_TEXT[resolved],
        resolved
      );
    },
    [options.language, speakInternal]
  );

  return {
    speakingMsgId,
    isPreviewing: speakingMsgId === VOICE_PREVIEW_MSG_ID,
    isPaused,
    boundaryTick,
    wordRange,
    activeSpeech,
    voices,
    voiceSelection,
    unsupportedNotice,
    dismissNotice,
    speak,
    speakPreview,
    pause,
    resume,
    stop,
  };
}
