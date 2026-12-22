"use client";

import { useState } from "react";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Slider } from "@/components/ui/Slider";
import { VOICE_FRAME } from "@/lib/ai/voice";
import { cn } from "@/lib/cn";
import { readSound, SOUND_RATE } from "../media";
import { findSilences, keepOutside, measureLoudness, suggestThreshold } from "../silence";
import { clock, spell } from "../time";
import { useExport } from "../use-export";
import { ExportResult } from "./ExportResult";
import { Hint, panel, TimeButton } from "./parts";
import { VideoWorkspace } from "./VideoWorkspace";

interface Analysis {
  levels: Float32Array;
  voice: Float32Array;
}

type Mode = "speech" | "quiet";

export function SilenceTool() {
  const [mode, setMode] = useState<Mode>("speech");
  const [threshold, setThreshold] = useState(-40);
  const [shortest, setShortest] = useState(0.8);
  const [margin, setMargin] = useState(0.15);
  /** Sections the person wants to keep, by start time. */
  const [kept, setKept] = useState<Set<string>>(new Set());
  const output = useExport();
  const exporting = output.state.status === "working";

  const adjust = <T,>(set: (value: T) => void) => (value: T) => {
    output.reset();
    setKept(new Set());
    set(value);
  };

  const find = ({ levels, voice }: Analysis, duration: number) =>
    mode === "speech"
      ? findSilences(Array.from(voice, (value) => value > 0.4), VOICE_FRAME / SOUND_RATE, duration, shortest, margin)
      : findSilences(Array.from(levels, (value) => value > threshold), 0.02, duration, shortest, margin);

  return (
    <VideoWorkspace<Analysis>
      onClear={() => {
        output.reset();
        setKept(new Set());
      }}
      settings={({ video, state, working, run }) => {
        if (state.status !== "done") {
          return (
            <>
              <Hint>First the AI listens for speech and measures the volume. You then see every section it suggests, before anything is cut.</Hint>
              <Button
                size="lg"
                className="w-full"
                disabled={working || !video.hasSound}
                onClick={() =>
                  run(async (source, engine, context) => {
                    const audio = await readSound(source, context);
                    const levels = measureLoudness(audio);
                    setThreshold(suggestThreshold(levels));
                    return { levels, voice: await engine.call("voice", { audio }, context, [audio.buffer]) };
                  })
                }
              >
                Find silences
              </Button>
              {!video.hasSound && <Hint>This video has no sound at all, so there is nothing to compare.</Hint>}
            </>
          );
        }
        const found = find(state.result, video.duration);
        const removed = found.filter(({ start }) => !kept.has(start.toFixed(2)));
        const saved = removed.reduce((sum, { start, end }) => sum + end - start, 0);
        const parts = keepOutside(removed, video.duration);
        return (
          <>
            <OptionGroup
              legend="What to remove"
              layout="rows"
              value={mode}
              onChange={adjust(setMode)}
              disabled={exporting}
              options={[
                { value: "speech", label: "Parts without speech", hint: "The AI tells voices from background noise." },
                { value: "quiet", label: "Quiet parts", hint: "By volume. Keeps music and other sounds." },
              ]}
            />
            {mode === "quiet" && <Slider label="Quieter than" value={threshold} min={-70} max={-15} display={`${threshold} dB`} hint="Move right to remove more." disabled={exporting} onChange={adjust(setThreshold)} />}
            <Slider label="Shortest pause to remove" value={shortest} min={0.3} max={4} step={0.1} display={`${shortest.toFixed(1)} s`} disabled={exporting} onChange={adjust(setShortest)} />
            <Slider label="Breathing room" value={margin} min={0} max={0.5} step={0.05} display={`${margin.toFixed(2)} s`} hint="Left before and after each word." disabled={exporting} onChange={adjust(setMargin)} />
            <Button size="lg" className="w-full" disabled={!removed.length || !parts.length || exporting} onClick={() => void output.save(video, parts, "no-silence")}>
              {removed.length === 1 ? "Remove 1 section" : `Remove ${removed.length} sections`}
            </Button>
            <p className="text-center text-sm text-muted">{removed.length ? `${spell(video.duration)} becomes ${spell(video.duration - saved)}` : "Nothing is selected."}</p>
          </>
        );
      }}
    >
      {({ video, state, play }) => {
        if (state.status !== "done") return null;
        const found = find(state.result, video.duration);
        return (
          <>
            <ExportResult state={output.state} reset={output.reset} title="Your shorter video is ready" />
            <section aria-label="Result" className={panel}>
              <ResultHeading>{found.length ? (found.length === 1 ? "1 section can go" : `${found.length} sections can go`) : "No silences this long"}</ResultHeading>
              <div role="img" aria-label={`Timeline with ${found.length} silent sections`} className="relative mt-5 h-12 overflow-hidden rounded-control bg-primary/70">
                {found.map(({ start, end }) => (
                  <span key={start} className={cn("absolute inset-y-0", kept.has(start.toFixed(2)) ? "bg-primary/40" : "bg-background/90")} style={{ left: `${(start / video.duration) * 100}%`, width: `${((end - start) / video.duration) * 100}%` }} />
                ))}
              </div>
              <div aria-hidden className="mt-1.5 flex justify-between text-xs text-muted tabular-nums"><span>0:00</span><span>{clock(video.duration)}</span></div>
              {found.length > 0 ? (
                <ul className="mt-4 max-h-96 divide-y divide-line overflow-y-auto border-t border-line">
                  {found.map(({ start, end }) => {
                    const id = start.toFixed(2);
                    return (
                      <li key={id} className="flex items-center gap-4 py-2.5 pr-2">
                        <label className="flex min-h-9 flex-1 cursor-pointer items-center gap-3">
                          <input
                            type="checkbox"
                            checked={!kept.has(id)}
                            disabled={exporting}
                            onChange={(event) => {
                              output.reset();
                              const next = new Set(kept);
                              if (event.target.checked) next.delete(id);
                              else next.add(id);
                              setKept(next);
                            }}
                            className="size-5 shrink-0 accent-primary"
                          />
                          <span>Remove {spell(end - start)}<span className="sr-only"> at {clock(start)}</span></span>
                        </label>
                        <TimeButton from={Math.max(0, start - 1)} to={end + 1} play={play} />
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-4 text-muted">Try a shorter pause{mode === "quiet" ? ", or a higher volume limit" : ", or Quiet parts"}.</p>
              )}
            </section>
          </>
        );
      }}
    </VideoWorkspace>
  );
}
