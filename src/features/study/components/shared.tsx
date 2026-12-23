"use client";

import { FileText, TriangleAlert } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Caution, CopyButton, DownloadButton, field, plainText } from "@/features/assistant/components/parts";
import { cn } from "@/lib/cn";
import { downloadBlob } from "@/lib/download";
import { toUserMessage } from "@/lib/errors";
import { toWord } from "../word";

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  max: number;
  placeholder?: string;
  hint?: string;
  optional?: boolean;
  /** A box of this many lines instead of one line. */
  rows?: number;
  disabled?: boolean;
}

/** A labelled input. Shows the count once a long text comes near its limit. */
export function Field({ label, value, onChange, max, placeholder, hint, optional, rows, disabled }: FieldProps) {
  const id = useId();
  const near = value.length > max * 0.8 && max > 200;
  const shared = { id, value, maxLength: max, placeholder, disabled, dir: "auto", "aria-describedby": hint || near ? `${id}-hint` : undefined, onChange: (event: { target: { value: string } }) => onChange(event.target.value) } as const;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-2 block text-sm font-medium">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {rows ? <textarea {...shared} rows={rows} className={cn(field, "block resize-y")} /> : <input type="text" {...shared} className={field} />}
      {(hint || near) && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{near ? `${value.length.toLocaleString("en")} of ${max.toLocaleString("en")} characters` : hint}</p>}
    </div>
  );
}

/** Copy, TXT and Word, for texts with simple Markdown. */
export function TextActions({ text, name, title }: { text: string; name: string; title: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap gap-2">
      <CopyButton text={plainText(text)} />
      <DownloadButton text={plainText(text)} name={`${name}.txt`} />
      <Button variant="ghost" size="sm" disabled={!text} onClick={() => void toWord(text, title).then((blob) => { setProblem(null); downloadBlob(blob, `${name}.docx`); }, (error) => setProblem(toUserMessage(error)))}>
        <FileText aria-hidden className="size-4" /> Download Word
      </Button>
      <div role="alert" className="basis-full empty:hidden">{problem && <Caution>{problem}</Caution>}</div>
    </div>
  );
}

export const Problems = ({ items }: { items: string[] }) => (
  <div role="alert">
    {items.length > 0 && (
      <ul className="space-y-1.5 rounded-card border border-danger/40 bg-danger/5 px-4 py-3 text-sm leading-relaxed">
        {items.map((item) => <li key={item} className="flex gap-2.5 wrap-anywhere"><TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" /> {item}</li>)}
      </ul>
    )}
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => <p className="rounded-card border border-dashed border-line px-6 py-10 text-center leading-relaxed text-muted">{children}</p>;

export const Small = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed text-muted">{children}</p>;
