"use client";

import { Pause, Play, Square, Subtitles } from "lucide-react";
import type { ActiveSpeechState } from "@/hooks/useSpeechSynthesis";

interface LiveSpeechCaptionsProps {
  activeSpeech: ActiveSpeechState | null;
  wordRange: { start: number; end: number } | null;
  isPaused: boolean;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  variant?: "workspace" | "copilot";
}

function splitIntoSentences(text: string): string[] {
  const parts = text
    .split(/(?<=[.!?।])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [text];
}

export function LiveSpeechCaptions({
  activeSpeech,
  wordRange,
  isPaused,
  onPause,
  onResume,
  onStop,
  variant = "workspace",
}: LiveSpeechCaptionsProps) {
  if (!activeSpeech) return null;

  const {
    displayText,
    speechText,
    usesTransliteration,
    currentCharIndex,
    activeVoiceName,
    activeLangTag,
  } = activeSpeech;

  const progressRatio = Math.min(
    1,
    Math.max(0, currentCharIndex / Math.max(1, speechText.length))
  );
  const sentences = splitIntoSentences(displayText);
  const activeSentenceIdx = Math.min(
    sentences.length - 1,
    Math.floor(progressRatio * sentences.length)
  );

  const canHighlightWord =
    !usesTransliteration &&
    wordRange !== null &&
    wordRange.start >= 0 &&
    wordRange.end <= displayText.length &&
    wordRange.end > wordRange.start;

  return (
    <div
      data-testid="live-speech-captions"
      role="status"
      aria-live="polite"
      className={`rounded-xl border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)]/95 px-3.5 py-2.5 shadow-sm backdrop-blur-md ${
        variant === "copilot" ? "w-full max-w-2xl" : ""
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--mw-secondary)]">
          <Subtitles className="h-3.5 w-3.5 shrink-0" />
          <span>Live Captions</span>
          {activeVoiceName ? (
            <span className="truncate font-mono-num text-[10px] text-[var(--mw-on-surface-muted)]">
              · {activeVoiceName} ({activeLangTag})
            </span>
          ) : (
            <span className="font-mono-num text-[10px] text-[var(--mw-on-surface-muted)]">
              · {activeLangTag}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              aria-label="Resume voice playback"
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-high)] px-2 py-0.5 text-[11px] text-[var(--mw-on-surface)] hover:text-[var(--mw-secondary)]"
            >
              <Play className="h-3 w-3" />
              Resume
            </button>
          ) : (
            <button
              type="button"
              onClick={onPause}
              aria-label="Pause voice playback"
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-high)] px-2 py-0.5 text-[11px] text-[var(--mw-on-surface)] hover:text-[var(--mw-secondary)]"
            >
              <Pause className="h-3 w-3" />
              Pause
            </button>
          )}
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop voice playback"
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-high)] px-2 py-0.5 text-[11px] text-[var(--mw-on-surface)] hover:text-[var(--mw-danger)]"
          >
            <Square className="h-2.5 w-2.5" />
            Stop
          </button>
        </div>
      </div>

      <p
        dir="auto"
        className="text-[13px] leading-relaxed text-[var(--mw-on-surface)]"
      >
        {canHighlightWord ? (
          <>
            <span>{displayText.slice(0, wordRange.start)}</span>
            <mark className="rounded bg-[var(--mw-secondary-container)] px-0.5 text-[var(--mw-on-surface)]">
              {displayText.slice(wordRange.start, wordRange.end)}
            </mark>
            <span>{displayText.slice(wordRange.end)}</span>
          </>
        ) : usesTransliteration || sentences.length > 1 ? (
          sentences.map((sentence, idx) => (
            <span
              key={idx}
              className={
                idx === activeSentenceIdx
                  ? "rounded bg-[var(--mw-secondary-container)]/75 px-0.5 text-[var(--mw-on-surface)]"
                  : "opacity-75"
              }
            >
              {sentence}
              {idx < sentences.length - 1 ? " " : ""}
            </span>
          ))
        ) : (
          displayText
        )}
      </p>
    </div>
  );
}
