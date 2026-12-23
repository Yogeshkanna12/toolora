import { askFile } from "@/features/assistant/client";
import { closePdf, openPdf, renderPage } from "@/features/pdf/utils/pdfjs";
import { canvasToBlob, createCanvas, releaseCanvas } from "@/lib/canvas";
import { LIMITS } from "@/lib/constants";
import { throwIfAborted, ToolError } from "@/lib/errors";
import { openImage } from "@/lib/image-info";
import type { TaskContext } from "@/lib/use-task";
import { NO_TEXT, UNREADABLE, UPLOAD } from "./protocol";

/** Large enough for small handwriting. */
const LONGEST = 1800;

export interface Page {
  id: number;
  name: string;
  image: Blob;
  /** Why the result may be poor. */
  warning: string | null;
}

let next = 0;

/** A clean JPEG of the page. Drawing it anew leaves out the place and camera details of a photo. */
async function toPage(name: string, source: CanvasImageSource, width: number, height: number, turns = 0): Promise<Page> {
  const scale = Math.min(1, LONGEST / Math.max(width, height));
  const [w, h] = [Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale))];
  const { canvas, context } = createCanvas(turns % 2 ? h : w, turns % 2 ? w : h);
  try {
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((turns * Math.PI) / 2);
    context.imageSmoothingQuality = "high";
    context.drawImage(source, -w / 2, -h / 2, w, h);
    const warning = judge(canvas, Math.min(width, height));
    let image = await canvasToBlob(canvas, "image/jpeg", 0.85);
    if (image.size > UPLOAD.image.bytes) image = await canvasToBlob(canvas, "image/jpeg", 0.6);
    if (image.size > UPLOAD.image.bytes) throw new ToolError("This page has too much fine detail to send. Take the photo from a little further away.");
    return { id: next++, name, image, warning };
  } finally {
    releaseCanvas(canvas);
  }
}

/** Looks for the usual problems of photos: too small, too dark, too pale or out of focus. */
function judge(canvas: HTMLCanvasElement, shortSide: number): string | null {
  if (shortSide < 450) return "This picture is small, so words may be misread.";
  const width = 400;
  const height = Math.max(1, Math.round((canvas.height / canvas.width) * width));
  const { canvas: small, context } = createCanvas(width, height);
  context.drawImage(canvas, 0, 0, width, height);
  const { data } = context.getImageData(0, 0, width, height);
  releaseCanvas(small);
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = 0.3 * data[i * 4] + 0.59 * data[i * 4 + 1] + 0.11 * data[i * 4 + 2];
  const sorted = grey.slice().sort();
  const [dark, light] = [sorted[Math.floor(sorted.length * 0.02)], sorted[Math.floor(sorted.length * 0.9)]];
  if (light < 70) return "This picture is very dark, so words may be misread. A photo in daylight works better.";
  if (light - dark < 25) return "The writing hardly stands out from the paper, so words may be misread.";
  let sharpest = 0;
  for (let y = 0; y < height; y++) for (let x = 1; x < width; x++) sharpest = Math.max(sharpest, Math.abs(grey[y * width + x] - grey[y * width + x - 1]));
  return sharpest < (light - dark) * 0.18 ? "This picture looks out of focus, so words may be misread." : null;
}

/** Makes pages of photos and PDFs, on this device. `room` is how many more fit. */
export async function openPages(files: File[], room: number, context: TaskContext): Promise<{ pages: Page[]; problems: string[] }> {
  const pages: Page[] = [];
  const problems: string[] = [];
  for (const file of files) {
    throwIfAborted(context.signal);
    context.report(`Opening ${file.name}`);
    try {
      if (!file.name.toLowerCase().endsWith(".pdf")) {
        if (pages.length >= room) {
          problems.push(`${file.name}: the limit is ${LIMITS.maxPages} pages at a time, so it was not added.`);
          continue;
        }
        const { bitmap } = await openImage(file);
        pages.push(await toPage(file.name, bitmap, bitmap.width, bitmap.height));
        bitmap.close();
        continue;
      }
      const document = await openPdf(file);
      try {
        const count = Math.min(document.numPages, room - pages.length);
        if (count < document.numPages) problems.push(`${file.name}: the limit is ${LIMITS.maxPages} pages at a time, so ${count ? `only its first ${count === 1 ? "page was" : `${count} pages were`} added` : "it was not added"}.`);
        for (let number = 1; number <= count; number++) {
          throwIfAborted(context.signal);
          context.report(`Opening page ${number} of ${count}`, (number - 1) / count);
          const page = await document.getPage(number);
          const size = page.getViewport({ scale: 1 });
          const { canvas } = await renderPage(page, LONGEST / Math.max(size.width, size.height), context.signal);
          pages.push(await toPage(document.numPages > 1 ? `${file.name}, page ${number}` : file.name, canvas, canvas.width, canvas.height));
          releaseCanvas(canvas);
        }
      } finally {
        closePdf(document);
      }
    } catch (error) {
      throwIfAborted(context.signal);
      problems.push(`${file.name}: ${error instanceof ToolError ? error.message : "this file could not be opened. It may be damaged."}`);
    }
  }
  return { pages, problems };
}

export async function turnPage(page: Page): Promise<Page> {
  const bitmap = await createImageBitmap(page.image);
  const turned = await toPage(page.name, bitmap, bitmap.width, bitmap.height, 1);
  bitmap.close();
  return { ...turned, id: page.id, warning: page.warning };
}

export interface Reading {
  text: string;
  note: string | null;
}

/** Has one page read. An empty page is an answer too. */
export async function readPage(page: Page, context: TaskContext): Promise<Reading> {
  const { text, cut } = await askFile("image", page.image, context);
  const tidy = text.replace(/^```\w*\n?|\n?```\s*$/g, "").replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!tidy || tidy.replace(/[.\s]+$/, "").toLowerCase() === NO_TEXT) return { text: "", note: "No readable text was found on this page. Try a sharper photo in good light, taken straight from above." };
  // Stuck on one line, as models do on pages they cannot read.
  const lines = tidy.split("\n").filter((line) => line.trim());
  if (lines.length > 12 && new Set(lines).size < lines.length / 4) return { text: "", note: "This page could not be read. Try a sharper photo in good light, taken straight from above." };
  return { text: tidy, note: cut ? "This page is very full. Its last lines are missing." : null };
}

export interface Doubt {
  start: number;
  end: number;
  /** The guessed word, or null when nothing could be read. */
  guess: string | null;
}

/** The marks for uncertain words, where they are in the text now. */
export function findDoubts(text: string): Doubt[] {
  return [...text.matchAll(/\[([^\][\n]{1,80})\?\]|\[(?:unreadable|illegible)\]/gi)].map((match) => ({ start: match.index, end: match.index + match[0].length, guess: match[1]?.trim() ?? null }));
}

export { UNREADABLE };
