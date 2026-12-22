import type { PDFDocument } from "pdf-lib";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import type { OutputFile } from "@/lib/zip";
import { formatPageRanges } from "../utils/page-ranges";
import { loadEditablePdf, loadPdfLib, savePdf } from "../utils/pdf-lib";

async function pick(source: PDFDocument, pages: number[]): Promise<Blob> {
  const { PDFDocument } = await loadPdfLib();
  const output = await PDFDocument.create();
  const copies = await output.copyPages(source, pages.map((page) => page - 1));
  copies.forEach((page) => output.addPage(page));
  return savePdf(output);
}

/** Writes one PDF for each group of 1-based page numbers. */
export async function splitPdf(file: File, groups: number[][], name: string, { report, signal }: TaskContext): Promise<OutputFile[]> {
  report("Reading the PDF");
  const source = await loadEditablePdf(file);
  const used = new Map<string, number>();
  const outputs: OutputFile[] = [];
  for (const [index, pages] of groups.entries()) {
    throwIfAborted(signal);
    report(groups.length === 1 ? "Copying pages" : `Writing file ${index + 1} of ${groups.length}`, groups.length === 1 ? undefined : index / groups.length);
    const range = formatPageRanges(pages).replaceAll(", ", "_");
    // Long selections would make unusable file names.
    let label = range.length > 40 ? "selected-pages" : `${pages.length === 1 ? "page" : "pages"}-${range}`;
    const repeats = used.get(label) ?? 0;
    used.set(label, repeats + 1);
    if (repeats) label += `-${repeats + 1}`;
    outputs.push({ name: `${name}-${label}.pdf`, blob: await pick(source, pages) });
  }
  return outputs;
}
