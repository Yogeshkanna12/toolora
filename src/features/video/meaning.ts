import type { Segment } from "@/lib/ai/protocol";

/** One spoken sentence with its place in the video, and its meaning as a vector. */
export interface Sentence extends Segment {
  vector: Float32Array;
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
};

const average = (vectors: Float32Array[]) => {
  const result = new Float32Array(vectors[0]?.length ?? 0);
  for (const vector of vectors) for (let i = 0; i < result.length; i++) result[i] += vector[i];
  const length = Math.hypot(...result) || 1;
  return result.map((value) => value / length);
};

/** Joins captions into whole sentences. Times inside a caption are estimated from the text. */
export function toSentences(segments: Segment[]): Segment[] {
  const sentences: Segment[] = [];
  let open: Segment | null = null;
  for (const { start, end, text } of segments) {
    const time = (index: number) => start + ((end - start) * index) / Math.max(1, text.length);
    // A long pause ends a sentence even when the punctuation is missing.
    if (open && start - open.end > 2.5) {
      sentences.push(open);
      open = null;
    }
    let at = 0;
    // Not after initials or numbers such as "3.5".
    for (const match of [...text.matchAll(/(?<!\b\p{Lu})[.!?。！？]+["”’)]*(?=\s|$)/gu), null]) {
      const to = match ? match.index + match[0].length : text.length;
      const piece = text.slice(at, to).trim();
      if (piece) {
        open = open ? { start: open.start, end: time(to), text: `${open.text} ${piece}` } : { start: time(at), end: time(to), text: piece };
        if (match || open.text.split(" ").length > 45) {
          sentences.push(open);
          open = null;
        }
      }
      at = to;
    }
  }
  if (open) sentences.push(open);
  return sentences;
}

const LOW_VALUE = /^(thank|thanks|welcome|hello|hi|hey|bye|subscribe|okay|ok|so|um|uh|well)\b/i;
/** "Next, let us talk about soil": announces something without saying it. */
const SIGNPOST = /^(next|now|first|finally|then|so|okay|today)?,?\s*(let('s| us)|a word about|we (will|'ll) (talk|look)|i (want|am going) to (talk|look))\b/i;
const DANGLING = /^(it|this|that|these|those|they|he|she|and|but|or|because|which)\b/i;

/** Picks the sentences that say most about the whole, without repeating a point. */
export function pickSummary(sentences: Sentence[], count: number): Sentence[] {
  if (sentences.length <= count) return sentences;
  const centre = average(sentences.map((sentence) => sentence.vector));
  const scores = sentences.map(({ vector, text }) => {
    const words = text.split(/\s+/).length;
    return dot(vector, centre) - (words < 6 ? 0.25 : words > 45 ? 0.08 : 0) - (LOW_VALUE.test(text) ? 0.12 : 0) - (SIGNPOST.test(text) ? 0.25 : 0) - (DANGLING.test(text) ? 0.06 : 0) - (text.endsWith("?") ? 0.1 : 0);
  });
  const chosen: number[] = [];
  while (chosen.length < count) {
    let best = -1;
    let top = -Infinity;
    for (let i = 0; i < sentences.length; i++) {
      if (chosen.includes(i)) continue;
      const repeat = Math.max(0, ...chosen.map((j) => dot(sentences[i].vector, sentences[j].vector)));
      const value = 0.65 * scores[i] - 0.35 * repeat;
      if (value > top) [top, best] = [value, i];
    }
    chosen.push(best);
  }
  return chosen.sort((a, b) => a - b).map((index) => sentences[index]);
}

/** Splits a talk where its subject changes most. */
export function findChapters(sentences: Sentence[]): Sentence[][] {
  const total = (sentences.at(-1)?.end ?? 0) - (sentences[0]?.start ?? 0);
  const wanted = Math.min(12, Math.max(1, Math.round(Math.sqrt(total / 10))), Math.floor(sentences.length / 2));
  if (wanted < 2) return sentences.length ? [sentences] : [];
  const shortest = Math.max(8, total / (wanted * 2.5));
  const gaps = sentences.slice(1).map((next, i) => ({
    index: i + 1,
    time: next.start,
    likeness: dot(average(sentences.slice(Math.max(0, i - 2), i + 1).map((s) => s.vector)), average(sentences.slice(i + 1, i + 4).map((s) => s.vector))) - Math.min(0.2, (next.start - sentences[i].end) * 0.05),
  }));
  const cuts: typeof gaps = [];
  for (const gap of gaps.sort((a, b) => a.likeness - b.likeness)) {
    if (cuts.length >= wanted - 1) break;
    const edges = [sentences[0].start, sentences.at(-1)!.end, ...cuts.map((cut) => cut.time)];
    if (edges.every((edge) => Math.abs(edge - gap.time) >= shortest)) cuts.push(gap);
  }
  const at = [0, ...cuts.map((cut) => cut.index).sort((a, b) => a - b), sentences.length];
  return at.slice(1).map((end, i) => sentences.slice(at[i], end));
}

const STOP = new Set(
  "a about above after again all almost also always am an and another any anyone anything are aren't around as at away back be because been before being below between both but by called can can't come could did didn't different do does doesn't doing don't done down each either else enough even ever every everything few first for from get gets getting give go goes going good got great had has have haven't having he hello her here hers him his how however i i'll i'm i've if in into is isn't it it's its itself just keep kind know last least less let let's like little long look lot made make makes making many may maybe me mean might mine more most much must my need needs never new next no not nothing now of off often oh okay on once one only or other our out over own part people perhaps please put quite rather really right said same saturday sunday monday tuesday wednesday thursday friday say says see seem she should show since so some something soon sort start still such sure take tell than thank thanks that that's the their them then there there's these they they're thing things think this those though three through time to today together too two under until up us use used using very via want was watching way we we'll we're we've welcome well went were what what's when where which while who whole why will with within without won't word words work would year years yes yet you you'll you're you've your".split(" "),
);

/** Phrases of one to three words that could name a subject, most used first. */
export function findPhrases(text: string): string[] {
  const counts = new Map<string, { count: number; shown: string }>();
  for (const part of text.split(/[^\p{L}\p{N}'’ -]+/u)) {
    const words = part.trim().split(/\s+/).filter(Boolean);
    for (let size = 1; size <= 3; size++) {
      for (let i = 0; i + size <= words.length; i++) {
        const group = words.slice(i, i + size);
        const plain = group.map((word) => word.toLowerCase().replace(/’/g, "'"));
        if (plain.some((word) => STOP.has(word) || word.length < 3 || /^\d+$/.test(word))) continue;
        const key = plain.map((word) => word.replace(/(?<=\w{3})(es|s)$/, "")).join(" ");
        const known = counts.get(key);
        if (known) known.count++;
        else counts.set(key, { count: 1, shown: group.join(" ") });
      }
    }
  }
  return [...counts.values()].filter(({ count, shown }) => count > 1 || shown.split(" ").length < 3).sort((a, b) => b.count * b.shown.split(" ").length ** 0.5 - a.count * a.shown.split(" ").length ** 0.5).slice(0, 40).map(({ shown }) => shown);
}

/** Of the candidate phrases, those closest to what the text is about, without near-repeats. */
export function pickTopics(phrases: string[], vectors: Float32Array[], about: Sentence[], count: number): string[] {
  const centre = average(about.map((sentence) => sentence.vector));
  const ranked = phrases.map((phrase, i) => ({ phrase, vector: vectors[i], score: dot(vectors[i], centre) - i * 0.003 })).sort((a, b) => b.score - a.score);
  const chosen: typeof ranked = [];
  for (const item of ranked) {
    if (chosen.length >= count) break;
    const words = item.phrase.toLowerCase().split(" ");
    if (chosen.some((other) => dot(other.vector, item.vector) > 0.72 || words.every((word) => other.phrase.toLowerCase().includes(word)))) continue;
    chosen.push(item);
  }
  return chosen.map(({ phrase }) => phrase[0].toUpperCase() + phrase.slice(1));
}

export interface Moment extends Segment {
  score: number;
  reason: string;
}

/** Scales to 0..1, so that different measures can be added. */
const scale = (values: number[]) => {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  return values.map((value) => (high - low < 1e-6 ? 0 : (value - low) / (high - low)));
};

/** Ranks parts of a video by what is said, how loudly, and how much changes on screen. */
export function findHighlights(sentences: Sentence[], levels: Float32Array | null, changes: { time: number; amount: number }[], duration: number, count: number): Moment[] {
  const blocks: { start: number; end: number; text: string; vectors: Float32Array[] }[] = [];
  if (sentences.length >= 3) {
    for (const sentence of sentences) {
      const last = blocks.at(-1);
      // Whole sentences, together 8 to 30 seconds.
      if (last && last.end - last.start < 8 && sentence.end - last.start <= 30 && sentence.start - last.end < 2) {
        last.end = sentence.end;
        last.text += ` ${sentence.text}`;
        last.vectors.push(sentence.vector);
      } else blocks.push({ start: sentence.start, end: sentence.end, text: sentence.text, vectors: [sentence.vector] });
    }
  } else {
    const size = Math.min(12, Math.max(3, duration / 6));
    for (let start = 0; start < duration - 1; start += size) blocks.push({ start, end: Math.min(duration, start + size), text: "", vectors: [] });
  }
  if (!blocks.length) return [];
  const centre = sentences.length ? average(sentences.map((sentence) => sentence.vector)) : null;
  const meaning = scale(blocks.map((block) => (centre && block.vectors.length ? dot(average(block.vectors), centre) - (LOW_VALUE.test(block.text) ? 0.15 : 0) : 0)));
  const loud = scale(blocks.map(({ start, end }) => {
    const part = levels?.subarray(Math.floor(start * 50), Math.ceil(end * 50));
    if (!part?.length) return 0;
    const sorted = [...part].sort((a, b) => b - a);
    return Math.max(-60, sorted[Math.floor(sorted.length * 0.1)]);
  }));
  const visual = scale(blocks.map(({ start, end }) => Math.max(0, ...changes.filter(({ time }) => time >= start && time < end).map(({ amount }) => amount))));
  const spoken = centre && sentences.length >= 3;
  // If most of the video were chosen, nothing would be a highlight.
  const most = Math.max(1, Math.min(count, Math.ceil(blocks.length / 2)));
  return blocks
    .map((block, i) => {
      const parts = [
        { value: meaning[i] * (spoken ? 0.6 : 0), reason: "Close to the main subject" },
        { value: loud[i] * (spoken ? 0.22 : 0.5), reason: "One of the loudest parts" },
        { value: visual[i] * (spoken ? 0.18 : 0.5), reason: "The picture changes a lot" },
      ];
      const best = parts.reduce((a, b) => (b.value > a.value ? b : a));
      const reason = best.value > 0 ? best.reason : "Nothing stands out here";
      return { start: spoken ? Math.max(0, block.start - 0.1) : block.start, end: spoken ? Math.min(duration, block.end + 0.1) : block.end, text: block.text, score: parts.reduce((sum, part) => sum + part.value, 0), reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .sort((a, b) => a.start - b.start);
}

/** Overlapping groups of sentences, so that an answer is read with what surrounds it. */
export function toPassages(sentences: Sentence[]): { sentences: Sentence[]; vector: Float32Array; text: string }[] {
  return sentences.map((_, i) => {
    const group = sentences.slice(Math.max(0, i - 1), i + 2);
    return { sentences: group, vector: average([sentences[i].vector, average(group.map((s) => s.vector))]), text: group.map((s) => s.text).join(" ") };
  });
}

/** The passages closest in meaning to a question, best first. */
export function searchPassages<T extends { vector: Float32Array }>(passages: T[], question: Float32Array, count: number): (T & { likeness: number })[] {
  return passages.map((passage) => ({ ...passage, likeness: dot(passage.vector, question) })).sort((a, b) => b.likeness - a.likeness).slice(0, count);
}
