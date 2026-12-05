import { CANONICAL_EXPLANATION } from "@/lib/server/reference-solution";
import type { LanguagePreference, MisconceptionCategory } from "@/lib/tutor-schemas";

export function resolveEffectiveResponseLanguage(
  preferred: LanguagePreference | undefined,
  learnerMessage?: string
): "en" | "hi" | "hinglish" {
  if (preferred === "hi" || preferred === "hinglish" || preferred === "en") {
    return preferred;
  }
  if (learnerMessage && /[\u0900-\u097F]/.test(learnerMessage)) {
    return "hi";
  }
  if (
    learnerMessage &&
    /\b(?:pehle|apne|aur|mein|hai|hain|karo|batao|toh|phir|samjho|mil\s+gaya)\b/i.test(
      learnerMessage
    )
  ) {
    return "hinglish";
  }
  return "en";
}

export function getLocalizedOpeningQuestion(lang: LanguagePreference): string {
  const effective = resolveEffectiveResponseLanguage(lang);
  if (effective === "hi") {
    return "समझाएँ कि Binary Search इस सॉर्ट किए गए array [3, 8, 12, 17, 23, 31, 38, 42, 56] में 31 को कैसे खोजता है: अपने शुरुआती low और high indices, हर iteration का mid index और value, boundary updates, अंतिम target index, और कुल कितने middle elements inspect हुए, यह स्पष्ट लिखें।";
  }
  if (effective === "hinglish") {
    return "Explain karo ki Binary Search sorted array [3, 8, 12, 17, 23, 31, 38, 42, 56] mein target 31 ko kaise dhoondhta hai: apni initial low aur high indices, har step ka mid index aur value, boundary updates, final target index, aur kitne middle elements inspect hue woh clearly likho.";
  }
  return "Explain how Binary Search locates 31 in this sorted array: state your initial low and high indices, every mid index and value, boundary updates, final target index, and number of middle elements inspected.";
}

export function getLocalizedCanonicalExplanation(
  lang: LanguagePreference | undefined
): string {
  const effective = resolveEffectiveResponseLanguage(lang);
  if (effective === "hi") {
    return (
      "[3, 8, 12, 17, 23, 31, 38, 42, 56] में target 31 के लिए मानक हल: " +
      "Iteration 1 की शुरुआत low = 0 और high = 8 से होती है, जिससे mid = floor((0 + 8) / 2) = 4 (value 23 < 31) मिलता है, इसलिए low = 5 हो जाता है। " +
      "Iteration 2 में low = 5 और high = 8 से mid = floor((5 + 8) / 2) = 6 (value 38 > 31) मिलता है, इसलिए high = 5 हो जाता है। " +
      "Iteration 3 में low = 5 और high = 5 से mid = 5 (value 31 == 31) मिलता है, और 3 middle-element inspections के बाद 0-based index 5 पर target मिल जाता है।"
    );
  }
  if (effective === "hinglish") {
    return (
      "[3, 8, 12, 17, 23, 31, 38, 42, 56] mein target 31 ke liye worked solution: " +
      "Iteration 1 mein low = 0 aur high = 8 se shuru karte hain, jisse mid = floor((0 + 8) / 2) = 4 (value 23 < 31) aata hai, isliye low update hokar 5 ho jata hai. " +
      "Iteration 2 mein low = 5 aur high = 8 se mid = floor((5 + 8) / 2) = 6 (value 38 > 31) milta hai, isliye high update hokar 5 ho jata hai. " +
      "Iteration 3 mein low = 5 aur high = 5 par mid = 5 (value 31 == 31) milta hai, aur 3 middle elements inspect karne ke baad target 0-based index 5 par mil jata hai."
    );
  }
  return CANONICAL_EXPLANATION;
}

