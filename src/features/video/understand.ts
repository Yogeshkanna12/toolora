import type { AiEngine } from "@/lib/ai/engine";
import type { Segment } from "@/lib/ai/protocol";
import type { TaskContext } from "@/lib/use-task";
import { toSentences, type Sentence } from "./meaning";
import { readSound, type OpenVideo } from "./media";
import { measureLoudness } from "./silence";

export interface Understanding {
  /** Whisper's code for the language that was spoken. */
  language: string;
  segments: Segment[];
  sentences: Sentence[];
  /** Null when the video has no sound. */
  levels: Float32Array | null;
}

/** Listens to a video and works out what each sentence means. Everything is in English, translated if needed. */
export async function understand(engine: AiEngine, video: OpenVideo, context: TaskContext): Promise<Understanding> {
  if (!video.audio) return { language: "", segments: [], sentences: [], levels: null };
  const audio = await readSound(video, context);
  const levels = measureLoudness(audio);
  const { language, segments } = await engine.call("transcribe", { audio, translate: true }, context, [audio.buffer]);
  engine.release(); // The speech model is large, and its work is done.
  const spoken = toSentences(segments);
  const vectors = spoken.length ? await engine.call("embed", { texts: spoken.map(({ text }) => text) }, context) : [];
  return { language, segments, levels, sentences: spoken.map((sentence, i) => ({ ...sentence, vector: vectors[i] })) };
}

export function languageName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export const translatedNote = (language: string) =>
  language && language !== "en" ? [`The speech sounds like ${languageName(language)}. It was translated to English on your device, so expect some rough wording.`] : [];
