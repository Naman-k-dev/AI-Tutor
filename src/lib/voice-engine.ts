import { resolveEffectiveResponseLanguage } from "@/lib/multilingual";
import type { LanguagePreference } from "@/lib/tutor-schemas";

export type VoiceGenderPreference = "auto" | "male" | "female";
export type VerifiedVoiceGender = "male" | "female" | "unknown";

export interface AvailableVoice {
  voiceURI: string;
  name: string;
  lang: string;
  verifiedGender: VerifiedVoiceGender;
}

export const VOICE_PREVIEW_TEXT: Record<"en" | "hi" | "hinglish", string> = {
  en: "Hello, I am your MIDWAY learning companion.",
  hi: "नमस्ते, मैं आपका मिडवे लर्निंग साथी हूँ।",
  hinglish: "Hello, main aapka learning companion hoon.",
};

// Curated verifiable voice-name sets from standard macOS / Windows / Android / Chrome / Edge TTS voices.
// Any unrecognized voice stays "unknown" rather than guessing gender.
const VERIFIED_FEMALE_NAMES = [
  "lekha",
  "aditi",
  "raveena",
  "veena",
  "heera",
  "neerja",
  "kalpana",
  "swara",
  "ananya",
  "samantha",
  "victoria",
  "karen",
  "moira",
  "tessa",
  "fiona",
  "serena",
  "kate",
  "susan",
  "allison",
  "ava",
  "zira",
  "aria",
  "jenny",
  "sonia",
  "libby",
  "female",
];

const VERIFIED_MALE_NAMES = [
  "rishi",
  "prabhat",
  "madhur",
  "arjun",
  "hemant",
  "daniel",
  "alex",
  "oliver",
  "arthur",
  "david",
  "mark",
  "guy",
  "ryan",
  "tom",
  "fred",
  "george",
  "male",
];

export function classifyVoiceGender(
  name: string,
  voiceURI?: string
): VerifiedVoiceGender {
  const hay = `${name} ${voiceURI ?? ""}`.toLowerCase();
  // Check female tokens as whole words or dot/hyphen delimited platform identifiers
  const hasToken = (token: string) =>
    new RegExp(`(?:^|[^a-z])${token}(?:[^a-z]|$)`).test(hay);

  const isFemale = VERIFIED_FEMALE_NAMES.some(hasToken);
  const isMale = VERIFIED_MALE_NAMES.some(hasToken);
  if (isFemale && !isMale) return "female";
  if (isMale && !isFemale) return "male";
  return "unknown";
}

export interface VoiceSelectionResult {
  voice: AvailableVoice | null;
  targetLangTag: string;
  missingHindiVoice: boolean;
  notice: string | null;
}

export function isEnglishVoice(lang: string): boolean {
  return lang.toLowerCase().startsWith("en");
}

export function isIndianEnglishVoice(lang: string, name: string): boolean {
  const l = lang.toLowerCase();
  const n = name.toLowerCase();
  return l.startsWith("en-in") || l.startsWith("en_in") || n.includes("india");
}

export function isHindiVoice(lang: string): boolean {
  return lang.toLowerCase().startsWith("hi");
}

