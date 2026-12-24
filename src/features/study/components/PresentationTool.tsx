"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Caution, field, panel, useConsent } from "@/features/assistant/components/parts";
import { TextInput } from "@/features/assistant/components/TextInput";
import { estimateTokens, REQUEST_TOKENS } from "@/features/assistant/protocol";
import { findAdditions } from "@/features/assistant/text";
import { cn } from "@/lib/cn";
import { downloadBlob } from "@/lib/download";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { createDeck, readWishes, slidesFor, type Kept } from "../deck";
import { layDeck, THEMES, type ThemeId } from "../deck-layout";
import { FIELD, SLIDES, type Deck, type Slide } from "../protocol";
import { SlideView } from "./SlideView";
import { Empty, Field, Small } from "./shared";

const EXAMPLE = "The school garden started in 2021 with 12 students. Today 46 students take part. They grow tomatoes, beans, herbs and strawberries on 80 square metres. Every class looks after one bed for a term.\n\nThe garden teaches biology, because students see how plants grow. It teaches teamwork, because watering has to be shared. The food goes to the school kitchen, about 60 kilos last year.\n\nThe biggest problem is water in the summer holidays. A rain barrel and a timer would solve it and cost 240 euros. We ask the parents' council to pay for them before June.";

/** Without the slides with code: those are the AI's own examples, so their numbers are not from the content. */
const textOf = (deck: Deck) => [deck.title, deck.subtitle, ...deck.slides.filter((slide) => !slide.code).flatMap((slide) => [slide.title, ...slide.points.flatMap((point) => [point.head ?? "", point.text]), slide.notes])].filter(Boolean).join("\n");
/** One point on each line, with "Name: text" for points that have a name. */
const toLines = (slide: Slide) => slide.points.map((point) => (point.head ? `${point.head}: ${point.text}` : point.text)).join("\n");
const fromLines = (text: string, before: Slide): Slide["points"] => {
  const named = before.points.length > 0 && before.points.every((point) => point.head);
  return text.split("\n").slice(0, 12).map((line) => {
    const [, head, rest] = (named && /^([^:]{1,50}): ?(.*)$/.exec(line)) || [];
    return head !== undefined ? { head, text: rest } : { text: line };
  });
};

