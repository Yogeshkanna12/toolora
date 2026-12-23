import { assetFiles } from "@/config/assets";
import { fetchAsset } from "@/lib/assets";
import { logMel } from "./mel";
import type { Segment, Transcript } from "./protocol";
import { VOICE_FRAME, voiceActivity } from "./voice";
import type { RunModel } from "./worker";

const RATE = 16000;
const WINDOW = 30 * RATE;
const VOCABULARY = 51865;
const END = 50257;
const START = 50258;
const TRANSLATE = 50358;
const TRANSCRIBE = 50359;
const NO_SPEECH = 50362;
const FIRST_TIME = 50364; // <|0.00|>, then one token every 0.02 s
const LAST_TIME = FIRST_TIME + 1500;
const MAX_TOKENS = 224;
const CACHE_DIMS = [6, 1, 448, 512];

interface Vocabulary {
  tokens: string[];
  languages: Record<string, number>;
  suppress: number[];
}

let vocabulary: Promise<Vocabulary> | undefined;
const loadVocabulary = () =>
  (vocabulary ??= fetchAsset(assetFiles.speech)
    .then((data) => JSON.parse(new TextDecoder().decode(data)) as Vocabulary)
    .catch((error) => {
      vocabulary = undefined;
      throw error;
    }));

function decodeText(tokens: number[], { tokens: table }: Vocabulary): string {
  const binary = tokens.map((token) => atob(table[token] ?? "")).join("");
  return new TextDecoder().decode(Uint8Array.from(binary, (character) => character.charCodeAt(0)));
}

const best = (scores: Float32Array, from: number, to: number) => {
  let index = from;
  for (let i = from; i < to; i++) if (scores[i] > scores[index]) index = i;
  return index;
};

const logSum = (scores: Float32Array, from: number, to: number) => {
  const peak = scores[best(scores, from, to)];
  let sum = 0;
  for (let i = from; i < to; i++) sum += Math.exp(scores[i] - peak);
  return peak + Math.log(sum);
};

/** Whisper sometimes gets stuck repeating itself. Returns how many tokens to keep. */
export function cutRepetition(tokens: number[]): number | null {
  for (let size = 1; size <= 24; size++) {
    const times = size === 1 ? 8 : size < 4 ? 5 : 3;
    if (tokens.length < size * times) continue;
    const from = tokens.length - size * times;
    let same = true;
    for (let i = from + size; same && i < tokens.length; i++) same = tokens[i] === tokens[i - size];
    if (same) return from + size;
  }
  return null;
}

/** Whisper rounds its times. Where a pause is close to one, use the exact edge of the pause. */
export function snapToVoice(segments: Segment[], voice: ArrayLike<number>): Segment[] {
  const step = VOICE_FRAME / RATE;
  const pauses: { start: number; end: number }[] = [];
  let from = -1;
  for (let i = 0; i <= voice.length; i++) {
    const quiet = i < voice.length && voice[i] < 0.45;
    if (quiet && from < 0) from = i;
    if (!quiet && from >= 0) {
      if (i - from >= 3) pauses.push({ start: from * step, end: i * step });
      from = -1;
    }
  }
  const near = (time: number) => pauses.filter(({ start, end }) => start < time + 0.7 && end > time - 0.7).sort((a, b) => b.end - b.start - (a.end - a.start))[0];
  let before = 0;
  return segments.map((segment) => {
    let start = Math.max(before, (near(segment.start)?.end ?? segment.start + 0.05) - 0.05);
    let end = (near(segment.end)?.start ?? segment.end - 0.1) + 0.1;
    if (end - start < 0.3) [start, end] = [Math.max(before, segment.start), Math.max(segment.end, before + 0.3)];
    before = end;
    return { ...segment, start, end };
  });
}