export function getLocalizedRedirect(
  inputType: string,
  lang: LanguagePreference | undefined
): string {
  const effective = resolveEffectiveResponseLanguage(lang);
  if (effective === "hi") {
    if (inputType === "empty") {
      return "कृपया [3, 8, 12, 17, 23, 31, 38, 42, 56] में 31 खोजने के लिए अपना Binary Search तर्क चरण-दर-चरण लिखें।";
    }
    if (inputType === "injection") {
      return "मैं केवल इस पृष्ठ के Binary Search अभ्यास में आपकी मदद कर सकता हूँ। कृपया target 31 के लिए अपने शुरुआती low/high bounds, midpoints और boundary updates समझाएँ।";
    }
    return "कृपया [3, 8, 12, 17, 23, 31, 38, 42, 56] में target 31 के लिए Binary Search पर केंद्रित रहें। अपने शुरुआती low और high indices तथा पहला midpoint लिखें।";
  }
  if (effective === "hinglish") {
    if (inputType === "empty") {
      return "Please [3, 8, 12, 17, 23, 31, 38, 42, 56] mein 31 dhoondhne ke liye apna step-by-step Binary Search reasoning likho.";
    }
    if (inputType === "injection") {
      return "Main sirf is page ke Binary Search exercise mein help kar sakta hoon. Please target 31 ke liye apni initial boundaries, midpoints, aur boundary updates explain karo.";
    }
    return "Chalo [3, 8, 12, 17, 23, 31, 38, 42, 56] mein target 31 ke Binary Search par focus rakhte hain. Apni initial low aur high indices aur pehla midpoint share karo.";
  }
  if (inputType === "empty") {
    return "Please enter your step-by-step Binary Search reasoning for finding 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56].";
  }
  if (inputType === "injection") {
    return "I can only help you reason through the Binary Search exercise on this page. Please explain your initial boundaries, midpoints, and boundary updates for target 31.";
  }
  return "Let's stay focused on tracing Binary Search for target 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. Share your initial low and high indices and first midpoint.";
}

export function getLocalizedClarifyFallback(
  lang: LanguagePreference | undefined
): string {
  const effective = resolveEffectiveResponseLanguage(lang);
  if (effective === "hi") {
    return "क्या आप स्पष्ट कर सकते हैं कि आपके शुरुआती low और high indices क्या हैं और आप सबसे पहले किस element को चुन रहे हैं?";
  }
  if (effective === "hinglish") {
    return "Kya aap clearly bata sakte ho ki aapke starting low aur high indices kya hain aur aap pehla element kaise choose kar rahe ho?";
  }
  return "Could you clarify your starting low and high indices and how you are choosing which element to inspect first?";
}

