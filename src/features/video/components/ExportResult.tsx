"use client";

import { Download } from "lucide-react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { Button } from "@/components/ui/Button";
import { downloadBlob } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { useObjectUrl } from "@/lib/use-object-url";
import type { OutputFile } from "@/lib/zip";
import { spell } from "../time";
import type { useExport } from "../use-export";
import { panel } from "./parts";

export function ExportResult({ state, reset, title }: { state: ReturnType<typeof useExport>["state"]; reset: () => void; title: string }) {
  if (state.status !== "done") return <ProcessingStatus state={state} onCancel={reset} />;
  const { file, duration } = state.result;
  return (
    <section aria-label="Exported video" className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <ResultHeading>{title}</ResultHeading>
          <p className="mt-1 text-muted wrap-anywhere">{file.name} · {spell(duration)} · {formatSize(file.blob.size)}</p>
        </div>
        <Button size="lg" onClick={() => downloadBlob(file.blob, file.name)}><Download aria-hidden className="size-5" /> Download {file.name.split(".").at(-1)!.toUpperCase()}</Button>
      </div>
      {!file.name.endsWith(".zip") && <Preview file={file} />}
    </section>
  );
}

function Preview({ file }: { file: OutputFile }) {
  const url = useObjectUrl(file.blob);
  return url ? <video src={url} controls playsInline aria-label={`Player for ${file.name}`} className="mt-5 aspect-video max-h-[50vh] w-full rounded-card bg-black" /> : null;
}
