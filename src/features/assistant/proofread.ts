import { proofread, type Dialect, type Finding } from "@/lib/ai/text/proofreader";
import { countTokens, prepareWriter, write, type Message } from "@/lib/ai/text/writer";
import type { TaskContext } from "@/lib/use-task";
import { compare, likeness, splitSentences, type Piece } from "./text";

export interface Change {
  before: string;
  after: string;
  kind: string;
  why: string;
}

/** A stretch of the text. Pieces without `changes` are as they were. */
export interface Checked {
  before: string;
  after: string;
  changes: Change[];
}

export interface Suggestion {
  text: string;
  why: string;
}

export interface Proof {
  parts: Checked[];
  /** Remarks about style. They are not applied. */
  suggestions: Suggestion[];
  /** False when only the rules were used, or when the check was stopped early. */
  complete: boolean;
}

const KINDS: Record<string, string> = {
  Agreement: "Grammar", Grammar: "Grammar", BoundaryError: "Spelling", Eggcorn: "Word choice", Malapropism: "Word choice", Usage: "Word choice", WordChoice: "Word choice",
  WordOrder: "Word order", Spelling: "Spelling", Typo: "Spelling", Capitalization: "Capital letters", Punctuation: "Punctuation", Repetition: "Repeated word", Formatting: "Punctuation",
};

const PROMPT = "Correct the grammar, spelling and punctuation of the text. Change as little as possible. Keep the meaning, the words and the tone. If the text is already correct, repeat it unchanged. Reply with the corrected text only.";
const EXAMPLES: [string, string][] = [
  ["She go to school every days.", "She goes to school every day."],
  ["I'll see you at 5, ok?", "I'll see you at 5, ok?"],
  ["Do you can help me with this", "Can you help me with this?"],
  ["We was happy because he help us alot.", "We were happy because he helped us a lot."],
  ["We're gonna be late, aren't we?", "We're gonna be late, aren't we?"],
];

const promptFor = (sentence: string): Message[] => [
  ...EXAMPLES.flatMap(([before, after], i): Message[] => [
    { role: "user", content: (i ? "" : `${PROMPT}\n\n`) + before },
    { role: "assistant", content: after },
  ]),
  { role: "user", content: sentence },
];

/** Relaxed but correct English. It is the writer's choice. */
const INFORMAL = /^(gonna|wanna|gotta|kinda|ok|okay|yeah|hey|dunno|lemme|gimme)$/i;
/** Correct when doubled: "I know that that is true", "he had had enough". */
const DOUBLED = /^(that|had|is|do|her|so|very|really|no|ha|bye|night|blah)$/i;
const straight = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
const digits = (text: string) => (text.match(/\d+/g) ?? []).join();

/** True for "tryed" and "tried", or "informations" and "information". */
function isSameWord(a: string, b: string): boolean {
  let same = 0;
  while (same < Math.min(a.length, b.length) && a[same] === b[same]) same++;
  return same >= Math.min(3, a.length - 1) || (a.length > 4 && Math.abs(a.length - b.length) < 3 && [...a].filter((letter) => b.includes(letter)).length >= a.length - 1);
}

/** Small words may come and go in a correction. A word that carries meaning may only change its form. */
const SMALL = new Set("the and are was were for that with this than then they them their there have has had been being does did done not but you your from into onto about what when where who whom which would could should will shall may might must can very more most much many some any also just only its his her our out off over under after before because dont doesnt didnt cant wont isnt arent wasnt werent hasnt havent youre theyre gone went come came goes take took taken give gave given write wrote written speak spoke spoken know knew known bring brought buy bought think thought teach taught catch caught make made said tell told feel felt leave left lose lost keep kept sleep slept meet send sent spend spent sell sold stand stood understand understood begin began begun drink drank drunk swim swam swum sing sang sung ring rang rung choose chose chosen fall fell fallen hold held read hear heard mean meant build built grow grew grown throw threw thrown draw drew drawn wear wore worn seen".split(" "));

