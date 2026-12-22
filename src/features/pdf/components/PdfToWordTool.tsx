"use client";

import { useState } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { baseName } from "@/lib/download";
import { useTask } from "@/lib/use-task";
import type { PdfToWordResult } from "../pdf-to-word";
import { PdfPreview } from "./PdfPreview";

export function PdfToWordTool() {
  const [file, setFile] = useState<File | null>(null);
  const { state, run, reset } = useTask<PdfToWordResult>();
  const working = state.status === "working";

  const startOver = () => {
    reset();
    setFile(null);
  };

  if (!file) return <FileDropzone kind="pdf" onFiles={([next]) => setFile(next)} />;

  if (state.status === "done") {
    const { blob, pages, headings, paragraphs, tables, images, notes } = state.result;
    return (
      <DownloadResult
        title="Your Word document is ready"
        file={{ name: `${baseName(file.name)}.docx`, blob }}
        downloadLabel="Download DOCX"
        notes={notes}
        onReset={startOver}
      >
        <h3 className="font-ui font-semibold">What was recovered</h3>
        <dl className="mt-4 grid grid-cols-2 gap-6 sm:grid-cols-5">
          {[["Pages", pages], ["Headings", headings], ["Paragraphs", paragraphs - headings], ["Tables", tables], ["Images", images]].map(([term, value]) => (
            <div key={term} className="border-t border-line pt-3">
              <dt className="text-sm text-muted">{term}</dt>
              <dd className="mt-1 font-ui text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </DownloadResult>
    );
  }

  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={file.name} size={file.size} onRemove={startOver} disabled={working} />
          <ProcessingStatus state={state} onCancel={reset} />
          <PdfPreview blob={file} />
        </>
      }
      settings={
        <>
          <p className="leading-relaxed text-muted">
            Works best on PDFs made from documents, such as letters, reports and CVs. Expect to tidy up designed layouts, and note that scans cannot be converted.
          </p>
          <Button
            size="lg"
            className="w-full"
            disabled={working}
            onClick={() => run(async (context) => (await import("../pdf-to-word")).pdfToWord(file, baseName(file.name), context))}
          >
            Convert to Word
          </Button>
        </>
      }
    />
  );
}
