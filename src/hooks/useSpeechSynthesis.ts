"use client";

import { useCallback, useEffect, useState } from "react";
import { mapSpeechLangTag } from "@/hooks/useSpeechDictation";
import type { LanguagePreference } from "@/lib/tutor-schemas";

export interface AvailableVoice {
  voiceURI: string;
  name: string;
  lang: string;
}

export function useSpeechSynthesis(options: {
  language: LanguagePreference;
  preferredVoiceURI: string;
  rate: number;
  onBeforeSpeak?: () => void;
}) {
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [boundaryTick, setBoundaryTick] = useState(0);
  const [wordRange, setWordRange] = useState<{
    start: number;
    end: number;
  } | null>(null);
  const [voices, setVoices] = useState<AvailableVoice[]>([]);
  const [unsupportedNotice, setUnsupportedNotice] = useState<string | null>(
    null
  );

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
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgId(null);
    setIsPaused(false);
    setWordRange(null);
  }, []);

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

  const speak = useCallback(
    (msgId: string, text: string) => {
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

      const utter = new SpeechSynthesisUtterance(text);
      const targetLang = mapSpeechLangTag(options.language);
      utter.lang = targetLang;
      utter.rate = options.rate;

      const allVoices = window.speechSynthesis.getVoices();
      const explicitVoice = options.preferredVoiceURI
        ? allVoices.find((v) => v.voiceURI === options.preferredVoiceURI)
        : undefined;
      const langVoice =
        explicitVoice ??
        allVoices.find((v) =>
          v.lang.toLowerCase().startsWith(targetLang.slice(0, 2).toLowerCase())
        );
      if (langVoice) {
        utter.voice = langVoice;
      }

      utter.onstart = () => {
        setIsPaused(false);
        setBoundaryTick((t) => t + 1);
      };
      utter.onpause = () => {
        setIsPaused(true);
      };
      utter.onresume = () => {
        setIsPaused(false);
      };
      utter.onboundary = (ev) => {
        if (typeof ev.charIndex === "number") {
          setBoundaryTick((t) => t + 1);
          const len =
            typeof ev.charLength === "number" && ev.charLength > 0
              ? ev.charLength
              : (() => {
                  const rest = text.slice(ev.charIndex);
                  const m = rest.match(/^\S+/);
                  return m ? m[0].length : 0;
                })();
          if (len > 0) {
            setWordRange({ start: ev.charIndex, end: ev.charIndex + len });
          }
        }
      };
      utter.onend = () => {
        setSpeakingMsgId(null);
        setIsPaused(false);
        setWordRange(null);
      };
      utter.onerror = () => {
        setSpeakingMsgId(null);
        setIsPaused(false);
        setWordRange(null);
      };

      setSpeakingMsgId(msgId);
      setIsPaused(false);
      setWordRange(null);
      window.speechSynthesis.speak(utter);
    },
    [
      isPaused,
      options,
      speakingMsgId,
      stop,
    ]
  );

  return {
    speakingMsgId,
    isPaused,
    boundaryTick,
    wordRange,
    voices,
    unsupportedNotice,
    speak,
    pause,
    resume,
    stop,
  };
}
