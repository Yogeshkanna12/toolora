"use client";

import { Check, Cloud, Copy, Download, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { LANGUAGES, languageList, type Language } from "@/lib/ai/text/languages";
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

/** Named after who receives the text. With another provider, visitors have to be asked again. */
const AGREED = "toolora-ai-text-cloudflare";
const remembers = () => {
  try {
    return localStorage.getItem(AGREED) === "yes";
  } catch {
    return false; // Storage is blocked, so it is asked once per visit.
  }
};

/** Asks once, before the first text leaves the device. */
export function useConsent() {
  const agreed = useRef(false);
  const [waiting, setWaiting] = useState<{ go: () => void } | null>(null);
  const guard = (go: () => void) => {
    if (agreed.current || remembers()) go();
    else setWaiting({ go });
  };
  const agree = () => {
    agreed.current = true;
    try {
      localStorage.setItem(AGREED, "yes");
    } catch {}
    const go = waiting?.go;
    setWaiting(null);
    go?.();
  };
  const dialog = (
    <Dialog open={waiting !== null} onClose={() => setWaiting(null)} label="Before you start" className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-card border border-line bg-surface p-6 text-white backdrop:bg-black/70 md:p-8">
      <h2 className="font-ui text-2xl font-semibold tracking-tight">Your text will be sent to an AI service</h2>
      <p className="mt-4 leading-relaxed text-muted">
        This tool sends your text, through our server, to Cloudflare, the company that runs the AI. We do not store it. Cloudflare says it does not keep it after answering, except where security or the law requires it, and does not train AI with it.
      </p>
      <p className="mt-3 leading-relaxed text-muted">Leave out names, addresses, passwords and anything private. Files stay on your device: only their text is sent.</p>
      <p className="mt-3 leading-relaxed text-muted"><strong className="font-medium text-white">Under 18? Ask a parent or guardian first.</strong> The AI can be wrong, so check important things.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={agree}>Agree and continue</Button>
        <Button variant="ghost" onClick={() => setWaiting(null)}>Not now</Button>
      </div>
      <p className="mt-4 text-sm text-muted">You will not be asked again in this browser.</p>
    </Dialog>
  );
  return { guard, dialog };
}

export const ServiceNotice = () => (
  <div className="flex items-start gap-3 border-t border-line pt-5 text-sm leading-relaxed text-muted">
    <Cloud aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
    <p className="min-w-0">Nothing to download. Your text is sent to <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer" className="underline underline-offset-4 hover:text-white">Cloudflare</a>, which runs the AI. It is not stored by us or used to train AI. Leave out anything private. Under 18? Ask a parent or guardian first.</p>
  </div>
);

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
