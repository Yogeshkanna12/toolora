"use client";

import { useState } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { baseName } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { useTask } from "@/lib/use-task";
import { analysePdf, compressPdf, type Analysis, type CompressionResult } from "../compression/compress";
import type { CompressionLevel } from "../compression/images";
import { PdfPreview } from "./PdfPreview";

const LEVELS: { value: CompressionLevel; label: string; about: string }[] = [
  { value: "light", label: "Light", about: "Best image quality. Good for scans and print." },
  { value: "balanced", label: "Balanced", about: "Good for email and reading on screen." },
  { value: "strong", label: "Strong", about: "Smallest file. Images lose visible detail." },
];

const reduction = (before: number, after: number) => Math.max(0, Math.round((1 - after / before) * 100));

export function CompressTool() {
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<CompressionLevel>("balanced");
  const analysis = useTask<Analysis>();
  const compression = useTask<CompressionResult>();
  const working = compression.state.status === "working";
  const details = analysis.state.status === "done" ? analysis.state.result : null;

  const open = (next: File) => {
    setFile(next);
    void analysis.run((context) => analysePdf(next, context));
  };

  const startOver = () => {
    analysis.reset();
    compression.reset();
    setFile(null);
  };

  if (!file) return <FileDropzone kind="pdf" onFiles={([next]) => open(next)} />;

  if (compression.state.status === "done") {
    const { blob, finalSize, imagesReduced, imageCount } = compression.state.result;
    if (!blob) {
      return (
        <section aria-label="Result" className="rounded-panel border border-line bg-surface p-6 md:p-8">
          <ResultHeading>This PDF is already compact</ResultHeading>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted">
            We tried, but the new version was not meaningfully smaller than your {formatSize(file.size)} original, so there is nothing to download. Keep using the file you have.
            {level !== "strong" && imageCount > 0 && " The Strong level may still help, because this file contains images."}
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={compression.reset}>Try another level</Button>
            <Button variant="ghost" onClick={startOver}>Start over</Button>
          </div>
        </section>
      );
    }
    const percent = reduction(file.size, finalSize);
    return (
      <DownloadResult
        title={percent >= 1 ? `${percent}% smaller` : "Slightly smaller"}
        file={{ name: `${baseName(file.name)}-compressed.pdf`, blob }}
        downloadLabel="Download PDF"
        onEdit={compression.reset}
        onReset={startOver}
      >
        <dl className="mb-8 grid gap-6 sm:grid-cols-3">
          {[
            ["Original", formatSize(file.size)],
            ["Compressed", formatSize(finalSize)],
            ["Images reduced", `${imagesReduced} of ${imageCount}`],
          ].map(([term, value]) => (
            <div key={term} className="border-t border-line pt-3">
              <dt className="text-sm text-muted">{term}</dt>
              <dd className="mt-1 font-ui text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <PdfPreview blob={blob} />
      </DownloadResult>
    );
  }

  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview
            name={file.name}
            size={file.size}
            detail={details ? `${details.pages} ${details.pages === 1 ? "page" : "pages"}` : undefined}
            onRemove={startOver}
            disabled={working}
          />
          <ProcessingStatus state={analysis.state} />
          <ProcessingStatus state={compression.state} onCancel={compression.reset} />
          {details && !working && (
            <div className="space-y-3 rounded-card border border-line p-5 leading-relaxed text-muted">
              <p>{describe(details)}</p>
              {details.signed && <p className="text-warning">This PDF is digitally signed. A compressed copy will no longer carry a valid signature.</p>}
            </div>
          )}
        </>
      }
      settings={
        <>
          <OptionGroup
            legend="Compression level"
            layout="rows"
            value={level}
            disabled={!details || working}
            onChange={setLevel}
            options={LEVELS.map((item) => ({
              value: item.value,
              label: item.label,
              hint: (
                <>
                  {item.about}
                  {details && <span className="mt-1.5 block text-white">{estimateLabel(file.size, details.estimates[item.value])}</span>}
                </>
              ),
            }))}
          />
          <Button size="lg" className="w-full" disabled={!details || working} onClick={() => compression.run((context) => compressPdf(file, level, context))}>
            Compress PDF
          </Button>
        </>
      }
    />
  );
}

function estimateLabel(before: number, after: number): string {
  const percent = reduction(before, after);
  return percent < 3 ? "Little or no change expected" : `About ${formatSize(after)}, ${percent}% smaller`;
}

function describe({ imageCount, imageShare }: Analysis): string {
  const share = Math.round(imageShare * 100);
  if (!imageCount) return "This PDF has no images, so only its internal structure can be tidied. Files like this are usually compact already.";
  if (share < 15) return `Images that can be compressed make up about ${share}% of this file. The rest is text, fonts and other content that is kept as it is, so expect a modest result.`;
  return `Images make up about ${share}% of this file, so there is room to reduce it. Text will stay sharp and selectable.`;
}