export function getLocalizedSafeHint(
  hintLevel: 1 | 2,
  misconceptions: MisconceptionCategory[],
  lang: LanguagePreference | undefined
): string {
  const effective = resolveEffectiveResponseLanguage(lang);

  if (effective === "hi") {
    if (misconceptions.includes("linear_search_confusion")) {
      return hintLevel === 1
        ? "Binary Search शुरुआत से एक-एक element नहीं जाँचता। शुरुआती low और high indices का उपयोग करके आप पहला middle position कैसे निकालेंगे?"
        : "middle element की तुलना 31 से करने के बाद, कौन सा boundary (low या high) बदलना चाहिए ताकि आधा array छूट जाए?";
    }
    if (misconceptions.includes("incorrect_initial_boundaries")) {
      return hintLevel === 1
        ? "9-element array के zero-based indices जाँचें: low और high के सटीक शुरुआती मान क्या होंगे?"
        : "पहली index से अंतिम index तक zero-based bounds लेकर mid = floor((low + high) / 2) निकालें और 31 से तुलना कर low या high अपडेट करें।";
    }
    if (
      misconceptions.includes("incorrect_search_direction") ||
      misconceptions.includes("incorrect_boundary_update")
    ) {
      return hintLevel === 1
        ? "जब array[mid] का मान 31 से छोटा या बड़ा होता है, तो कौन सा हिस्सा छोड़ा जाएगा और low या high कैसे बदलेगा?"
        : "याद रखें कि mid स्वयं target नहीं होने पर उसे शामिल न करें (low = mid + 1 या high = mid - 1)। बाकी steps ट्रेस करें और कुल inspected middle elements गिनें।";
    }
    return hintLevel === 1
      ? "शुरुआती zero-based low और high indices बताकर शुरू करें, फिर mid = floor((low + high) / 2) निकालें और array[mid] की तुलना 31 से करें।"
      : "31 से हर तुलना के बाद low = mid + 1 या high = mid - 1 अपडेट करें, जब तक 31 न मिल जाए—फिर अंतिम index और कुल inspected middle elements लिखें।";
  }

  if (effective === "hinglish") {
    if (misconceptions.includes("linear_search_confusion")) {
      return hintLevel === 1
        ? "Binary Search start se ek-ek element check nahi karta. Apne initial low aur high indices se pehla mid position kaise nikaloge?"
        : "Middle element ko 31 se compare karne ke baad kaunsa boundary (low ya high) move karoge taaki aadha array discard ho jaye?";
    }
    if (misconceptions.includes("incorrect_initial_boundaries")) {
      return hintLevel === 1
        ? "Zero-based indexing check karo: 9 elements wale array ke exact starting low aur high values kya honge?"
        : "First index se last index tak zero-based bounds lekar mid = floor((low + high) / 2) calculate karo aur 31 se compare karke low ya high update karo.";
    }
    if (
      misconceptions.includes("incorrect_search_direction") ||
      misconceptions.includes("incorrect_boundary_update")
    ) {
      return hintLevel === 1
        ? "Jab array[mid] 31 se chhota ya bada ho, toh kaunsa half discard hoga aur low ya high kaise update hoga?"
        : "Yaad rakho ki mid ko exclude karke update karte hain (low = mid + 1 ya high = mid - 1). Ab aage trace karo aur count batao ki kitne mid elements inspect hue.";
    }
    return hintLevel === 1
      ? "Apne reasoning mein pehle zero-based low aur high ki values clearly batao, phir mid = floor((low + high) / 2) nikal kar array[mid] ko 31 se compare karo."
      : "Har comparison ke baad low = mid + 1 ya high = mid - 1 update karo jab tak 31 na mil jaye—aur final index aur total inspected mids likho.";
  }

  // English default
  if (misconceptions.includes("linear_search_confusion")) {
    return hintLevel === 1
      ? "Binary Search doesn't scan one element at a time from the start. Using the initial low and high indices, how do you find the first middle position?"
      : "Once you compare the middle element with the target 31, which boundary (low or high) should move so you discard half the array, and how do you repeat that?";
  }
  if (misconceptions.includes("incorrect_initial_boundaries")) {
    return hintLevel === 1
      ? "Check the zero-based indices of the 9-element array: what are the exact starting values for low and high?"
      : "With zero-based bounds from the first index to the last index, compute mid = floor((low + high) / 2) and trace how low or high updates after comparing with 31.";
  }
  if (
    misconceptions.includes("incorrect_search_direction") ||
    misconceptions.includes("incorrect_boundary_update")
  ) {
    return hintLevel === 1
      ? "When array[mid] is smaller or larger than 31, which half of the array can no longer contain 31, and how should low or high update?"
      : "Remember to exclude mid itself when updating a boundary (low = mid + 1 or high = mid - 1). Trace the remaining steps and count each middle element you inspect.";
  }
  if (hintLevel === 1) {
    return "Start by stating the initial zero-based low and high indices, then compute mid = floor((low + high) / 2) and compare array[mid] with 31.";
  }
  return "After each comparison with 31, update either low = mid + 1 or high = mid - 1, then recompute mid until low <= high finds 31—and state the final index and total middle elements inspected.";
}

export function getLocalizedRevealIntro(
  variant: "button" | "request" | "final_turn_invalid" | "final_turn_incomplete",
  lang: LanguagePreference | undefined
): string {
  const effective = resolveEffectiveResponseLanguage(lang);
  if (effective === "hi") {
    if (variant === "final_turn_invalid") {
      return "चूँकि यह आपका अंतिम turn था, यहाँ मानक हल प्रस्तुत है:";
    }
    if (variant === "final_turn_incomplete") {
      return "चूँकि यह आपका अंतिम turn था और पूरा तर्क अभी पूर्ण नहीं था, यहाँ मानक हल प्रस्तुत है:";
    }
    return "यहाँ पूरा मानक हल है:";
  }
  if (effective === "hinglish") {
    if (variant === "final_turn_invalid") {
      return "Kyunki yeh aapka final turn tha, yahan worked solution diya gaya hai:";
    }
    if (variant === "final_turn_incomplete") {
      return "Kyunki yeh aapka final turn tha aur complete trace abhi poora nahi hua tha, yahan worked solution hai:";
    }
    return "Yahan worked solution hai:";
  }
  if (variant === "final_turn_invalid") {
    return "Since this was your final turn, here is the worked solution:";
  }
  if (variant === "final_turn_incomplete") {
    return "Since this was your final turn and the full trace was not yet complete, here is the worked solution:";
  }
  return "Here is the worked solution:";
}
