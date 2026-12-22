import { releaseCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/download";
import { throwIfAborted, ToolError } from "@/lib/errors";
import { openImage, type ImageFormat } from "@/lib/image-info";
import { writeIndexedPng } from "./indexed-png";
import { quantize } from "./quantize";
import { drawImage, encode } from "./render";
import type { ImageResult, ImageSize } from "./types";

export type CompressionLevel = "light" | "balanced" | "strong";
export type CompressionGoal = { level: CompressionLevel } | { maxBytes: number };

/** JPG and WebP lose fine detail; PNG loses colours. */
const LEVELS: Record<CompressionLevel, { quality: number; colours: number }> = {
  light: { quality: 0.85, colours: 256 },
  balanced: { quality: 0.72, colours: 160 },
  strong: { quality: 0.5, colours: 64 },
};

/** Below this, blocks and smears are plain to see, so the image is made smaller instead. */
const LOWEST_QUALITY = 0.45;
const HIGHEST_QUALITY = 0.92;
const COLOUR_STEPS = [256, 128, 64, 32];
const SMALLEST_SIDE = 16;

export async function compressImage(file: File, goal: CompressionGoal, signal: AbortSignal): Promise<ImageResult> {
  const { bitmap, info } = await openImage(file);
  try {
    const sourceSize = { width: info.width, height: info.height };
    const original = { name: file.name, blob: file, ...sourceSize, source: file, sourceSize, notes: [] };
    if ("maxBytes" in goal && file.size <= goal.maxBytes) return { ...original, kept: "Already under your limit" };

    const { blob, size } = "maxBytes" in goal
      ? await fitBytes(bitmap, info.format, goal.maxBytes, signal)
      : { blob: await atLevel(bitmap, info.format, goal.level, signal), size: sourceSize };
    if (!("maxBytes" in goal) && blob.size > file.size * 0.98) return { ...original, kept: "Already compact" };

    const smaller = size.width !== info.width;
    return {
      ...original,
      name: `${baseName(file.name)}-compressed.${info.format}`,
      blob,
      ...size,
      notes: smaller ? ["Made smaller in pixels to reach your limit"] : [],
    };
  } finally {
    bitmap.close();
  }
}

async function atLevel(bitmap: ImageBitmap, format: ImageFormat, level: CompressionLevel, signal: AbortSignal): Promise<Blob> {
  const canvas = drawImage(bitmap, bitmap);
  try {
    const { quality, colours } = LEVELS[level];
    return format === "png" ? await smallestPng(canvas, colours, signal) : await encode(canvas, format, quality);
  } finally {
    releaseCanvas(canvas);
  }
}

/** A palette usually wins, but some photos and gradients are smaller without one. */
async function smallestPng(canvas: HTMLCanvasElement, colours: number, signal: AbortSignal): Promise<Blob> {
  const { width, height } = canvas;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height);
  const indexed = await writeIndexedPng(await quantize(pixels.data, width, height, colours, signal), width, height);
  const lossless = await encode(canvas, "png");
  return lossless.size <= indexed.size ? lossless : indexed;
}

/** Finds the best-looking version that fits, giving up pixels only when quality alone is not enough. */
async function fitBytes(bitmap: ImageBitmap, format: ImageFormat, maxBytes: number, signal: AbortSignal): Promise<{ blob: Blob; size: ImageSize }> {
  let scale = 1;
  for (;;) {
    throwIfAborted(signal);
    const size = { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) };
    if (scale < 1 && Math.max(size.width, size.height) < SMALLEST_SIDE) break;
    const canvas = drawImage(bitmap, size);
    let closest: Blob;
    try {
      const found = format === "png" ? await bestPng(canvas, maxBytes, signal) : await bestQuality(canvas, format, maxBytes, signal);
      if (found.size <= maxBytes) return { blob: found, size };
      closest = found;
    } finally {
      releaseCanvas(canvas);
    }
    // File size follows area, so this usually lands within one or two tries.
    scale *= Math.min(0.9, Math.max(0.3, Math.sqrt(maxBytes / closest.size) * 0.97));
  }
  throw new ToolError("This image cannot be made that small. Try a higher limit.");
}

/** Returns the smallest attempt when none fits. */
async function bestPng(canvas: HTMLCanvasElement, maxBytes: number, signal: AbortSignal): Promise<Blob> {
  const lossless = await encode(canvas, "png");
  if (lossless.size <= maxBytes) return lossless;
  const { width, height } = canvas;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, width, height);
  let smallest = lossless;
  for (const colours of COLOUR_STEPS) {
    const blob = await writeIndexedPng(await quantize(pixels.data, width, height, colours, signal), width, height);
    if (blob.size < smallest.size) smallest = blob;
    if (blob.size <= maxBytes) return blob;
    // Fewer colours rarely save more than two thirds, so do not try them all in vain.
    if (blob.size > maxBytes * 3) break;
  }
  return smallest;
}

async function bestQuality(canvas: HTMLCanvasElement, format: ImageFormat, maxBytes: number, signal: AbortSignal): Promise<Blob> {
  let best = await encode(canvas, format, LOWEST_QUALITY);
  if (best.size > maxBytes) return best;
  let low = LOWEST_QUALITY;
  let high = HIGHEST_QUALITY;
  for (let step = 0; step < 6; step++) {
    throwIfAborted(signal);
    const quality = step === 0 ? high : (low + high) / 2;
    const blob = await encode(canvas, format, quality);
    if (blob.size <= maxBytes) {
      best = blob;
      low = quality;
      if (step === 0) break;
    } else {
      high = quality;
    }
  }
  return best;
}
