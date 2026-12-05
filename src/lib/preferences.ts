import type { LanguagePreference } from "@/lib/tutor-schemas";
import type { VoiceGenderPreference } from "@/lib/voice-engine";

export type ThemePreference = "system" | "dark" | "light";
export type GraphicsQualityPreference =
  | "auto"
  | "high"
  | "balanced"
  | "low"
  | "2d";

export type CompanionPreference = "midway" | "atlas" | "minimal";
export type AtlasAccentPreference =
  | "sage"
  | "amber"
  | "ice_blue"
  | "neutral_white";
export type AtlasMotionPreference = "calm" | "expressive";
export type DictationLocaleMode = "auto" | "en-IN" | "en-US" | "hi-IN";
export type SpeechRatePreference = 0.75 | 1 | 1.25 | 1.5;
export type SpeechPitchPreference = 0.9 | 1 | 1.1;

export type PerLanguageVoicePrefs = Record<
  "en" | "hi" | "hinglish",
  { voiceURI: string; gender: VoiceGenderPreference }
>;

export interface MidwayPreferences {
  theme: ThemePreference;
  language: LanguagePreference;
  dictationLocale: DictationLocaleMode;
  companion: CompanionPreference;
  atlasAccent: AtlasAccentPreference;
  atlasMotionIntensity: AtlasMotionPreference;
  graphicsQuality: GraphicsQualityPreference;
  reducedMotionOverride: "system" | "reduce";
  voiceReadAloudEnabled: boolean;
  autoSpeakReplies: boolean;
  captionsEnabled: boolean;
  allowHindiFallbackOverride: boolean;
  voiceURI: string;
  voiceByLang: PerLanguageVoicePrefs;
  speechRate: SpeechRatePreference;
  speechPitch: SpeechPitchPreference;
}

export const DEFAULT_VOICE_BY_LANG: PerLanguageVoicePrefs = {
  en: { voiceURI: "", gender: "auto" },
  hi: { voiceURI: "", gender: "auto" },
  hinglish: { voiceURI: "", gender: "auto" },
};

export const DEFAULT_PREFERENCES: MidwayPreferences = {
  theme: "system",
  language: "auto",
  dictationLocale: "auto",
  companion: "midway",
  atlasAccent: "sage",
  atlasMotionIntensity: "expressive",
  graphicsQuality: "auto",
  reducedMotionOverride: "system",
  voiceReadAloudEnabled: true,
  autoSpeakReplies: false,
  captionsEnabled: true,
  allowHindiFallbackOverride: false,
  voiceURI: "",
  voiceByLang: DEFAULT_VOICE_BY_LANG,
  speechRate: 1,
  speechPitch: 1,
};

const PREFS_STORAGE_KEY = "midway-preferences-v1";
const THEME_STORAGE_KEY = "midway-theme";

export const DEFAULT_PREFERENCES_SNAPSHOT =
  JSON.stringify(DEFAULT_PREFERENCES);

function parseVoiceEntry(
  raw: unknown
): { voiceURI: string; gender: VoiceGenderPreference } {
  if (!raw || typeof raw !== "object") {
    return { voiceURI: "", gender: "auto" };
  }
  const obj = raw as { voiceURI?: unknown; gender?: unknown };
  return {
    voiceURI: typeof obj.voiceURI === "string" ? obj.voiceURI : "",
    gender:
      obj.gender === "male" || obj.gender === "female" || obj.gender === "auto"
        ? obj.gender
        : "auto",
  };
}

