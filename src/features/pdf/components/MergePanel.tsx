"use client";

import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { useRef, useState } from "react";
import { DownloadResult } from "@/components/tools/DownloadResult";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { LIMITS } from "@/lib/constants";
import { formatSize } from "@/lib/format-size";
import { useTask } from "@/lib/use-task";
import { mergePdfs } from "../merger/merge";
import { IconButton } from "@/components/ui/IconButton";
import { PdfPreview } from "./PdfPreview";
import { SortableList } from "./SortableList";

interface Item {
  id: string;
  file: File;
}

export function MergePanel() {
  const [items, setItems] = useState<Item[]>([]);
  const nextId = useRef(0);
  const { state, run, reset } = useTask<{ blob: Blob; pages: number }>();
  const working = state.status === "working";

  const addFiles = (files: File[]) =>
    setItems((current) => [...current, ...files.map((file) => ({ id: String(nextId.current++), file }))]);

  const startOver = () => {
    reset();
    setItems([]);
  };

  if (state.status === "done") {
    return (
      <DownloadResult
        title={`${items.length} files merged`}
        file={{ name: "merged.pdf", blob: state.result.blob }}
        downloadLabel="Download PDF"
        onEdit={reset}
        onReset={startOver}
      >
        <PdfPreview blob={state.result.blob} />
      </DownloadResult>
    );
  }

  if (!items.length) return <FileDropzone kind="pdf" multiple remaining={LIMITS.maxMergeFiles} onFiles={addFiles} />;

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
            className="space-y-2"
            renderItem={(item, index, { isFirst, isLast, move }) => (
              <div className="flex items-center gap-2 rounded-card border border-line bg-surface py-2 pr-2 pl-3">
                <GripVertical aria-hidden className="hidden size-5 shrink-0 text-muted sm:block" />
                <span className="w-6 shrink-0 text-center text-sm text-muted tabular-nums">{index + 1}</span>
                <div className="min-w-0 flex-1 px-1">
                  <p className="truncate font-ui font-semibold" title={item.file.name}>{item.file.name}</p>
                  <p className="text-sm text-muted">{formatSize(item.file.size)}</p>
                </div>
                <IconButton icon={ArrowUp} label={`Move ${item.file.name} up`} disabled={isFirst || working} onClick={() => move(-1)} />
                <IconButton icon={ArrowDown} label={`Move ${item.file.name} down`} disabled={isLast || working} onClick={() => move(1)} />
                <IconButton
                  icon={X}
                  label={`Remove ${item.file.name}`}
                  disabled={working}
                  onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                />
              </div>
            )}
          />
          <FileDropzone kind="pdf" multiple compact disabled={working} remaining={LIMITS.maxMergeFiles - items.length} onFiles={addFiles} />
          <ProcessingStatus state={state} onCancel={reset} />
        </>
      }
      settings={
        <>
          <p className="leading-relaxed text-muted">Files are joined from top to bottom. Drag them, or use the arrows, to change the order.</p>
          <Button size="lg" className="w-full" disabled={items.length < 2 || working} onClick={() => run((context) => mergePdfs(items.map((item) => item.file), context))}>
            {items.length < 2 ? "Merge PDFs" : `Merge ${items.length} PDFs`}
          </Button>
          {items.length < 2 && <p className="text-center text-sm text-muted">Add at least one more PDF.</p>}
        </>
      }
    />
  );
}
