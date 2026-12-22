"use client";

import { useEffect, useState } from "react";
import { Slider } from "@/components/ui/Slider";
import { Switch } from "@/components/ui/Switch";
import { releaseCanvas } from "@/lib/canvas";
import { fillMask } from "../fill";
import { cleanPhoto } from "../improve";
import { balanceLight } from "../light";
import { fullMask, maskFor } from "../mask";
import { findScratches } from "../scratches";
import { copyCanvas } from "../size";
import type { Photo } from "../use-photo";
import { isPainted, MaskEditor } from "./MaskEditor";
import { PhotoTool } from "./PhotoTool";

function markScratches(photo: Photo, sensitivity: number) {
  const mask = maskFor(photo);
  const view = copyCanvas(photo.canvas, mask.width, mask.height);
  const found = sensitivity ? findScratches(view.getContext("2d")!.getImageData(0, 0, view.width, view.height), sensitivity / 100) : new Uint8Array(view.width * view.height);
  releaseCanvas(view);
  const marks = new ImageData(mask.width, mask.height);
  for (let i = 0; i < found.length; i++) if (found[i]) marks.data.set([255, 60, 120, 255], i * 4);
  mask.getContext("2d")!.putImageData(marks, 0, 0);
}

export function RestorationTool() {
  const [sensitivity, setSensitivity] = useState(40);
  const [clean, setClean] = useState(true);
  const [fade, setFade] = useState(true);
  return (
    <PhotoTool
      action="Restore photo"
      title="Your restored photo is ready"
      suffix="restored"
      editor={(photo, working) => <ScratchEditor key={photo.file.name + photo.file.lastModified} photo={photo} sensitivity={sensitivity} disabled={working} />}
      settings={(_, working) => (
        <>
          <Slider label="Find scratches" value={sensitivity} min={0} max={100} step={10} display={sensitivity ? `${sensitivity}%` : "Off"} hint="Marked in pink. Paint any that were missed, and erase marks on hair, wires or other real lines." disabled={working} onChange={setSensitivity} />
          <Switch label="Reduce grain and blur" hint="Gentle, so that faces stay the same faces." checked={clean} onChange={setClean} disabled={working} />
          <Switch label="Correct fading" hint="Brings back contrast and removes a yellow cast." checked={fade} onChange={setFade} disabled={working} />
        </>
      )}
      process={async (photo, engine, context) => {
        const notes = ["Repaired areas are the AI's best guess from what surrounds them, not a record of what was there. Keep your original."];
        let canvas = copyCanvas(photo.canvas);
        const swap = (next: HTMLCanvasElement) => {
          releaseCanvas(canvas);
          canvas = next;
        };
        if (isPainted(maskFor(photo))) {
          const mask = fullMask(photo);
          swap(await fillMask(engine, canvas, mask, "Repairing scratches", context));
          releaseCanvas(mask);
        }
        if (clean) swap((await cleanPhoto(engine, canvas, "quick", 0.6, context)).canvas);
        if (fade) balanceLight(canvas, true);
        return { canvas, notes };
      }}
    />
  );
}

function ScratchEditor({ photo, sensitivity, disabled }: { photo: Photo; sensitivity: number; disabled: boolean }) {
  const [revision, setRevision] = useState(0);
  // Looking again replaces the marks, so wait until the slider rests.
  useEffect(() => {
    if (searched.get(photo) === sensitivity) return;
    const timer = window.setTimeout(() => {
      markScratches(photo, sensitivity);
      searched.set(photo, sensitivity);
      setRevision((value) => value + 1);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [photo, sensitivity]);
  return <MaskEditor photo={photo} mask={maskFor(photo)} revision={revision} disabled={disabled} onChange={() => {}} />;
}

/** Coming back from the result must not undo the marks someone corrected by hand. */
const searched = new WeakMap<Photo, number>();
