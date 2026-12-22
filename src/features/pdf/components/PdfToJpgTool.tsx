"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { baseName, downloadBlob } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { useTask } from "@/lib/use-task";
import { JPG_QUALITY, pdfToJpg, type JpgQuality, type PageImage } from "../converters/pdf-to-jpg";
import type { OutputFile } from "../types";
import { zipFiles } from "../utils/zip";
import { allPages, PageRangeInput, PageSelector } from "./PageSelector";
import { usePdfDocument } from "./use-pdf-document";

interface Result {
  images: PageImage[];
  download: OutputFile;
}

export function PdfToJpgTool() {
  const [file, setFile] = useState<File | null>(null);
  const [picked, setPicked] = useState<Set<number> | null>(null);
  const [quality, setQuality] = useState<JpgQuality>("high");
  const { document, error, loading } = usePdfDocument(file);
  const { state, run, reset } = useTask<Result>();

  const selected = picked ?? allPages(document?.numPages ?? 0);
  const working = state.status === "working";

  const startOver = () => {
    reset();
    setFile(null);
    setPicked(null);
  };

  const convert = () =>
    run(async (context) => {
      const name = baseName(file!.name);
      const pages = [...selected].sort((a, b) => a - b);
      const images = await pdfToJpg(document!, pages, quality, name, context);
      if (images.length === 1) return { images, download: images[0] };
      context.report("Packing the ZIP");
      return { images, download: { name: `${name}-images.zip`, blob: await zipFiles(images) } };
    });

  if (!file) return <FileDropzone kind="pdf" onFiles={([next]) => setFile(next)} />;

  if (state.status === "done") {
    const { images, download } = state.result;
    const reduced = images.filter((image) => image.reduced).length;
    return (
      <DownloadResult
        title={images.length === 1 ? "Your image is ready" : `${images.length} images are ready`}
        file={download}
        downloadLabel={images.length === 1 ? "Download JPG" : "Download ZIP"}
        notes={reduced ? [`${reduced === 1 ? "One very large page was" : `${reduced} very large pages were`} drawn below the chosen resolution to stay within your browser's memory.`] : []}
        onEdit={reset}
        onReset={startOver}
      >
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-4">
          {images.map((image) => <li key={image.page}><ResultImage image={image} /></li>)}
        </ul>
      </DownloadResult>
    );
  }

  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={file.name} size={file.size} detail={document ? `${document.numPages} ${document.numPages === 1 ? "page" : "pages"}` : undefined} onRemove={startOver} disabled={working} />
          {loading && <ProcessingStatus state={{ status: "working", label: "Opening your PDF" }} />}
          {error && <ProcessingStatus state={{ status: "error", message: error }} />}
          <ProcessingStatus state={state} onCancel={reset} />
          {document && <PageSelector document={document} selected={selected} onChange={setPicked} disabled={working} />}
        </>
      }
      settings={
        <>
          {document && <PageRangeInput pageCount={document.numPages} selected={selected} onChange={setPicked} disabled={working} />}
          <OptionGroup
            legend="Image quality"
            layout="rows"
            value={quality}
            disabled={working}
            onChange={setQuality}
            options={[
              { value: "standard", label: "Standard", hint: `${JPG_QUALITY.standard.dpi} DPI, small files for screens` },
              { value: "high", label: "High", hint: `${JPG_QUALITY.high.dpi} DPI, good for printing` },
              { value: "maximum", label: "Maximum", hint: `${JPG_QUALITY.maximum.dpi} DPI, finest detail` },
            ]}
          />
          <Button size="lg" className="w-full" disabled={!document || !selected.size || working} onClick={convert}>
            {selected.size && document ? `Convert ${selected.size} ${selected.size === 1 ? "page" : "pages"}` : "Convert to JPG"}
          </Button>
        </>
      }
    />
  );
}

function ResultImage({ image }: { image: PageImage }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(image.blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL has to be created and revoked together
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [image.blob]);
  return (
    <div className="flex h-full flex-col rounded-card border border-line p-2">
      <div className="grid aspect-[3/4] place-items-center overflow-hidden rounded-control bg-background">
        {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL cannot be optimised */}
        {url && <img src={url} alt={`Page ${image.page}`} loading="lazy" className="max-h-full max-w-full object-contain" />}
      </div>
      <p className="mt-2 px-1 text-sm">Page {image.page}</p>
      <p className="px-1 text-xs text-muted">{image.width} × {image.height} · {formatSize(image.blob.size)}</p>
      <Button variant="ghost" size="sm" className="mt-3 w-full" aria-label={`Download page ${image.page}`} onClick={() => downloadBlob(image.blob, image.name)}>
        <Download aria-hidden className="size-4" /> JPG
      </Button>
    </div>
  );
}
