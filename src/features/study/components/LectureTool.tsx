"use client";

import { FileAudio, X } from "lucide-react";
import { useRef, useState } from "react";
import { FileDropzone } from "@/components/tools/FileDropzone";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Caution, panel, RichText, ServiceNotice, useConsent } from "@/features/assistant/components/parts";
import { isTooLong, TextInput } from "@/features/assistant/components/TextInput";
import { LIMITS } from "@/lib/constants";
import { formatSize } from "@/lib/format-size";
import { useTask } from "@/lib/use-task";
import { makeNotes, openRecording, transcribe, type Notes } from "../lecture";
import { FIELD } from "../protocol";
import { Empty, Small, TextActions } from "./shared";

const EXAMPLE = `Good morning everyone. Today we look at photosynthesis, the process by which plants make their own food. Photosynthesis takes place in the chloroplasts, which are small structures inside the leaf cells. Chloroplasts contain chlorophyll. Chlorophyll is the green pigment that absorbs light, mostly red and blue light.

The process has two stages. The first stage is called the light-dependent reactions. These happen in the thylakoid membranes. Here water is split, oxygen is released, and energy is stored in a molecule called ATP. The second stage is the Calvin cycle, which happens in the stroma. In the Calvin cycle the plant uses the energy from ATP to turn carbon dioxide into sugar.

Three things limit how fast photosynthesis goes: light, carbon dioxide and temperature. If one of them is too low, the others cannot make up for it. We call this a limiting factor. On a cold morning, for example, temperature is the limiting factor, even if the sun shines.

For next week, please read chapter four and be ready to explain why most leaves are green.`;

export function LectureTool() {
  const [source, setSource] = useState<"text" | "recording">("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [written, setWritten] = useState(false);
  const [detail, setDetail] = useState<"full" | "brief">("full");
  const [draft, setDraft] = useState("");
  const [notes, setNotes] = useState<Notes | null>(null);
  // Kept between tries, so that a break in the connection does not cost the minutes already done.
  const heard = useRef<string[]>([]);
  const sound = useRef<Float32Array | null>(null);
  const { state, run, reset } = useTask<Notes>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const recording = source === "recording" && !written;

  const clear = () => { reset(); setDraft(""); setNotes(null); };
  const choose = (next: File | null) => {
    clear();
    heard.current = [];
    sound.current = null;
    setFile(next);
    setWritten(false);
    setText("");
  };

  const start = () => {
    setDraft("");
    setNotes(null);
    void run(async (context) => {
      let lecture = text;
      if (recording && file) {
        sound.current ??= await openRecording(file, context);
        lecture = await transcribe(sound.current, heard.current, context, setText);
        sound.current = null;
        setText(lecture);
        setWritten(true);
      }
      return makeNotes(lecture, detail, context, setDraft);
    }).then((result) => {
      setDraft("");
      if (result) setNotes(result);
    });
  };

  const ready = recording ? file !== null : text.trim() !== "" && !isTooLong(text, FIELD.lecture);
  return (
    <ToolWorkspace
      main={
        <>
          {source === "recording" && (file ? (
            <div className={`${panel} flex items-center gap-4`}>
              <FileAudio aria-hidden className="size-8 shrink-0 text-accent" />
              <p className="min-w-0 flex-1 wrap-anywhere"><span className="font-ui font-semibold">{file.name}</span> <span className="block text-sm text-muted">{formatSize(file.size)}</span></p>
              <Button variant="ghost" size="sm" disabled={working} onClick={() => choose(null)}><X aria-hidden className="size-4" /> Remove</Button>
            </div>
          ) : (
            <FileDropzone kind="audio" privacy={`Up to ${LIMITS.audioSeconds / 60} minutes. The sound is sent to Cloudflare to be written down, after asking you.`} onFiles={([next]) => choose(next)} />
          ))}
          {(source === "text" || written || (recording && text)) && (
            <TextInput
              label={source === "text" ? "Your lecture" : "Transcript"} placeholder="Paste a transcript or your own rough notes, or open a document" rows={source === "text" ? 11 : 8} upload={source === "text"} limit={FIELD.lecture} example={EXAMPLE}
              value={text} disabled={working || recording} onChange={(next) => { setText(next); clear(); }}
            />
          )}
          {written && !working && <Small>The transcript was made automatically, so names and special terms can be wrong. Correct them here, then press Create notes again.</Small>}
          <ProcessingStatus state={state} onCancel={() => { reset(); setDraft(""); }} />
          {(draft || notes) && (
            <section aria-label="Notes" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                {notes ? <ResultHeading>Lecture notes</ResultHeading> : <h2 className="font-ui text-2xl font-semibold tracking-tight">Writing</h2>}
                {notes && <TextActions text={notes.text} name="lecture-notes" title="Lecture notes" />}
              </div>
              <RichText text={notes?.text ?? draft} className="mt-5" />
              {notes && (
                <div className="mt-6 space-y-2 border-t border-line pt-5">
                  {notes.cut && <Caution>The notes reached the length limit, so the last sections are missing. Choose Short, or use one part of the lecture at a time.</Caution>}
                  {notes.doubts.length > 0 && <Caution>Not found in your lecture: {notes.doubts.join(", ")}. Check these before you learn them.</Caution>}
                  <Caution>AI can make mistakes. Compare important points with the lecture.</Caution>
                </div>
              )}
            </section>
          )}
          {!draft && !notes && !working && state.status === "idle" && <Empty>Your notes appear here: overview, topics, details, definitions, takeaways, revision points and practice questions.</Empty>}
        </>
      }
      settings={
        <>
          <OptionGroup<"text" | "recording"> legend="What do you have?" value={source} disabled={working} onChange={(next) => { setSource(next); choose(null); }} options={[{ value: "text", label: "Text or file" }, { value: "recording", label: "Recording" }]} />
          <OptionGroup<"full" | "brief"> legend="Notes" layout="rows" value={detail} disabled={working} onChange={(next) => { setDetail(next); clear(); }} options={[{ value: "full", label: "Full", hint: "Every topic in detail" }, { value: "brief", label: "Short", hint: "For quick revision" }]} />
          <Button size="lg" className="w-full" disabled={working || !ready} onClick={() => guard(start, recording ? "audio" : "text")}>Create notes</Button>
          <Small>The notes only use what the lecture says. Anything it leaves out will be missing here too.</Small>
          <div><ServiceNotice what={source === "recording" ? "audio" : "text"} />{dialog}</div>
        </>
      }
    />
  );
}
