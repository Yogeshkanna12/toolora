import type { PDFDocument } from "pdf-lib";
import { MESSAGES, ToolError } from "@/lib/errors";

export const loadPdfLib = () => import("pdf-lib");

/** Opens a PDF for editing, with failures turned into readable messages. */
export async function loadEditablePdf(source: Blob): Promise<PDFDocument> {
  const { PDFDocument, EncryptedPDFError } = await loadPdfLib();
  const bytes = new Uint8Array(await source.arrayBuffer());
  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    if (document.getPageCount() < 1) throw new ToolError("This PDF has no pages.");
    return document;
  } catch (error) {
    if (error instanceof ToolError) throw error;
    // pdf-lib's error classes do not survive minification, so check the text too.
    if (error instanceof EncryptedPDFError || (error instanceof Error && /encrypted/i.test(error.message))) {
      throw new ToolError(MESSAGES.password);
    }
    if (error instanceof RangeError) throw error;
    throw new ToolError(MESSAGES.corrupt);
  }
}

/** Object streams and async ticks keep output small and the page responsive. */
export async function savePdf(document: PDFDocument): Promise<Blob> {
  const bytes = await document.save({ useObjectStreams: true, objectsPerTick: 200 });
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}
