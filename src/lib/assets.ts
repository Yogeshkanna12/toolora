import { assetUrl, type AssetFile } from "@/config/assets";

const CACHE = "toolora-models";
const RETRIES = [600, 2500]; // Pauses in milliseconds before trying again.

// The key is the path alone, so files that are already on a device stay valid when the host changes.
const keyOf = (path: string) => `/${path}`;

const running = new Map<string, Promise<ArrayBuffer>>();

export async function sha256(data: BufferSource): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", data))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function forget(paths: string[]) {
  const cache = await caches.open(CACHE).catch(() => null);
  await Promise.all(paths.map((path) => cache?.delete(keyOf(path))));
}

async function download(path: string, onBytes: (count: number) => void, fresh: boolean): Promise<Blob> {
  let received = 0;
  try {
    const response = await fetch(assetUrl(path), { credentials: "omit", referrerPolicy: "no-referrer", ...(fresh && { cache: "no-store" as const }) });
    if (!response.ok || !response.body) throw new Error("MODEL_DOWNLOAD");
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    const reader = response.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.length;
      onBytes(value.length);
    }
    return new Blob(chunks);
  } catch (error) {
    // The next try starts from nothing, and the progress bar with it.
    onBytes(-received);
    throw error;
  }
}

async function load(path: string, onBytes: (count: number) => void): Promise<ArrayBuffer> {
  const cache = await caches.open(CACHE).catch(() => null);
  const saved = await cache?.match(keyOf(path)).catch(() => undefined);
  if (saved) {
    const buffer = await saved.arrayBuffer();
    onBytes(buffer.byteLength);
    return buffer;
  }
  let blob: Blob | undefined;
  for (let attempt = 0; !blob; attempt++) {
    try {
      blob = await download(path, onBytes, attempt > 0);
    } catch {
      if (attempt >= RETRIES.length) throw new Error("MODEL_DOWNLOAD");
      await new Promise((resolve) => setTimeout(resolve, RETRIES[attempt]));
    }
  }
  // Private windows and full disks refuse to store it. The tool still works, it just downloads again next time.
  await cache?.put(keyOf(path), new Response(blob)).catch(() => {});
  return blob.arrayBuffer();
}

/** One file, kept on the device so that it is downloaded once. The caller checks its contents. */
export function fetchPart(path: string, onBytes: (count: number) => void = () => {}): Promise<ArrayBuffer> {
  const existing = running.get(path);
  if (existing) return existing;
  const promise = load(path, onBytes).finally(() => running.delete(path));
  running.set(path, promise);
  return promise;
}

/** One file whose size and checksum are known. */
export async function fetchAsset({ path, bytes, sha256: expected }: AssetFile): Promise<ArrayBuffer> {
  const buffer = await fetchPart(path);
  if (buffer.byteLength !== bytes || (await sha256(buffer)) !== expected) {
    await forget([path]);
    throw new Error("MODEL_DOWNLOAD");
  }
  return buffer;
}
