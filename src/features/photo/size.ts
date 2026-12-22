import { drawImage } from "@/features/image/render";
import { createCanvas } from "@/lib/canvas";

/** The canvas itself when it is small enough, otherwise a smaller copy. */
export async function limitPixels(source: HTMLCanvasElement, pixels: number): Promise<HTMLCanvasElement> {
  const scale = Math.sqrt(pixels / (source.width * source.height));
  if (scale >= 1) return source;
  const bitmap = await createImageBitmap(source);
  const canvas = drawImage(bitmap, { width: Math.max(1, Math.round(source.width * scale)), height: Math.max(1, Math.round(source.height * scale)) });
  bitmap.close();
  return canvas;
}

export function copyCanvas(source: HTMLCanvasElement, width = source.width, height = source.height): HTMLCanvasElement {
  const { canvas, context } = createCanvas(width, height, true);
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  return canvas;
}

/** Lays `top` over `base` at the given strength. */
export function blend(base: HTMLCanvasElement, top: HTMLCanvasElement, strength: number): HTMLCanvasElement {
  const canvas = copyCanvas(base);
  const context = canvas.getContext("2d")!;
  context.globalAlpha = strength;
  context.imageSmoothingQuality = "high";
  context.drawImage(top, 0, 0, canvas.width, canvas.height);
  context.globalAlpha = 1;
  return canvas;
}
