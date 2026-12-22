import { LANGUAGES, type Language } from "@/lib/ai/text/languages";
import type { Translator } from "@/lib/ai/text/translator";
import { countTokens, StuckError, prepareWriter, write } from "@/lib/ai/text/writer";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { countWords, findAdditions, isAction, pickKeySentences, toSentences, type Sentence } from "./text";
import { translateText } from "./translate-text";

export type Length = "short" | "medium" | "detailed";

export interface Summary {
  length: Length;
  text: string;
  /** Sentences quoted from the original. */
  points: string[];
  actions: string[];
  notes: string[];
  /** Figures and names that are in the summary but not in the text. */
  doubts: string[];
  words: number;
}

/** What the model reads at once. More would mean minutes of waiting without a graphics card. */
const READ = 1300;
const PART = 800;
const MAX_PARTS = 4;
/** Longer texts in another language are narrowed down before they are translated. */
const TRANSLATE_WORDS = 2500;

const STRICT = "Use only facts from the text. Keep names, numbers and dates exactly as written. Do not add an introduction or a comment.";
const ASK: Record<Length, string> = {
  short: `Summarise the text above in one or two sentences. ${STRICT}`,
  medium: `Summarise the text above in one paragraph of about 90 words. ${STRICT}`,
  detailed: `Write clear notes on the text above. Use 2 to 3 short headings, each on its own line starting with "## ". Under each heading, write 2 to 4 bullet points starting with "- ". ${STRICT}`,
};
const TOKENS: Record<Length, number> = { short: 110, medium: 220, detailed: 420 };

/** Small models like to announce what they are about to do. */
export const withoutPreamble = (text: string) =>
  text.replace(/^\s*(?:sure|okay|ok|certainly|of course|here(?:['’]s| is| are)|below is|the (?:text|summary) is)\b[^\n]{0,140}:\s*\n+/i, "").replace(/\n+(?:do you want|would you like|let me know|does that|is there anything)[^\n]*\s*$/i, "").trim();

const join = (sentences: Sentence[]) => sentences.map(({ text }, i) => (i && sentences[i - 1].block !== sentences[i].block ? "\n" : i ? " " : "") + text).join("");

const fit = (sentences: Sentence[], limit: number) => {
  let used = 0;
  let seen = 0;
  return pickKeySentences(sentences, (chosen) => {
    for (; seen < chosen.length; seen++) used += countTokens(sentences[chosen[seen]].text) + 1;
    return used >= limit - 40;
  }).map((index) => sentences[index]);
};

export async function summarise(
  text: string, length: Length, language: Language, translator: Translator, context: TaskContext, onDraft: (draft: Partial<Summary>) => void,
): Promise<Summary> {
  const all = toSentences(text, language);
  const total = countWords(text);
  if (total < 40 || all.length < 2) throw new ToolError("This text is already short. Add at least a few sentences, about 40 words, to summarise.");
  const notes: string[] = [];
  let sentences = all;
  let english = all;
  if (language !== "en") {
    if (total > TRANSLATE_WORDS) sentences = pickKeySentences(all, (chosen) => chosen.length >= 100).map((index) => all[index]);
    const translated = await translator.translate(sentences.map((sentence) => sentence.text), language, "en", context);
    english = sentences.map(({ block }, i) => ({ block, text: translated[i] }));
    notes.push(`The language model works best in English, so the text was translated from ${LANGUAGES[language]} and the summary back again. The quotes are from your original.`);
  }
  const count = { short: 3, medium: 5, detailed: 8 }[length];
  const points = pickKeySentences(sentences, (chosen) => chosen.length >= Math.min(count, Math.ceil(sentences.length / 2))).map((index) => sentences[index].text);
  const actions = sentences.filter((_, i) => isAction(english[i].text)).map((sentence) => sentence.text);
  const quotes = { length, points, actions: actions.slice(0, 12), words: total };
  onDraft({ ...quotes, notes });

  // Every part of a long text gets the same share of attention.
  const size = english.reduce((sum, sentence) => sum + countTokens(sentence.text) + 1, 0);
  const parts: Sentence[][] = [];
  if (length === "detailed" && size > READ) {
    const wanted = Math.min(MAX_PARTS, Math.ceil(size / PART));
    let used = 0;
    for (const sentence of english) {
      const index = Math.min(wanted - 1, Math.floor((used / size) * wanted));
      (parts[index] ??= []).push(sentence);
      used += countTokens(sentence.text) + 1;
    }
  } else parts.push(english);
  const chosen = parts.filter(Boolean).map((part) => fit(part, parts.length > 1 ? PART : READ));
  const read = chosen.flat().length;
  if (read < all.length) notes.push(`This is a long text. The AI read the ${read} sentences that say most, out of ${all.length}, spread over the whole of it. Details in the others are not covered.`);

  await prepareWriter(context);
  const written: string[] = [];
  let stuck = false;
  for (const [i, part] of chosen.entries()) {
    context.report(chosen.length > 1 ? `Writing part ${i + 1} of ${chosen.length}` : "Reading your text");
    const { text: raw, cut } = await write([{ role: "user", content: `Text:\n${join(part)}\n\n${ASK[length]}` }], {
      maxTokens: TOKENS[length],
      onText: (draft) => {
        if (language === "en") onDraft({ ...quotes, notes, text: [...written, withoutPreamble(draft)].join("\n\n") });
      },
    }, context).catch((error) => {
      // The quotes are still good, so they stay.
      if (error instanceof StuckError) return { text: "", cut: false };
      throw error;
    });
    // At the length limit the last sentence or line is unfinished. Better one less than half of one.
    const piece = cut ? (length === "detailed" ? raw.replace(/\n[^\n]*$/, "") : raw.replace(/([.!?])\s[^.!?]*$/, "$1")) : raw;
    // A list in the text can bring its own marks along: "- - Use".
    if (piece) written.push(withoutPreamble(piece).replace(/^(\s*[-*•] +)(?:[-*•] +)+/gm, "$1"));
    else if (!stuck) notes.push(chosen.length > 1 ? "The AI could not summarise one part of this text and left it out." : "The AI could not write a good summary of this text. The points below are quoted from it.");
    stuck ||= !piece;
  }
  let summary = written.join("\n\n");
  const doubts = findAdditions(english.map((sentence) => sentence.text).join(" "), summary);
  if (summary && language !== "en") summary = await translateText(summary, "en", language, translator, context);
  return { ...quotes, text: summary, notes, doubts };
}
