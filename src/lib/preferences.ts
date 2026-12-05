import type { LanguagePreference } from "@/lib/tutor-schemas";

export type ThemePreference = "system" | "dark" | "light";
export type GraphicsQualityPreference =
  | "auto"
  | "high"
  | "balanced"
  | "low"
  | "2d";

export type SpeechRatePreference = 0.85 | 1 | 1.25;

export interface MidwayPreferences {
  theme: ThemePreference;
  language: LanguagePreference;
  graphicsQuality: GraphicsQualityPreference;
  reducedMotionOverride: "system" | "reduce";
  voiceReadAloudEnabled: boolean;
  autoSpeakReplies: boolean;
  voiceURI: string;
  speechRate: SpeechRatePreference;
}

export const DEFAULT_PREFERENCES: MidwayPreferences = {
  theme: "system",
  language: "auto",
  graphicsQuality: "auto",
  reducedMotionOverride: "system",
  voiceReadAloudEnabled: true,
  autoSpeakReplies: false,
  voiceURI: "",
  speechRate: 1,
};

const PREFS_STORAGE_KEY = "midway-preferences-v1";
const THEME_STORAGE_KEY = "midway-theme";

export const DEFAULT_PREFERENCES_SNAPSHOT =
  JSON.stringify(DEFAULT_PREFERENCES);

export function parsePreferencesSnapshot(raw: string | null): MidwayPreferences {
  if (!raw) return DEFAULT_PREFERENCES;
  try {
    const parsed = JSON.parse(raw) as Partial<MidwayPreferences>;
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
      voiceURI:
        typeof parsed.voiceURI === "string"
          ? parsed.voiceURI
          : DEFAULT_PREFERENCES.voiceURI,
      speechRate:
        parsed.speechRate === 0.85 ||
        parsed.speechRate === 1 ||
        parsed.speechRate === 1.25
          ? parsed.speechRate
          : DEFAULT_PREFERENCES.speechRate,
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
