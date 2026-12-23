"use client";

import { CircleAlert, CloudUpload, Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type DragEvent } from "react";
import { buttonClass } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { acceptAttribute, FILE_KINDS, validateFiles, type FileKind, type RejectedFile } from "@/lib/file-validation";
import { formatSize } from "@/lib/format-size";

interface FileDropzoneProps {
  kind: FileKind;
  multiple?: boolean;
  /** Slim version, for adding more files to a list. */
  compact?: boolean;
  disabled?: boolean;
  /** How many more files fit. Extra files are reported, not silently dropped. */
  remaining?: number;
  /** What happens to the file, where it does not stay on the device. */
  privacy?: string;
  onFiles: (files: File[]) => void;
}

export function FileDropzone({ kind, multiple = false, compact = false, disabled = false, remaining = Infinity, privacy = "Files stay on your device.", onFiles }: FileDropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [checking, setChecking] = useState(false);
  const [rejected, setRejected] = useState<RejectedFile[]>([]);
  const rule = FILE_KINDS[kind];
  const blocked = disabled || checking;

  const receive = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (inputRef.current) inputRef.current.value = "";
    if (!files.length || blocked) return;
    setChecking(true);
    const result = await validateFiles(multiple ? files : files.slice(0, 1), kind);
    const problems = result.rejected;
    if (!multiple && files.length > 1) {
      problems.push({ name: `${files.length - 1} more`, reason: "This tool works on one file at a time, so only the first was opened." });
    }
    const fitting = result.accepted.slice(0, remaining);
    if (fitting.length < result.accepted.length) {
      problems.push({ name: `${result.accepted.length - fitting.length} files`, reason: "The list is full, so these were not added." });
    }
    setRejected(problems);
    setChecking(false);
    if (fitting.length) onFiles(fitting);
  };

  // On a slow connection a file can be chosen before the page is interactive.
  useEffect(() => {
    if (inputRef.current?.files?.length) void receive(inputRef.current.files);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on arrival
  }, []);

  const dragHandlers = {
    onDragEnter: (event: DragEvent) => {
      event.preventDefault();
      dragDepth.current += 1;
      if (!blocked) setDragging(true);
    },
    onDragOver: (event: DragEvent) => event.preventDefault(),
    onDragLeave: () => {
      dragDepth.current -= 1;
      if (dragDepth.current <= 0) setDragging(false);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      dragDepth.current = 0;
      setDragging(false);
      void receive(event.dataTransfer.files);
    },
  };

  const noun = multiple ? "files" : "a file";
  return (
    <div>
      <div
        {...dragHandlers}
        className={cn(
          "group relative rounded-card border border-dashed transition-colors duration-200",
          "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-accent",
          dragging ? "drop-live border-transparent bg-primary/20" : "border-line-strong hover:border-accent/60 hover:bg-primary/10",
          blocked && "opacity-60",
          compact ? "px-4 py-3" : "px-6 py-14 text-center md:py-20",
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={acceptAttribute(kind)}
          multiple={multiple}
          disabled={blocked}
          onChange={(event) => void receive(event.target.files)}
          className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        {compact ? (
          <label htmlFor={inputId} className="pointer-events-none flex items-center justify-center gap-2 font-button">
            <Plus aria-hidden className="size-5 text-accent" /> {checking ? "Checking files" : `Add more ${rule.label} files`}
          </label>
        ) : (
          <div className="pointer-events-none flex flex-col items-center">
            <CloudUpload aria-hidden strokeWidth={1.25} className={cn("size-14 text-accent transition-transform duration-300 ease-out-soft", dragging ? "-translate-y-2 scale-110" : "group-hover:-translate-y-1")} />
            <p className="mt-5 font-ui text-xl font-semibold tracking-tight">
              {dragging ? `Drop to add ${noun}` : checking ? "Checking files" : `Drag and drop ${multiple ? `your ${rule.label} files` : `a ${rule.label} file`} here`}
            </p>
            <label htmlFor={inputId} className={buttonClass("primary", "md", "mt-5")}>Browse Files</label>
            <p className="mt-5 text-sm text-muted">
              {rule.extensions.join(", ")} up to {formatSize(rule.maxBytes)}{multiple && " each"}. {privacy}
            </p>
          </div>
        )}
      </div>
      <div role="alert">
        {rejected.length > 0 && (
          <div className="mt-3 flex items-start gap-3 rounded-card border border-danger/40 bg-danger/5 px-4 py-3 text-sm">
            <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
            <ul className="min-w-0 flex-1 space-y-1">
              {rejected.map((item, index) => (
                <li key={index} className="wrap-anywhere"><strong className="font-semibold">{item.name}:</strong> {item.reason}</li>
              ))}
            </ul>
            <button type="button" aria-label="Dismiss" onClick={() => setRejected([])} className="-m-2 p-2 text-muted hover:text-white">
              <X aria-hidden className="size-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
