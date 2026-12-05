"use client";

import React, { useEffect, useRef } from "react";
import { RotateCcw, X } from "lucide-react";
import { VoiceStudioSection } from "@/components/lab/VoiceStudioSection";
import {
  type AtlasAccentPreference,
  type AtlasMotionPreference,
  type CompanionPreference,
  DEFAULT_PREFERENCES,
  type GraphicsQualityPreference,
  type MidwayPreferences,
  type ThemePreference,
} from "@/lib/preferences";
import type { LanguagePreference } from "@/lib/tutor-schemas";
import type {
  AvailableVoice,
  VoiceSelectionResult,
} from "@/lib/voice-engine";

interface SettingsModalProps {
  open: boolean;
  preferences: MidwayPreferences;
  voices?: AvailableVoice[];
  voiceSelection?: VoiceSelectionResult;
  isPreviewing?: boolean;
  onPreviewVoice?: (lang: "en" | "hi" | "hinglish") => void;
  onStopPreview?: () => void;
  onUpdate: (next: MidwayPreferences, isRestoreDefaults?: boolean) => void;
  onClose: () => void;
}

export function SettingsModal({
  open,
  preferences,
  voices = [],
  voiceSelection,
  isPreviewing = false,
  onPreviewVoice = () => {},
  onStopPreview = () => {},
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
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-container)] p-5 text-[var(--mw-on-surface)] shadow-xl">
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

          {/* Companion Selector */}
          <div className="flex flex-col gap-1.5">
            <span className="font-mono-num uppercase tracking-wider text-[var(--mw-on-surface-muted)]">
              Learning Companion
            </span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Learning companion">
              {(
                [
                  { id: "midway", label: "MIDWAY", sub: "Point-Cloud Mentor" },
                  { id: "atlas", label: "ATLAS", sub: "3D Robot" },
                  { id: "minimal", label: "Minimal", sub: "2D Low-Power" },
                ] as Array<{ id: CompanionPreference; label: string; sub: string }>
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onUpdate({ ...preferences, companion: c.id })}
                  aria-pressed={preferences.companion === c.id}
                  className={`flex cursor-pointer flex-col items-center rounded border px-2 py-1.5 text-center transition-colors ${
                    preferences.companion === c.id
                      ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                      : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] text-[var(--mw-on-surface)] hover:bg-[var(--mw-surface-high)]"
                  }`}
                >
                  <span className="font-medium">{c.label}</span>
                  <span className="text-[10px] opacity-80">{c.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* ATLAS Light Customization (only when ATLAS is active) */}
          {preferences.companion === "atlas" && (
            <div className="flex flex-col gap-2.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num uppercase tracking-wider text-[10px] text-[var(--mw-on-surface)]">
                  ATLAS Style
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="ATLAS accent color">
                  {(
                    [
                      { id: "sage", label: "Sage" },
                      { id: "amber", label: "Amber" },
                      { id: "ice_blue", label: "Ice Blue" },
                      { id: "neutral_white", label: "White" },
                    ] as Array<{ id: AtlasAccentPreference; label: string }>
                  ).map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onUpdate({ ...preferences, atlasAccent: acc.id })}
                      aria-pressed={preferences.atlasAccent === acc.id}
                      className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] transition-colors ${
                        preferences.atlasAccent === acc.id
                          ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                          : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]"
                      }`}
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--mw-on-surface-muted)]">
                  Animation expressiveness
                </span>
                <div className="flex items-center gap-1" role="group" aria-label="ATLAS motion intensity">
                  {(
                    [
                      { id: "calm", label: "Calm" },
                      { id: "expressive", label: "Expressive" },
                    ] as Array<{ id: AtlasMotionPreference; label: string }>
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        onUpdate({ ...preferences, atlasMotionIntensity: m.id })
                      }
                      aria-pressed={preferences.atlasMotionIntensity === m.id}
                      className={`cursor-pointer rounded border px-2.5 py-0.5 text-[11px] transition-colors ${
                        preferences.atlasMotionIntensity === m.id
                          ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                          : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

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

          {/* Voice Studio (Voices, Gender, Speed, Pitch, Captions, Preview) */}
          <VoiceStudioSection
            preferences={preferences}
            voices={voices}
            voiceSelection={voiceSelection}
            isPreviewing={isPreviewing}
            onUpdate={onUpdate}
            onPreviewVoice={onPreviewVoice}
            onStopPreview={onStopPreview}
          />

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