export function selectBestVoiceForLanguage(
  voices: AvailableVoice[],
  preferredLanguage: LanguagePreference,
  options: {
    selectedVoiceURI?: string;
    genderPref?: VoiceGenderPreference;
    allowHindiFallbackOverride?: boolean;
    textHint?: string;
  } = {}
): VoiceSelectionResult {
  const effectiveLang = resolveEffectiveResponseLanguage(
    preferredLanguage,
    options.textHint
  );
  const genderPref = options.genderPref ?? "auto";
  const selectedURI = options.selectedVoiceURI?.trim() || "";

  const findGenderMatch = (pool: AvailableVoice[]): AvailableVoice | null => {
    if (genderPref === "auto") return pool[0] ?? null;
    return pool.find((v) => v.verifiedGender === genderPref) ?? null;
  };

  if (effectiveLang === "hi") {
    const hindiVoices = voices.filter((v) => isHindiVoice(v.lang));
    if (hindiVoices.length === 0) {
      if (options.allowHindiFallbackOverride && selectedURI) {
        const manual = voices.find((v) => v.voiceURI === selectedURI) ?? null;
        if (manual) {
          return {
            voice: manual,
            targetLangTag: manual.lang || "hi-IN",
            missingHindiVoice: true,
            notice: `No native Hindi (hi-IN) voice installed; speaking via user-selected fallback "${manual.name}".`,
          };
        }
      }
      return {
        voice: null,
        targetLangTag: "hi-IN",
        missingHindiVoice: true,
        notice:
          "No compatible Hindi (hi-IN) system voice was found in this browser. Visible Hindi text remains available.",
      };
    }

    const explicit = selectedURI
      ? hindiVoices.find((v) => v.voiceURI === selectedURI)
      : undefined;
    if (explicit) {
      return {
        voice: explicit,
        targetLangTag: explicit.lang || "hi-IN",
        missingHindiVoice: false,
        notice: null,
      };
    }

    const genderMatch = findGenderMatch(hindiVoices);
    if (genderPref !== "auto" && !genderMatch) {
      const fallbackHi = hindiVoices[0]!;
      return {
        voice: fallbackHi,
        targetLangTag: fallbackHi.lang || "hi-IN",
        missingHindiVoice: false,
        notice: `No verified ${genderPref} Hindi voice was exposed by this browser; using compatible Hindi voice "${fallbackHi.name}".`,
      };
    }

    const chosen = genderMatch ?? hindiVoices[0]!;
    return {
      voice: chosen,
      targetLangTag: chosen.lang || "hi-IN",
      missingHindiVoice: false,
      notice: null,
    };
  }

  if (effectiveLang === "hinglish") {
    const hindiVoices = voices.filter((v) => isHindiVoice(v.lang));
    const indianEnglishVoices = voices.filter((v) =>
      isIndianEnglishVoice(v.lang, v.name)
    );
    const allEnglish = voices.filter((v) => isEnglishVoice(v.lang));
    const compatiblePool = [...hindiVoices, ...indianEnglishVoices, ...allEnglish];

    const explicit = selectedURI
      ? compatiblePool.find((v) => v.voiceURI === selectedURI)
      : undefined;
    if (explicit) {
      return {
        voice: explicit,
        targetLangTag: explicit.lang || "hi-IN",
        missingHindiVoice: false,
        notice: null,
      };
    }

    // Prefer Hindi voice first for Devanagari-prepared Hinglish, then Indian-English, then English
    const preferredOrder =
      hindiVoices.length > 0
        ? hindiVoices
        : indianEnglishVoices.length > 0
          ? indianEnglishVoices
          : allEnglish;

    const genderMatch = findGenderMatch(preferredOrder);
    if (genderPref !== "auto" && !genderMatch && preferredOrder[0]) {
      return {
        voice: preferredOrder[0],
        targetLangTag: preferredOrder[0].lang || "en-IN",
        missingHindiVoice: hindiVoices.length === 0,
        notice: `No verified ${genderPref} Hinglish/Hindi voice found; using "${preferredOrder[0].name}".`,
      };
    }

    const chosen = genderMatch ?? preferredOrder[0] ?? null;
    return {
      voice: chosen,
      targetLangTag: chosen?.lang || (hindiVoices.length > 0 ? "hi-IN" : "en-IN"),
      missingHindiVoice: hindiVoices.length === 0,
      notice:
        hindiVoices.length === 0 && chosen
          ? `No hi-IN voice installed; using "${chosen.name}" with Romanized Hinglish fallback.`
          : null,
    };
  }

  // English priority: user-selected EN voice -> Indian-English -> compatible EN -> system default
  const enVoices = voices.filter((v) => isEnglishVoice(v.lang));
  const enInVoices = enVoices.filter((v) => isIndianEnglishVoice(v.lang, v.name));
  const explicit = selectedURI
    ? enVoices.find((v) => v.voiceURI === selectedURI)
    : undefined;
  if (explicit) {
    return {
      voice: explicit,
      targetLangTag: explicit.lang || "en-IN",
      missingHindiVoice: false,
      notice: null,
    };
  }

  const orderedEn = [
    ...enInVoices,
    ...enVoices.filter((v) => !isIndianEnglishVoice(v.lang, v.name)),
  ];
  const genderMatch = findGenderMatch(orderedEn);
  if (genderPref !== "auto" && !genderMatch && orderedEn[0]) {
    return {
      voice: orderedEn[0],
      targetLangTag: orderedEn[0].lang || "en-IN",
      missingHindiVoice: false,
      notice: `No verified ${genderPref} English voice exposed by browser; using "${orderedEn[0].name}".`,
    };
  }

  const chosen = genderMatch ?? orderedEn[0] ?? null;
  return {
    voice: chosen,
    targetLangTag: chosen?.lang || "en-IN",
    missingHindiVoice: false,
    notice: null,
  };
}

