"use client";

import { Download, Trash2, ZoomIn, ZoomOut } from "lucide-react";
import { useLayoutEffect, useId, useMemo, useRef, useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { askJson } from "@/features/assistant/client";
import { Caution, field, panel, ServiceNotice, useConsent } from "@/features/assistant/components/parts";
import { TextInput } from "@/features/assistant/components/TextInput";
import { canvasToBlob, createCanvas, releaseCanvas } from "@/lib/canvas";
import { cn } from "@/lib/cn";
import { downloadBlob } from "@/lib/download";
import { toUserMessage, ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { drawDiagram } from "../diagram-layout";
import { DIAGRAM_TYPES, FIELD, type Diagram, type DiagramType } from "../protocol";
import { DiagramView, type Look } from "./DiagramView";
import { Empty, Field, Small } from "./shared";

const EXAMPLE = "A student borrows a library book. They search the catalogue. If the book is available, they take it to the desk, the librarian scans the card and the book, and they get a return date. If not, they reserve it and get an email when it is back.";

const fileName = (title: string) => title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 50) || "diagram";

async function toPng(svg: string, width: number, height: number): Promise<Blob> {
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();
  const scale = Math.min(2, Math.sqrt(16_000_000 / (width * height)));
  const { canvas, context } = createCanvas(Math.round(width * scale), Math.round(height * scale));
  try {
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas, "image/png");
  } finally {
    releaseCanvas(canvas);
  }
}

