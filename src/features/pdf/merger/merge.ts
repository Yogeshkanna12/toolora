import { throwIfAborted, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { loadEditablePdf, loadPdfLib, savePdf } from "../utils/pdf-lib";

export async function mergePdfs(files: File[], { report, signal }: TaskContext): Promise<{ blob: Blob; pages: number }> {
  const { PDFDocument } = await loadPdfLib();
  const merged = await PDFDocument.create();
  for (const [index, file] of files.entries()) {
    throwIfAborted(signal);
    report(`Adding file ${index + 1} of ${files.length}`, index / files.length);
    try {
      const source = await loadEditablePdf(file);
      const pages = await merged.copyPages(source, source.getPageIndices());
      pages.forEach((page) => merged.addPage(page));
    } catch (error) {
      if (error instanceof ToolError) throw new ToolError(`“${file.name}”: ${error.message}`);
      throw error;
    }
  }
  throwIfAborted(signal);
  report("Writing the PDF");
  return { blob: await savePdf(merged), pages: merged.getPageCount() };
}
