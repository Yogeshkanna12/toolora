"use client";

import { RotateCw, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button, buttonClass } from "@/components/ui/Button";
import { Caution, field, panel, ServiceNotice, useConsent } from "@/features/assistant/components/parts";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/lib/constants";
import { useObjectUrl } from "@/lib/use-object-url";
import { useTask } from "@/lib/use-task";
import { findDoubts, openPages, readPage, turnPage, type Page, type Reading } from "../pages";
import { Problems, Small, TextActions } from "./shared";

function PagePicture({ page, className }: { page: Page; className?: string }) {
  const url = useObjectUrl(page.image);
  // eslint-disable-next-line @next/next/no-img-element -- a local picture that must not go through the image server
  return url && <img src={url} alt={page.name} className={className} />;
}

export function HandwritingTool() {
  const textId = useId();
  const [pages, setPages] = useState<Page[]>([]);
  const [readings, setReadings] = useState<Record<number, Reading>>({});
  const [problems, setProblems] = useState<string[]>([]);
  const [active, setActive] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const { state, run, reset } = useTask<unknown>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const page = pages[Math.min(active, pages.length - 1)];
  const reading = page && readings[page.id];
  const left = pages.filter(({ id }) => !readings[id]);
  const doubts = reading ? findDoubts(reading.text) : [];
  const all = pages.map(({ id }) => readings[id]?.text.trim()).filter(Boolean).join("\n\n");
  const open = pages.reduce((sum, { id }) => sum + findDoubts(readings[id]?.text ?? "").length, 0);

  const add = (files: File[]) => void run((context) => openPages(files, LIMITS.maxPages - pages.length, context).then((result) => {
    setPages((known) => [...known, ...result.pages]);
    setProblems(result.problems);
  })).then(() => reset());

  const start = () => void run(async (context) => {
    setProblems([]);
    for (const [i, next] of left.entries()) {
      context.report(left.length > 1 ? `Reading page ${i + 1} of ${left.length}` : "Reading the page", left.length > 1 ? i / left.length : undefined);
      const result = await readPage(next, context);
      if (context.signal.aborted) return;
      setReadings((known) => ({ ...known, [next.id]: result }));
      if (!i) setActive(pages.indexOf(next));
    }
  });

  const forget = (id: number) => setReadings((known) => Object.fromEntries(Object.entries(known).filter(([key]) => Number(key) !== id)));
  const turn = (which: Page) => void turnPage(which).then((turned) => { forget(which.id); setPages((known) => known.map((item) => (item.id === which.id ? turned : item))); });
  const remove = (which: Page) => { forget(which.id); setPages((known) => known.filter((item) => item.id !== which.id)); setActive(0); };
  const edit = (text: string) => page && setReadings((known) => ({ ...known, [page.id]: { ...known[page.id], text } }));
  const show = (start: number, end: number) => { area.current?.focus(); area.current?.setSelectionRange(start, end); };

  const warnings = [...new Set(pages.filter(({ id, warning }) => warning && !readings[id]).map(({ name, warning }) => `${name}: ${warning}`))];
  return (
    <ToolWorkspace
      main={
        <>
          <FileDropzone kind="page" multiple compact={pages.length > 0} disabled={working || pages.length >= LIMITS.maxPages} privacy="A picture of each page is sent to Cloudflare to be read, after asking you." onFiles={add} />
          <Problems items={problems} />
          {pages.length > 0 && (
            <ul aria-label="Pages" className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {pages.map((item, i) => (
                <li key={item.id} className={cn("overflow-hidden rounded-card border bg-surface", page === item && Object.keys(readings).length ? "border-primary" : "border-line")}>
                  <button type="button" aria-label={`Show page ${i + 1}`} aria-pressed={page === item} onClick={() => setActive(i)} className="block w-full bg-white/5"><PagePicture page={item} className="aspect-[4/3] w-full object-contain" /></button>
                  <div className="flex items-center justify-between gap-1 px-2 py-1.5">
                    <span className="min-w-0 truncate pl-1 text-sm text-muted">{i + 1}{readings[item.id] ? " · read" : ""}</span>
                    <span className="flex">
                      <button type="button" aria-label={`Turn page ${i + 1}`} disabled={working} onClick={() => turn(item)} className="p-2 text-muted hover:text-white disabled:opacity-45"><RotateCw aria-hidden className="size-4" /></button>
                      <button type="button" aria-label={`Remove page ${i + 1}`} disabled={working} onClick={() => remove(item)} className="p-2 text-muted hover:text-white disabled:opacity-45"><Trash2 aria-hidden className="size-4" /></button>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {warnings.map((warning) => <Caution key={warning}>{warning}</Caution>)}
          <ProcessingStatus state={state} onCancel={reset} />
          {page && reading && (
            <section aria-label="Text" className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <ResultHeading>Your text</ResultHeading>
                <TextActions text={all} name="handwritten-notes" title="Handwritten notes" />
              </div>
              {pages.length > 1 && (
                <div role="group" aria-label="Choose a page" className="mt-4 flex flex-wrap gap-2">
                  {pages.map((item, i) => readings[item.id] && <button key={item.id} type="button" aria-pressed={item === page} onClick={() => setActive(i)} className={cn(buttonClass("ghost", "sm"), item === page && "border-primary bg-primary/20")}>Page {i + 1}</button>)}
                </div>
              )}
              <div className="mt-5 grid items-start gap-5 xl:grid-cols-2">
                <div className="overflow-auto rounded-control border border-line bg-white/5 xl:max-h-[36rem]"><PagePicture page={page} className="w-full" /></div>
                <div className="min-w-0">
                  {reading.note && <div className="mb-3"><Caution>{reading.note}</Caution></div>}
                  <label htmlFor={textId} className="block text-sm text-muted">Compare with the page and correct mistakes here.</label>
                  <textarea ref={area} id={textId} dir="auto" rows={16} value={reading.text} onChange={(event) => edit(event.target.value)} className={cn(field, "mt-2 block resize-y")} />
                </div>
              </div>
              {doubts.length > 0 && (
                <div className="mt-5">
                  <h3 className="font-ui font-semibold">Uncertain on this page</h3>
                  <p className="mt-1 text-sm text-muted">Press one to find it in the text. [word?] is a guess, [unreadable] could not be read.</p>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {doubts.map((doubt) => (
                      <li key={doubt.start} className="flex">
                        <button type="button" onClick={() => show(doubt.start, doubt.end)} className={cn(buttonClass("ghost", "sm"), "border-warning/50 text-warning", doubt.guess && "rounded-r-none")}>{doubt.guess ?? "Unreadable"}</button>
                        {doubt.guess && <button type="button" aria-label={`Accept ${doubt.guess}`} onClick={() => edit(reading.text.slice(0, doubt.start) + doubt.guess + reading.text.slice(doubt.end))} className={cn(buttonClass("ghost", "sm"), "rounded-l-none border-l-0 border-warning/50")}>Correct</button>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-5"><Caution>{open ? `${open} uncertain ${open === 1 ? "place is" : "places are"} still marked in the text. ` : ""}The AI can also misread a word without noticing, so compare names, numbers and formulas with the page.</Caution></div>
            </section>
          )}
        </>
      }
      settings={
        <>
          <div>
            <h2 className="font-ui font-semibold">For the best result</h2>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted">
              <li>Daylight, without shadows</li>
              <li>Straight from above, the page fills the picture</li>
              <li>The right way up: use the arrow to turn a page</li>
            </ul>
          </div>
          <Button size="lg" className="w-full" disabled={working || !left.length} onClick={() => guard(start, "image")}>{left.length > 1 ? `Read ${left.length} pages` : "Read page"}</Button>
          <Small>Up to {LIMITS.maxPages} pages at a time. Drawings and difficult formulas are not converted.</Small>
          <div><ServiceNotice what="image" />{dialog}</div>
        </>
      }
    />
  );
}
