"use client";

import { Download, Info, Redo2, RotateCcw, ScanSearch, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { FilePreview } from "@/components/tools/FilePreview";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Slider } from "@/components/ui/Slider";
import { Switch } from "@/components/ui/Switch";
import { encode, fillBehind } from "@/features/image/render";
import { useEngine } from "@/lib/ai/use-engine";
import { releaseCanvas } from "@/lib/canvas";
import { baseName, downloadBlob } from "@/lib/download";
import { useHistory } from "@/lib/use-history";
import { useTask, type TaskContext } from "@/lib/use-task";
import { maskFor } from "../mask";
import { finish, makeLayers, preparePreview, releaseLayers, WORK_PIXELS, type Layers, type Preview } from "../restore";
import { findDamage, pickDamage, spareLostFeatures, type DamageMap } from "../restore/damage";
import { findFaces, type Face } from "../restore/faces";
import type { Settings } from "../restore/mix";
import { copyCanvas } from "../size";
import { usePhoto, type Photo } from "../use-photo";
import { MaskEditor } from "./MaskEditor";
import { RestoredView } from "./RestoredView";

type Detail = keyof typeof WORK_PIXELS;

interface Findings {
  map: DamageMap;
  faces: Face[];
}

interface Restored {
  layers: Layers;
  preview: Preview;
  suggested: Settings;
}

const START: Settings = { strength: 100, damage: 100, noise: 50, sharpness: 35, light: 70, evenness: 0, colour: 40, mono: false, keepTone: true };
const percent = (value: number) => (value ? `${value}%` : "Off");

/** Draws the damage on the photo's marks. Returns how many eyes and mouths were left out because too little of them remains. */
function drawMarks(photo: Photo, { map, faces }: Findings, sensitivity: number): number {
  const mask = maskFor(photo);
  const marks = pickDamage(map, sensitivity / 100, faces);
  const spared = spareLostFeatures(marks, map.width, map.height, faces);
  const image = new ImageData(map.width, map.height);
  for (let i = 0; i < marks.length; i++) if (marks[i]) image.data.set([255, 60, 120, 255], i * 4);
  mask.getContext("2d")!.putImageData(image, 0, 0);
  return spared;
}

