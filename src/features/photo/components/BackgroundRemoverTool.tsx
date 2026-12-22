"use client";

import { Download } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Slider } from "@/components/ui/Slider";
import { encode } from "@/features/image/render";
import { useEngine } from "@/lib/ai/use-engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { baseName, downloadBlob } from "@/lib/download";
import { useTask } from "@/lib/use-task";
import { cutOut, drawOutline, releaseOutline } from "../compose";
import { findSubject } from "../cutout";
import { combine, type Keep, type Layers } from "../cutout-mask";
import { copyCanvas } from "../size";
import { usePhoto, type Photo } from "../use-photo";
import { CutoutEditor, type Backdrop } from "./CutoutEditor";

/** Corrections are made on a copy of this size at most. The download uses the full photo. */
const VIEW = 1600;
const START = { edge: 50, feather: 0 };

interface Cutout {
  layers: Layers;
  original: HTMLCanvasElement;
  result: HTMLCanvasElement;
  touch: HTMLCanvasElement;
}

const release = ({ original, result, touch }: Cutout) => [original, result, touch].forEach(releaseCanvas);

function prepare(photo: Photo, layers: Layers): Cutout {
  const scale = Math.min(1, VIEW / Math.max(photo.width, photo.height));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  return { layers, original: copyCanvas(photo.canvas, width, height), result: createCanvas(width, height, true).canvas, touch: createCanvas(width, height, true).canvas };
}

