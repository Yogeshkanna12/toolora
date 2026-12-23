import { structurePages, type Run } from "@/features/pdf/pdf-to-word/structure";
import { readPage } from "@/features/pdf/pdf-to-word/read";
import { closePdf, openPdf } from "@/features/pdf/utils/pdfjs";
import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";

const WORD = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const MAX_PAGES = 300;

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes); // Older Windows files.
  }
}

async function readDocx(file: File): Promise<string> {
  const { default: JSZip } = await import("jszip");
  const xml = await (await JSZip.loadAsync(await file.arrayBuffer())).file("word/document.xml")?.async("string");
  const tree = new DOMParser().parseFromString(xml ?? "", "application/xml");
  if (tree.querySelector("parsererror")) throw new ToolError("This Word document is damaged and could not be read. Try saving a new copy.");
  const paragraphs = [...tree.getElementsByTagNameNS(WORD, "p")].map((paragraph) => {
    let text = "";
    for (const node of paragraph.getElementsByTagNameNS(WORD, "*")) {
      // A text box is a paragraph inside a paragraph, and is read on its own.
      if (node.closest("p") !== paragraph && node.parentElement?.closest("p") !== paragraph) continue;
      if (node.localName === "t") text += node.textContent;
      else if (node.localName === "tab" && node.parentElement?.localName === "r") text += " ";
      else if (node.localName === "br" || node.localName === "cr") text += "\n";
    }
    return text.trim();
  });
  return paragraphs.join("\n\n");
}

async function readPdf(file: File, { signal, report }: TaskContext): Promise<string> {
  const document = await openPdf(file);
  try {
    if (document.numPages > MAX_PAGES) throw new ToolError(`This PDF has ${document.numPages} pages. The limit here is ${MAX_PAGES}. Split it first with Merge or Split PDF.`);
    const words = (runs: Run[]) => runs.map((run) => run.text).join("").replace(/\s+/g, " ").trim();
    const parts: string[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      throwIfAborted(signal);
      report(`Reading page ${number} of ${document.numPages}`, (number - 1) / document.numPages);
      const [page] = structurePages([await readPage(await document.getPage(number))]);
      for (const block of page.regions.flatMap((region) => region.columns.flat())) {
        if (block.kind === "paragraph") parts.push(words(block.runs));
        else if (block.kind === "table") parts.push(block.rows.map((row) => row.map(words).filter(Boolean).join(", ")).join("\n"));
      }
    }
    const text = parts.filter(Boolean).join("\n\n");
    if (!text) throw new ToolError("There is no selectable text in this PDF. It looks like a scan. Handwritten Notes to Digital Text can read it, and you can then paste the text here.");
    return text;
  } finally {
    closePdf(document);
  }
}

/** Plain text of a TXT, Markdown, Word or PDF file, read on this device. */
export async function readDocument(file: File, context: TaskContext): Promise<string> {
  context.report("Opening your document");
  const name = file.name.toLowerCase();
  const text = name.endsWith(".pdf") ? await readPdf(file, context) : name.endsWith(".docx") ? await readDocx(file) : decode(new Uint8Array(await file.arrayBuffer()));
  const tidy = text.replace(/\r\n?/g, "\n").replace(/^\ufeff/, "").replace(/\n{3,}/g, "\n\n").trim();
  if (!tidy) throw new ToolError("There is no text in this document.");
  return tidy;
}
