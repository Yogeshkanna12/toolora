"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { encode, fillBehind } from "@/features/image/render";
import type { AiEngine } from "@/lib/ai/engine";
import { useEngine } from "@/lib/ai/use-engine";
import { releaseCanvas } from "@/lib/canvas";
import { baseName } from "@/lib/download";
import type { ImageFormat } from "@/lib/image-info";
import { useTask, type TaskContext } from "@/lib/use-task";
import type { OutputFile } from "@/lib/zip";
import { usePhoto, type Photo } from "../use-photo";
import { CompareSlider } from "./CompareSlider";

export interface PhotoOutput {
  canvas: HTMLCanvasElement;
  notes?: string[];
}

interface Props {
  action: string;
  title: string;
  /** Added to the file name: "holiday" becomes "holiday-enhanced". */
  suffix: string;
  /** Always PNG, or the format the photo came in. */
  output?: "png" | "same";
  ready?: boolean;
  settings: (photo: Photo, working: boolean) => ReactNode;
  /** Takes the place of the plain preview, for tools that need something marked on the photo. */
  editor?: (photo: Photo, working: boolean) => ReactNode;
  process: (photo: Photo, engine: AiEngine, context: TaskContext) => Promise<PhotoOutput>;
}

interface Result {
  file: OutputFile;
  width: number;
  height: number;
  notes: string[];
}

const QUALITY: Partial<Record<ImageFormat, number>> = { jpg: 0.93, webp: 0.92 };

/** The workspace all AI photo tools share: add a photo, adjust, compare, download. */
export function PhotoTool({ action, title, suffix, output = "same", ready = true, settings, editor, process }: Props) {
  const { photo, error, opening, open, clear } = usePhoto();
  const engine = useEngine();
  const { state, run, reset } = useTask<Result>();
  const working = state.status === "working";

  const startOver = () => {
    reset();
    clear();
  };

  const start = () =>
    run(async (context) => {
      const { canvas, notes = [] } = await process(photo!, engine, context);
      context.report("Saving the photo");
      const format = output === "png" ? "png" : photo!.format;
      if (format === "jpg") fillBehind(canvas);
      const { width, height } = canvas;
      const blob = await encode(canvas, format, QUALITY[format]).catch((cause) => {
        // Safari cannot write WebP. PNG keeps everything, so use that.
        if (format !== "webp") throw cause;
        return encode(canvas, "png");
      });
      releaseCanvas(canvas);
      const extension = blob.type === "image/png" ? "png" : format;
      return { file: { name: `${baseName(photo!.file.name)}-${suffix}.${extension}`, blob }, width, height, notes };
    });

  if (state.status === "done" && photo) {
    const { file, width, height, notes } = state.result;
    return (
      <DownloadResult title={title} file={file} downloadLabel={`Download ${file.name.split(".").at(-1)!.toUpperCase()}`} notes={notes} onEdit={reset} onReset={startOver}>
        <CompareSlider before={photo.file} after={file.blob} width={width} height={height} />
        <p className="mt-3 text-center text-sm text-muted tabular-nums">
          {photo.width === width && photo.height === height ? `${width} × ${height} pixels` : `${photo.width} × ${photo.height} to ${width} × ${height} pixels`}
        </p>
      </DownloadResult>
    );
  }

  if (!photo) {
    return (
      <div className="space-y-4">
        {opening ? <ProcessingStatus state={{ status: "working", label: "Opening your photo" }} /> : <FileDropzone kind="image" onFiles={([file]) => void open(file)} />}
        {error && <ProcessingStatus state={{ status: "error", message: error }} />}
      </div>
    );
  }

  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={photo.file.name} size={photo.file.size} detail={`${photo.width} × ${photo.height}`} onRemove={startOver} disabled={working} />
          <ProcessingStatus state={state} onCancel={reset} />
          {editor ? editor(photo, working) : <PhotoPreview photo={photo} />}
        </>
      }
      settings={
        <>
          {settings(photo, working)}
          <Button size="lg" className="w-full" disabled={working || !ready} onClick={start}>{action}</Button>
        </>
      }
    />
  );
}

function PhotoPreview({ photo }: { photo: Photo }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const view = ref.current!;
    const scale = Math.min(1, 1600 / Math.max(photo.width, photo.height));
    view.width = Math.max(1, Math.round(photo.width * scale));
    view.height = Math.max(1, Math.round(photo.height * scale));
    view.getContext("2d")!.drawImage(photo.canvas, 0, 0, view.width, view.height);
    return () => releaseCanvas(view);
  }, [photo]);
  return (
    <div className="checkerboard grid place-items-center overflow-hidden rounded-card border border-line">
      <canvas ref={ref} role="img" aria-label={`Preview of ${photo.file.name}`} className="max-h-[70vh] max-w-full object-contain" />
    </div>
  );
}