export function BackgroundRemoverTool() {
  const { photo, error, opening, open, clear } = usePhoto();
  const engine = useEngine();
  const { state, run, reset } = useTask<null>();
  const saving = useTask<null>();
  const [keep, setKeep] = useState<Keep>("auto");
  const [backdrop, setBackdrop] = useState<Backdrop>("none");
  const [edge, setEdge] = useState(START.edge);
  const [feather, setFeather] = useState(START.feather);
  const [cutout, setCutout] = useState<Cutout | null>(null);
  const [strokes, setStrokes] = useState(0);
  const [revision, setRevision] = useState(0);
  const held = useRef<Cutout | null>(null);
  const working = state.status === "working";
  const busy = working || saving.state.status === "working";

  const hold = useCallback((next: Cutout | null) => {
    if (held.current && held.current !== next && held.current.original !== next?.original) release(held.current);
    held.current = next;
    setCutout(next);
  }, []);

  useEffect(() => () => {
    if (held.current) release(held.current);
  }, []);

  const layers = cutout?.layers;
  const mask = useMemo(() => (layers ? combine(layers, keep) : null), [layers, keep]);

  // Redraw the preview whenever a setting or a brush mark changes.
  useEffect(() => {
    if (!cutout || !mask) return;
    const timer = window.setTimeout(() => {
      if (!cutout.original.width) return;
      const outline = drawOutline(cutout.original, mask, cutout.touch, { edge: edge / 100, feather: feather * (cutout.original.width / photo!.width) });
      cutOut(cutout.original, outline, edge / 100, cutout.result);
      releaseOutline(outline);
      setRevision((value) => value + 1);
    }, 40);
    return () => window.clearTimeout(timer);
  }, [cutout, mask, edge, feather, strokes, photo]);

  const startOver = () => {
    reset();
    saving.reset();
    hold(null);
    clear();
    setEdge(START.edge);
    setFeather(START.feather);
  };

  const start = (wanted: Keep) =>
    run(async (context) => {
      const layers = await findSubject(engine, photo!.canvas, wanted, context, cutout?.layers);
      hold(cutout ? { ...cutout, layers } : prepare(photo!, layers));
      return null;
    });

  const choose = (next: Keep) => {
    setKeep(next);
    // Looking for a person takes another model, unless that was already done.
    if (cutout && next === "person" && !cutout.layers.body) void start(next);
  };

  const save = () =>
    saving.run(async ({ signal, report }) => {
      report("Saving the full-size photo");
      // Let the message appear first.
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const { original, touch } = cutout!;
      const outline = drawOutline(original, mask!, touch, { edge: edge / 100, feather: feather * (original.width / photo!.width) });
      const canvas = cutOut(photo!.canvas, outline, edge / 100);
      releaseOutline(outline);
      if (backdrop !== "none") {
        const draw = canvas.getContext("2d")!;
        draw.globalCompositeOperation = "destination-over";
        draw.fillStyle = backdrop;
        draw.fillRect(0, 0, canvas.width, canvas.height);
      }
      const blob = await encode(canvas, "png");
      releaseCanvas(canvas);
      if (!signal.aborted) downloadBlob(blob, `${baseName(photo!.file.name)}-no-background.png`);
      return null;
    });

  if (!photo) {
    return (
      <div className="space-y-4">
        {opening ? <ProcessingStatus state={{ status: "working", label: "Opening your photo" }} /> : <FileDropzone kind="image" onFiles={([file]) => void open(file)} />}
        {error && <ProcessingStatus state={{ status: "error", message: error }} />}
      </div>
    );
  }

  return (
    <ToolWorkspace
      main={
        <>
          <FilePreview name={photo.file.name} size={photo.file.size} detail={`${photo.width} × ${photo.height}`} onRemove={startOver} disabled={busy} />
          <ProcessingStatus state={state} onCancel={reset} />
          <ProcessingStatus state={saving.state} onCancel={saving.reset} />
          {cutout ? (
            <section aria-label="Result" className="space-y-4">
              <ResultHeading>Background removed</ResultHeading>
              <CutoutEditor name={photo.file.name} {...cutout} revision={revision} backdrop={backdrop} disabled={busy} onTouched={() => setStrokes((value) => value + 1)} />
            </section>
          ) : (
            <PhotoView photo={photo} />
          )}
        </>
      }
      settings={
        <>
          <OptionGroup
            legend="What to keep"
            layout="rows"
            value={keep}
            onChange={choose}
            disabled={busy}
            options={[
              { value: "auto", label: "Automatic", hint: "The person with what they wear or hold, or else whatever stands out." },
              { value: "person", label: "People only", hint: "Also leaves out bags, and furniture they sit on." },
              { value: "all", label: "Everything in front", hint: "Also keeps objects next to them." },
            ]}
          />
          {cutout && (
            <>
              <Slider label="Edge refinement" value={edge} min={0} max={100} step={5} display={`${edge}%`} hint="Higher gives a crisper outline with less of the old background's colour." disabled={busy} onChange={setEdge} />
              <Slider label="Feathering" value={feather} min={0} max={20} display={feather ? `${feather} px` : "Off"} hint="Softens the outline." disabled={busy} onChange={setFeather} />
            </>
          )}
          <OptionGroup
            legend="New background"
            value={backdrop}
            onChange={setBackdrop}
            disabled={busy}
            options={[{ value: "none", label: "Clear" }, { value: "white", label: "White" }, { value: "black", label: "Black" }]}
          />
          {cutout ? (
            <div className="space-y-2">
              <Button size="lg" className="w-full" disabled={busy || !revision} onClick={() => void save()}><Download aria-hidden className="size-5" /> Download PNG</Button>
              <p className="text-center text-sm text-muted tabular-nums">{photo.width} × {photo.height} pixels</p>
              <Button variant="ghost" className="w-full" disabled={busy} onClick={startOver}>Start over</Button>
            </div>
          ) : (
            <Button size="lg" className="w-full" disabled={busy} onClick={() => void start(keep)}>Remove background</Button>
          )}
        </>
      }
    />
  );
}

function PhotoView({ photo }: { photo: Photo }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const view = ref.current!;
    const scale = Math.min(1, VIEW / Math.max(photo.width, photo.height));
    view.width = Math.max(1, Math.round(photo.width * scale));
    view.height = Math.max(1, Math.round(photo.height * scale));
    view.getContext("2d")!.drawImage(photo.canvas, 0, 0, view.width, view.height);
    return () => releaseCanvas(view);
  }, [photo]);
  return (
    <div className="checkerboard grid place-items-center overflow-hidden rounded-card border border-line">
      <canvas ref={ref} role="img" aria-label={`Preview of ${photo.file.name}`} className="max-h-[70vh] max-w-full object-contain" />
    </div>
  );
}
