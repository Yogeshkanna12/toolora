import type { PDFDocumentProxy } from "pdfjs-dist";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import type { OutputFile } from "@/lib/zip";
import { canvasToBlob, releaseCanvas } from "@/lib/canvas";
import { renderPage } from "../utils/pdfjs";

export type JpgQuality = "standard" | "high" | "maximum";

export const JPG_QUALITY: Record<JpgQuality, { dpi: number; quality: number }> = {
  standard: { dpi: 110, quality: 0.8 },
  high: { dpi: 200, quality: 0.9 },
  maximum: { dpi: 300, quality: 0.95 },
};

export interface PageImage extends OutputFile {
  page: number;
  width: number;
  height: number;
  reduced: boolean;
}

export async function pdfToJpg(
  document: PDFDocumentProxy,
  pages: number[],
  level: JpgQuality,
  name: string,
  { report, signal }: TaskContext,
): Promise<PageImage[]> {
  const { dpi, quality } = JPG_QUALITY[level];
  const digits = String(document.numPages).length;
  const images: PageImage[] = [];
  for (const [index, number] of pages.entries()) {
    throwIfAborted(signal);
    report(`Converting page ${index + 1} of ${pages.length}`, index / pages.length);
    const page = await document.getPage(number);
    const { canvas, reduced } = await renderPage(page, dpi / 72, signal);
    const { width, height } = canvas;
    const blob = await canvasToBlob(canvas, "image/jpeg", quality);
    releaseCanvas(canvas);
    images.push({ page: number, width, height, reduced, blob, name: `${name}-page-${String(number).padStart(digits, "0")}.jpg` });
  }
  return images;
}
