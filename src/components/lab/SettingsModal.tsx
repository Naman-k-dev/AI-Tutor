"use client";

import React, { useEffect, useRef } from "react";
import { RotateCcw, X } from "lucide-react";
import {
  DEFAULT_PREFERENCES,
  type GraphicsQualityPreference,
  type MidwayPreferences,
  type SpeechRatePreference,
  type ThemePreference,
} from "@/lib/preferences";
import type { LanguagePreference } from "@/lib/tutor-schemas";

interface SettingsModalProps {
  open: boolean;
  preferences: MidwayPreferences;
  voices?: Array<{ voiceURI: string; name: string; lang: string }>;
  onUpdate: (next: MidwayPreferences, isRestoreDefaults?: boolean) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  preferences,
  voices = [],
  onUpdate,
  onClose,
}: SettingsModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="midway-settings-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-5 text-[var(--mw-on-surface)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--mw-outline-variant)] pb-3">
          <h2
            id="midway-settings-title"
            className="font-serif-editorial text-[24px] leading-[28px]"
          >
            Workspace Preferences
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close preferences"
            className="cursor-pointer rounded border border-[var(--mw-outline-variant)] p-1 text-[var(--mw-on-surface-muted)] hover:bg-[var(--mw-surface-high)] hover:text-[var(--mw-on-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-4 text-xs">
          {/* Appearance Theme */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
              Appearance
            </span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Appearance theme">
              {(["system", "dark", "light"] as ThemePreference[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => onUpdate({ ...preferences, theme: t })}
                  aria-pressed={preferences.theme === t}
                  className={`cursor-pointer rounded border py-1.5 font-medium capitalize transition-colors ${
                    preferences.theme === t
                      ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Language Preference */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
              Tutoring Language
            </span>
            <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Tutoring language">
              {(
                [
                  { id: "auto", label: "Auto" },
                  { id: "en", label: "English" },
                  { id: "hi", label: "Hindi" },
                  { id: "hinglish", label: "Hinglish" },
                ] as Array<{ id: LanguagePreference; label: string }>
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() =>
                    onUpdate({ ...preferences, language: lang.id })
                  }
                  aria-pressed={preferences.language === lang.id}
                  className={`cursor-pointer rounded border py-1.5 font-medium transition-colors ${
                    preferences.language === lang.id
                      ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          {/* Graphics Quality */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
              3D Mentor Graphics
            </span>
            <div className="grid grid-cols-5 gap-1" role="group" aria-label="3D graphics quality">
              {(
                [
                  { id: "auto", label: "Auto" },
                  { id: "high", label: "High" },
                  { id: "balanced", label: "Mid" },
                  { id: "low", label: "Low" },
                  { id: "2d", label: "2D" },
                ] as Array<{ id: GraphicsQualityPreference; label: string }>
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  onClick={() =>
                    onUpdate({ ...preferences, graphicsQuality: q.id })
                  }
                  aria-pressed={preferences.graphicsQuality === q.id}
                  className={`cursor-pointer rounded border py-1.5 font-medium transition-colors ${
                    preferences.graphicsQuality === q.id
                      ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Motion & Read-Aloud */}
          <div className="flex items-center justify-between gap-2 border-t border-[var(--mw-outline-variant)] pt-3">
            <span className="text-[var(--mw-on-surface)]">
              Always reduce motion
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.reducedMotionOverride === "reduce"}
              onClick={() =>
                onUpdate({
                  ...preferences,
                  reducedMotionOverride:
                    preferences.reducedMotionOverride === "reduce"
                      ? "system"
                      : "reduce",
                })
              }
              className={`cursor-pointer rounded border px-3 py-1 font-medium transition-colors ${
                preferences.reducedMotionOverride === "reduce"
                  ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)]"
              }`}
            >
              {preferences.reducedMotionOverride === "reduce"
                ? "Enabled"
                : "System"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--mw-on-surface)]">
              Show Read-Aloud on mentor messages
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.voiceReadAloudEnabled}
              onClick={() =>
                onUpdate({
                  ...preferences,
                  voiceReadAloudEnabled: !preferences.voiceReadAloudEnabled,
                })
              }
              className={`cursor-pointer rounded border px-3 py-1 font-medium transition-colors ${
                preferences.voiceReadAloudEnabled
                  ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)]"
              }`}
            >
              {preferences.voiceReadAloudEnabled ? "On" : "Off"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--mw-on-surface)]">
              Auto-speak mentor replies (Voice Copilot)
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={preferences.autoSpeakReplies}
              onClick={() =>
                onUpdate({
                  ...preferences,
                  autoSpeakReplies: !preferences.autoSpeakReplies,
                })
              }
              className={`cursor-pointer rounded border px-3 py-1 font-medium transition-colors ${
                preferences.autoSpeakReplies
                  ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)]"
              }`}
            >
              {preferences.autoSpeakReplies ? "On" : "Off"}
            </button>
          </div>

          {/* Speech Rate */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[var(--mw-on-surface)]">Read-Aloud speed</span>
            <div className="flex items-center gap-1" role="group" aria-label="Read-aloud speed">
              {([0.85, 1, 1.25] as SpeechRatePreference[]).map((rate) => (
                <button
                  key={rate}
                  type="button"
                  onClick={() => onUpdate({ ...preferences, speechRate: rate })}
                  aria-pressed={preferences.speechRate === rate}
                  className={`cursor-pointer rounded border px-2 py-1 font-mono-num text-[11px] transition-colors ${
                    preferences.speechRate === rate
                      ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
                  }`}
                >
                  {rate}×
                </button>
              ))}
            </div>
          </div>

          {/* Preferred Voice */}
          <div className="flex items-center justify-between gap-3">
            <label
              htmlFor="midway-voice-select"
              className="text-[var(--mw-on-surface)] shrink-0"
            >
              Mentor voice
            </label>
            <select
              id="midway-voice-select"
              value={preferences.voiceURI}
              onChange={(e) =>
                onUpdate({ ...preferences, voiceURI: e.target.value })
              }
              className="max-w-[210px] rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] px-2 py-1 text-[11px] text-[var(--mw-on-surface)]"
            >
              <option value="">System / Auto ({preferences.language})</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </select>
          </div>

          {/* Keyboard Shortcuts Help */}
          <div className="rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-2.5 text-[11px] text-[var(--mw-on-surface-muted)]">
            <div className="mb-1 font-mono-num uppercase tracking-wider text-[10px] text-[var(--mw-on-surface)]">
              Keyboard Shortcuts
            </div>
            <div className="grid grid-cols-2 gap-y-1 gap-x-2">
              <span>Submit explanation</span>
              <span className="text-right font-mono-num text-[var(--mw-on-surface)]">
                Ctrl / Cmd + Enter
              </span>
              <span>Insert newline</span>
              <span className="text-right font-mono-num text-[var(--mw-on-surface)]">
                Enter
              </span>
              <span>Command palette</span>
              <span className="text-right font-mono-num text-[var(--mw-on-surface)]">
                Ctrl / Cmd + K
              </span>
              <span>Close panel / modal</span>
              <span className="text-right font-mono-num text-[var(--mw-on-surface)]">
                Esc
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[var(--mw-outline-variant)] pt-3">
          <button
            type="button"
            onClick={() => onUpdate(DEFAULT_PREFERENCES, true)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Restore Defaults
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded border border-[var(--mw-primary)] bg-[var(--mw-primary)] px-4 py-1.5 text-xs font-medium text-[var(--mw-on-primary)]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