// High-confidence conversational Hinglish word -> Devanagari map preserving English CS keywords & math intact
const HINGLISH_WORD_TO_DEVANAGARI: Record<string, string> = {
  pehle: "पहले",
  apne: "अपने",
  apni: "अपनी",
  aapka: "आपका",
  aapke: "आपके",
  aapki: "आपकी",
  aap: "आप",
  main: "मैं",
  aur: "और",
  ki: "की",
  ka: "का",
  ke: "के",
  ko: "को",
  mein: "में",
  me: "में",
  se: "से",
  par: "पर",
  kya: "क्या",
  kaise: "कैसे",
  kaunsa: "कौन सा",
  kaunsi: "कौन सी",
  nahi: "नहीं",
  nahin: "नहीं",
  hai: "है",
  hain: "हैं",
  hoon: "हूँ",
  tha: "था",
  the: "थे",
  thi: "थी",
  karo: "करो",
  karenge: "करेंगे",
  karte: "करते",
  batao: "बताओ",
  samjho: "समझो",
  dekho: "देखो",
  likho: "लिखो",
  rakho: "रखो",
  chalo: "चलो",
  mil: "मिल",
  milta: "मिलता",
  gaya: "गया",
  jata: "जाता",
  toh: "तो",
  ab: "अब",
  phir: "फिर",
  fir: "फिर",
  har: "हर",
  ek: "एक",
  kitne: "कितने",
  hue: "हुए",
  hoga: "होगा",
  agar: "अगर",
  kyunki: "क्योंकि",
  isliye: "इसलिए",
  jisse: "जिससे",
  jahan: "जहाँ",
  yahan: "यहाँ",
  wahan: "वहाँ",
  jab: "जब",
  tak: "तक",
  dhoondho: "ढूँढो",
  dhoondhne: "ढूँढने",
  dhoondhta: "ढूँढता",
  chhota: "छोटा",
  bada: "बड़ा",
  aadha: "आधा",
  baad: "बाद",
  aage: "आगे",
  shuru: "शुरू",
  shuruat: "शुरुआत",
  sirf: "सिर्फ़",
  sahi: "सही",
  galat: "ग़लत",
  yaad: "याद",
  ya: "या",
  poora: "पूरा",
  abhi: "अभी",
  namaste: "नमस्ते",
  saathi: "साथी",
  aaj: "आज",
  hum: "हम",
  yeh: "यह",
  woh: "वह",
};

function extractMathSignature(text: string): string {
  const tokens = text.match(/\d+|[<>=!]+/g) ?? [];
  return tokens.join("|");
}

export interface SpeechPresentation {
  displayText: string;
  speechText: string;
  usesTransliteration: boolean;
}

/**
 * Prepares speechText cleanly without altering displayText, numbers, comparisons, or teaching meaning.
 * Uses Devanagari conversion on Hindi tokens in Hinglish ONLY when a Hindi voice is active so
 * English-only voices don't choke on Unicode Devanagari.
 */
export function prepareSpeechPresentation(
  displayText: string,
  preferredLanguage: LanguagePreference,
  hasHindiVoice: boolean
): SpeechPresentation {
  const effective = resolveEffectiveResponseLanguage(
    preferredLanguage,
    displayText
  );
  if (effective !== "hinglish" || !hasHindiVoice) {
    return {
      displayText,
      speechText: displayText,
      usesTransliteration: false,
    };
  }

  const converted = displayText.replace(/\b([A-Za-z]+)\b/g, (word) => {
    const mapped = HINGLISH_WORD_TO_DEVANAGARI[word.toLowerCase()];
    return mapped ?? word;
  });

  // Safety guard: guarantee every number and mathematical comparison is unchanged
  if (extractMathSignature(converted) !== extractMathSignature(displayText)) {
    return {
      displayText,
      speechText: displayText,
      usesTransliteration: false,
    };
  }

  return {
    displayText,
    speechText: converted,
    usesTransliteration: converted !== displayText,
  };
}
