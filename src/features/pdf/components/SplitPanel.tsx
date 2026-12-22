"use client";

import { Download } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { cn } from "@/lib/cn";
import { baseName, downloadBlob } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { useTask } from "@/lib/use-task";
import { splitPdf } from "../splitter/split";
import { parsePageRanges } from "../utils/page-ranges";
import { loadZip, preloadZip, zipFiles, type OutputFile } from "@/lib/zip";
import { PageRangeInput, PageSelector } from "./PageSelector";
import { PdfPreview } from "./PdfPreview";
import { usePdfDocument } from "./use-pdf-document";

type SplitMode = "extract" | "pages" | "ranges";

interface Result {
  files: OutputFile[];
  download: OutputFile;
}

export function SplitPanel() {
  const rangesId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<SplitMode>("extract");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [ranges, setRanges] = useState("");
  const { document, error, loading } = usePdfDocument(file);
  const { state, run, reset } = useTask<Result>();
  const working = state.status === "working";

  useEffect(() => {
    if (document && document.numPages > 1) preloadZip();
  }, [document]);

  const parsed = document && ranges.trim() ? parsePageRanges(ranges, document.numPages) : null;
  const rangeError = parsed && !parsed.ok ? parsed.message : null;
  const pages = [...selected].sort((a, b) => a - b);
  const groups: number[][] =
    mode === "ranges" ? (parsed?.ok ? parsed.groups : []) : mode === "pages" ? pages.map((page) => [page]) : pages.length ? [pages] : [];

  const startOver = () => {
    reset();
    setFile(null);
    setSelected(new Set());
    setRanges("");
  };

  const split = () =>
    run(async (context) => {
      const name = baseName(file!.name);
      if (groups.length > 1) await loadZip();
      const files = await splitPdf(file!, groups, name, context);
      if (files.length === 1) return { files, download: files[0] };
      context.report("Packing the ZIP");
      return { files, download: { name: `${name}-split.zip`, blob: await zipFiles(files) } };
    });

  if (!file) return <FileDropzone kind="pdf" onFiles={([next]) => setFile(next)} />;

  if (state.status === "done") {
    const { files, download } = state.result;
    return (
      <DownloadResult
        title={files.length === 1 ? "Your PDF is ready" : `${files.length} PDFs are ready`}
        file={download}
        downloadLabel={files.length === 1 ? "Download PDF" : "Download ZIP"}
        onEdit={reset}
        onReset={startOver}
      >
        {files.length === 1 ? (
          <PdfPreview blob={files[0].blob} />
        ) : (
          <ul className="max-h-96 divide-y divide-line overflow-y-auto border-y border-line">
            {files.map((item) => (
              <li key={item.name} className="flex items-center gap-4 py-2.5 pr-1">
                <p className="min-w-0 flex-1 truncate" title={item.name}>{item.name}</p>
                <span className="shrink-0 text-sm text-muted">{formatSize(item.blob.size)}</span>
                <Button variant="ghost" size="sm" aria-label={`Download ${item.name}`} onClick={() => downloadBlob(item.blob, item.name)}>
                  <Download aria-hidden className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DownloadResult>
    );
  }

  const total = groups.length;
  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={file.name} size={file.size} detail={document ? `${document.numPages} ${document.numPages === 1 ? "page" : "pages"}` : undefined} onRemove={startOver} disabled={working} />
          {loading && <ProcessingStatus state={{ status: "working", label: "Opening your PDF" }} />}
          {error && <ProcessingStatus state={{ status: "error", message: error }} />}
          <ProcessingStatus state={state} onCancel={reset} />
          {document && mode !== "ranges" && <PageSelector document={document} selected={selected} onChange={setSelected} disabled={working} />}
          {document && mode === "ranges" && <PdfPreview blob={file} />}
        </>
      }
      settings={
        <>
          <OptionGroup
            legend="Split into"
            layout="rows"
            value={mode}
            disabled={working}
            onChange={setMode}
            options={[
              { value: "extract", label: "One PDF", hint: "All selected pages together" },
              { value: "pages", label: "Separate pages", hint: "Each selected page as its own file" },
              { value: "ranges", label: "Separate ranges", hint: "Each range as its own file" },
            ]}
          />
          {document && mode !== "ranges" && (
            <PageRangeInput pageCount={document.numPages} selected={selected} onChange={setSelected} disabled={working} />
          )}
          {document && mode === "ranges" && (
            <div>
              <label htmlFor={rangesId} className="text-sm font-medium">Ranges</label>
              <input
                id={rangesId}
                type="text"
                autoComplete="off"
                value={ranges}
                disabled={working}
                placeholder="1-3, 4-6"
                aria-invalid={Boolean(rangeError)}
                aria-describedby={`${rangesId}-help`}
                onChange={(event) => setRanges(event.target.value)}
                className="mt-2 h-11 w-full rounded-control border border-line-strong bg-background px-3 aria-invalid:border-danger"
              />
              <p id={`${rangesId}-help`} role={rangeError ? "alert" : undefined} className={cn("mt-1.5 text-sm", rangeError ? "text-danger" : "text-muted")}>
                {rangeError ?? "Each part between commas becomes a file"}
              </p>
            </div>
          )}
          <Button size="lg" className="w-full" disabled={!total || working} onClick={split}>
            {total > 1 ? `Create ${total} PDFs` : mode === "extract" && selected.size ? `Extract ${selected.size} ${selected.size === 1 ? "page" : "pages"}` : "Split PDF"}
          </Button>
          {document && !total && !rangeError && (
            <p className="text-center text-sm text-muted">{mode === "ranges" ? "Type at least one range." : "Select at least one page."}</p>
          )}
        </>
      }
    />
  );
}
