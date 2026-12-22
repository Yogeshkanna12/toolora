import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas } from "@/lib/canvas";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";

const TILE = 256;
/** Tiles overlap, because the model needs to see past an edge to draw it well. */
const EDGE = 12;

/** Colours only, from 0 to 1, one channel after another. */
export function toTensor({ data, width, height }: ImageData): Float32Array {
  const size = width * height;
  const result = new Float32Array(size * 3);
  for (let i = 0; i < size; i++) for (let c = 0; c < 3; c++) result[c * size + i] = data[i * 4 + c] / 255;
  return result;
}

export const minutes = (seconds: number) => (seconds < 90 ? `${Math.max(5, Math.round(seconds / 5) * 5)} seconds` : `${Math.round(seconds / 60)} minutes`);

/**
 * Runs a picture through the detail model piece by piece, and draws it at
 * `scale` times its size. The time left is measured, not guessed.
 */
export async function redraw(engine: AiEngine, model: "clean" | "upscale", source: HTMLCanvasElement, scale: 1 | 2 | 4, context: TaskContext): Promise<HTMLCanvasElement> {
  const { width, height } = source;
  const from = source.getContext("2d")!;
  const { canvas, context: to } = createCanvas(width * scale, height * scale, true);
  const columns = Math.ceil(width / TILE);
  const rows = Math.ceil(height / TILE);
  const total = columns * rows;
  let started = 0;
  for (let index = 0; index < total; index++) {
    throwIfAborted(context.signal);
    const x = (index % columns) * TILE;
    const y = Math.floor(index / columns) * TILE;
    const w = Math.min(TILE, width - x);
    const h = Math.min(TILE, height - y);
    const left = Math.min(x, EDGE);
    const top = Math.min(y, EDGE);
    const wide = Math.min(w + left + EDGE, width - x + left);
    const tall = Math.min(h + top + EDGE, height - y + top);
    const image = toTensor(from.getImageData(x - left, y - top, wide, tall));
    const { data } = await engine.call("run", { model, feeds: { image: { data: image, dims: [1, 3, tall, wide] } }, output: `x${scale}` }, context, [image.buffer]);
    const tile = new ImageData(w * scale, h * scale);
    const plane = wide * scale * tall * scale;
    for (let ty = 0; ty < h * scale; ty++) {
      for (let tx = 0; tx < w * scale; tx++) {
        const at = (ty + top * scale) * wide * scale + tx + left * scale;
        const out = (ty * w * scale + tx) * 4;
        for (let c = 0; c < 3; c++) tile.data[out + c] = Number(data[c * plane + at]) * 255 + 0.5;
        tile.data[out + 3] = 255;
      }
    }
    to.putImageData(tile, x * scale, y * scale);
    // The first piece includes starting the model, so time is counted from the second.
    if (index === 0) started = performance.now();
    const left_ = index ? ((performance.now() - started) / index / 1000) * (total - index - 1) : 0;
    context.report(left_ > 8 ? `Redrawing detail, about ${minutes(left_)} left` : "Redrawing detail", (index + 1) / total);
  }
  return canvas;
}

/** Gives a redrawn picture the see-through areas of its original. */
export function copyAlpha(from: HTMLCanvasElement, to: HTMLCanvasElement): void {
  const context = to.getContext("2d")!;
  context.save();
  context.globalCompositeOperation = "destination-in";
  context.imageSmoothingQuality = "high";
  context.drawImage(from, 0, 0, to.width, to.height);
  context.restore();
}
