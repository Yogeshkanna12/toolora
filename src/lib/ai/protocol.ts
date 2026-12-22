import type { ModelName } from "./models";

export interface TensorData {
  data: Float32Array | BigInt64Array;
  dims: number[];
}

/** One stretch of speech. Times are in seconds. */
export interface Segment {
  start: number;
  end: number;
  text: string;
}

export interface Transcript {
  /** Whisper's code for the spoken language, such as "en". */
  language: string;
  segments: Segment[];
}

export interface Answer {
  passage: number;
  start: number;
  end: number;
  /** From 0 to 1: how sure the model is of these exact words. */
  confidence: number;
}

/** Everything the background worker can do. */
export interface AiMethods {
  run: { input: { model: ModelName; feeds: Record<string, TensorData>; output: string }; output: TensorData };
  transcribe: { input: { audio: Float32Array; language?: string; translate: boolean }; output: Transcript };
  voice: { input: { audio: Float32Array }; output: Float32Array };
  embed: { input: { texts: string[] }; output: Float32Array[] };
  answer: { input: { question: string; passages: string[] }; output: Answer | null };
}

export interface AiRequest {
  id: number;
  method: keyof AiMethods;
  input: unknown;
}

export type AiResponse =
  | { id: number; progress: { label: string; value?: number } }
  | { id: number; output: unknown }
  | { id: number; error: "download" | "memory" | "failed" };
