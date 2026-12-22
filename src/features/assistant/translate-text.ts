import type { Language } from "@/lib/ai/text/languages";
import type { Translator } from "@/lib/ai/text/translator";
import type { TaskContext } from "@/lib/use-task";
import { splitSentences } from "./text";

/** Translates line by line and sentence by sentence, keeping line breaks, list marks and headings. */
export async function translateText(text: string, from: Language, to: Language, translator: Translator, context: TaskContext, onDraft?: (text: string) => void): Promise<string> {
  // Languages written without spaces do not get one between sentences either.
  const space = to === "zh" || to === "ja" ? "" : " ";
  const pieces: { before: string; text: string }[] = [];
  for (const [i, line] of text.split("\n").entries()) {
    const [mark] = /^\s*(?:(?:[-*•◦▪]|#{1,6}|\d{1,3}[.)])\s+)?/.exec(line) ?? [""];
    let before = (i ? "\n" : "") + mark;
    for (const sentence of splitSentences(line.slice(mark.length), from).map((part) => part.trim()).filter(Boolean)) {
      pieces.push({ before, text: sentence });
      before = space;
    }
    if (!pieces.length || line.slice(mark.length).trim() === "") pieces.push({ before, text: "" });
  }
  const wanted = pieces.flatMap(({ text: piece }, i) => (/\p{L}/u.test(piece) ? [i] : []));
  const build = (done: string[]) => {
    const results = new Map(done.map((result, i) => [wanted[i], result.trim()]));
    const upTo = done.length < wanted.length ? (wanted[done.length] ?? 0) : pieces.length;
    return pieces.slice(0, upTo).map((piece, i) => piece.before + (results.get(i) ?? piece.text)).join("");
  };
  const result = await translator.translate(wanted.map((i) => pieces[i].text), from, to, context, onDraft && ((done) => onDraft(build(done))));
  return build(result);
}
