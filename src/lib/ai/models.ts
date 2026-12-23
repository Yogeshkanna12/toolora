import manifestFile from "../../../assets/models/manifest.json";
import { fetchPart, forget, sha256 as digestOf } from "@/lib/assets";

/** Files in assets/models. See LICENSES.md there for where each one comes from. */
export type ModelName = "cutout" | "body" | "people" | "repair" | "damage" | "grain" | "faces" | "clean" | "upscale" | "eraser" | "voice" | "speech-encoder" | "speech-decoder" | "meaning" | "reader";

interface Entry {
  bytes: number;
  sha256: string;
  parts: string[];
}

// Built into the page, so a page and its models always belong together.
const manifest: Record<ModelName, Entry> = manifestFile;

export async function fetchModel(names: ModelName[], report: (label: string, value?: number) => void): Promise<Uint8Array[]> {
  const total = names.reduce((sum, name) => sum + manifest[name].bytes, 0);
  let received = 0;
  const label = `Getting the AI model ready (${Math.max(1, Math.round(total / 1e6))} MB, kept for next time)`;
  report(label, 0);
  return Promise.all(
    names.map(async (name) => {
      const { bytes, sha256, parts } = manifest[name];
      const buffers = await Promise.all(
        parts.map((part) =>
          fetchPart(`models/${part}`, (count) => {
            received += count;
            report(label, Math.min(1, Math.max(0, received / total)));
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
      if ((await digestOf(model)) !== sha256) {
        await forget(parts.map((part) => `models/${part}`));
        throw new Error("MODEL_DOWNLOAD");
      }
      return model;
    }),
  );
}
