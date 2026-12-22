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
import type { WordToPdfResult } from "../word-to-pdf";
import { PdfPreview } from "./PdfPreview";

export function WordToPdfTool() {
  const [file, setFile] = useState<File | null>(null);
  const { state, run, reset } = useTask<WordToPdfResult>();
  const working = state.status === "working";

  const startOver = () => {
    reset();
    setFile(null);
  };

  if (!file) return <FileDropzone kind="docx" onFiles={([next]) => setFile(next)} />;

  if (state.status === "done") {
    const { blob, pages, notes } = state.result;
    return (
      <DownloadResult
        title={`Your PDF is ready, with ${pages} ${pages === 1 ? "page" : "pages"}`}
        file={{ name: `${baseName(file.name)}.pdf`, blob }}
        downloadLabel="Download PDF"
        notes={notes}
        onReset={startOver}
      >
        <PdfPreview blob={blob} />
      </DownloadResult>
    );
  }

  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={file.name} size={file.size} onRemove={startOver} disabled={working} />
          <ProcessingStatus state={state} onCancel={reset} />
        </>
      }
      settings={
        <>
          <p className="leading-relaxed text-muted">
            Page size, margins and orientation come from your document. Complex layouts can shift a little, so check the preview before you send the file.
          </p>
          <Button
            size="lg"
            className="w-full"
            disabled={working}
            onClick={() => run(async (context) => (await import("../word-to-pdf")).wordToPdf(file, context))}
          >
            Convert to PDF
          </Button>
        </>
      }
    />
  );
}