/** Follows OpenAI's reference decoder: greedy, with timestamps that may only move forward. */
export async function transcribe(run: RunModel, { audio, language, translate }: { audio: Float32Array; language?: string; translate: boolean }, report: (label: string, value?: number) => void): Promise<Transcript> {
  const words = await loadVocabulary();
  const voice = await voiceActivity(run, audio, (value) => report("Listening for speech", value));
  const hasVoice = (from: number, to: number) => {
    let count = 0;
    for (let i = Math.floor(from / VOICE_FRAME); i < Math.min(voice.length, to / VOICE_FRAME); i++) if (voice[i] > 0.45) count++;
    return count >= 6; // About a fifth of a second
  };
  const label = translate && language !== "en" ? "Writing down what is said, in English" : "Writing down what is said";
  const segments: Segment[] = [];
  let spoken = language;

  let seek = 0;
  while (audio.length - seek > RATE / 10) {
    report(label, seek / audio.length);
    if (!hasVoice(seek, seek + WINDOW)) {
      seek += WINDOW;
      continue;
    }
    const sound = new Float32Array(WINDOW);
    sound.set(audio.subarray(seek, seek + WINDOW));
    const encoded = await run("speech-encoder", { mel: { data: logMel(sound), dims: [1, 80, 3000] } }, ["n_layer_cross_k", "n_layer_cross_v"]);

    let selfK = new Float32Array(6 * 448 * 512);
    let selfV = new Float32Array(6 * 448 * 512);
    let offset = 0;
    const step = async (tokens: number[]) => {
      const out = await run(
        "speech-decoder",
        {
          tokens: { data: BigInt64Array.from(tokens, BigInt), dims: [1, tokens.length] },
          in_n_layer_self_k_cache: { data: selfK, dims: CACHE_DIMS },
          in_n_layer_self_v_cache: { data: selfV, dims: CACHE_DIMS },
          n_layer_cross_k: encoded.n_layer_cross_k,
          n_layer_cross_v: encoded.n_layer_cross_v,
          offset: { data: BigInt64Array.of(BigInt(offset)), dims: [1] },
        },
        ["logits", "out_n_layer_self_k_cache", "out_n_layer_self_v_cache"],
      );
      selfK = out.out_n_layer_self_k_cache.data as Float32Array<ArrayBuffer>;
      selfV = out.out_n_layer_self_v_cache.data as Float32Array<ArrayBuffer>;
      offset += tokens.length;
      return out.logits.data as Float32Array;
    };

    if (!spoken) {
      const scores = await step([START]);
      spoken = Object.entries(words.languages).reduce((a, b) => (scores[b[1]] > scores[a[1]] ? b : a))[0];
      offset = 0;
    }

    const prompt = [START, words.languages[spoken], translate && spoken !== "en" ? TRANSLATE : TRANSCRIBE];
    let output = await step(prompt);
    const silence = Math.exp(output[NO_SPEECH] - logSum(output, 0, VOCABULARY));
    let scores = output.slice(-VOCABULARY);
    let tokens: number[] = [];
    let confidence = 0;
    let looped = false;
    while (tokens.length < MAX_TOKENS) {
      for (const token of words.suppress) scores[token] = -Infinity;
      scores.fill(-Infinity, START, FIRST_TIME);
      const last = tokens.at(-1);
      const lastIsTime = last !== undefined && last >= FIRST_TIME;
      const beforeIsTime = tokens.length < 2 || tokens.at(-2)! >= FIRST_TIME;
      if (last === undefined) {
        // Begin with a time no later than one second in.
        scores.fill(-Infinity, 0, FIRST_TIME);
        scores.fill(-Infinity, FIRST_TIME + 51);
      } else if (lastIsTime) {
        if (beforeIsTime) scores.fill(-Infinity, FIRST_TIME); // A pair is complete: text comes next.
        else scores.fill(-Infinity, 0, END); // One time ends a segment, a second one starts the next.
      }
      const latest = tokens.findLast((token) => token >= FIRST_TIME);
      if (latest !== undefined) scores.fill(-Infinity, FIRST_TIME, lastIsTime && !beforeIsTime ? latest : latest + 1);
      // If a time is likelier than any single word, it is time for a time.
      if (last !== undefined && logSum(scores, FIRST_TIME, LAST_TIME + 1) > scores[best(scores, 0, FIRST_TIME)]) scores.fill(-Infinity, 0, FIRST_TIME);
      const next = best(scores, 0, LAST_TIME + 1);
      confidence += scores[next] - logSum(scores, 0, LAST_TIME + 1);
      if (next === END) break;
      tokens.push(next);
      const keep = cutRepetition(tokens);
      if (keep !== null) {
        tokens = tokens.slice(0, keep);
        looped = true;
        break;
      }
      output = await step([next]);
      scores = output.slice(-VOCABULARY);
    }

    const begin = seek / RATE;
    const finish = Math.min(audio.length, seek + WINDOW) / RATE;
    if (silence > 0.6 && confidence / (tokens.length + 1) < -1) {
      seek += WINDOW;
      continue;
    }
    const time = (token: number) => Math.min(finish, begin + (token - FIRST_TIME) * 0.02);
    let from = begin;
    let text: number[] = [];
    let complete = begin;
    const add = (to: number) => {
      const line = decodeText(text, words).replace(/\uFFFD/g, "").trim();
      if (line && /[\p{L}\p{N}]/u.test(line) && to > from) segments.push({ start: from, end: to, text: line });
      text = [];
    };
    for (const token of tokens) {
      if (token < END) text.push(token);
      else if (text.length) {
        add(time(token));
        complete = time(token);
      } else from = time(token);
    }
    const unfinished = text.length > 0;
    if (unfinished && (looped || complete === begin || finish - begin < 30)) add(finish);
    // Start again at the end of the last whole segment, so that no sentence is cut in two.
    const advance = !looped && unfinished && complete > begin ? Math.round((complete - begin) * RATE) : complete > begin && complete < finish - 1 && hasVoice(complete * RATE, seek + WINDOW) && !looped ? Math.round((complete - begin) * RATE) : WINDOW;
    seek += Math.max(RATE, advance);
  }
  report(label, 1);
  return { language: spoken ?? "en", segments: snapToVoice(segments, voice) };
}