export function PresentationTool() {
  const countId = useId();
  const pointsId = useId();
  const codeId = useId();
  const outputId = useId();
  const [text, setText] = useState("");
  const [topic, setTopic] = useState("");
  const [instructions, setInstructions] = useState("");
  /** Until the visitor moves the slider, the number comes from the request. */
  const [chosen, setChosen] = useState<number | null>(null);
  const wishes = useMemo(() => readWishes(topic, text), [topic, text]);
  const asked = useMemo(() => slidesFor(`${wishes.topic}\n${instructions}`), [wishes, instructions]);
  const count = chosen ?? asked?.slides ?? 8;
  const kept = useRef<Kept | null>(null);
  const [bare, setBare] = useState<number[]>([]);
  const [theme, setTheme] = useState<ThemeId>("violet");
  const [deck, setDeck] = useState<Deck | null>(null);
  const [doubts, setDoubts] = useState<string[]>([]);
  const [grounded, setGrounded] = useState(true);
  const [current, setCurrent] = useState(0);
  const [round, setRound] = useState(0);
  const { state, run, reset } = useTask<{ deck: Deck; bare: number[] }>();
  const saving = useTask<void>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const slides = useMemo(() => (deck ? layDeck(deck) : []), [deck]);
  const at = Math.min(current, slides.length - 1);
  const shown = slides[at];
  const index = shown?.source ?? null;
  const slide = index === null ? null : deck?.slides[index];

  const start = () => void run(async (context) => {
    if (estimateTokens(text) > REQUEST_TOKENS.slides - 600) throw new ToolError("This text is too long for one presentation. Use the part that matters most.");
    return createDeck({ kind: "slides", ...wishes, instructions, count }, context, kept);
  }).then((made) => {
    if (!made) return;
    const next = made.deck;
    setDeck(next);
    setBare(made.bare);
    setGrounded(wishes.text.trim() !== "");
    setDoubts(wishes.text.trim() ? findAdditions(`${topic}\n${text}\n${instructions}`, textOf(next)).filter((item) => /\d/.test(item)) : []);
    setCurrent(0);
    setRound((known) => known + 1);
  });

  const save = () => deck && void saving.run(async (context) => {
    context.report("Making the PowerPoint file");
    const { toPptx } = await import("../pptx");
    const blob = await toPptx(slides, theme, deck.title);
    downloadBlob(blob, `${deck.title.replace(/[^\p{L}\p{N} -]+/gu, "").trim().slice(0, 60) || "presentation"}.pptx`);
  });

  const change = (part: Partial<Slide>) => setDeck((known) => known && { ...known, slides: known.slides.map((item, i) => (i === index ? { ...item, ...part } : item)) });
  const show = (source: number, list = deck?.slides ?? []) => setCurrent(Math.max(0, layDeck({ ...deck!, slides: list }).findIndex((item) => item.source === source)));
  const move = (from: number, by: number) => {
    if (!deck) return;
    const list = [...deck.slides];
    [list[from], list[from + by]] = [list[from + by], list[from]];
    setDeck({ ...deck, slides: list });
    show(from + by, list);
  };
  const remove = (which: number) => deck && (setDeck({ ...deck, slides: deck.slides.filter((_, i) => i !== which) }), setCurrent(Math.max(0, at - 1)));
  const add = () => {
    if (!deck) return;
    const list = [...deck.slides, { title: "New slide", points: [{ text: "Your first point" }], notes: "" }];
    setDeck({ ...deck, slides: list });
    show(list.length - 1, list);
  };

  return (
    <ToolWorkspace
      main={
        <>
          <TextInput label="Content" upload placeholder="Paste text or open a document. Leave empty to start from a topic only." rows={8} limit={FIELD.slides} value={text} example={EXAMPLE} disabled={working} onChange={setText} />
          <div className={cn(panel, "grid gap-5 sm:grid-cols-2")}>
            <Field label="Topic" optional={text.trim() !== ""} value={topic} max={FIELD.topic} placeholder="For example: Renewable energy" disabled={working} onChange={setTopic} />
            <Field label="Instructions" optional value={instructions} max={FIELD.instructions} placeholder="For example: for parents, friendly tone" disabled={working} onChange={setInstructions} />
          </div>
          <ProcessingStatus state={state} onCancel={reset} />
          {deck && shown && (
            <section aria-label="Presentation" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <ResultHeading key={round}>Your presentation</ResultHeading>
                <Button disabled={saving.state.status === "working"} onClick={save}><Download aria-hidden className="size-4" /> Download PowerPoint</Button>
              </div>
              <div className="mt-4 empty:hidden"><ProcessingStatus state={saving.state} /></div>

              <div className="mt-5 overflow-hidden rounded-control border border-line"><SlideView slide={shown} theme={theme} number={at + 1} className="block h-auto w-full" /></div>
              <div className="mt-3 flex items-center justify-between gap-3">
                <Button variant="ghost" size="sm" disabled={!at} onClick={() => setCurrent(at - 1)}><ChevronLeft aria-hidden className="size-4" /> Back</Button>
                <p role="status" className="text-sm text-muted tabular-nums">Slide {at + 1} of {slides.length}</p>
                <Button variant="ghost" size="sm" disabled={at === slides.length - 1} onClick={() => setCurrent(at + 1)}>Next <ChevronRight aria-hidden className="size-4" /></Button>
              </div>

              <div className="mt-6 space-y-5 border-t border-line pt-6">
                {slide && index !== null ? (
                  <>
                    <Field label="Slide title" value={slide.title} max={100} onChange={(title) => change({ title })} />
                    <div>
                      <label htmlFor={pointsId} className="mb-2 block text-sm font-medium">Points, one on each line</label>
                      <textarea id={pointsId} dir="auto" rows={Math.max(4, slide.points.length + 1)} maxLength={2500} value={toLines(slide)} onChange={(event) => change({ points: fromLines(event.target.value, slide) })} className={cn(field, "block resize-y")} />
                    </div>
                    {slide.code && (
                      <>
                        <div>
                          <label htmlFor={codeId} className="mb-2 block text-sm font-medium">Code{slide.code.language && ` (${slide.code.language})`}</label>
                          <textarea id={codeId} dir="ltr" wrap="off" spellCheck={false} rows={Math.min(16, slide.code.text.split("\n").length + 1)} maxLength={FIELD.code} value={slide.code.text} onChange={(event) => change({ code: { ...slide.code!, text: event.target.value } })} className={cn(field, "block resize-y font-mono text-sm")} />
                        </div>
                        <div>
                          <label htmlFor={outputId} className="mb-2 block text-sm font-medium">Output <span className="font-normal text-muted">(optional)</span></label>
                          <textarea id={outputId} dir="ltr" wrap="off" spellCheck={false} rows={Math.min(8, slide.code.output.split("\n").length + 1)} maxLength={FIELD.code} value={slide.code.output} onChange={(event) => change({ code: { ...slide.code!, output: event.target.value } })} className={cn(field, "block resize-y font-mono text-sm")} />
                        </div>
                      </>
                    )}
                    <Field label="Speaker notes" rows={4} value={slide.notes} max={1500} hint="Only you see these, in PowerPoint's presenter view." onChange={(notes) => change({ notes })} />
                  </>
                ) : (
                  <>
                    <Field label="Title" value={deck.title} max={110} onChange={(title) => setDeck({ ...deck, title })} />
                    <Field label="Subtitle" optional value={deck.subtitle} max={140} onChange={(subtitle) => setDeck({ ...deck, subtitle })} />
                  </>
                )}
              </div>

              <div className="mt-6 border-t border-line pt-6">
                <h3 className="font-ui font-semibold">Outline</h3>
                <ol className="mt-3 divide-y divide-line border-y border-line">
                  <li><button type="button" onClick={() => setCurrent(0)} className={cn("w-full py-3 text-left wrap-anywhere hover:text-accent", !at && "text-accent")}>1. {deck.title}</button></li>
                  {deck.slides.map((item, i) => (
                    <li key={i} className="flex items-center gap-1">
                      <button type="button" onClick={() => show(i)} className={cn("min-w-0 flex-1 py-3 text-left wrap-anywhere hover:text-accent", index === i && "text-accent")}>{slides.findIndex((laid) => laid.source === i) + 1}. {item.title}</button>
                      <button type="button" aria-label={`Move ${item.title} up`} disabled={!i} onClick={() => move(i, -1)} className="p-2.5 text-muted hover:text-white disabled:opacity-30"><ArrowUp aria-hidden className="size-4" /></button>
                      <button type="button" aria-label={`Move ${item.title} down`} disabled={i === deck.slides.length - 1} onClick={() => move(i, 1)} className="p-2.5 text-muted hover:text-white disabled:opacity-30"><ArrowDown aria-hidden className="size-4" /></button>
                      <button type="button" aria-label={`Remove ${item.title}`} disabled={deck.slides.length < 2} onClick={() => remove(i)} className="p-2.5 text-muted hover:text-white disabled:opacity-30"><Trash2 aria-hidden className="size-4" /></button>
                    </li>
                  ))}
                </ol>
                <Button variant="ghost" size="sm" className="mt-4" disabled={deck.slides.length >= 30} onClick={add}><Plus aria-hidden className="size-4" /> Add a slide</Button>
              </div>
              <div className="mt-5 space-y-2">
                {slides.length > deck.slides.length + 1 && <Small>Slides with a lot of text continue on a second slide, so that everything stays readable.</Small>}
                {bare.length > 0 && <Caution>The AI wrote no code for slide {bare.join(", ")}.</Caution>}
                {deck.slides.some((item) => item.code) && <Caution>The code and its output were written by AI and were not run. Try each example before you present it.</Caution>}
                {doubts.length > 0 && <Caution>Not found in your content: {doubts.join(", ")}. Check these figures.</Caution>}
                <Caution>{grounded ? "AI can make mistakes. Compare the slides with your content." : "This was written from the AI's general knowledge. Check the facts before you present."}</Caution>
              </div>
            </section>
          )}
          {!deck && !working && state.status === "idle" && <Empty>Your slides appear here. You can edit every word before you download.</Empty>}
        </>
      }
      settings={
        <>
          {dialog}
          <div>
            <label htmlFor={countId} className="mb-2.5 flex justify-between text-sm font-medium">Number of slides <output htmlFor={countId} className="tabular-nums">{count}</output></label>
            <input id={countId} type="range" min={SLIDES.min} max={SLIDES.max} value={count} disabled={working} onChange={(event) => setChosen(Number(event.target.value))} className="h-11 w-full accent-primary" />
            {asked && (chosen === null || chosen < asked.slides || (asked.examples ?? 0) > SLIDES.max - 2) && (
              <Small>{(asked.examples ?? 0) > SLIDES.max - 2 ? `At most ${SLIDES.max} slides are possible, so not all ${asked.examples} examples fit on slides of their own.`
                : chosen !== null ? `Your request needs ${asked.slides} slides. With ${chosen}, some of it will be left out.`
                : asked.examples ? `Set from your request: a title, ${asked.examples} examples and a summary.` : "Set from your request."}</Small>
            )}
          </div>
          <OptionGroup<ThemeId> legend="Design" value={theme} onChange={setTheme} options={(Object.keys(THEMES) as ThemeId[]).map((value) => ({ value, label: THEMES[value].name }))} />
          <Button size="lg" className="w-full" disabled={working || !(text.trim() || topic.trim()) || text.length > FIELD.slides} onClick={() => guard(start)}>{deck ? "Create again" : "Create slides"}</Button>
          {deck && <Small>Creating again replaces your slides and changes.</Small>}
          <Small>The title slide counts. The PowerPoint file is made on your device and has no pictures.</Small>
        </>
      }
    />
  );
}
