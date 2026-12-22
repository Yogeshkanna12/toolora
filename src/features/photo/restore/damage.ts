import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import type { TaskContext } from "@/lib/use-task";
import { copyCanvas } from "../size";
import type { Face } from "./faces";

/** Certainty of damage for each pixel, from 0 to 255. */
export interface DamageMap {
  width: number;
  height: number;
  values: Uint8Array;
}

/** Shorter side of the picture. Small finds long cracks, large finds hairlines and dust. */
const SIZES = [256, 384];

export async function findDamage(engine: AiEngine, view: HTMLCanvasElement, context: TaskContext): Promise<DamageMap> {
  const { width, height } = view;
  const values = new Uint8Array(width * height);
  for (const size of SIZES) {
    // Very long pictures would otherwise not fit in memory.
    const scale = Math.min(size / Math.min(width, height), (size * 2.5) / Math.max(width, height));
    const w = Math.max(16, Math.round((width * scale) / 16) * 16);
    const h = Math.max(16, Math.round((height * scale) / 16) * 16);
    const small = copyCanvas(view, w, h);
    const { data } = small.getContext("2d")!.getImageData(0, 0, w, h);
    const grey = Float32Array.from({ length: w * h }, (_, i) => (data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114) / 255);
    context.report("Looking for damage");
    const found = await engine.call("run", { model: "damage", feeds: { image: { data: grey, dims: [1, 1, h, w] } }, output: "mask" }, context, [grey.buffer]);
    // The canvas enlarges it smoothly.
    const image = new ImageData(w, h);
    for (let i = 0; i < w * h; i++) image.data[i * 4 + 3] = Number(found.data[i]) * 255;
    small.getContext("2d")!.putImageData(image, 0, 0);
    const large = createCanvas(width, height, true);
    large.context.imageSmoothingQuality = "high";
    large.context.drawImage(small, 0, 0, width, height);
    const certain = large.context.getImageData(0, 0, width, height).data;
    for (let i = 0; i < values.length; i++) values[i] = Math.max(values[i], certain[i * 4 + 3]);
    releaseCanvas(small);
    releaseCanvas(large.canvas);
  }
  return { width, height, values };
}

/** Which pixels to repair. Higher sensitivity also takes what the AI is less certain of. */
export function pickDamage({ width, height, values }: DamageMap, sensitivity: number, faces: Face[] = []): Uint8Array {
  if (!sensitivity) return new Uint8Array(values.length);
  const limit = 255 * (0.95 - sensitivity * 0.9);
  const grow = Math.max(1, Math.round(Math.min(width, height) / 300));
  // Marks reach a little past the damage, because its edges are discoloured too. Not on faces:
  // tests showed that every pixel of a nose or lip that is kept helps the face stay the same.
  const across = new Uint8Array(values.length);
  const result = new Uint8Array(values.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (values[y * width + x] <= limit) continue;
      for (let near = Math.max(0, x - grow); near <= Math.min(width - 1, x + grow); near++) across[y * width + near] = 1;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!across[y * width + x]) continue;
      for (let near = Math.max(0, y - grow); near <= Math.min(height - 1, y + grow); near++) result[near * width + x] = 1;
    }
  }
  for (const face of faces) {
    for (let y = Math.max(0, Math.floor(face.y * height)); y < Math.min(height, (face.y + face.height) * height); y++) {
      for (let x = Math.max(0, Math.floor(face.x * width)); x < Math.min(width, (face.x + face.width) * width); x++) result[y * width + x] = values[y * width + x] > limit ? 1 : 0;
    }
  }
  return result;
}

/**
 * An eye or mouth that is mostly gone would have to be invented. Those marks
 * are taken out again, so that the original stays. Returns how many there were.
 */
export function spareLostFeatures(marks: Uint8Array, width: number, height: number, faces: Face[]): number {
  let spared = 0;
  for (const { features } of faces) {
    for (const { x, y, radius } of features) {
      const inside: number[] = [];
      let marked = 0;
      for (let py = Math.max(0, Math.floor((y - radius) * height)); py < Math.min(height, (y + radius) * height); py++) {
        for (let px = Math.max(0, Math.floor(x * width - radius * height)); px < Math.min(width, x * width + radius * height); px++) {
          if (Math.hypot(px - x * width, py - y * height) > radius * height) continue;
          inside.push(py * width + px);
          marked += marks[py * width + px];
        }
      }
      if (inside.length < 12 || marked < inside.length * 0.6) continue;
      for (const at of inside) marks[at] = 0;
      spared++;
    }
  }
  return spared;
}
