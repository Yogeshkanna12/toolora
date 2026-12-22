"use client";

import { Download, Plus, Trash2 } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Switch } from "@/components/ui/Switch";
import type { Segment } from "@/lib/ai/protocol";
import { baseName, downloadBlob } from "@/lib/download";
import { ToolError } from "@/lib/errors";
import { toCaptions, toSrt, toVtt } from "../captions";
import { readSound } from "../media";
import { languageName } from "../understand";
import { Hint, panel, TimeButton, TimeInput } from "./parts";
import { VideoWorkspace } from "./VideoWorkspace";

const LANGUAGES = ["ar", "zh", "nl", "en", "fr", "de", "el", "he", "hi", "id", "it", "ja", "ko", "ms", "fa", "pl", "pt", "ro", "ru", "es", "sv", "tl", "ta", "te", "th", "tr", "uk", "ur", "vi"]
  .map((code) => ({ code, name: languageName(code) }))
  .sort((a, b) => a.name.localeCompare(b.name, "en"));

type Caption = Segment & { id: number };

export function SubtitleTool() {
  const [language, setLanguage] = useState("");
  const [translate, setTranslate] = useState(false);
  const [captions, setCaptions] = useState<Caption[]>([]);
  const [track, setTrack] = useState<string>();
  const settled = useDeferredValue(captions);

  // The player shows the subtitles exactly as they will be saved.
  useEffect(() => {
    if (!settled.length) return;
    let url: string | undefined;
    const timer = window.setTimeout(() => {
      url = URL.createObjectURL(new Blob([toVtt(settled)], { type: "text/vtt" }));
      setTrack(url);
    }, 300);
    return () => {
      window.clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [settled]);

  const change = (id: number, next: Partial<Caption>) => setCaptions((list) => list.map((item) => (item.id === id ? { ...item, ...next } : item)));

  return (
    <VideoWorkspace<{ language: string }>
      track={captions.length ? track : undefined}
      onClear={() => setCaptions([])}
      settings={({ video, state, working, run }) => (
        <>
          <div>
            <label htmlFor="spoken" className="text-sm font-medium">Spoken language</label>
            <select id="spoken" value={language} disabled={working} onChange={(event) => setLanguage(event.target.value)} className="mt-2 h-11 w-full rounded-control border border-line-strong bg-background px-3 disabled:opacity-50">
              <option value="">Detect automatically</option>
              {LANGUAGES.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </div>
          <Switch label="Translate to English" hint="Rougher than subtitles in the spoken language." checked={translate} onChange={setTranslate} disabled={working} />
          <Button
            size="lg"
            variant={state.status === "done" ? "secondary" : "primary"}
            className="w-full"
            disabled={working || !video.hasSound}
            onClick={() =>
              run(async (source, engine, context) => {
                const audio = await readSound(source, context);
                const result = await engine.call("transcribe", { audio, language: language || undefined, translate }, context, [audio.buffer]);
                if (!result.segments.length) throw new ToolError("No speech was found in this video.");
                setCaptions(toCaptions(result.segments).map((caption, id) => ({ ...caption, id })));
                return { language: result.language };
              })
            }
          >
            {state.status === "done" ? "Start again" : "Create subtitles"}
          </Button>
          {!video.hasSound && <Hint>This video has no sound, so there is nothing to write down.</Hint>}
          {state.status === "done" && <Hint>Starting again replaces your edits.</Hint>}
        </>
      )}
    >
      {({ video, state, working, play }) =>
        state.status === "done" && (
          <section aria-label="Result" className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <ResultHeading>{captions.length === 1 ? "1 subtitle" : `${captions.length} subtitles`}</ResultHeading>
                <p className="mt-1 text-muted">{languageName(state.result.language)} speech. Check names and numbers, then download.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {([["SRT", toSrt, "application/x-subrip"], ["VTT", toVtt, "text/vtt"]] as const).map(([name, write, type], index) => (
                  <Button key={name} variant={index ? "secondary" : "primary"} disabled={!captions.length} onClick={() => downloadBlob(new Blob([write(captions.filter(({ text }) => text.trim()))], { type }), `${baseName(video.file.name)}.${name.toLowerCase()}`)}>
                    <Download aria-hidden className="size-4" /> Download {name}
                  </Button>
                ))}
              </div>
            </div>
            <ol className="mt-6 max-h-[36rem] divide-y divide-line overflow-y-auto border-t border-line">
              {captions.map((caption, index) => (
                <li key={caption.id} className="flex flex-wrap items-start gap-x-3 gap-y-2 py-3 pr-2">
                  <div className="flex items-center gap-1.5">
                    <TimeButton from={caption.start} to={caption.end} play={play} />
                    <TimeInput label={`Start of subtitle ${index + 1}`} value={caption.start} min={captions[index - 1]?.start ?? 0} max={caption.end - 0.1} disabled={working} onChange={(start) => change(caption.id, { start })} />
                    <span aria-hidden className="text-muted">–</span>
                    <TimeInput label={`End of subtitle ${index + 1}`} value={caption.end} min={caption.start + 0.1} max={video.duration} disabled={working} onChange={(end) => change(caption.id, { end })} />
                  </div>
                  <textarea
                    aria-label={`Text of subtitle ${index + 1}`}
                    value={caption.text}
                    rows={2}
                    dir="auto"
                    onChange={(event) => change(caption.id, { text: event.target.value })}
                    className="min-w-0 flex-1 basis-56 resize-y rounded-control border border-line bg-background px-3 py-2 leading-relaxed focus:border-line-strong"
                  />
                  <div className="flex">
                    <IconButton icon={Plus} label={`Add a subtitle after ${index + 1}`} onClick={() => setCaptions((list) => {
                      const end = Math.min(list[index + 1]?.start ?? video.duration, caption.end + 2);
                      const middle = (caption.start + caption.end) / 2;
                      // Without a gap to use, the new one takes the second half of this one.
                      const room = end - caption.end > 0.3;
                      const added = { id: Math.max(...list.map(({ id }) => id)) + 1, start: room ? caption.end : middle, end: room ? end : caption.end, text: "" };
                      return [...list.slice(0, index), room ? caption : { ...caption, end: middle }, added, ...list.slice(index + 1)];
                    })} />
                    <IconButton icon={Trash2} label={`Delete subtitle ${index + 1}`} onClick={() => setCaptions((list) => list.filter(({ id }) => id !== caption.id))} />
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )
      }
    </VideoWorkspace>
  );
}
