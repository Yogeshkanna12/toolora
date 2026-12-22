"use client";

import { ArrowLeftRight } from "lucide-react";
import { useEffect, useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { detectLanguage, LANGUAGES, type Detected, type Language } from "@/lib/ai/text/languages";
import { routeOf } from "@/lib/ai/text/translator";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { translateText } from "../translate-text";
import { CopyButton, DownloadButton, LanguageSelect, ModelNotice, panel, useTranslator } from "./parts";
import { isTooLong, TextInput } from "./TextInput";

const EXAMPLE = "Good morning! I have a reservation for two nights under the name Garcia. Our flight was delayed, so we will arrive around 11 p.m. Could you please keep the room for us?\n\nIs breakfast included, and how far is the hotel from the train station?";

type Source = Language | "auto";

export function TranslateTool() {
  const [text, setText] = useState("");
  const [from, setFrom] = useState<Source>("auto");
  const [to, setTo] = useState<Language>("es");
  const [found, setFound] = useState<{ text: string; result: Detected } | null>(null);
  const [draft, setDraft] = useState("");
  const { state, run, reset } = useTask<{ text: string; to: Language }>();
  const translator = useTranslator();
  const working = state.status === "working";

  // Waits for a pause in typing.
  useEffect(() => {
    if (from !== "auto" || !text.trim()) return;
    let current = true;
    const timer = window.setTimeout(() => void detectLanguage(text).then((result) => current && setFound({ text, result }), () => {}), 300);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [text, from]);

  const detected = from === "auto" && found && text.trim() ? found.result : null;
  const source = from === "auto" ? (detected?.language ?? null) : from;
  const output = state.status === "done" ? state.result.text : draft;

  const clear = () => {
    reset();
    setDraft("");
  };

  const start = () => {
    setDraft("");
    void run(async (context) => {
      const result: Detected = from === "auto" ? await detectLanguage(text) : { language: from };
      if (!result.language) throw new ToolError(result.other ? `This text seems to be in ${result.other}, which this tool cannot translate reliably. Choose the language yourself if that is wrong.` : "The language could not be recognised. Choose it in the list above the text.");
      if (from === "auto") setFound({ text, result });
      if (result.language === to) throw new ToolError(`This text is already in ${LANGUAGES[to]}. Choose another language to translate into.`);
      return { text: await translateText(text, result.language, to, translator, context, setDraft), to };
    });
  };

  const swap = () => {
    const next = source ?? "en";
    const result = state.status === "done" ? state.result.text : null;
    clear();
    setFrom(to);
    setTo(next === to ? (to === "en" ? "es" : "en") : next);
    if (result) setText(result);
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 rounded-card border border-line bg-surface p-5 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
        <LanguageSelect<Source> label="Translate from" value={from} extra={[{ value: "auto", label: detected?.language ? `Detected: ${LANGUAGES[detected.language]}` : "Detect language" }]} disabled={working} onChange={(next) => { setFrom(next); clear(); }} />
        <IconButton icon={ArrowLeftRight} label="Swap languages" disabled={working} onClick={swap} className="justify-self-center border border-line sm:mb-0.5" />
        <LanguageSelect<Language> label="Translate into" value={to} disabled={working} onChange={(next) => { setTo(next); clear(); }} />
      </div>
      {detected && !detected.language && detected.other && <p className="text-sm leading-relaxed text-warning">This looks like {detected.other}, which this tool cannot translate reliably. Choose the language yourself if that is wrong.</p>}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <TextInput label="Your text" placeholder="Type or paste text, or open a document" value={text} example={EXAMPLE} upload rows={12} disabled={working} onChange={(next) => { setText(next); clear(); }} />
        <section aria-label="Translation" aria-busy={working} className={panel}>
          <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
            <h2 className="font-ui font-semibold">Translation</h2>
            {state.status === "done" && <div className="flex flex-wrap gap-2"><CopyButton text={output} /><DownloadButton text={output} name={`translation-${state.result.to}.txt`} /></div>}
          </div>
          <div dir="auto" lang={to} tabIndex={0} aria-label="Translated text" className="mt-4 max-h-128 min-h-80 overflow-y-auto rounded-control border border-line bg-background px-4 py-3 leading-relaxed whitespace-pre-wrap wrap-anywhere">
            {output || <span className="text-muted">The translation appears here.</span>}
          </div>
        </section>
      </div>
      <ProcessingStatus state={state} onCancel={clear} />
      <div className="grid gap-5 rounded-card border border-line bg-surface p-5 md:grid-cols-[auto_minmax(0,1fr)] md:items-center md:gap-8">
        <Button size="lg" className="w-full md:w-56" disabled={working || !text.trim() || isTooLong(text)} onClick={start}>Translate</Button>
        <div className="space-y-3 [&>div]:border-0 [&>div]:pt-0">
          <ModelNotice models={routeOf(source ?? "en", to)} refresh={state.status} />
          {source && source !== "en" && to !== "en" && source !== to && <p className="text-sm leading-relaxed text-muted">From {LANGUAGES[source]} to {LANGUAGES[to]} goes through English, which can lose nuances.</p>}
        </div>
      </div>
    </div>
  );
}
