import { releaseCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/download";
import { openImage } from "@/lib/image-info";
import { drawImage, encode, type Crop } from "./render";
import type { ImageResult, ImageSize } from "./types";

export type ResizeOptions =
  | { mode: "percent"; percent: number }
  /** Leave one side out to follow the image's proportions. */
  | { mode: "pixels"; width: number | null; height: number | null; fit: "inside" | "crop" };

export const MAX_SIDE = 12_000;
const QUALITY = 0.9;

/** Works out the new size, and which part of the image to use. */
export function planResize(image: ImageSize, options: ResizeOptions): ImageSize & { crop: Crop } {
  const whole = { x: 0, y: 0, ...image };
  const scaled = (scale: number) => ({
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(image.height * scale)),
    crop: whole,
  });
  if (options.mode === "percent") return scaled(options.percent / 100);
  const { width, height, fit } = options;
  if (width === null && height === null) return scaled(1);
  if (width === null) return { ...scaled(height! / image.height), height: height! };
  if (height === null) return { ...scaled(width / image.width), width };
  if (fit === "inside") return scaled(Math.min(width / image.width, height / image.height));
  // Cut the longer sides evenly until the shape matches.
  const scale = Math.max(width / image.width, height / image.height);
  const cropWidth = Math.min(image.width, width / scale);
  const cropHeight = Math.min(image.height, height / scale);
  return {
    width,
    height,
    crop: { x: (image.width - cropWidth) / 2, y: (image.height - cropHeight) / 2, width: cropWidth, height: cropHeight },
  };
}

export async function resizeImage(file: File, options: ResizeOptions): Promise<ImageResult> {
  const { bitmap, info } = await openImage(file);
  try {
    const sourceSize = { width: info.width, height: info.height };
    const { width, height, crop } = planResize(sourceSize, options);
    const base = { source: file, sourceSize, width, height };
    if (width === info.width && height === info.height) {
      return { ...base, name: file.name, blob: file, kept: "Already this size", notes: [] };
    }
    const canvas = drawImage(bitmap, { width, height }, crop);
    const blob = await encode(canvas, info.format, QUALITY);
    releaseCanvas(canvas);
    const enlarged = width > crop.width * 1.01;
    return {
      ...base,
      name: `${baseName(file.name)}-${width}x${height}.${info.format}`,
      blob,
      notes: enlarged ? ["Larger than the original, so it may look soft"] : [],
    };
  } finally {
    bitmap.close();
  }
}
