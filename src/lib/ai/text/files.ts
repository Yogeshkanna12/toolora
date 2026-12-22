import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";

/** Files in public/models/text. "writer" is the language model, the rest are translation directions such as "esen". */
interface Entry {
  bytes: number;
  parts: { file: string; bytes: number; sha256: string }[];
  /** Name, offset and length of each file inside an unpacked translation model. */
  files?: [string, number, number][];
}

const FOLDER = "/models/text/";
const CACHE = "toolora-models";
const FAILED = "The AI model could not be downloaded. Check your connection and try again.";

const openCache = () => caches.open(CACHE).catch(() => null);

let manifest: Promise<Record<string, Entry>> | undefined;
const readManifest = () =>
  (manifest ??= fetch(`${FOLDER}manifest.json`).then((response) => {
    if (!response.ok) throw new Error("manifest");
    return response.json() as Promise<Record<string, Entry>>;
  })).catch(() => {
    manifest = undefined; // Allow another attempt after a network failure.
    throw new ToolError(FAILED);
  });

/** How much still has to be downloaded for these models, in bytes. */
export async function missingBytes(names: string[]): Promise<number> {
  const [list, cache] = await Promise.all([readManifest(), openCache()]);
  const parts = names.flatMap((name) => list[name].parts);
  const saved = await Promise.all(parts.map(({ file }) => cache?.match(FOLDER + file)));
  return parts.reduce((sum, { bytes }, i) => sum + (saved[i] ? 0 : bytes), 0);
}

async function getPart({ file, bytes, sha256 }: Entry["parts"][number], signal: AbortSignal, onBytes: (count: number) => void): Promise<Blob> {
  const cache = await openCache();
  const saved = await cache?.match(FOLDER + file).catch(() => undefined);
  const known = await saved?.blob();
  if (known?.size === bytes) {
    onBytes(bytes);
    return known;
  }
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  try {
    const response = await fetch(FOLDER + file, { signal });
    if (!response.ok || !response.body) throw new Error("download");
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onBytes(value.length);
    }
    const blob = new Blob(chunks);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()));
    if ([...digest].map((byte) => byte.toString(16).padStart(2, "0")).join("") !== sha256) throw new Error("damaged");
    // Private windows and full disks refuse to store it. The tool still works, it just downloads again next time.
    const stored = await cache?.put(FOLDER + file, new Response(blob)).then(() => true, () => false);
    // Read back from the disk, so that hundreds of megabytes do not stay in memory.
    return (stored && (await (await cache?.match(FOLDER + file))?.blob())) || blob;
  } catch {
    onBytes(-received);
    throwIfAborted(signal);
    throw new ToolError(FAILED);
  }
}

/** Downloads what is missing, a few parts at a time. An interrupted download goes on where it stopped. */
export async function getModels(names: string[], { signal, report }: TaskContext): Promise<Blob[]> {
  const [list, missing] = await Promise.all([readManifest(), missingBytes(names)]);
  const total = names.reduce((sum, name) => sum + list[name].bytes, 0);
  const label = missing ? `Downloading the AI model (${Math.max(1, Math.round(missing / 1e6))} MB, kept for next time)` : "Opening the AI model";
  // One failed part ends the others too, so that a late report cannot replace the error message.
  const stop = new AbortController();
  const cancel = () => stop.abort();
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  let received = missing - total; // What is already here does not count as progress.
  const advance = (count: number) => {
    received += count;
    if (missing && !stop.signal.aborted) report(label, Math.min(1, Math.max(0, received / missing)));
  };
  report(label, missing ? 0 : undefined);
  const parts = names.flatMap((name) => list[name].parts);
  const blobs: Blob[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (next < parts.length && !stop.signal.aborted) {
        const index = next++;
        blobs[index] = await getPart(parts[index], stop.signal, advance).catch((error) => {
          stop.abort();
          throw error;
        });
      }
    }),
  ).finally(() => signal.removeEventListener("abort", cancel));
  let at = 0;
  return names.map((name) => new Blob(blobs.slice(at, (at += list[name].parts.length))));
}

/** The separate files of one translation direction. */
export async function getTranslationFiles(name: string, context: TaskContext): Promise<Record<string, ArrayBuffer>> {
  const [packed] = await getModels([name], context);
  const body = await new Response(packed.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const files = (await readManifest())[name].files ?? [];
  return Object.fromEntries(files.map(([file, start, length]) => [file, body.slice(start, start + length)]));
}
