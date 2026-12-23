"use client";

import { Download, Info, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { downloadBlob } from "@/lib/download";
import { formatSize } from "@/lib/format-size";
import { ResultHeading } from "./ResultHeading";

/** A circled tick that draws itself once. Without motion it is simply there. */
const Tick = ({ className }: { className: string }) => (
  <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={`tick ${className}`}>
    <circle cx="12" cy="12" r="10" pathLength={1} transform="rotate(-90 12 12)" />
    <path d="m8 12.2 2.8 2.8L16 9.6" pathLength={1} />
  </svg>
);

interface Props {
  title: string;
  file: { name: string; blob: Blob };
  downloadLabel: string;
  /** Things the person should know about this particular result. */
  notes?: string[];
  onEdit?: () => void;
  onReset: () => void;
  children?: ReactNode;
}

export function DownloadResult({ title, file, downloadLabel, notes = [], onEdit, onReset, children }: Props) {
  return (
    <section aria-label="Result" className="result-enter lit rounded-panel border border-line bg-surface p-5 md:p-8">
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <Tick className="mt-1 size-7 shrink-0 text-success" />
          <div className="min-w-0">
            <ResultHeading>{title}</ResultHeading>
            <p className="mt-1 text-muted wrap-anywhere">{file.name} · {formatSize(file.blob.size)}</p>
          </div>
        </div>
        <Button size="lg" onClick={() => downloadBlob(file.blob, file.name)} className="shrink-0">
          <Download aria-hidden className="size-5" /> {downloadLabel}
        </Button>
      </div>
      {notes.length > 0 && (
        <ul className="mt-6 space-y-2 rounded-card border border-warning/30 bg-warning/5 p-4 text-[0.9375rem] leading-relaxed">
          {notes.map((note) => (
            <li key={note} className="flex gap-3">
              <Info aria-hidden className="mt-1 size-4 shrink-0 text-warning" /> {note}
            </li>
          ))}
        </ul>
      )}
      {children && <div className="mt-8">{children}</div>}
      <div className="mt-8 flex flex-wrap gap-3 border-t border-line pt-6">
        {onEdit && <Button variant="ghost" onClick={onEdit}>Change settings</Button>}
        <Button variant="ghost" onClick={onReset}><RotateCcw aria-hidden className="size-4" /> Start over</Button>
      </div>
    </section>
  );
}
