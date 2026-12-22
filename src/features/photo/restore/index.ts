import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { isPainted } from "../components/MaskEditor";
import { copyCanvas, limitPixels } from "../size";
import { redraw } from "../tiles";
import { drawFaces, type Face } from "./faces";
import { removeGrain } from "./grain";
import { mixStrip, suggestNoise, type Settings, type Strips } from "./mix";
import { repairDamage } from "./repair";
import { measureTone, type Tone } from "./tone";

/** How much of a large photo the AI looks at for grain and sharpness. */
export const WORK_PIXELS = { quick: 700_000, fine: 2_500_000 } as const;

/** Everything the AI made of a photo. The settings only decide how much of it is used. */
export interface Layers {
  repaired: HTMLCanvasElement;
  worked: HTMLCanvasElement;
  quiet: HTMLCanvasElement;
  sharp: HTMLCanvasElement;
  faces: HTMLCanvasElement;
  tone: Tone;
  noise: number;
}

const names = ["repaired", "worked", "quiet", "sharp", "faces"] as const;

export function releaseLayers(layers: Layers): void {
  for (const name of names) releaseCanvas(layers[name]);
}

const read = (canvas: HTMLCanvasElement) => canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);

export async function makeLayers(engine: AiEngine, source: HTMLCanvasElement, marks: HTMLCanvasElement, faces: Face[], detail: keyof typeof WORK_PIXELS, context: TaskContext): Promise<Layers> {
  const made: HTMLCanvasElement[] = [];
  const keep = (canvas: HTMLCanvasElement) => {
    made.push(canvas);
    return canvas;
  };
  try {
    const repaired = keep(isPainted(marks) ? await repairDamage(engine, source, marks, context) : copyCanvas(source));
    const limited = await limitPixels(repaired, WORK_PIXELS[detail]);
    const worked = keep(limited === repaired ? copyCanvas(repaired) : limited);
    const quiet = keep(await removeGrain(engine, worked, context));
    const sharp = keep(await redraw(engine, "clean", quiet, 1, context));
    throwIfAborted(context.signal);
    const view = copyCanvas(quiet, Math.max(1, Math.round((quiet.width * 512) / Math.max(quiet.width, quiet.height))), Math.max(1, Math.round((quiet.height * 512) / Math.max(quiet.width, quiet.height))));
    // The grain model answers without transparency, so take that from the photo.
    const look = view.getContext("2d")!;
    look.globalCompositeOperation = "destination-in";
    look.drawImage(source, 0, 0, view.width, view.height);
    const tone = measureTone(read(view));
    releaseCanvas(view);
    const shrink = Math.min(1, 512 / Math.max(source.width, source.height));
    return { repaired, worked, quiet, sharp, faces: drawFaces(faces, Math.max(1, Math.round(source.width * shrink)), Math.max(1, Math.round(source.height * shrink))), tone, noise: suggestNoise(read(worked).data, read(quiet).data) };
  } catch (cause) {
    made.forEach(releaseCanvas);
    throw cause;
  }
}

/** Draws rows `y` to `y + rows` of a picture that is `height` tall in full. */
function readStrip(source: HTMLCanvasElement, width: number, height: number, y: number, rows: number, reuse: HTMLCanvasElement): Uint8ClampedArray {
  const context = reuse.getContext("2d")!;
  context.clearRect(0, 0, width, rows);
  context.imageSmoothingQuality = "high";
  if (source.width === width && source.height === height) context.drawImage(source, 0, -y);
  else context.drawImage(source, 0, -y, width, height);
  return context.getImageData(0, 0, width, rows).data;
}

function readStrips(original: HTMLCanvasElement, layers: Layers, width: number, height: number, y: number, rows: number, reuse: HTMLCanvasElement): Strips {
  const of = (source: HTMLCanvasElement) => readStrip(source, width, height, y, rows, reuse);
  return { original: of(original), repaired: of(layers.repaired), worked: of(layers.worked), quiet: of(layers.quiet), sharp: of(layers.sharp), faces: of(layers.faces) };
}

/** The finished photo at full size. In strips, so that a very large scan does not need several times its own memory. */
export function finish(original: HTMLCanvasElement, layers: Layers, settings: Settings): HTMLCanvasElement {
  const { width, height } = original;
  const { canvas, context } = createCanvas(width, height, true);
  const reuse = createCanvas(width, Math.min(256, height), true).canvas;
  for (let y = 0; y < height; y += 256) {
    const rows = Math.min(256, height - y);
    const strip = new ImageData(width, rows);
    mixStrip(readStrips(original, layers, width, height, y, rows, reuse), layers.tone, settings, { y, width, height }, strip.data);
    context.putImageData(strip, 0, y);
  }
  releaseCanvas(reuse);
  return canvas;
}

/** A smaller version that is quick enough to follow a slider. */
export function preparePreview(original: HTMLCanvasElement, layers: Layers, longest = 1400) {
  const scale = Math.min(1, longest / Math.max(original.width, original.height));
  const width = Math.max(1, Math.round(original.width * scale));
  const height = Math.max(1, Math.round(original.height * scale));
  const reuse = createCanvas(width, height, true).canvas;
  const strips = readStrips(original, layers, width, height, 0, height, reuse);
  releaseCanvas(reuse);
  return {
    width,
    height,
    original: strips.original,
    draw(target: HTMLCanvasElement, settings: Settings) {
      const image = new ImageData(width, height);
      mixStrip(strips, layers.tone, settings, { y: 0, width, height }, image.data);
      target.getContext("2d")!.putImageData(image, 0, 0);
    },
  };
}

export type Preview = ReturnType<typeof preparePreview>;
