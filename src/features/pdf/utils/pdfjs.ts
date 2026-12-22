import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { LIMITS } from "@/lib/constants";
import { MESSAGES, ToolError } from "@/lib/errors";

type PdfJs = typeof import("pdfjs-dist");

let library: Promise<PdfJs> | null = null;

/** Loads PDF.js on first use. The legacy build covers older Safari versions. */
export function loadPdfjs(): Promise<PdfJs> {
  library ??= import("pdfjs-dist/legacy/build/pdf.mjs").then(
    (module) => {
      const pdfjs = module as unknown as PdfJs;
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      return pdfjs;
    },
    (error) => {
      library = null; // Allow another attempt after a network failure.
      throw error;
    },
  );
  return library;
}

/** Opens a PDF for reading. Call `closePdf` when finished to free its worker memory. */
export async function openPdf(source: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await source.arrayBuffer()),
    cMapUrl: "/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: "/pdfjs/standard_fonts/",
    wasmUrl: "/pdfjs/wasm/",
    iccUrl: "/pdfjs/iccs/",
    enableXfa: false,
    verbosity: pdfjs.VerbosityLevel.ERRORS,
  });
  try {
    const document = await task.promise;
    if (document.numPages < 1) throw new ToolError("This PDF has no pages.");
    return document;
  } catch (error) {
    void task.destroy();
    if (error instanceof ToolError) throw error;
    const name = error instanceof Error ? error.name : "";
    if (name === "PasswordException") throw new ToolError(MESSAGES.password);
    if (name === "InvalidPDFException" || name === "FormatError") throw new ToolError(MESSAGES.corrupt);
    throw error;
  }
}

export const closePdf = (document: PDFDocumentProxy | null | undefined) => {
  void document?.loadingTask.destroy();
};

export interface RenderedPage {
  canvas: HTMLCanvasElement;
  /** True when the page was drawn smaller than asked to protect memory. */
  reduced: boolean;
}

export async function renderPage(page: PDFPageProxy, requestedScale: number, signal?: AbortSignal): Promise<RenderedPage> {
  const base = page.getViewport({ scale: 1 });
  const maxScale = Math.min(Math.sqrt(LIMITS.canvasPixels / (base.width * base.height)), 8192 / Math.max(base.width, base.height));
  const scale = Math.min(requestedScale, maxScale);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const render = page.render({ canvas, viewport, background: "#ffffff" });
  const abort = () => render.cancel();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    await render.promise;
  } finally {
    signal?.removeEventListener("abort", abort);
    page.cleanup();
  }
  return { canvas, reduced: scale < requestedScale * 0.99 };
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: "image/jpeg" | "image/png", quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new ToolError(MESSAGES.memory))), type, quality);
  });
}

/** iOS keeps canvas memory until the canvas is resized to nothing. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}
