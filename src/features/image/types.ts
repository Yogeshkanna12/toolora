import type { ImageFormat } from "@/lib/image-info";
import type { OutputFile } from "@/lib/zip";

export interface ImageSize {
  width: number;
  height: number;
}

/** What one image became. */
export interface ImageResult extends OutputFile, ImageSize {
  source: File;
  sourceSize: ImageSize;
  /** Set when the original was passed through untouched, with the reason. */
  kept?: string;
  notes: string[];
}

export type ImageJob = (file: File, signal: AbortSignal) => Promise<ImageResult>;

export const FORMATS: Record<ImageFormat, { label: string; mime: "image/jpeg" | "image/png" | "image/webp" }> = {
  jpg: { label: "JPG", mime: "image/jpeg" },
  png: { label: "PNG", mime: "image/png" },
  webp: { label: "WebP", mime: "image/webp" },
};
