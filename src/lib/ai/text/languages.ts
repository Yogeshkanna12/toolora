/** Each has a tested model in both directions. English connects them. */
export const LANGUAGES = {
  en: "English", ar: "Arabic", zh: "Chinese (Simplified)", fr: "French", de: "German", hi: "Hindi",
  id: "Indonesian", it: "Italian", ja: "Japanese", pt: "Portuguese", ru: "Russian", es: "Spanish",
} as const;

export type Language = keyof typeof LANGUAGES;

export const languageList = Object.keys(LANGUAGES) as Language[];

export type Detected = { language: Language } | { language: null; other: string | null };

const nameOf = (code: string) => {
  try {
    return new Intl.DisplayNames("en", { type: "language" }).of(code) ?? null;
  } catch {
    return null;
  }
};

/** Languages with an alphabet of their own are recognised by it, the rest by letter patterns. */
export async function detectLanguage(text: string): Promise<Detected> {
  const sample = text.slice(0, 5000);
  const letters = sample.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 2) return { language: null, other: null };
  const share = (script: RegExp) => (sample.match(script)?.length ?? 0) / letters;
  const kana = share(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu);
  const han = share(/\p{Script=Han}/gu);
  if (kana > 0.05 && kana + han > 0.4) return { language: "ja" };
  if (share(/\p{Script=Hangul}/gu) > 0.4) return { language: null, other: "Korean" };
  if (han > 0.4) return { language: "zh" };
  const { eld } = await import("eld/small");
  const { language, isReliable } = eld.detect(sample);
  if (language && language in LANGUAGES && language !== "hi") return isReliable() || letters > 60 ? { language: language as Language } : { language: null, other: null };
  if (language === "hi" || (share(/\p{Script=Devanagari}/gu) > 0.4 && !isReliable())) return { language: "hi" };
  // Malay and Indonesian are close enough to be confused with each other.
  if (language === "ms") return { language: "id" };
  return { language: null, other: language && isReliable() ? nameOf(language) : null };
}
