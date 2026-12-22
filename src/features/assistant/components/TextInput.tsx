"use client";

import { FileUp, Lightbulb, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/lib/constants";
import { acceptAttribute, validateFile } from "@/lib/file-validation";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { readDocument } from "../read-document";
import { countWords } from "../text";
import { field, panel } from "./parts";

interface Props {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  example: string;
  /** Offers to open a document instead of pasting. */
  upload?: boolean;
  limit?: number;
  disabled?: boolean;
  rows?: number;
  /** Without its own border and background, inside another panel. */
  bare?: boolean;
}

export const isTooLong = (text: string, limit: number = LIMITS.textCharacters) => text.length > limit;

export function TextInput({ label, placeholder, value, onChange, example, upload = false, limit = LIMITS.textCharacters, disabled, rows = 10, bare }: Props) {
  const id = useId();
  const file = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [name, setName] = useState<string | null>(null);
  const { state, run, reset } = useTask<string>();
  const reading = state.status === "working";

  const open = (chosen: File | undefined) => {
    if (!chosen) return;
    void run(async (context) => {
      const problem = await validateFile(chosen, "document");
      if (problem) throw new ToolError(problem);
      return readDocument(chosen, context);
    }).then((text) => {
      if (text === undefined) return;
      setName(chosen.name);
      onChange(text);
    });
  };

  const change = (text: string) => {
    setName(null);
    if (state.status !== "idle") reset();
    onChange(text);
  };

  return (
    <div
      className={bare ? undefined : panel}
      onDragOver={upload ? (event) => event.preventDefault() : undefined}
      onDrop={upload ? (event) => {
        if (!event.dataTransfer.files.length) return; // Dropped text goes into the box as usual.
        event.preventDefault();
        if (!disabled && !reading) open(event.dataTransfer.files[0]);
      } : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <label htmlFor={id} className="font-ui font-semibold">{label}</label>
        <div className="flex flex-wrap gap-2">
          {upload && (
            <span className={cn(buttonClass("ghost", "sm"), "relative has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent", (disabled || reading) && "opacity-45")}>
              <FileUp aria-hidden className="size-4" /> Open a file
              <input
                ref={file} type="file" aria-label="Open a file" accept={acceptAttribute("document")} disabled={disabled || reading}
                onChange={(event) => {
                  open(event.target.files?.[0]);
                  event.target.value = "";
                }}
                className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
              />
            </span>
          )}
          <Button variant="ghost" size="sm" disabled={disabled || reading} onClick={() => change(example)}><Lightbulb aria-hidden className="size-4" /> Try an example</Button>
          {value && (
            <Button variant="ghost" size="sm" disabled={disabled} onClick={() => { change(""); area.current?.focus(); }}><X aria-hidden className="size-4" /> Clear</Button>
          )}
        </div>
      </div>
      <textarea
        ref={area} id={id} dir="auto" rows={rows} value={value} disabled={disabled || reading} placeholder={placeholder}
        onChange={(event) => change(event.target.value)} aria-describedby={`${id}-count`}
        className={cn(field, "mt-4 block resize-y")}
      />
      <div id={`${id}-count`} className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm text-muted">
        <span className="min-w-0 wrap-anywhere">{reading ? state.label : name ? `From ${name}` : upload ? `TXT, DOCX, PDF or Markdown, up to ${LIMITS.documentBytes / 1024 / 1024} MB. Files are opened on your device.` : ""}</span>
        <span className={cn("tabular-nums", isTooLong(value, limit) && "text-danger")}>
          {isTooLong(value, limit) ? `Too long: ${value.length.toLocaleString("en")} of ${limit.toLocaleString("en")} characters` : `${countWords(value).toLocaleString("en")} words`}
        </span>
      </div>
      <div role="alert">{state.status === "error" && <p className="mt-3 text-sm leading-relaxed text-danger">{state.message}</p>}</div>
    </div>
  );
}
