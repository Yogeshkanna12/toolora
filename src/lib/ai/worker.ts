/// <reference lib="webworker" />
import type * as Ort from "onnxruntime-web/wasm";
import { assetFiles } from "@/config/assets";
import { fetchAsset } from "@/lib/assets";
import { answer, embed } from "./language";
import { fetchModel, type ModelName } from "./models";
import type { AiMethods, AiRequest, AiResponse, TensorData } from "./protocol";
import { transcribe } from "./whisper";
import { voiceActivity } from "./voice";

declare const self: DedicatedWorkerGlobalScope;

export type RunModel = (name: ModelName, feeds: Record<string, TensorData>, outputs: string[]) => Promise<Record<string, TensorData>>;

let runtime: Promise<typeof Ort> | undefined;
const sessions = new Map<ModelName, Promise<Ort.InferenceSession>>();

/** The runtime's script is served as it was published, because it starts its own threads from its own address. */
function loadRuntime(): Promise<typeof Ort> {
  runtime ??= (async () => {
    const folder = `${self.location.origin}/ort/`;
    const [ort, program] = await Promise.all([
      import(/* webpackIgnore: true */ /* turbopackIgnore: true */ `${folder}ort.wasm.min.mjs`) as Promise<typeof Ort>,
      fetchAsset(assetFiles.runtime),
    ]);
    ort.env.wasm.wasmPaths = folder;
    ort.env.wasm.wasmBinary = program;
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, navigator.hardwareConcurrency - 1 || 1)) : 1;
    ort.env.logLevel = "error";
    return ort;
  })().catch((error) => {
    runtime = undefined;
    throw error;
  });
  return runtime;
}

async function prepare(names: ModelName[], report: (label: string, value?: number) => void): Promise<void> {
  const missing = names.filter((name) => !sessions.has(name));
  if (!missing.length) return;
  const ort = await loadRuntime();
  const files = await fetchModel(missing, report);
  report("Starting the AI model");
  for (const [index, name] of missing.entries()) {
    const session = ort.InferenceSession.create(files[index], { executionProviders: ["wasm"], logSeverityLevel: 3 });
    sessions.set(name, session);
    await session;
  }
}

const run: RunModel = async (name, feeds, outputs) => {
  const ort = await loadRuntime();
  const session = await sessions.get(name)!;
  const tensors = Object.fromEntries(
    Object.entries(feeds).map(([key, { data, dims }]) => [
      key,
      data instanceof BigInt64Array ? new ort.Tensor("int64", data, dims) : new ort.Tensor("float32", data, dims),
    ]),
  );
  const result = await session.run(tensors, outputs);
  return Object.fromEntries(outputs.map((key) => [key, { data: result[key].data as Float32Array, dims: [...result[key].dims] }]));
};

const methods: { [K in keyof AiMethods]: (input: AiMethods[K]["input"], report: (label: string, value?: number) => void) => Promise<AiMethods[K]["output"]> } = {
  async run({ model, feeds, output }, report) {
    await prepare([model], report);
    return (await run(model, feeds, [output]))[output];
  },
  async transcribe(input, report) {
    await prepare(["voice", "speech-encoder", "speech-decoder"], report);
    return transcribe(run, input, report);
  },
  async voice({ audio }, report) {
    await prepare(["voice"], report);
    return voiceActivity(run, audio, (value) => report("Listening for speech", value));
  },
  async embed({ texts }, report) {
    await prepare(["meaning"], report);
    return embed(run, texts, (value) => report("Comparing what was said", value));
  },
  async answer({ question, passages }, report) {
    await prepare(["reader"], report);
    return answer(run, question, passages);
  },
};

self.onmessage = async ({ data: { id, method, input } }: MessageEvent<AiRequest>) => {
  const reply = (message: AiResponse, transfer: Transferable[] = []) => self.postMessage(message, transfer);
  try {
    const report = (label: string, value?: number) => reply({ id, progress: { label, value } });
    const output = await (methods[method] as (input: unknown, report: unknown) => Promise<unknown>)(input, report);
    const buffer = (output as Partial<TensorData>)?.data?.buffer;
    reply({ id, output }, buffer instanceof ArrayBuffer ? [buffer] : []);
  } catch (error) {
    // Only the kind of failure travels: messages could quote what was being processed.
    const message = error instanceof Error ? error.message : typeof error === "number" ? "memory" : "";
    const kind = error instanceof TypeError || /MODEL_DOWNLOAD|dynamically imported|fetch/i.test(message) ? "download" : /memory|alloc|OrtRun.*-?6/i.test(message) ? "memory" : "failed";
    if (process.env.NODE_ENV === "development") console.error(error);
    reply({ id, error: kind });
  }
};