export function parsePreferencesSnapshot(raw: string | null): MidwayPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<MidwayPreferences>;
    const rawByLang = parsed.voiceByLang as
      | Partial<PerLanguageVoicePrefs>
      | undefined;
    return {
      theme:
        parsed.theme === "light" ||
        parsed.theme === "dark" ||
        parsed.theme === "system"
          ? parsed.theme
          : DEFAULT_PREFERENCES.theme,
      language:
        parsed.language === "auto" ||
        parsed.language === "en" ||
        parsed.language === "hi" ||
        parsed.language === "hinglish"
          ? parsed.language
          : DEFAULT_PREFERENCES.language,
      dictationLocale:
        parsed.dictationLocale === "auto" ||
        parsed.dictationLocale === "en-IN" ||
        parsed.dictationLocale === "en-US" ||
        parsed.dictationLocale === "hi-IN"
          ? parsed.dictationLocale
          : DEFAULT_PREFERENCES.dictationLocale,
      companion:
        parsed.companion === "midway" ||
        parsed.companion === "atlas" ||
        parsed.companion === "minimal"
          ? parsed.companion
          : DEFAULT_PREFERENCES.companion,
      atlasAccent:
        parsed.atlasAccent === "sage" ||
        parsed.atlasAccent === "amber" ||
        parsed.atlasAccent === "ice_blue" ||
        parsed.atlasAccent === "neutral_white"
          ? parsed.atlasAccent
          : DEFAULT_PREFERENCES.atlasAccent,
      atlasMotionIntensity:
        parsed.atlasMotionIntensity === "calm" ||
        parsed.atlasMotionIntensity === "expressive"
          ? parsed.atlasMotionIntensity
          : DEFAULT_PREFERENCES.atlasMotionIntensity,
      graphicsQuality:
        parsed.graphicsQuality === "auto" ||
        parsed.graphicsQuality === "high" ||
        parsed.graphicsQuality === "balanced" ||
        parsed.graphicsQuality === "low" ||
        parsed.graphicsQuality === "2d"
          ? parsed.graphicsQuality
          : DEFAULT_PREFERENCES.graphicsQuality,
      reducedMotionOverride:
        parsed.reducedMotionOverride === "reduce" ||
        parsed.reducedMotionOverride === "system"
          ? parsed.reducedMotionOverride
          : DEFAULT_PREFERENCES.reducedMotionOverride,
      voiceReadAloudEnabled:
        typeof parsed.voiceReadAloudEnabled === "boolean"
          ? parsed.voiceReadAloudEnabled
          : DEFAULT_PREFERENCES.voiceReadAloudEnabled,
      autoSpeakReplies:
        typeof parsed.autoSpeakReplies === "boolean"
          ? parsed.autoSpeakReplies
          : DEFAULT_PREFERENCES.autoSpeakReplies,
      captionsEnabled:
        typeof parsed.captionsEnabled === "boolean"
          ? parsed.captionsEnabled
          : DEFAULT_PREFERENCES.captionsEnabled,
      allowHindiFallbackOverride:
        typeof parsed.allowHindiFallbackOverride === "boolean"
          ? parsed.allowHindiFallbackOverride
          : DEFAULT_PREFERENCES.allowHindiFallbackOverride,
      voiceURI:
        typeof parsed.voiceURI === "string"
          ? parsed.voiceURI
          : DEFAULT_PREFERENCES.voiceURI,
      voiceByLang: {
        en: parseVoiceEntry(rawByLang?.en),
        hi: parseVoiceEntry(rawByLang?.hi),
        hinglish: parseVoiceEntry(rawByLang?.hinglish),
      },
      speechRate:
        parsed.speechRate === 0.75 ||
        parsed.speechRate === 1 ||
        parsed.speechRate === 1.25 ||
        parsed.speechRate === 1.5
          ? parsed.speechRate
          : DEFAULT_PREFERENCES.speechRate,
      speechPitch:
        parsed.speechPitch === 0.9 ||
        parsed.speechPitch === 1 ||
        parsed.speechPitch === 1.1
          ? parsed.speechPitch
          : DEFAULT_PREFERENCES.speechPitch,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function getPreferencesSnapshot(): string {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES_SNAPSHOT;
  try {
    return (
      window.localStorage.getItem(PREFS_STORAGE_KEY) ??
      DEFAULT_PREFERENCES_SNAPSHOT
    );
  } catch {
    return DEFAULT_PREFERENCES_SNAPSHOT;
  }
}

export function getServerPreferencesSnapshot(): string {
  return DEFAULT_PREFERENCES_SNAPSHOT;
}

export function subscribePreferences(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("midway-prefs-change", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("midway-prefs-change", handler);
    window.removeEventListener("storage", handler);
  };
}

export function savePreferences(prefs: MidwayPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    window.localStorage.setItem(THEME_STORAGE_KEY, prefs.theme);
    window.dispatchEvent(new Event("midway-prefs-change"));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveEffectiveTheme(
  theme: ThemePreference
): "light" | "dark" {
  if (theme === "light" || theme === "dark") return theme;
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}
