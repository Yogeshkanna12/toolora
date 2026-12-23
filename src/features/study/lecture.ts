import { ask, askFile } from "@/features/assistant/client";
import { withoutPreamble } from "@/features/assistant/summarise";
import { estimateTokens, REQUEST_TOKENS } from "@/features/assistant/protocol";
import { countWords, findAdditions } from "@/features/assistant/text";
import { LIMITS } from "@/lib/constants";
import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { UPLOAD } from "./protocol";

const RATE = 16_000;

/** Reads the sound of a recording as 16 kHz mono, on this device. */
export async function openRecording(file: File, context: TaskContext): Promise<Float32Array> {
  context.report("Opening the recording");
  const [{ ALL_FORMATS, BlobSource, Input }, { readSound }] = await Promise.all([import("mediabunny"), import("@/features/video/media")]);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const audio = await input.getPrimaryAudioTrack();
    if (!audio) throw new ToolError("No sound was found in this file.");
    const duration = await input.computeDuration([audio]);
    if (duration > LIMITS.audioSeconds) throw new ToolError(`This recording is ${Math.ceil(duration / 60)} minutes long. The limit is ${LIMITS.audioSeconds / 60} minutes, because all visitors share a free daily amount. Use a shorter part of it, or paste a transcript.`);
    if (!(await audio.canDecode())) throw new ToolError("This browser cannot play the sound format in this file. Try another browser, or save the recording as MP3 or WAV.");
    // Only the sound is used, so the picture that a video would have can be missing.
    return await readSound({ input, audio } as Parameters<typeof readSound>[0], { signal: context.signal, report: (_, value) => context.report("Preparing the sound", value) });
  } catch (error) {
    throwIfAborted(context.signal);
    throw error instanceof ToolError && !/video/.test(error.message) ? error : new ToolError("This recording is damaged, or stored in a way this browser cannot read. Saving it as MP3 or WAV usually helps.");
  } finally {
    input.dispose();
  }
}

/** Pieces of at most a minute that end where it is quiet, so that no word is cut in half. */
export function splitSound(sound: Float32Array): { start: number; end: number }[] {
  const most = UPLOAD.audio.seconds * RATE;
  const step = RATE / 10;
  const pieces: { start: number; end: number }[] = [];
  let start = 0;
  while (sound.length - start > most) {
    let end = start + most;
    let quietest = Infinity;
    for (let at = start + most - 8 * RATE; at + step <= start + most; at += step) {
      let energy = 0;
      for (let i = at; i < at + step; i++) energy += sound[i] * sound[i];
      if (energy <= quietest) [quietest, end] = [energy, at + step / 2];
    }
    pieces.push({ start, end });
    start = end;
  }
  if (sound.length - start > RATE / 5) pieces.push({ start, end: sound.length });
  return pieces;
}

export function toWav(sound: Float32Array): Blob {
  const view = new DataView(new ArrayBuffer(44 + sound.length * 2));
  const name = (at: number, text: string) => [...text].forEach((char, i) => view.setUint8(at + i, char.charCodeAt(0)));
  name(0, "RIFF");
  view.setUint32(4, 36 + sound.length * 2, true);
  name(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  name(36, "data");
  view.setUint32(40, sound.length * 2, true);
  for (let i = 0; i < sound.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sound[i])) * 32767, true);
  return new Blob([view.buffer], { type: UPLOAD.audio.type });
}

/** Joins what was heard into paragraphs that are pleasant to read. */
export const joinHeard = (parts: string[]) =>
  parts.map((part) => part.trim()).filter(Boolean).join("\n\n");

/**
 * Has a recording written down, minute by minute. `heard` keeps the finished
 * parts, so that a second try after a problem goes on where the first stopped.
 */
export async function transcribe(sound: Float32Array, heard: string[], context: TaskContext, onText: (text: string) => void): Promise<string> {
  const pieces = splitSound(sound);
  if (!pieces.length || !sound.some((value) => Math.abs(value) > 0.003)) throw new ToolError("This recording is silent.");
  for (const [i, { start, end }] of pieces.entries()) {
    if (heard[i] !== undefined) continue;
    context.report(pieces.length > 1 ? `Writing down minute ${i + 1} of ${pieces.length}` : "Writing down what is said", i / pieces.length);
    heard[i] = (await askFile("audio", toWav(sound.subarray(start, end)), context)).text;
    throwIfAborted(context.signal);
    onText(joinHeard(heard));
  }
  const text = joinHeard(heard);
  if (countWords(text) < 5) throw new ToolError("No speech was recognised in this recording. It may be too quiet or too noisy.");
  return text;
}

export interface Notes {
  text: string;
  cut: boolean;
  /** Figures and names that are not in the lecture. */
  doubts: string[];
}

export async function makeNotes(text: string, detail: "full" | "brief", context: TaskContext, onDraft: (text: string) => void): Promise<Notes> {
  if (countWords(text) < 40) throw new ToolError("This is too short for lecture notes. Add at least a few sentences, about 40 words.");
  if (estimateTokens(text) > REQUEST_TOKENS.lecture - 300) throw new ToolError("This lecture is too long to read in one go. Use one part of it at a time.");
  context.report("Writing your notes");
  const answer = await ask({ kind: "lecture", text, detail }, context, (draft) => onDraft(withoutPreamble(draft)));
  const notes = withoutPreamble(answer.text).replace(/^(\s*[-*•] +)(?:[-*•] +)+/gm, "$1");
  return { text: notes, cut: answer.cut, doubts: findAdditions(text, notes.replace(/\*\*/g, "")).filter((item) => /\d/.test(item) || !/^(Answer|Question)/.test(item)) };
}
