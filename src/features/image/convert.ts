import { releaseCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/download";
import { openImage, type ImageFormat } from "@/lib/image-info";
import { drawImage, encode, fillBehind, hasTransparency } from "./render";
import { FORMATS, type ImageResult } from "./types";

export type ConvertQuality = "high" | "small";
const QUALITY: Record<ConvertQuality, number> = { high: 0.92, small: 0.75 };

export async function convertImage(file: File, format: ImageFormat, quality: ConvertQuality): Promise<ImageResult> {
  const { bitmap, info } = await openImage(file);
  try {
    const size = { width: info.width, height: info.height };
    const base = { source: file, sourceSize: size, ...size };
    if (info.format === format) {
      return { ...base, name: `${baseName(file.name)}.${format}`, blob: file, kept: `Already ${FORMATS[format].label}`, notes: [] };
    }
    const canvas = drawImage(bitmap, size);
    const notes: string[] = [];
    if (format === "jpg" && info.format !== "jpg" && hasTransparency(canvas)) {
      fillBehind(canvas);
      notes.push("Transparent areas are now white");
    }
    const blob = await encode(canvas, format, QUALITY[quality]);
    releaseCanvas(canvas);
    return { ...base, name: `${baseName(file.name)}.${format}`, blob, notes };
  } finally {
    bitmap.close();
  }
}
