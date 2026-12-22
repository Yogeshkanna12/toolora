import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { formatPageRanges } from "../utils/page-ranges";
import { closePdf, openPdf } from "../utils/pdfjs";
import { readPage, type PageContent } from "./read";
import { structurePages } from "./structure";
import { writeDocx } from "./write";

export interface PdfToWordResult {
  blob: Blob;
  pages: number;
  paragraphs: number;
  headings: number;
  tables: number;
  images: number;
  notes: string[];
}

export async function pdfToWord(file: File, title: string, { report, signal }: TaskContext): Promise<PdfToWordResult> {
  report("Opening your PDF");
  const document = await openPdf(file);
  try {
    const pages: PageContent[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      throwIfAborted(signal);
      report(`Reading page ${number} of ${document.numPages}`, (number - 1) / document.numPages);
      pages.push(await readPage(await document.getPage(number)));
    }
    const withoutText = pages.flatMap((page, index) => (page.fragments.length ? [] : [index + 1]));
    if (withoutText.length === pages.length) {
      throw new ToolError("There is no selectable text in this PDF. It looks like a scan or a set of pictures, which would need text recognition (OCR). This tool does not offer that yet.");
    }

    throwIfAborted(signal);
    report("Rebuilding paragraphs");
    const structure = structurePages(pages);
    const blocks = structure.flatMap((page) => page.regions.flatMap((region) => region.columns.flat()));
    report("Writing the Word document");
    const blob = await writeDocx(structure, title);
    const count = (kind: string) => blocks.filter((block) => block.kind === kind).length;
    const imageOnly = withoutText.filter((page) => pages[page - 1].images.length);
    const notes: string[] = [];
    if (imageOnly.length) {
      notes.push(`Page ${formatPageRanges(imageOnly)} ${imageOnly.length === 1 ? "has" : "have"} no selectable text, so ${imageOnly.length === 1 ? "it was" : "they were"} added as pictures.`);
    }
    if (count("table")) notes.push("Tables were rebuilt from aligned text. Check that each value is in the right column.");
    return {
      blob,
      pages: pages.length,
      paragraphs: count("paragraph"),
      headings: blocks.filter((block) => block.kind === "paragraph" && block.heading).length,
      tables: count("table"),
      images: count("image"),
      notes,
    };
  } finally {
    closePdf(document);
  }
}