/** Puts back what a correction has no business changing: relaxed words, doubled words that are correct, and lost words. */
export function keepChoices(before: string, after: string, dialect: Dialect): string {
  const pieces = compare(before, after);
  const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}]+(?:['’]\p{L}+)*/gu) ?? [];
  return pieces.map((piece, i) => {
    if (piece.kind === "same") return piece.text;
    const [removed, added] = piece.kind === "removed"
      ? [piece.text, pieces[i + 1]?.kind === "added" ? pieces[i + 1].text : ""]
      : [pieces[i - 1]?.kind === "removed" ? pieces[i - 1].text : "", piece.text];
    const word = removed.trim();
    const near = wordsOf(added);
    const lost = wordsOf(removed).some((item) => item.length > 3 && !SMALL.has(item) && !item.includes("'") && !wordsOf(after).includes(item) && !near.some((other) => isSameWord(item, other)));
    const title = dialect !== "us" && !word && added.trim() === "." && /\b(Mr|Mrs|Ms|Dr)$/.test(pieces[i - 1]?.text ?? "");
    const keep = lost || title || INFORMAL.test(word) || (!added && DOUBLED.test(word) && new RegExp(`\\b${word} ${word}\\b`, "i").test(before));
    return keep === (piece.kind === "removed") ? piece.text : "";
  }).join("");
}

/** A correction may repair a sentence. It may not answer it, rewrite it or change its figures. */
export function accept(before: string, answer: string, dialect: Dialect = "us"): string | null {
  const trimmed = before.trim();
  let after = answer.split("\n")[0].trim();
  if (!after || EXAMPLES.some(([, example]) => example === after)) return null;
  // The model types curly quotes. Keep the kind the writer used.
  if (!/[‘’“”]/.test(trimmed)) after = straight(after);
  if (digits(trimmed) !== digits(after)) return null;
  // Another sentence altogether. Mending it would give a mix of both.
  if (likeness(trimmed, after) < 0.35) return null;
  after = keepChoices(trimmed, after, dialect);
  // "Dear Ms Lee," is not a sentence. It keeps its comma.
  if (/[,:]$/.test(trimmed)) after = after.replace(/[.,:;]$/, "") + trimmed.slice(-1);
  const size = after.length / trimmed.length;
  if (size < 0.6 || size > 1.6 || likeness(trimmed, after) < 0.5) return null;
  // Lists and headings have no full stop, and do not need one.
  if (!/[.!?:;,…]["')\]]*$/.test(trimmed) && trimmed.split(/\s+/).length < 5) after = after.replace(/[.]$/, "");
  return after;
}

/** Why one form is right, for the mix-ups people make most. */
const REASONS: [RegExp, string][] = [
  [/^(is|are|was|were|has|have|do|does|don't|doesn't|isn't|aren't|wasn't|weren't|dont|doesnt)>(is|are|was|were|has|have|do|does|don't|doesn't|isn't|aren't|wasn't|weren't)$/, "The verb has to agree with its subject: “he is, they are”, “she has, we have”."],
  [/^(you're|youre)>your$/, "“You're” is short for “you are”. “Your” shows that something belongs to you."],
  [/^your>you're$/, "“Your” shows belonging. “You're” is short for “you are”."],
  [/^it's>its$/, "“It's” is short for “it is”. “Its” shows that something belongs to it."],
  [/^its>it's$/, "“Its” shows belonging. “It's” is short for “it is”."],
  [/^then>than$/, "“Than” compares two things. “Then” is about time."],
  [/^than>then$/, "“Then” is about time. “Than” compares two things."],
  [/^(there|they're|theyre)>their$/, "“Their” shows that something belongs to them."],
  [/^(there|their|theyre)>they're$/, "“They're” is short for “they are”."],
  [/^(their|they're)>there$/, "“There” is about a place, or starts sentences such as “there is”."],
  [/^effect>affect$/, "“Affect” is the verb. “Effect” is usually the result."],
  [/^affect>effect$/, "“Effect” is the result. “Affect” is usually the verb."],
  [/^to>too$/, "“Too” means “also” or “more than enough”."],
  [/^(go|goes)>went$|^(come|comes)>came$|^(is|are)>(was|were)$|^(have|has)>had$/, "The sentence is about the past, so the verb is in the past tense."],
  [/^a>an$/, "“An” comes before a vowel sound."],
  [/^an>a$/, "“A” comes before a consonant sound."],
];

/** Names what kind of change it is by looking at it. Only says what can be seen. */
export function describe(before: string, after: string): { kind: string; why: string } {
  const [old, now] = [before.trim(), after.trim()];
  const reason = REASONS.find(([pair]) => pair.test(`${old}>${now}`.toLowerCase().replace(/’/g, "'")));
  if (reason) return { kind: "Grammar", why: reason[1] };
  const plain = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, "");
  if (!old && /^[,.;:!?]$/.test(now)) return { kind: "Punctuation", why: `A ${{ ",": "comma", ".": "full stop", ";": "semicolon", ":": "colon", "!": "exclamation mark", "?": "question mark" }[now]} was missing here.` };
  if (plain(old) === plain(now)) return old.replace(/\s/g, "").replace(/['’]/g, "") === now.replace(/\s/g, "").replace(/['’]/g, "") && old !== now && /['’]/.test(old + now) ? { kind: "Punctuation", why: "The apostrophe was missing or misplaced." } : { kind: "Punctuation", why: "Punctuation or spacing was corrected." };
  if (plain(old).toLowerCase() === plain(now).toLowerCase()) return { kind: "Capital letters", why: "Sentences, names, days and months begin with a capital letter." };
  if (!old) return { kind: "Missing word", why: `“${now}” was missing.` };
  if (!now) return { kind: "Extra word", why: `“${old}” is not needed here.` };
  const [a, b] = [old.toLowerCase(), now.toLowerCase()];
  if (/^\S+$/.test(a) && /^\S+$/.test(b)) {
    let same = 0;
    while (same < Math.min(a.length, b.length) && a[same] === b[same]) same++;
    if (same >= Math.min(a.length, b.length) - 1 && Math.abs(a.length - b.length) <= 3 && same >= 2) return { kind: "Grammar", why: `This form of the word fits the rest of the sentence: “${now}”.` };
  }
  return { kind: "Grammar", why: `“${now}” is the correct form in this sentence.` };
}

const overlaps = (finding: Finding, start: number, end: number) => finding.start < Math.max(end, start + 1) && finding.end > start - (start === end ? 1 : 0);

/** "recieved you're" → "received your" is two corrections, not one. */
function splitPairs(pieces: Piece[]): Piece[] {
  return pieces.flatMap((piece, i) => {
    if (piece.kind === "same") return [piece];
    const other = piece.kind === "removed" ? pieces[i + 1] : pieces[i - 1];
    if (!other || other.kind === "same") return [piece];
    const [removed, added] = (piece.kind === "removed" ? [piece, other] : [other, piece]).map(({ text }) => text.split(/(\s+)/));
    // "recieved the the" → "received the": one word corrected, one that was there twice.
    const whole = removed.join("");
    const twice = /^(.*\S)(\s+)(\S+)(\s*)$/.exec(whole);
    const following = pieces[pieces.indexOf(piece.kind === "removed" ? other : piece) + 1]?.text.trim().split(/\s+/)[0];
    if (twice && twice[3].toLowerCase() === following?.toLowerCase() && removed.length > added.length) {
      if (piece.kind === "added") return [];
      const [, first, gap, word, end] = twice;
      const now = added.join("");
      return end && now.endsWith(end)
        ? [{ kind: "removed", text: first }, { kind: "added", text: now.slice(0, -end.length) }, { kind: "same", text: gap }, { kind: "removed", text: word + end }]
        : [{ kind: "removed", text: first }, { kind: "added", text: now }, { kind: "removed", text: gap + word + end }];
    }
    if (removed.length < 3 || removed.length !== added.length) return [piece];
    if (piece.kind === "added") return []; // Already placed next to what it replaces.
    return removed.flatMap((word, k): Piece[] => (word === added[k] ? [{ kind: "same", text: word }] : [{ kind: "removed", text: word }, { kind: "added", text: added[k] }]));
  });
}

/** Lists each change, with the rule's own explanation where a rule found the same thing. */
export function explainChanges(before: string, after: string, findings: Finding[]): Change[] {
  const pieces = splitPairs(compare(before, after));
  const changes: Change[] = [];
  let last = "";
  let at = 0;
  for (let i = 0; i < pieces.length; i++) {
    const { kind, text } = pieces[i];
    if (kind === "same") {
      last = text;
      at += text.length;
      continue;
    }
    const removed = kind === "removed" ? text : "";
    const next = pieces[i + 1];
    const added = kind === "added" ? text : next?.kind === "added" ? next.text : "";
    if (kind === "removed" && added) i++;
    if (removed.trim() || added.trim()) {
      const rule = findings.find((finding) => overlaps(finding, at, at + removed.length) && finding.options.some((option) => added.trim() ? option.toLowerCase().includes(added.trim().toLowerCase()) || added.toLowerCase().includes(option.toLowerCase()) && option !== "" : true));
      const own = !added && removed.trim().toLowerCase() === next?.text.trim().split(/\s+/)[0].toLowerCase() ? { kind: "Repeated word", why: "This word was written twice." } : describe(removed, added);
      const useRule = rule && KINDS[rule.kind] && rule.kind !== "Spelling" && own.kind !== "Capital letters" && !REASONS.some(([, why]) => why === own.why);
      const spelling = rule?.kind === "Spelling" && own.kind !== "Capital letters" && own.kind !== "Punctuation" && !REASONS.some(([, why]) => why === own.why);
      changes.push({
        // A comma on its own says little, so the word before it is shown too.
        before: removed.trim() || (/^\p{P}$/u.test(added.trim()) ? (last.match(/\S+\s*$/)?.[0].trim() ?? "") : ""), after: !removed.trim() && /^\p{P}$/u.test(added.trim()) ? (last.match(/\S+\s*$/)?.[0].trim() ?? "") + added.trim() : added.trim(),
        ...(useRule ? { kind: KINDS[rule.kind], why: rule.kind === "Repetition" ? "This word was written twice." : rule.message.replace(/`([^`]*)`/g, "“$1”") } : spelling ? { kind: "Spelling", why: `“${removed.trim()}” is not in the dictionary.` } : own),
      });
    }
    at += removed.length;
  }
  return changes;
}

const isStyle = ({ kind }: Finding) => !(kind in KINDS);

const isUnknownName = (marked: string, options: string[]) => /^\p{Lu}/u.test(marked) && !options.some((option) => option.toLowerCase() === marked.toLowerCase());

/** The rules' own corrections, without guessing at words that are merely unknown. */
export function applyRules(text: string, findings: Finding[], includeSpelling: boolean): string {
  let result = text;
  let limit = Infinity;
  for (const { start, end, kind, options } of [...findings].reverse()) {
    const marked = text.slice(start, end);
    if (!options.length || end > limit || INFORMAL.test(marked)) continue;
    // A capital means it is probably a name. With several options, the model chooses, because it reads the whole sentence.
    if (kind === "Spelling" ? !includeSpelling || isUnknownName(marked, options) : options.length > 1) continue;
    result = result.slice(0, start) + options[0] + result.slice(end);
    limit = start;
  }
  return result;
}

const REPEAT = /\b(\p{L}+)(\s+)\1\b/giu;

export async function check(text: string, dialect: Dialect, deep: boolean, context: TaskContext, onDraft: (proof: Proof) => void): Promise<Proof> {
  context.report("Checking spelling and rules");
  // Its rule on doubled words also marks correct ones, such as "I know that that is true".
  const all = (await proofread(text, dialect)).filter(({ kind, start, end }) => kind !== "Repetition" || !DOUBLED.test(text.slice(start, end).trim().split(/\s+/)[0]))
    // Takes "untill" for an attempt at the opposite of a word.
    .filter(({ message }) => !message.includes("negative word"));
  for (const match of text.matchAll(REPEAT)) {
    const start = match.index;
    if (!DOUBLED.test(match[1]) && !all.some((finding) => finding.kind === "Repetition" && finding.start <= start && finding.end >= start + match[0].length)) {
      all.push({ start, end: start + match[0].length, kind: "Repetition", message: `“${match[1]}” appears twice in a row.`, options: [match[1]] });
    }
  }
  all.sort((a, b) => a.start - b.start);
  // Where a word is simply misspelt, guesses about which other word was meant only mislead.
  const misspelt = all.filter(({ kind }) => kind === "Spelling");
  const findings = all.filter((finding) => !isStyle(finding) && (finding.kind === "Spelling" || !misspelt.some(({ start, end }) => start <= finding.start && end >= finding.end)));
  // Without the model to choose, findings with several answers are left to the writer.
  const open = ({ kind, options }: Finding) => !deep && kind !== "Spelling" && options.length > 1;
  const suggestions = all.filter((finding) => isStyle(finding) || open(finding)).filter(({ start, end }) => !INFORMAL.test(text.slice(start, end))).slice(0, 12).map(({ start, end, message, options }) => ({ text: text.slice(start, end), why: message.replace(/`([^`]*)`/g, "“$1”") + (options[0] ? ` For example: “${options[0]}”.` : "") }));

  // Line breaks stay outside, so the layout cannot change.
  const pieces = text.split(/(\n+)/).flatMap((line) => (line.includes("\n") || !line ? [line] : splitSentences(line)));
  let at = 0;
  const jobs = pieces.map((piece) => {
    const from = at;
    at += piece.length;
    const own = findings.filter((finding) => finding.start >= from && finding.end <= at).map((finding) => ({ ...finding, start: finding.start - from, end: finding.end - from }));
    const after = applyRules(piece, own, true);
    return { piece, own, result: { before: piece, after, changes: after === piece ? [] : explainChanges(piece, after, own) } satisfies Checked };
  });
  const proof = (complete: boolean): Proof => ({ parts: jobs.map((job) => job.result), suggestions, complete });
  if (!deep) return proof(false);
  onDraft(proof(false));

  const todo = jobs.filter(({ piece }) => /\p{L}.*\s.*\p{L}/u.test(piece));
  if (todo.length) await prepareWriter(context);
  for (const [i, job] of todo.entries()) {
    context.report(`Checking sentence ${i + 1} of ${todo.length}`, i / todo.length);
    const { piece, own } = job;
    const [lead] = /^\s*(?:(?:[-*•]|\d+[.)])\s+)?/.exec(piece) ?? [""];
    const tail = /\s*$/.exec(piece)?.[0] ?? "";
    const core = piece.slice(lead.length, piece.length - tail.length);
    if (!core || countTokens(core) > 400) continue;
    // The rules go first where they are sure. Spelling is left to the model, which reads the context.
    const shifted = own.map((finding) => ({ ...finding, start: finding.start - lead.length, end: finding.end - lead.length })).filter((finding) => finding.start >= 0 && finding.end <= core.length);
    const prepared = applyRules(core, shifted, false);
    const { text: answer } = await write(promptFor(prepared), { maxTokens: Math.round(countTokens(prepared) * 1.6 + 30) }, context);
    let corrected = accept(prepared, answer, dialect);
    if (corrected === null) continue; // Not to be trusted, so the rules' version stays.
    if (likeness(corrected, answer) < 1) {
      // Something had to be put back. The mistake next to it may still be there, so the model gets one more try.
      const again = await write(promptFor(corrected), { maxTokens: Math.round(countTokens(corrected) * 1.6 + 30) }, context);
      corrected = accept(corrected, again.text, dialect) ?? corrected;
    }
    job.result = { before: piece, after: lead + corrected + tail, changes: corrected === core ? [] : explainChanges(core, corrected, shifted) };
    onDraft(proof(false));
  }
  return proof(true);
}
