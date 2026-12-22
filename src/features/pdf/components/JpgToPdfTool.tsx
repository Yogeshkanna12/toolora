"use client";

import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useId, useState } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { LIMITS } from "@/lib/constants";
import { baseName } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { useImageFiles } from "@/lib/use-image-files";
import { useTask } from "@/lib/use-task";
import { jpgToPdf, type JpgToPdfOptions } from "../converters/jpg-to-pdf";
import { IconButton } from "@/components/ui/IconButton";
import { PdfPreview } from "./PdfPreview";
import { SortableList } from "./SortableList";

export function JpgToPdfTool() {
  const { items, setItems, add, remove, clear } = useImageFiles();
  const [options, setOptions] = useState<JpgToPdfOptions>({ format: "a4", orientation: "auto", marginMm: 10 });
  const { state, run, reset } = useTask<Blob>();
  const marginId = useId();
  const startOver = () => {
    clear();
    reset();
  };

  const working = state.status === "working";
  const broken = items.filter((item) => item.error).length;

  if (state.status === "done") {
    const name = items.length === 1 ? baseName(items[0].file.name) : "images";
    return (
      <DownloadResult title="Your PDF is ready" file={{ name: `${name}.pdf`, blob: state.result }} downloadLabel="Download PDF" onEdit={reset} onReset={startOver}>
        <PdfPreview blob={state.result} />
      </DownloadResult>
    );
  }

  if (!items.length) return <FileDropzone kind="jpg" multiple remaining={LIMITS.maxImages} onFiles={add} />;

  return (
    <ToolWorkspace
      main={
        <>
          <SortableList
            items={items}
            getKey={(item) => item.id}
            getLabel={(item) => item.file.name}
            onReorder={setItems}
            disabled={working}
            className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3"
            renderItem={(item, index, { isFirst, isLast, move }) => (
              <div className="flex h-full flex-col rounded-card border border-line bg-surface p-2">
                <div className="relative grid aspect-square place-items-center overflow-hidden rounded-control bg-background">
                  {item.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a local object URL cannot be optimised
                    <img src={item.thumbnail} alt="" draggable={false} className="max-h-full max-w-full object-contain" />
                  ) : item.error ? (
                    <p className="p-3 text-center text-sm text-danger">{item.error} Remove it to continue.</p>
                  ) : (
                    <div className="absolute inset-0 animate-pulse bg-white/10" />
                  )}
                  <span className="absolute top-1.5 left-1.5 min-w-6 rounded-xs bg-black/75 px-1.5 py-0.5 text-center text-xs tabular-nums">{index + 1}</span>
                </div>
                <p className="mt-2 truncate px-1 text-sm" title={item.file.name}>{item.file.name}</p>
                <p className="px-1 text-xs text-muted">{formatSize(item.file.size)}</p>
                <div className="mt-1 flex justify-between">
                  <span className="flex">
                    <IconButton icon={ArrowLeft} label={`Move ${item.file.name} earlier`} disabled={isFirst || working} onClick={() => move(-1)} />
                    <IconButton icon={ArrowRight} label={`Move ${item.file.name} later`} disabled={isLast || working} onClick={() => move(1)} />
                  </span>
                  <IconButton icon={X} label={`Remove ${item.file.name}`} disabled={working} onClick={() => remove(item.id)} />
                </div>
              </div>
            )}
          />
          <FileDropzone kind="jpg" multiple compact disabled={working} remaining={LIMITS.maxImages - items.length} onFiles={add} />
          <ProcessingStatus state={state} onCancel={reset} />
        </>
      }
      settings={
        <>
          <OptionGroup
            legend="Page size"
            value={options.format}
            disabled={working}
            onChange={(format) => setOptions({ ...options, format })}
            options={[{ value: "a4", label: "A4" }, { value: "letter", label: "Letter" }, { value: "fit", label: "Fit to image" }]}
          />
          {options.format !== "fit" && (
            <OptionGroup
              legend="Orientation"
              value={options.orientation}
              disabled={working}
              onChange={(orientation) => setOptions({ ...options, orientation })}
              options={[{ value: "auto", label: "Auto" }, { value: "portrait", label: "Portrait" }, { value: "landscape", label: "Landscape" }]}
            />
          )}
          <div>
            <div className="flex justify-between text-sm font-medium">
              <label htmlFor={marginId}>Margin</label>
              <output htmlFor={marginId} className="text-muted tabular-nums">{options.marginMm} mm</output>
            </div>
            <input
              id={marginId}
              type="range"
              min={0}
              max={40}
              value={options.marginMm}
              disabled={working}
              onChange={(event) => setOptions({ ...options, marginMm: Number(event.target.value) })}
              className="mt-3 h-6 w-full accent-primary"
            />
          </div>
          <Button
            size="lg"
            className="w-full"
            disabled={working || broken > 0}
            onClick={() => run((context) => jpgToPdf(items.map((item) => item.file), options, context))}
          >
            Create PDF
          </Button>
          <p className="text-center text-sm text-muted">{items.length} {items.length === 1 ? "image, one page" : `images, ${items.length} pages`}</p>
        </>
      }
    />
  );
}
