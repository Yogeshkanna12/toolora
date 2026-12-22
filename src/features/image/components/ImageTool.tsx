"use client";

import { ArrowRight, Download, RotateCcw, X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { LIMITS } from "@/lib/constants";
import { downloadBlob } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { useImageFiles, type ImageItem } from "@/lib/use-image-files";
import { useObjectUrl } from "@/lib/use-object-url";
import { useTask } from "@/lib/use-task";
import { preloadZip } from "@/lib/zip";
import { runBatch, type BatchResult } from "../batch";
import type { ImageJob, ImageResult } from "../types";

interface Props {
  job: ImageJob;
  /** For example "Compress": becomes "Compress 3 images" on the button. */
  verb: string;
  zipName: string;
  settings: (items: ImageItem[], working: boolean) => ReactNode;
  /** False while a setting is missing or invalid. */
  ready: boolean;
  /** Extra line under each image, such as the size it will become. */
  describe?: (item: ImageItem) => string | undefined;
  title: (images: ImageResult[]) => string;
  /** Shown when every original was kept, so there is nothing to download. */
  unchanged: { title: string; body: string };
}

const pixels = ({ width, height }: { width: number; height: number }) => `${width} × ${height}`;

/** The workspace all image tools share: add images, choose settings, download. */
export function ImageTool({ job, verb, zipName, settings, ready, describe, title, unchanged }: Props) {
  const { items, add, remove, clear } = useImageFiles();
  const { state, run, reset } = useTask<BatchResult>();
  const working = state.status === "working";
  const usable = items.filter((item) => !item.error);
  const needsZip = usable.length > 1;

  useEffect(() => {
    if (needsZip) preloadZip();
  }, [needsZip]);

  const startOver = () => {
    clear();
    reset();
  };

  if (state.status === "done") {
    const { images, failed, download } = state.result;
    if (images.every((image) => image.kept) && !failed.length) {
      return (
        <section aria-label="Result" className="rounded-panel border border-line bg-surface p-6 md:p-8">
          <ResultHeading>{unchanged.title}</ResultHeading>
          <p className="mt-3 max-w-2xl leading-relaxed text-muted">{unchanged.body}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={reset}>Change settings</Button>
            <Button variant="ghost" onClick={startOver}><RotateCcw aria-hidden className="size-4" /> Start over</Button>
          </div>
        </section>
      );
    }
    return (
      <DownloadResult
        title={title(images)}
        file={download}
        downloadLabel={images.length === 1 ? "Download image" : "Download ZIP"}
        notes={failed.map(({ name, reason }) => `“${name}” was left out. ${reason}`)}
        onEdit={reset}
        onReset={startOver}
      >
        <ul className="-mb-8 divide-y divide-line border-t border-line">
          {images.map((image) => <li key={image.name}><ResultRow image={image} single={images.length === 1} /></li>)}
        </ul>
      </DownloadResult>
    );
  }

  if (!items.length) return <FileDropzone kind="image" multiple remaining={LIMITS.maxImageBatch} onFiles={add} />;

  return (
    <ToolWorkspace
      main={
        <>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3">
            {items.map((item) => (
              <li key={item.id} className="flex flex-col rounded-card border border-line bg-surface p-2">
                <div className="checkerboard relative grid aspect-square place-items-center overflow-hidden rounded-control">
                  {item.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a local object URL cannot be optimised
                    <img src={item.thumbnail} alt="" className="max-h-full max-w-full object-contain" />
                  ) : item.error ? (
                    <p className="absolute inset-0 grid place-items-center bg-background p-3 text-center text-sm text-danger">{item.error}</p>
                  ) : (
                    <div className="absolute inset-0 animate-pulse bg-white/10" />
                  )}
                </div>
                <div className="mt-2 flex items-start gap-1">
                  <div className="min-w-0 flex-1 px-1">
                    <p className="truncate text-sm" title={item.file.name}>{item.file.name}</p>
                    <p className="text-xs leading-relaxed text-muted tabular-nums">
                      {formatSize(item.file.size)}
                      {item.width && item.height && <><br />{pixels({ width: item.width, height: item.height })}</>}
                    </p>
                    {describe?.(item) && <p className="text-xs leading-relaxed text-accent tabular-nums">{describe(item)}</p>}
                  </div>
                  <IconButton icon={X} label={`Remove ${item.file.name}`} disabled={working} onClick={() => remove(item.id)} />
                </div>
              </li>
            ))}
          </ul>
          <FileDropzone kind="image" multiple compact disabled={working} remaining={LIMITS.maxImageBatch - items.length} onFiles={add} />
          <ProcessingStatus state={state} onCancel={reset} />
        </>
      }
      settings={
        <>
          {settings(items, working)}
          <Button
            size="lg"
            className="w-full"
            disabled={working || !ready || !usable.length}
            onClick={() => run((context) => runBatch(usable.map((item) => item.file), job, zipName, context))}
          >
            {usable.length > 1 ? `${verb} ${usable.length} images` : `${verb} image`}
          </Button>
          {usable.length > 0 && usable.length < items.length && (
            <p className="text-center text-sm text-muted">{items.length - usable.length === 1 ? "One image" : `${items.length - usable.length} images`} will be skipped.</p>
          )}
        </>
      }
    />
  );
}

function ResultRow({ image, single }: { image: ImageResult; single: boolean }) {
  const url = useObjectUrl(image.blob);
  const change = Math.round((image.blob.size / image.source.size - 1) * 100);
  const resized = image.width !== image.sourceSize.width || image.height !== image.sourceSize.height;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4">
      <div className={`checkerboard grid shrink-0 place-items-center overflow-hidden rounded-control ${single ? "aspect-[4/3] w-full sm:w-72" : "size-20"}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local object URL cannot be optimised */}
        {url && <img src={url} alt={`Result: ${image.name}`} loading="lazy" decoding="async" className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-ui font-semibold wrap-anywhere">{image.name}</p>
        {image.kept ? (
          <p className="mt-1 text-sm text-muted">{image.kept}, so the original was kept · {formatSize(image.blob.size)}</p>
        ) : (
          <>
            <Change from={formatSize(image.source.size)} to={formatSize(image.blob.size)} />
            {resized && <Change from={pixels(image.sourceSize)} to={pixels(image)} />}
            {image.notes.map((note) => <p key={note} className="mt-1 text-sm text-warning">{note}</p>)}
          </>
        )}
      </div>
      {!image.kept && change !== 0 && <Badge>{Math.abs(change)}% {change < 0 ? "smaller" : "larger"}</Badge>}
      {!single && <IconButton icon={Download} label={`Download ${image.name}`} onClick={() => downloadBlob(image.blob, image.name)} />}
    </div>
  );
}

function Change({ from, to }: { from: string; to: string }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-muted tabular-nums">
      {from} <ArrowRight aria-hidden className="size-3.5" /><span className="sr-only">to</span> <span className="text-white">{to}</span>
    </p>
  );
}
