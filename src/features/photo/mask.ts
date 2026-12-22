import { createCanvas } from "@/lib/canvas";
import { maskSize } from "./components/MaskEditor";
import type { Photo } from "./use-photo";

const masks = new WeakMap<Photo, HTMLCanvasElement>();

/** The marks that belong to a photo. They go when the photo does. */
export function maskFor(photo: Photo): HTMLCanvasElement {
  let mask = masks.get(photo);
  if (!mask) {
    const { width, height } = maskSize(photo);
    mask = createCanvas(width, height, true).canvas;
    masks.set(photo, mask);
  }
  return mask;
}

/** The marks at the photo's full size. The caller releases the canvas. */
export function fullMask(photo: Photo): HTMLCanvasElement {
  const { canvas, context } = createCanvas(photo.width, photo.height, true);
  context.imageSmoothingQuality = "high";
  context.drawImage(maskFor(photo), 0, 0, photo.width, photo.height);
  return canvas;
}
