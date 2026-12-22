"use client";

import { Check, Copy, Cpu, Download, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { missingBytes } from "@/lib/ai/text/files";
import { LANGUAGES, languageList, type Language } from "@/lib/ai/text/languages";
import { createTranslator } from "@/lib/ai/text/translator";
import { holdWriter } from "@/lib/ai/text/writer";
import { cn } from "@/lib/cn";
import { downloadBlob } from "@/lib/download";

export const panel = "rounded-card border border-line bg-surface p-5 md:p-6";
export const field = "w-full rounded-control border border-line bg-background px-4 py-3 leading-relaxed text-white placeholder:text-muted hover:border-line-strong focus-visible:border-primary disabled:opacity-60";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = (next: "copied" | "failed") => {
    setState(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2500);
  };
  return (
    <Button variant="ghost" size="sm" disabled={!text} onClick={() => void navigator.clipboard.writeText(text).then(() => show("copied"), () => show("failed"))}>
      {state === "copied" ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
      <span aria-live="polite">{state === "copied" ? "Copied" : state === "failed" ? "Select the text and copy it" : label}</span>
    </Button>
  );
}

export const DownloadButton = ({ text, name }: { text: string; name: string }) => (
  <Button variant="ghost" size="sm" disabled={!text} onClick={() => downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), name)}>
    <Download aria-hidden className="size-4" /> Download TXT
  </Button>
);

/** Bold words, headings and lists, as the model writes them. Everything else stays plain text. */
export function RichText({ text, className }: { text: string; className?: string }) {
  const inline = (line: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).map((part, i) =>
      part.startsWith("**") && part.length > 4 ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : /^\*[^*]+\*$/.test(part) ? <em key={i}>{part.slice(1, -1)}</em> : part,
    );
  return (
    <div dir="auto" className={cn("space-y-3 leading-relaxed wrap-anywhere", className)}>
      {text.split("\n").map((line, i) => {
        const item = /^\s*([-*•]|\d{1,2}[.)])\s+(.*)$/.exec(line);
        if (!line.trim()) return null;
        if (/^#{1,6} /.test(line)) return <h3 key={i} className="pt-2 font-ui text-lg font-semibold">{inline(line.replace(/^#+ /, ""))}</h3>;
        if (item) return <p key={i} className="flex gap-3"><span aria-hidden={!/\d/.test(item[1])} className="shrink-0 text-accent tabular-nums">{/\d/.test(item[1]) ? item[1] : "•"}</span><span className="min-w-0">{inline(item[2])}</span></p>;
        return <p key={i}>{inline(line)}</p>;
      })}
    </div>
  );
}

/** The same text without the marks, for copying into an email or a document. */
export const plainText = (text: string) => text.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/^#+ /gm, "").replace(/(?<!\*)\*([^*\s][^*\n]*)\*(?!\*)/g, "$1");

export const Caution = ({ children }: { children: ReactNode }) => (
  <p className="flex items-start gap-2.5 text-sm leading-relaxed text-warning">
    <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" /> <span className="min-w-0 wrap-anywhere">{children}</span>
  </p>
);

/** Says what will be downloaded before it is, and what the device needs. */
export function ModelNotice({ models, refresh }: { models: string[]; refresh: unknown }) {
  const [state, setState] = useState<{ key: string; missing: number } | null>(null);
  const [small, setSmall] = useState(false);
  const key = models.join();
  const writes = models.includes("writer");
  useEffect(() => {
    let current = true;
    missingBytes(key ? key.split(",") : []).then((missing) => current && setState({ key, missing }), () => {});
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
    setSmall(((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4);
    return () => {
      current = false;
    };
  }, [key, refresh]);
  const missing = state?.key === key ? state.missing : null;
  return (
    <div className="flex items-start gap-3 border-t border-line pt-5 text-sm leading-relaxed text-muted">
      <Cpu aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="min-w-0 space-y-2">
        <p>
          The AI runs on your device. Your text is never uploaded.{" "}
          {missing ? <strong className="font-medium text-white">The first use downloads {Math.max(1, Math.round(missing / 1e6))} MB, once.{missing > 1e8 ? " Wi-Fi is best." : ""}</strong> : missing === 0 && key ? "The AI model is already here." : ""}
        </p>
        {writes && (
          <p>
            It needs about 1.5 GB of free memory.{small && <span className="text-warning"> Your device may have too little.</span>}{" "}
            Built with Google&apos;s Gemma 3, under the <a href="https://ai.google.dev/gemma/terms" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-white">Gemma terms</a>.
          </p>
        )}
      </div>
    </div>
  );
}

export function LanguageSelect<T extends string>({ label, value, extra = [], onChange, disabled }: { label: string; value: T; extra?: { value: T; label: string }[]; onChange: (value: T) => void; disabled?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className="mb-2.5 block text-sm font-medium">{label}</span>
      <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as T)} className={cn(field, "min-h-11 py-2")}>
        {extra.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        {languageList.map((code: Language) => <option key={code} value={code}>{LANGUAGES[code]}</option>)}
      </select>
    </label>
  );
}

/** One translator per open tool. It gives its memory back when the visitor leaves. */
export function useTranslator() {
  const [translator] = useState(createTranslator);
  useEffect(() => () => translator.stop(), [translator]);
  return translator;
}

export const useWriter = () => useEffect(holdWriter, []);
