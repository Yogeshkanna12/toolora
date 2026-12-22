/** Plain functions about text. No AI, so they are quick and always give the same result. */

export interface Sentence {
  text: string;
  /** Which paragraph it belongs to. */
  block: number;
}

/** Endings that do not end a sentence. */
const ABBREVIATION = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\.g|i\.e|approx|No|Fig|Inc|Ltd|Co|a\.m|p\.m|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec|Sra?|Hr|Fr|z\.B|bzw|ca|Nr|S\.p\.A)|\b\p{Lu})\.\s*$/u;

/** Splits one paragraph. Every character is kept, so the pieces join up to the original. */
export function splitSentences(paragraph: string, language = "en"): string[] {
  const result: string[] = [];
  let open = "";
  for (const { segment } of new Intl.Segmenter(language, { granularity: "sentence" }).segment(paragraph)) {
    open += segment;
    if (ABBREVIATION.test(open) && !/[ap]\.m\.\s*$/.test(open)) continue;
    result.push(open);
    open = "";
  }
  if (open) result.push(open);
  return result;
}

export const toSentences = (text: string, language?: string): Sentence[] =>
  text.split(/\n+/).flatMap((paragraph, block) =>
    splitSentences(paragraph.replace(/^\s*(?:[-*•◦▪]|#{1,6})\s+/, ""), language).map((sentence) => ({ text: sentence.trim(), block })).filter((sentence) => /[\p{L}\p{N}]/u.test(sentence.text)),
  );

export const words = (text: string, language?: string): string[] =>
  [...new Intl.Segmenter(language, { granularity: "word" }).segment(text)].filter((part) => part.isWordLike).map((part) => part.segment);

export const countWords = (text: string) => words(text).length;

const stem = (word: string) => word.toLowerCase().slice(0, 6);

/** How much each sentence says about the whole, from how often its words are used elsewhere in the text. */
function scoreSentences(sentences: Sentence[]): { score: number; terms: Set<string> }[] {
  const terms = sentences.map(({ text }) => new Set(words(text).filter((word) => word.length > 3 || /[^\u0000-\u04ff]/.test(word) || /\d/.test(word)).map(stem)));
  const spread = new Map<string, number>();
  for (const set of terms) for (const term of set) spread.set(term, (spread.get(term) ?? 0) + 1);
  // Words found in most sentences are grammar, not subject.
  const common = Math.max(4, sentences.length * 0.35);
  const weight = (term: string) => {
    const count = spread.get(term) ?? 0;
    return count > common ? 0 : Math.log(1 + count);
  };
  const last = sentences.length - 1;
  return sentences.map((sentence, i) => {
    const total = [...terms[i]].reduce((sum, term) => sum + weight(term), 0);
    const opening = i === 0 ? 0.5 : sentences[i - 1].block !== sentence.block ? 0.2 : 0;
    const figures = /\d/.test(sentence.text) ? 0.15 : 0;
    const weak = sentence.text.endsWith("?") || terms[i].size < 4 || !/[.!。！؟।]["”’)]*$/u.test(sentence.text) ? 0.6 : 0;
    const dangling = /^(it|this|that|these|those|they|he|she|and|but|or|so)\b/i.test(sentence.text) ? 0.15 : 0;
    return { terms: terms[i], score: total / Math.sqrt(terms[i].size + 3) + opening + figures - weak - dangling + (i === last ? 0.05 : 0) };
  });
}

/** Indexes of the sentences that say most, without repeating a point, in reading order. */
export function pickKeySentences(sentences: Sentence[], enough: (chosen: number[]) => boolean): number[] {
  const scored = scoreSentences(sentences);
  const left = new Set(sentences.keys());
  const repeat = new Float64Array(sentences.length);
  const chosen: number[] = [];
  while (left.size && !enough(chosen)) {
    let best = -1;
    for (const i of left) if (best < 0 || scored[i].score - repeat[i] > scored[best].score - repeat[best]) best = i;
    left.delete(best);
    chosen.push(best);
    for (const i of left) {
      let shared = 0;
      for (const term of scored[i].terms) if (scored[best].terms.has(term)) shared++;
      repeat[i] = Math.max(repeat[i], (1.6 * shared) / Math.max(1, Math.min(scored[i].terms.size, scored[best].terms.size)));
    }
  }
  return chosen.sort((a, b) => a - b);
}

const DAY = "(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|january|february|march|april|may|june|july|august|september|october|november|december|\\d";
const ACTION = new RegExp(
  [
    "\\b(?:must|need(?:s)? to|ha(?:s|ve) to|should|shall|required to|responsible for|asked (?:\\w+ ){0,3}to|make sure|remember to|don't forget|do not forget|please|to-?do|action items?|follow up|deadline|no later than)\\b",
    `\\bdue (?:on|by|at|date|${DAY})`,
    `\\bwill (?!be\\b).{2,120}\\b(?:by|before|until|on|in|next) (?:the )?(?:${DAY}|end of|next|week|month)`,
    "^(?:\\w+ ){1,3}to (?:send|write|call|check|prepare|review|book|order|finish|update|share|contact|arrange|confirm|fix|report)\\b",
    "\\b(?:i|we)(?:'ll| will) (?:send|write|call|check|prepare|review|book|order|finish|update|share|contact|arrange|confirm|fix|report|get)\\b",
  ].join("|"),
  "i",
);

/** Whether an English sentence asks for something to be done. */
export const isAction = (sentence: string) => ACTION.test(sentence) && !sentence.trim().endsWith("?");

const figures = (text: string) => (text.match(/\d+(?:[.,:]\d+)*/g) ?? []).map((figure) => figure.replace(/[,.](?=\d{3}\b)/g, "").replace(/[.:]0+$/, "").replace(/^0+(?=\d)/, ""));

/** Figures and names in `result` that are nowhere in `source`: the usual signs that a model made something up. */
export function findAdditions(source: string, result: string): string[] {
  const known = new Set(figures(source));
  const lower = source.toLowerCase();
  // List numbers are layout, not facts.
  const body = result.replace(/^\s*\d+[.)]\s+/gm, "").replace(/^#+ .*$/gm, "");
  const numbers = (body.match(/\d+(?:[.,:]\d+)*/g) ?? []).filter((figure) => !known.has(figures(figure)[0]));
  const names = [...body.replace(/^Subject:.*$/gm, "").matchAll(/(?<=[\p{Ll},;)] )\p{Lu}[\p{L}'’-]+(?: \p{Lu}[\p{L}'’-]+)*/gu)]
    .map(([name]) => name.replace(/['’]s$/, ""))
    .filter((name) => name.length > 2 && !/^(I|I'm|I'll|I've|I'd)$/.test(name) && name.split(" ").some((part) => !lower.includes(part.toLowerCase().replace(/s$/, ""))));
  return [...new Set([...numbers, ...names])];
}

/** Figures in `source` that the result left out. */
export const findLosses = (source: string, result: string): string[] => {
  const kept = new Set(figures(result));
  return [...new Set(figures(source))].filter((figure) => !kept.has(figure));
};

export interface Piece {
  kind: "same" | "removed" | "added";
  text: string;
}

const tokens = (text: string) => text.match(/\s+|[\p{L}\p{N}\p{M}]+(?:['’][\p{L}]+)*|[^\s\p{L}\p{N}]/gu) ?? [];

/** What changed between two versions of a sentence, word by word. */
export function compare(before: string, after: string): Piece[] {
  const [a, b] = [tokens(before), tokens(after)];
  const table = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const pieces: Piece[] = [];
  const add = (kind: Piece["kind"], text: string) => {
    const last = pieces.at(-1);
    if (last?.kind === kind) last.text += text;
    else pieces.push({ kind, text });
  };
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      add("same", a[i++]);
      j++;
    } else if (j >= b.length || (i < a.length && table[i + 1][j] >= table[i][j + 1])) add("removed", a[i++]);
    else add("added", b[j++]);
  }
  // "went‸ to" and "go‸ to" share only a space: show one change, not two.
  const joined: Piece[] = [];
  for (let k = 0; k < pieces.length; ) {
    if (pieces[k].kind === "same") {
      joined.push(pieces[k++]);
      continue;
    }
    let [removed, added] = ["", ""];
    while (k < pieces.length && (pieces[k].kind !== "same" || (/^\s+$/.test(pieces[k].text) && k + 1 < pieces.length))) {
      if (pieces[k].kind !== "added") removed += pieces[k].text;
      if (pieces[k].kind !== "removed") added += pieces[k].text;
      k++;
    }
    if (removed) joined.push({ kind: "removed", text: removed });
    if (added) joined.push({ kind: "added", text: added });
  }
  return joined;
}

/** From 0 to 1: the share of words two texts have in common. */
export function likeness(a: string, b: string): number {
  const [left, right] = [words(a).map((word) => word.toLowerCase()), words(b).map((word) => word.toLowerCase())];
  const pool = [...right];
  let shared = 0;
  for (const word of left) {
    const at = pool.indexOf(word);
    if (at >= 0) {
      pool.splice(at, 1);
      shared++;
    }
  }
  return (2 * shared) / Math.max(1, left.length + right.length);
}
