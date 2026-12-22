/** Files in public/models. See public/models/LICENSES.md for where each one comes from. */
export type ModelName = "cutout" | "body" | "people" | "repair" | "damage" | "grain" | "faces" | "clean" | "upscale" | "eraser" | "voice" | "speech-encoder" | "speech-decoder" | "meaning" | "reader";

interface Entry {
  bytes: number;
  sha256: string;
  parts: string[];
}

const FOLDER = "/models/";
const CACHE = "toolora-models";

/** Kept on the device, so that a model is downloaded once. File names change with their contents. */
async function fetchPart(url: string, onBytes: (count: number) => void): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => null);
  const saved = await cache?.match(url).catch(() => undefined);
  if (saved) {
    const buffer = await saved.arrayBuffer();
    onBytes(buffer.byteLength);
    return buffer;
  }
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error("MODEL_DOWNLOAD");
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    onBytes(value.length);
  }
  const blob = new Blob(chunks);
  // Private windows and full disks refuse to store it. The tool still works, it just downloads again next time.
  await cache?.put(url, new Response(blob)).catch(() => {});
  return blob.arrayBuffer();
}

export async function fetchModel(names: ModelName[], report: (label: string, value?: number) => void): Promise<Uint8Array[]> {
  const response = await fetch(`${FOLDER}manifest.json`);
  if (!response.ok) throw new Error("MODEL_DOWNLOAD");
  const manifest = (await response.json()) as Record<ModelName, Entry>;
  const total = names.reduce((sum, name) => sum + manifest[name].bytes, 0);
  let received = 0;
  const label = `Getting the AI model ready (${Math.max(1, Math.round(total / 1e6))} MB, kept for next time)`;
  report(label, 0);
  return Promise.all(
    names.map(async (name) => {
      const { bytes, sha256, parts } = manifest[name];
      const buffers = await Promise.all(
        parts.map((part) =>
          fetchPart(FOLDER + part, (count) => {
            received += count;
            report(label, Math.min(1, received / total));
          }),
        ),
      );
      const model = new Uint8Array(bytes);
      let offset = 0;
      for (const buffer of buffers) {
        if (offset + buffer.byteLength > bytes) break;
        model.set(new Uint8Array(buffer), offset);
        offset += buffer.byteLength;
      }
      const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", model))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
      if (digest !== sha256) {
        const cache = await caches.open(CACHE).catch(() => null);
        await Promise.all(parts.map((part) => cache?.delete(FOLDER + part)));
        throw new Error("MODEL_DOWNLOAD");
      }
      return model;
    }),
  );
}
