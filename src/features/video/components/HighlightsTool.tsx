"use client";

import { useState } from "react";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { findHighlights } from "../meaning";
import { readChanges, readFrames } from "../media";
import { spell } from "../time";
import { translatedNote, understand } from "../understand";
import { useExport } from "../use-export";
import { ExportResult } from "./ExportResult";
import { Hint, panel, TimeButton, TimeInput } from "./parts";
import { VideoWorkspace } from "./VideoWorkspace";

interface Clip {
  id: number;
  start: number;
  end: number;
  text: string;
  reason: string;
  picture: string | null;
  selected: boolean;
}

export function HighlightsTool() {
  const [count, setCount] = useState<"3" | "5" | "8">("5");
  const [clips, setClips] = useState<Clip[]>([]);
  const [shape, setShape] = useState<"one" | "many">("one");
  const output = useExport();
  const exporting = output.state.status === "working";
  const change = (id: number, next: Partial<Clip>) => {
    output.reset();
    setClips((list) => list.map((clip) => (clip.id === id ? { ...clip, ...next } : clip)));
  };
  const selected = clips.filter((clip) => clip.selected);
  const total = selected.reduce((sum, clip) => sum + clip.end - clip.start, 0);

  return (
    <VideoWorkspace<{ notes: string[] }>
      onClear={() => {
        setClips([]);
        output.reset();
      }}
      settings={({ state, working, run, video }) => (
        <>
          <OptionGroup legend="How many to look for" value={count} onChange={setCount} disabled={working || exporting} options={[{ value: "3", label: "3" }, { value: "5", label: "5" }, { value: "8", label: "8" }]} />
          <Button
            size="lg"
            variant={state.status === "done" ? "secondary" : "primary"}
            className="w-full"
            disabled={working || exporting}
            onClick={() =>
              run(async (source, engine, context) => {
                output.reset();
                const { language, sentences, levels } = await understand(engine, source, context);
                const changes = await readChanges(source, context);
                const found = findHighlights(sentences, levels, changes, source.duration, Number(count));
                const pictures = await readFrames(source, found.map(({ start, end }) => (start + end) / 2), context);
                setClips(found.map((moment, id) => ({ ...moment, id, picture: pictures[id], selected: true })));
                return { notes: [...translatedNote(language), ...(sentences.length < 3 ? ["Little or no speech was found, so these were chosen by loudness and by how much the picture changes."] : [])] };
              })
            }
          >
            {state.status === "done" ? "Look again" : "Find highlights"}
          </Button>
          {state.status === "done" && clips.length > 0 ? (
            <div className="space-y-5 border-t border-line pt-5">
              <OptionGroup legend="Save as" value={shape} onChange={(next) => { output.reset(); setShape(next); }} disabled={exporting} options={[{ value: "one", label: "One video" }, { value: "many", label: "Clips" }]} />
              <Button size="lg" className="w-full" disabled={!selected.length || exporting} onClick={() => void output.save(video, selected, "highlights", shape === "many")}>
                {selected.length === 1 ? "Export 1 clip" : `Export ${selected.length} clips`}
              </Button>
              <p className="text-center text-sm text-muted">{selected.length ? `${spell(total)} in total` : "Choose at least one clip."}</p>
            </div>
          ) : (
            <Hint>Clips are ranked by how central they are to what is said, how loud they are and how much the picture changes. You decide what is worth keeping.</Hint>
          )}
        </>
      )}
    >
      {({ state, play, video }) =>
        state.status === "done" && (
          <>
            <ExportResult state={output.state} reset={output.reset} title="Your highlights are ready" />
            <section aria-label="Result" className={panel}>
              <ResultHeading>{clips.length === 1 ? "1 possible highlight" : `${clips.length} possible highlights`}</ResultHeading>
              {state.result.notes.map((note) => <p key={note} className="mt-3 text-sm leading-relaxed text-warning">{note}</p>)}
              <ol className="mt-5 divide-y divide-line border-t border-line">
                {clips.map((clip, index) => (
                  <li key={clip.id} className="flex flex-wrap items-start gap-4 py-4 sm:flex-nowrap">
                    <input type="checkbox" aria-label={`Include clip ${index + 1}`} checked={clip.selected} disabled={exporting} onChange={(event) => change(clip.id, { selected: event.target.checked })} className="mt-2 size-5 shrink-0 accent-primary" />
                    {/* eslint-disable-next-line @next/next/no-img-element -- a frame made on this device */}
                    {clip.picture && <img src={clip.picture} alt="" className="w-32 shrink-0 rounded-control border border-line" />}
                    <div className="min-w-0 flex-1 basis-56">
                      <div className="flex flex-wrap items-center gap-2">
                        <TimeButton from={clip.start} to={clip.end} play={play} />
                        <TimeInput label={`Start of clip ${index + 1}`} value={clip.start} min={0} max={clip.end - 0.5} disabled={exporting} onChange={(start) => change(clip.id, { start })} />
                        <span aria-hidden className="text-muted">–</span>
                        <TimeInput label={`End of clip ${index + 1}`} value={clip.end} min={clip.start + 0.5} max={video.duration} disabled={exporting} onChange={(end) => change(clip.id, { end })} />
                        <Badge>{clip.reason}</Badge>
                      </div>
                      {clip.text && <p className="mt-2 leading-relaxed text-muted">{clip.text}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </>
        )
      }
    </VideoWorkspace>
  );
}
