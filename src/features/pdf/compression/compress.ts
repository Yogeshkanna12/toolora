import type { PDFDocument } from "pdf-lib";
import { MESSAGES, throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { loadEditablePdf, loadPdfLib, savePdf } from "../utils/pdf-lib";
import { closePdf, openPdf } from "../utils/pdfjs";
import { COMPRESSION, encodeImage, findImages, isWorthReplacing, replaceImage, type CompressionLevel } from "./images";
import { optimiseStructure } from "./structure";

export interface Analysis {
  pages: number;
  imageCount: number;
  /** Share of the file taken by images this tool can re-encode, from 0 to 1. */
  imageShare: number;
  signed: boolean;
  estimates: Record<CompressionLevel, number>;
}

export interface CompressionResult {
  /** Null when no smaller version could be made. */
  blob: Blob | null;
  finalSize: number;
  imagesReduced: number;
  imageCount: number;
}

/** How many of the largest images are test-encoded for the estimate. */
const SAMPLES = 4;

function longestPageInches(document: PDFDocument): number {
  return Math.max(...document.getPages().map((page) => Math.max(page.getWidth(), page.getHeight()))) / 72;
}

async function isSigned(document: PDFDocument): Promise<boolean> {
  const { PDFName, PDFDict, PDFNumber } = await loadPdfLib();
  const form = document.catalog.lookup(PDFName.of("AcroForm"));
  const flags = form instanceof PDFDict ? form.lookup(PDFName.of("SigFlags")) : undefined;
  return flags instanceof PDFNumber && (flags.asNumber() & 1) === 1;
}

/**
 * Measures the file instead of guessing: the lossless clean-up is really run,
 * and the largest images are really encoded at each level.
 */
export async function analysePdf(file: File, { report, signal }: TaskContext): Promise<Analysis> {
  const lib = await loadPdfLib();
  report("Reading the PDF");
  const document = await loadEditablePdf(file);
  const signed = await isSigned(document);
  const pages = document.getPageCount();
  throwIfAborted(signal);
  report("Checking the file structure");
  await optimiseStructure(document, lib);
  const structural = (await savePdf(document)).size;

  const { candidates, total } = findImages(document, lib);
  const sorted = candidates.sort((a, b) => b.stream.contents.length - a.stream.contents.length);
  const samples = sorted.slice(0, SAMPLES);
  const size = (images: typeof sorted) => images.reduce((sum, image) => sum + image.stream.contents.length, 0);
  const imageBytes = size(sorted);
  const sampleBytes = size(samples);
  const inches = longestPageInches(document);

  const levels = Object.keys(COMPRESSION) as CompressionLevel[];
  const estimates = {} as Record<CompressionLevel, number>;
  let step = 0;
  for (const level of levels) {
    const { dpi, quality } = COMPRESSION[level];
    let saved = 0;
    for (const image of samples) {
      throwIfAborted(signal);
      report("Test-compressing images", step++ / (levels.length * samples.length));
      const encoded = await encodeImage(image, inches * dpi, quality, lib);
      if (encoded && isWorthReplacing(image, encoded)) saved += image.stream.contents.length - encoded.bytes.length;
    }
    const ratio = sampleBytes ? saved / sampleBytes : 0;
    estimates[level] = Math.min(file.size, Math.round(structural - imageBytes * ratio));
  }
  return { pages, imageCount: total, imageShare: Math.min(1, imageBytes / file.size), signed, estimates };
}

export async function compressPdf(file: File, level: CompressionLevel, { report, signal }: TaskContext): Promise<CompressionResult> {
  const lib = await loadPdfLib();
  report("Reading the PDF");
  const document = await loadEditablePdf(file);
  const pages = document.getPageCount();
  await optimiseStructure(document, lib);

  const { candidates, total } = findImages(document, lib);
  const { dpi, quality } = COMPRESSION[level];
  const maxSide = longestPageInches(document) * dpi;
  let imagesReduced = 0;
  for (const [index, image] of candidates.entries()) {
    throwIfAborted(signal);
    report(`Compressing image ${index + 1} of ${candidates.length}`, index / candidates.length);
    const encoded = await encodeImage(image, maxSide, quality, lib);
    if (encoded && isWorthReplacing(image, encoded)) {
      replaceImage(document, image, encoded, lib);
      imagesReduced += 1;
    }
  }
  throwIfAborted(signal);
  report("Writing the PDF");
  const blob = await savePdf(document);
  if (blob.size >= file.size * 0.99) {
    return { blob: null, finalSize: file.size, imagesReduced: 0, imageCount: total };
  }

  // Never hand over a file that a reader cannot open.
  report("Checking the result");
  const check = await openPdf(blob).catch(() => null);
  const intact = check?.numPages === pages;
  closePdf(check);
  if (!intact) throw new ToolError(`The compressed copy did not pass a final check, so it was discarded. Your original is unchanged. ${MESSAGES.corrupt}`);
  return { blob, finalSize: blob.size, imagesReduced, imageCount: total };
}
