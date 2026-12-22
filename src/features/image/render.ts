import { canvasToBlob, createCanvas, releaseCanvas } from "@/lib/canvas";
import { ToolError } from "@/lib/errors";
import type { ImageFormat } from "@/lib/image-info";
import { FORMATS, type ImageSize } from "./types";

export interface Crop extends ImageSize {
  x: number;
  y: number;
}

/**
 * Draws an image at a new size. Large reductions go in halves, because some
 * browsers skip pixels when shrinking further than that in one step.
 */
export function drawImage(bitmap: ImageBitmap, size: ImageSize, crop: Crop = { x: 0, y: 0, width: bitmap.width, height: bitmap.height }): HTMLCanvasElement {
  let source: CanvasImageSource = bitmap;
  let from = crop;
  for (;;) {
    const width = Math.max(size.width, Math.ceil(from.width / 2));
    const height = Math.max(size.height, Math.ceil(from.height / 2));
    const last = width === size.width && height === size.height;
    const { canvas, context } = createCanvas(width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, from.x, from.y, from.width, from.height, 0, 0, width, height);
    if (source instanceof HTMLCanvasElement) releaseCanvas(source);
    if (last) return canvas;
    source = canvas;
    from = { x: 0, y: 0, width, height };
  }
}

/** JPG has no transparency, so see-through areas become white rather than black. */
export function fillBehind(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d")!;
  context.save();
  context.globalCompositeOperation = "destination-over";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.restore();
}

export function hasTransparency(canvas: HTMLCanvasElement): boolean {
  const context = canvas.getContext("2d")!;
  // In strips, so that a large image is never copied whole.
  for (let y = 0; y < canvas.height; y += 256) {
    const { data } = context.getImageData(0, y, canvas.width, Math.min(256, canvas.height - y));
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) return true;
  }
  return false;
}

export async function encode(canvas: HTMLCanvasElement, format: ImageFormat, quality?: number): Promise<Blob> {
  const { mime } = FORMATS[format];
  const blob = await canvasToBlob(canvas, mime, quality);
  if (blob.type !== mime) {
    throw new ToolError("This browser cannot create WebP images. Use Chrome, Edge or Firefox, or convert the image to JPG.");
  }
  return blob;
}
