"use client";

import { useState } from "react";
import { AlertCircle, Play, Square, Volume2 } from "lucide-react";
import { resolveEffectiveResponseLanguage } from "@/lib/multilingual";
import type {
  DictationLocaleMode,
  MidwayPreferences,
  SpeechPitchPreference,
  SpeechRatePreference,
} from "@/lib/preferences";
import {
  type AvailableVoice,
  type VoiceGenderPreference,
  selectBestVoiceForLanguage,
  type VoiceSelectionResult,
} from "@/lib/voice-engine";

interface VoiceStudioSectionProps {
  preferences: MidwayPreferences;
  voices: AvailableVoice[];
  voiceSelection?: VoiceSelectionResult;
  isPreviewing: boolean;
  onUpdate: (next: MidwayPreferences) => void;
  onPreviewVoice: (lang: "en" | "hi" | "hinglish") => void;
  onStopPreview: () => void;
}

const STUDIO_LANG_LABELS: Record<"en" | "hi" | "hinglish", string> = {
  en: "English",
  hi: "Hindi",
  hinglish: "Hinglish",
};

function formatGenderBadge(g: AvailableVoice["verifiedGender"]): string {
  if (g === "male") return "Male";
  if (g === "female") return "Female";
  return "Unknown";
}

export function VoiceStudioSection({
  preferences,
  voices,
  voiceSelection,
  isPreviewing,
  onUpdate,
  onPreviewVoice,
  onStopPreview,
}: VoiceStudioSectionProps) {
  const defaultStudioLang = resolveEffectiveResponseLanguage(
    preferences.language
  );
  const [selectedTab, setSelectedTab] = useState<"en" | "hi" | "hinglish">(
    defaultStudioLang
  );

  // Sync automatically if user changed top-level language while Settings was closed/reopened,
  // while still letting user inspect/configure another language voice tab directly.
  const activeStudioLang =
    preferences.language !== "auto" ? defaultStudioLang : selectedTab;

  const langVoicePref = preferences.voiceByLang[activeStudioLang];

  const studioSelection =
    activeStudioLang === defaultStudioLang && voiceSelection
      ? voiceSelection
      : selectBestVoiceForLanguage(voices, activeStudioLang, {
          selectedVoiceURI: langVoicePref.voiceURI,
          genderPref: langVoicePref.gender,
          allowHindiFallbackOverride: preferences.allowHindiFallbackOverride,
        });

  const updateLangVoicePref = (
    patch: Partial<{ voiceURI: string; gender: VoiceGenderPreference }>
  ) => {
    const updatedLangPref = {
      ...langVoicePref,
      ...patch,
    };
    onUpdate({
      ...preferences,
      voiceURI:
        activeStudioLang === defaultStudioLang && patch.voiceURI !== undefined
          ? patch.voiceURI
          : preferences.voiceURI,
      voiceByLang: {
        ...preferences.voiceByLang,
        [activeStudioLang]: updatedLangPref,
      },
    });
  };

  return (
    <div className="flex flex-col gap-3 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Volume2 className="h-3.5 w-3.5 text-[var(--mw-secondary)]" />
          <span className="font-mono-num uppercase tracking-wider text-[11px] text-[var(--mw-on-surface)]">
            Voice Studio
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {isPreviewing ? (
            <button
              type="button"
              data-testid="voice-stop-preview-btn"
              onClick={onStopPreview}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-high)] px-2.5 py-1 text-[11px] font-medium text-[var(--mw-danger)]"
            >
              <Square className="h-3 w-3" />
              Stop Preview
            </button>
          ) : (
            <button
              type="button"
              data-testid="voice-preview-btn"
              onClick={() => onPreviewVoice(activeStudioLang)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--mw-outline)] bg-[var(--mw-surface-high)] px-2.5 py-1 text-[11px] font-medium text-[var(--mw-on-surface)] hover:text-[var(--mw-secondary)]"
            >
              <Play className="h-3 w-3" />
              Preview Voice
            </button>
          )}
        </div>
      </div>

      {/* Per-language voice configuration selector */}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] text-[var(--mw-on-surface-muted)]">
          Voice profile for{" "}
          <span className="font-medium text-[var(--mw-on-surface)]">
            {STUDIO_LANG_LABELS[activeStudioLang]}
          </span>
        </span>
        {preferences.language === "auto" && (
          <select
            aria-label="Voice language profile"
            value={activeStudioLang}
            onChange={(e) =>
              setSelectedTab(e.target.value as "en" | "hi" | "hinglish")
            }
            className="mt-0.5 rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-1 text-[11px] text-[var(--mw-on-surface)]"
          >
            {(["en", "hi", "hinglish"] as const).map((lang) => (
              <option key={lang} value={lang}>
                {STUDIO_LANG_LABELS[lang]} voice profile
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Voice selector with verified gender tags */}
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="midway-voice-select"
          className="shrink-0 text-[var(--mw-on-surface)]"
        >
          Mentor voice
        </label>
        <select
          id="midway-voice-select"
          value={langVoicePref.voiceURI}
          onChange={(e) => updateLangVoicePref({ voiceURI: e.target.value })}
          className="max-w-[225px] rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-1 text-[11px] text-[var(--mw-on-surface)]"
        >
          <option value="">
            Auto ({STUDIO_LANG_LABELS[activeStudioLang]})
          </option>
          {voices.map((v) => (
            <option key={v.voiceURI} value={v.voiceURI}>
              {v.name} ({v.lang}) · {formatGenderBadge(v.verifiedGender)}
            </option>
          ))}
        </select>
      </div>

      {/* Verifiable gender preference */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--mw-on-surface)]">Voice gender</span>
        <div className="flex items-center gap-1" role="group" aria-label="Voice gender preference">
          {(["auto", "male", "female"] as VoiceGenderPreference[]).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => updateLangVoicePref({ gender: g })}
              aria-pressed={langVoicePref.gender === g}
              className={`cursor-pointer rounded border px-2 py-0.5 text-[11px] capitalize transition-colors ${
                langVoicePref.gender === g
                  ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
              }`}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      {/* Honest voice availability notice */}
      {studioSelection.notice && (
        <div
          data-testid="voice-availability-notice"
          className="flex flex-col gap-1.5 rounded border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] text-[var(--mw-on-surface)]"
        >
          <div className="flex items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>{studioSelection.notice}</span>
          </div>
          {studioSelection.missingHindiVoice && (
            <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[var(--mw-on-surface-muted)]">
              <input
                type="checkbox"
                checked={preferences.allowHindiFallbackOverride}
                onChange={(e) =>
                  onUpdate({
                    ...preferences,
                    allowHindiFallbackOverride: e.target.checked,
                  })
                }
              />
              Allow manual fallback voice when Hindi system voice is absent
            </label>
          )}
        </div>
      )}

      {/* Read-Aloud speed */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--mw-on-surface)]">Read-Aloud speed</span>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Read-aloud speed"
        >
          {([0.75, 1, 1.25, 1.5] as SpeechRatePreference[]).map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => onUpdate({ ...preferences, speechRate: rate })}
              aria-pressed={preferences.speechRate === rate}
              className={`cursor-pointer rounded border px-2 py-0.5 font-mono-num text-[11px] transition-colors ${
                preferences.speechRate === rate
                  ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
              }`}
            >
              {rate}×
            </button>
          ))}
        </div>
      </div>

      {/* Pitch control */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--mw-on-surface)]">Voice pitch</span>
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Voice pitch"
        >
          {(
            [
              { val: 0.9, label: "0.9 Low" },
              { val: 1, label: "1.0 Natural" },
              { val: 1.1, label: "1.1 Bright" },
            ] as Array<{ val: SpeechPitchPreference; label: string }>
          ).map((p) => (
            <button
              key={p.val}
              type="button"
              onClick={() => onUpdate({ ...preferences, speechPitch: p.val })}
              aria-pressed={preferences.speechPitch === p.val}
              className={`cursor-pointer rounded border px-2 py-0.5 font-mono-num text-[11px] transition-colors ${
                preferences.speechPitch === p.val
                  ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
                  : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)] hover:text-[var(--mw-on-surface)]"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Dictation locale override */}
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="midway-dictation-locale"
          className="shrink-0 text-[var(--mw-on-surface)]"
        >
          Dictation locale
        </label>
        <select
          id="midway-dictation-locale"
          value={preferences.dictationLocale}
          onChange={(e) =>
            onUpdate({
              ...preferences,
              dictationLocale: e.target.value as DictationLocaleMode,
            })
          }
          className="max-w-[205px] rounded border border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] px-2 py-1 text-[11px] text-[var(--mw-on-surface)]"
        >
          <option value="auto">Auto (Language default)</option>
          <option value="en-IN">en-IN (Indian English / Hinglish)</option>
          <option value="hi-IN">hi-IN (Hindi Devanagari)</option>
          <option value="en-US">en-US (US English)</option>
        </select>
      </div>

      {/* Live captions + read-aloud toggles */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[var(--mw-on-surface)]">
          Live speech captions
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={preferences.captionsEnabled}
          onClick={() =>
            onUpdate({
              ...preferences,
              captionsEnabled: !preferences.captionsEnabled,
            })
          }
          className={`cursor-pointer rounded border px-3 py-0.5 font-medium transition-colors ${
            preferences.captionsEnabled
              ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
              : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]"
          }`}
        >
          {preferences.captionsEnabled ? "On" : "Off"}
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
          className={`cursor-pointer rounded border px-3 py-0.5 font-medium transition-colors ${
            preferences.voiceReadAloudEnabled
              ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
              : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]"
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
          className={`cursor-pointer rounded border px-3 py-0.5 font-medium transition-colors ${
            preferences.autoSpeakReplies
              ? "border-[var(--mw-primary)] bg-[var(--mw-primary)] text-[var(--mw-on-primary)]"
              : "border-[var(--mw-outline-variant)] bg-[var(--mw-surface-container)] text-[var(--mw-on-surface-muted)]"
          }`}
        >
          {preferences.autoSpeakReplies ? "On" : "Off"}
        </button>
      </div>
    </div>
  );
}