export function RestorationTool() {
  const { photo, error, opening, open, clear } = usePhoto();
  const engine = useEngine();
  const { state, run, reset } = useTask<null>();
  const saving = useTask<null>();
  const settings = useHistory<Settings>(START);
  const [sensitivity, setSensitivity] = useState(60);
  const [detail, setDetail] = useState<Detail>("quick");
  const [format, setFormat] = useState<"png" | "jpg">("png");
  const [findings, setFindings] = useState<Findings | null>(null);
  const [spared, setSpared] = useState(0);
  const [revision, setRevision] = useState(0);
  const [restored, setRestored] = useState<Restored | null>(null);
  const [editing, setEditing] = useState(true);
  const held = useRef<Layers | null>(null);
  const busy = state.status === "working" || saving.state.status === "working";

  const hold = useCallback((next: Restored | null) => {
    if (held.current) releaseLayers(held.current);
    held.current = next?.layers ?? null;
    setRestored(next);
  }, []);

  useEffect(() => () => {
    if (held.current) releaseLayers(held.current);
  }, []);

  const startOver = () => {
    reset();
    saving.reset();
    hold(null);
    clear();
    setFindings(null);
    setSpared(0);
    setEditing(true);
    settings.restart(START);
  };

  const add = async (file: File) => {
    setFormat(file.type === "image/jpeg" ? "jpg" : "png");
    await open(file);
  };

  const mark = (found: Findings, sensitive: number) => {
    setSpared(drawMarks(photo!, found, sensitive));
    setRevision((value) => value + 1);
  };

  const inspect = async (context: TaskContext): Promise<Findings> => {
    if (findings) return findings;
    const { width, height } = maskFor(photo!);
    const view = copyCanvas(photo!.canvas, width, height);
    try {
      const found = { map: await findDamage(engine, view, context), faces: await findFaces(engine, view, context) };
      setFindings(found);
      return found;
    } finally {
      releaseCanvas(view);
    }
  };

  const look = () =>
    run(async (context) => {
      mark(await inspect(context), sensitivity);
      return null;
    });

  const restore = () =>
    run(async (context) => {
      const known = findings !== null;
      const found = await inspect(context);
      if (!known) {
        // Keep what was already painted by hand.
        const mask = maskFor(photo!);
        const own = copyCanvas(mask);
        mark(found, sensitivity);
        mask.getContext("2d")!.drawImage(own, 0, 0);
        releaseCanvas(own);
      }
      const layers = await makeLayers(engine, photo!.canvas, maskFor(photo!), found.faces, detail, context);
      if (context.signal.aborted) {
        releaseLayers(layers);
        return null;
      }
      // The models are not needed while someone adjusts the result. They come back from the browser's own store.
      engine.release();
      const suggested = { ...START, noise: layers.noise, mono: layers.tone.mono, colour: layers.tone.mono ? 100 : START.colour };
      if (!restored) settings.restart(suggested);
      hold({ layers, preview: preparePreview(photo!.canvas, layers), suggested });
      setEditing(false);
      return null;
    });

  const save = () =>
    saving.run(async ({ signal, report }) => {
      report("Saving the full-size photo");
      // Let the message appear first.
      await new Promise((resolve) => window.setTimeout(resolve, 30));
      const canvas = finish(photo!.canvas, restored!.layers, settings.now);
      if (format === "jpg") fillBehind(canvas);
      const blob = await encode(canvas, format, 0.95);
      releaseCanvas(canvas);
      if (!signal.aborted) downloadBlob(blob, `${baseName(photo!.file.name)}-restored.${format}`);
      return null;
    });

  if (!photo) {
    return (
      <div className="space-y-4">
        {opening ? <ProcessingStatus state={{ status: "working", label: "Opening your photo" }} /> : <FileDropzone kind="image" onFiles={([file]) => void add(file)} />}
        {error && <ProcessingStatus state={{ status: "error", message: error }} />}
      </div>
    );
  }

  const top = (
    <>
      <FilePreview name={photo.file.name} size={photo.file.size} detail={`${photo.width} × ${photo.height}`} onRemove={startOver} disabled={busy} />
      <ProcessingStatus state={state} onCancel={reset} />
      <ProcessingStatus state={saving.state} onCancel={saving.reset} />
    </>
  );

  if (editing || !restored) {
    return (
      <ToolWorkspace
        main={
          <>
            {top}
            <MaskEditor key={photo.file.name + photo.file.lastModified} photo={photo} mask={maskFor(photo)} revision={revision} disabled={busy} onChange={() => {}} />
            {spared > 0 && <Notes notes={[`${spared === 1 ? "An eye or mouth is" : `${spared} eyes or mouths are`} too damaged to rebuild faithfully, so ${spared === 1 ? "it stays" : "they stay"} as in the original. Paint over ${spared === 1 ? "it" : "them"} if you want the AI's guess anyway.`]} />}
          </>
        }
        settings={
          <>
            <Slider
              label="Damage detection"
              value={sensitivity}
              min={0}
              max={100}
              step={10}
              display={percent(sensitivity)}
              hint={findings ? "Marked in pink. Moving this looks again and replaces your own marks. Paint what was missed, and erase what is not damage. On faces only the damage itself is marked, so paint over any faint line that stays." : "Finds scratches, cracks, spots and tears. Higher marks more. You can also paint damage yourself."}
              disabled={busy}
              onChange={(value) => {
                setSensitivity(value);
                if (findings) mark(findings, value);
              }}
            />
            <OptionGroup
              legend="Detail for grain and sharpness"
              value={detail}
              onChange={setDetail}
              disabled={busy}
              options={[{ value: "quick", label: "Quick" }, { value: "fine", label: "Fine" }]}
            />
            <p className="-mt-3 text-sm leading-snug text-muted">Fine only matters for scans above {(WORK_PIXELS.quick / 1e6).toFixed(1)} megapixels, and takes longer. This one has {((photo.width * photo.height) / 1e6).toFixed(1)}.</p>
            <div className="space-y-2">
              <Button size="lg" className="w-full" disabled={busy} onClick={() => void restore()}>Restore photo</Button>
              {!findings && <Button variant="ghost" className="w-full" disabled={busy} onClick={() => void look()}><ScanSearch aria-hidden className="size-4" /> Check the damage first</Button>}
              {restored && <Button variant="ghost" className="w-full" disabled={busy} onClick={() => setEditing(false)}>Back to the result</Button>}
            </div>
          </>
        }
      />
    );
  }

  const { now, change } = settings;
  const slider = (key: Exclude<keyof Settings, "mono" | "keepTone">, label: string, hint?: string) => (
    <Slider label={label} value={now[key]} min={0} max={100} step={5} display={percent(now[key])} hint={hint} disabled={busy} onChange={(value) => change(key, value)} />
  );
  return (
    <ToolWorkspace
      main={
        <>
          {top}
          <section aria-label="Result" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <ResultHeading>Your restored photo is ready</ResultHeading>
              <div className="flex">
                <IconButton icon={Undo2} label="Undo" disabled={busy || !settings.canUndo} onClick={settings.undo} />
                <IconButton icon={Redo2} label="Redo" disabled={busy || !settings.canRedo} onClick={settings.redo} />
                <IconButton icon={RotateCcw} label="Reset settings" disabled={busy} onClick={() => settings.replace(restored.suggested)} />
              </div>
            </div>
            <RestoredView name={photo.file.name} preview={restored.preview} settings={now} />
            <Notes
              notes={[
                "Repaired areas are the AI's best guess from what surrounds them, not a record of what was there. Keep your original.",
                ...(spared ? [`${spared === 1 ? "An eye or mouth was" : `${spared} eyes or mouths were`} too damaged to rebuild faithfully, so the original was left there unless you painted over it.`] : []),
              ]}
            />
          </section>
        </>
      }
      settings={
        <>
          {slider("strength", "Restoration strength", "Turns everything below, except the damage repair, up or down together.")}
          {slider("damage", "Scratch and damage removal")}
          {slider("noise", "Noise reduction", "Set from the grain in your photo. Some grain looks natural.")}
          {slider("sharpness", "Sharpness", "Gentler on faces, so that they stay the same faces.")}
          {slider("light", "Contrast and fading")}
          {slider("evenness", "Even out the light", "For prints that are faded or dark on one side.")}
          {slider("colour", "Colour correction", now.mono ? "Evens out coloured stains and patches." : "Removes a colour cast, such as yellowing.")}
          <Switch label="Black-and-white or sepia print" hint="Set by looking at your photo. On, only brightness is restored and coloured stains can be evened out." checked={now.mono} disabled={busy} onChange={(value) => change("mono", value)} />
          {now.mono && <Switch label="Keep the original tone" hint="Off makes a sepia or yellowed print neutral grey. Colours are never added." checked={now.keepTone} disabled={busy} onChange={(value) => change("keepTone", value)} />}
          <OptionGroup legend="Save as" value={format} onChange={setFormat} disabled={busy} options={[{ value: "png", label: "PNG" }, { value: "jpg", label: "JPG" }]} />
          <div className="space-y-2">
            <Button size="lg" className="w-full" disabled={busy} onClick={() => void save()}><Download aria-hidden className="size-5" /> Download {format.toUpperCase()}</Button>
            <p className="text-center text-sm text-muted tabular-nums">{photo.width} × {photo.height} pixels</p>
            <Button variant="ghost" className="w-full" disabled={busy} onClick={() => setEditing(true)}>Change damage marks</Button>
            <Button variant="ghost" className="w-full" disabled={busy} onClick={startOver}>Start over</Button>
          </div>
        </>
      }
    />
  );
}

function Notes({ notes }: { notes: string[] }) {
  return (
    <ul className="space-y-2 rounded-card border border-warning/30 bg-warning/5 p-4 text-[0.9375rem] leading-relaxed">
      {notes.map((note) => (
        <li key={note} className="flex gap-3">
          <Info aria-hidden className="mt-1 size-4 shrink-0 text-warning" /> {note}
        </li>
      ))}
    </ul>
  );
}
