import type { Wllama } from "@wllama/wllama";
import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { getModels } from "./files";

export interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Options {
  maxTokens: number;
  /** 0 always gives the same answer. Higher values vary more. */
  temperature?: number;
  seed?: number;
  /** Receives everything written so far. */
  onText?: (text: string) => void;
}

export interface Written {
  text: string;
  /** True when the length limit was reached before the end. */
  cut: boolean;
}

/** Small models can get stuck and write the same words over and over. */
export function isLooping(text: string): boolean {
  const last = text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(-40) ?? [];
  if (last.length < 12) return false;
  if (new Set(last.slice(-12)).size <= 2) return true;
  return last.length === 40 && new Set(last).size <= 10;
}

/** Shown when the model gets stuck twice on the same text. */
export class StuckError extends ToolError {
  constructor() {
    super("The AI got stuck on this text and kept repeating itself. Change the text a little, or work on a shorter part of it.");
  }
}

/** Tokens the model can hold: the text it reads and the text it writes together. */
export const CONTEXT = 4096;

/** A cautious guess. Latin text averages four letters per token, other scripts far fewer. */
export function countTokens(text: string): number {
  const wide = text.match(/[^\u0000-\u024f\s]/g)?.length ?? 0;
  return Math.ceil((text.length - wide) / 3.8 + wide / 1.4);
}

let model: Promise<Wllama> | null = null;
let users = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

async function start(context: TaskContext): Promise<Wllama> {
  if (typeof WebAssembly === "undefined" || typeof DecompressionStream === "undefined") {
    throw new ToolError("This browser is too old to run AI models. Update it and try again.");
  }
  const [[file], { Wllama }] = await Promise.all([getModels(["writer"], context), import("@wllama/wllama")]);
  throwIfAborted(context.signal);
  context.report("Starting the AI model");
  const cores = navigator.hardwareConcurrency || 2;
  const load = async (gpu: boolean) => {
    const wllama = new Wllama({ default: "/wllama/wllama.wasm" }, { suppressNativeLog: true });
    // For browsers such as Safari. Served from here, never from another host.
    wllama.setCompat({ wasm: "/wllama/wllama-compat.wasm" });
    try {
      await wllama.loadModel([file], { n_ctx: CONTEXT, n_parallel: 1, n_threads: Math.min(8, cores <= 4 ? Math.max(1, cores - 1) : Math.floor(cores / 2)), ...(gpu ? {} : { n_gpu_layers: 0 }) });
      return wllama;
    } catch (error) {
      await wllama.exit().catch(() => {});
      throw error;
    }
  };
  try {
    // Uses the graphics card where the browser allows it, and the processor where that fails.
    return await load(true).catch(() => load(false));
  } catch {
    throw new ToolError("Your device could not start this AI model. It needs about 1.5 GB of free memory. Close other tabs and apps, or use a computer.");
  }
}

/** Loaded once and shared by every tool that writes. */
async function ready(context: TaskContext): Promise<Wllama> {
  model ??= start(context);
  const loading = model;
  try {
    return await loading;
  } catch (error) {
    if (model === loading) model = null;
    throw error;
  }
}

export async function prepareWriter(context: TaskContext): Promise<void> {
  await ready(context);
}

/** Writes an answer. If the model gets stuck it has one more try, with more freedom in its choice of words. */
export async function write(messages: Message[], options: Options, context: TaskContext): Promise<Written> {
  const first = await writeOnce(messages, options, context);
  if (first) return first;
  options.onText?.("");
  const second = await writeOnce(messages, { ...options, temperature: Math.max(0.7, options.temperature ?? 0), seed: (options.seed ?? 0) + 1 }, context);
  if (second) return second;
  throw new StuckError();
}

async function writeOnce(messages: Message[], { maxTokens, temperature = 0, seed, onText }: Options, context: TaskContext): Promise<Written | null> {
  const wllama = await ready(context);
  throwIfAborted(context.signal);
  let text = "";
  let cut = false;
  let stuck = false;
  const stop = new AbortController();
  const cancel = () => stop.abort();
  context.signal.addEventListener("abort", cancel, { once: true });
  try {
    const stream = await wllama.createChatCompletion({
      messages, stream: true, max_tokens: maxTokens, temperature, top_p: 0.95, seed, abortSignal: stop.signal,
      // Never lets it go round in circles.
      penalty_repeat: temperature ? 1.05 : 1,
    });
    for await (const { choices } of stream) {
      const [choice] = choices;
      if (!choice) continue;
      if (choice.delta.content) {
        text += choice.delta.content;
        if (isLooping(text)) {
          stuck = true;
          stop.abort();
          break;
        }
        onText?.(text.trimStart());
      }
      cut ||= choice.finish_reason === "length";
    }
  } catch {
    throwIfAborted(context.signal);
    if (stuck) return null;
    release();
    throw new ToolError("The AI model stopped before it finished. Your device may be low on memory. Close other tabs and try again, or use a shorter text.");
  } finally {
    context.signal.removeEventListener("abort", cancel);
  }
  throwIfAborted(context.signal);
  if (stuck) return null;
  return { text: text.trim(), cut };
}

function release() {
  const old = model;
  model = null;
  void old?.then((wllama) => wllama.exit()).catch(() => {});
}

/** Call when a tool opens. The result gives the memory back, unless another writing tool opens soon after. */
export function holdWriter(): () => void {
  users++;
  clearTimeout(timer);
  return () => {
    users--;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!users) release();
    }, 30_000);
  };
}