export function DiagramTool() {
  const typeId = useId();
  const [description, setDescription] = useState("");
  const [type, setType] = useState<DiagramType | "auto">("auto");
  const [diagram, setDiagram] = useState<Diagram | null>(null);
  const [change, setChange] = useState("");
  const [look, setLook] = useState<Look>("dark");
  const [zoom, setZoom] = useState<number | null>(null);
  const [room, setRoom] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const frame = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const { state, run, reset } = useTask<Diagram>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const picture = useMemo(() => diagram && drawDiagram(diagram), [diagram]);
  // As large as fits, but never so small that it cannot be read. Then the frame scrolls.
  const fitted = picture && room ? Math.min(1.25, Math.max(0.55, room / picture.width)) : 1;
  const scale = zoom ?? fitted;

  const shown = diagram !== null;
  useLayoutEffect(() => {
    if (!frame.current) return;
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [shown]);

  const start = (current: Diagram | null) => void run(async (context) => {
    context.report(current ? "Changing the diagram" : "Planning the diagram");
    const next = await askJson<Diagram>({ kind: "diagram", description: current ? "" : description, type: current ? current.type : type, current, change: current ? change : "" }, context);
    if (!Array.isArray(next.nodes) || next.nodes.length < 2) throw new ToolError("The AI service sent an unusable answer. Please try again.");
    return next;
  }).then((next) => {
    if (!next) return;
    setDiagram(next);
    setRound((known) => known + 1);
    setChange("");
    setZoom(null);
    setProblem(null);
  });

  const save = async (kind: "svg" | "png") => {
    if (!svg.current || !picture || !diagram) return;
    try {
      const copy = svg.current.cloneNode(true) as SVGSVGElement;
      copy.removeAttribute("class");
      copy.setAttribute("width", String(picture.width));
      copy.setAttribute("height", String(picture.height));
      const text = new XMLSerializer().serializeToString(copy);
      downloadBlob(kind === "svg" ? new Blob([text], { type: "image/svg+xml" }) : await toPng(text, picture.width, picture.height), `${fileName(diagram.title)}.${kind}`);
      setProblem(null);
    } catch (error) {
      setProblem(toUserMessage(error));
    }
  };

  const rename = (id: string, label: string) => setDiagram((known) => known && { ...known, nodes: known.nodes.map((node) => (node.id === id ? { ...node, label } : node)) });
  const remove = (id: string) => setDiagram((known) => known && { ...known, nodes: known.nodes.filter((node) => node.id !== id), edges: known.edges.filter((edge) => edge.from !== id && edge.to !== id) });

  return (
    <ToolWorkspace
      main={
        <>
          <TextInput label="What should the diagram show?" placeholder="Describe the steps, parts or ideas, and how they are connected" rows={6} limit={FIELD.description} value={description} example={EXAMPLE} disabled={working} onChange={(next) => { setDescription(next); if (state.status !== "idle") reset(); }} />
          <ProcessingStatus state={state} onCancel={reset} />
          {diagram && picture && (
            <section aria-label="Diagram" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <ResultHeading key={round}>{diagram.title}</ResultHeading>
                <div className="flex flex-wrap gap-2">
                  <Button variant="ghost" size="sm" onClick={() => void save("png")}><Download aria-hidden className="size-4" /> PNG</Button>
                  <Button variant="ghost" size="sm" onClick={() => void save("svg")}><Download aria-hidden className="size-4" /> SVG</Button>
                </div>
              </div>
              <div role="alert">{problem && <Caution>{problem}</Caution>}</div>
              <div ref={frame} tabIndex={0} role="group" aria-label="Diagram, scrolls when it is larger than the frame" className="mt-5 max-h-[75vh] overflow-auto rounded-control border border-line" style={{ background: look === "dark" ? "#171321" : "#fff" }}>
                <DiagramView ref={svg} diagram={diagram} picture={picture} look={look} zoom={scale} />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" aria-label="Zoom out" disabled={scale <= 0.3} onClick={() => setZoom(Math.max(0.3, scale / 1.25))}><ZoomOut aria-hidden className="size-4" /></Button>
                  <span role="status" className="min-w-12 text-center text-sm text-muted tabular-nums">{Math.round(scale * 100)}%</span>
                  <Button variant="ghost" size="sm" aria-label="Zoom in" disabled={scale >= 3} onClick={() => setZoom(Math.min(3, scale * 1.25))}><ZoomIn aria-hidden className="size-4" /></Button>
                  <Button variant="ghost" size="sm" disabled={zoom === null} onClick={() => setZoom(null)}>Fit</Button>
                </div>
                <span className="text-sm text-muted">{DIAGRAM_TYPES[diagram.type]}</span>
              </div>

              <form className="mt-6 flex flex-wrap items-end gap-3 border-t border-line pt-6" onSubmit={(event) => { event.preventDefault(); if (change.trim()) guard(() => start(diagram)); }}>
                <div className="min-w-0 flex-1 basis-60"><Field label="Ask for a change" value={change} max={FIELD.change} disabled={working} placeholder="For example: add a step for late books" onChange={setChange} /></div>
                <Button type="submit" variant="secondary" disabled={working || !change.trim()}>Change it</Button>
              </form>
              <details className="mt-6 border-t border-line pt-5">
                <summary className="min-h-9 cursor-pointer font-ui font-semibold">Edit the words yourself</summary>
                <ul className="mt-4 space-y-2.5">
                  {diagram.nodes.map((node, i) => (
                    <li key={node.id} className="flex gap-2">
                      <input type="text" aria-label={`Box ${i + 1}`} dir="auto" maxLength={90} value={node.label} disabled={working} onChange={(event) => rename(node.id, event.target.value)} className={cn(field, "min-w-0 flex-1 py-2")} />
                      <Button variant="ghost" size="sm" className="min-h-11" aria-label={`Remove box ${i + 1}`} disabled={working || diagram.nodes.length <= 2} onClick={() => remove(node.id)}><Trash2 aria-hidden className="size-4" /></Button>
                    </li>
                  ))}
                </ul>
              </details>
              <div className="mt-5"><Caution>AI can make mistakes. Check that every step and arrow is right.</Caution></div>
            </section>
          )}
          {!diagram && !working && state.status === "idle" && <Empty>Your diagram is drawn here. You can zoom, change and save it.</Empty>}
        </>
      }
      settings={
        <>
          <label htmlFor={typeId} className="block">
            <span className="mb-2.5 block text-sm font-medium">Type of diagram</span>
            <select id={typeId} value={type} disabled={working} onChange={(event) => setType(event.target.value as DiagramType | "auto")} className={cn(field, "min-h-11 py-2")}>
              <option value="auto">Let the AI choose</option>
              {Object.entries(DIAGRAM_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <OptionGroup<Look> legend="Colours" value={look} onChange={setLook} options={[{ value: "dark", label: "Dark" }, { value: "light", label: "For printing" }]} />
          <Button size="lg" className="w-full" disabled={working || !description.trim() || description.length > FIELD.description} onClick={() => guard(() => start(null))}>{diagram ? "Draw it again" : "Draw diagram"}</Button>
          <Small>Up to 30 boxes. For more, make one diagram for each part.</Small>
          <div><ServiceNotice />{dialog}</div>
        </>
      }
    />
  );
}
