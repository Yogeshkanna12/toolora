"use client";

import { Check, Copy, Download } from "lucide-react";
import { useState } from "react";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import type { Segment } from "@/lib/ai/protocol";
import { baseName, downloadBlob } from "@/lib/download";
import { findChapters, findPhrases, pickSummary, pickTopics } from "../meaning";
import { readChanges, readFrames } from "../media";
import { clock } from "../time";
import { translatedNote, understand } from "../understand";
import { Hint, panel, TimeButton } from "./parts";
import { VideoWorkspace } from "./VideoWorkspace";

type Length = "short" | "medium" | "long";
const COUNT: Record<Length, number> = { short: 3, medium: 5, long: 9 };

interface Moment {
  time: number;
  title: string;
  text: string;
  picture: string | null;
}

interface Summary {
  sentences: Segment[];
  topics: string[];
  moments: Moment[];
  transcript: Segment[];
  notes: string[];
}

const plain = (name: string, { sentences, topics, moments, transcript }: Summary) =>
  [
    `Summary of ${name}`,
    ...(sentences.length ? ["", ...sentences.map(({ start, text }) => `[${clock(start)}] ${text}`)] : []),
    ...(topics.length ? ["", `Topics: ${topics.join(", ")}`] : []),
    "", "Key moments", ...moments.map(({ time, title, text }) => `[${clock(time)}] ${title}${text ? `: ${text}` : ""}`),
    ...(transcript.length ? ["", "Transcript", ...transcript.map(({ start, text }) => `[${clock(start)}] ${text}`)] : []),
  ].join("\n");

export function SummaryTool() {
  const [length, setLength] = useState<Length>("medium");
  const [copied, setCopied] = useState(false);
  return (
    <VideoWorkspace<Summary>
      settings={({ working, state, run }) => (
        <>
          <OptionGroup legend="Length" value={length} onChange={setLength} disabled={working} options={[{ value: "short", label: "Short" }, { value: "medium", label: "Medium" }, { value: "long", label: "Long" }]} />
          <Button
            size="lg"
            className="w-full"
            disabled={working}
            onClick={() =>
              run(async (source, engine, context) => {
                setCopied(false);
                const { language, sentences, segments } = await understand(engine, source, context);
                if (sentences.length < 2) {
                  // Nothing to read, so report what can be seen.
                  const changes = await readChanges(source, context);
                  const scenes = changes.filter(({ amount }) => amount > 0.12).sort((a, b) => b.amount - a.amount).slice(0, 8).map(({ time }) => time);
                  const times = [0, ...scenes].sort((a, b) => a - b);
                  const pictures = await readFrames(source, times, context);
                  return {
                    sentences, topics: [], transcript: segments,
                    moments: times.map((time, i) => ({ time, title: i ? "New scene" : "Opening", text: "", picture: pictures[i] })),
                    notes: ["Too little speech was found to summarise in words, so this lists the moments when the picture changes. The tool does not recognise what is shown."],
                  };
                }
                const chapters = findChapters(sentences);
                const phrases = findPhrases(sentences.map(({ text }) => text).join(" "));
                const parts = chapters.map((chapter) => findPhrases(chapter.map(({ text }) => text).join(" ")).slice(0, 12));
                const vectors = await engine.call("embed", { texts: [...phrases, ...parts.flat()] }, context);
                let at = phrases.length;
                const used = new Set<string>();
                const titles = parts.map((own, i) => {
                  const mine = vectors.slice(at, (at += own.length));
                  const title = pickTopics(own, mine, chapters[i], 3).find((topic) => !used.has(topic)) ?? "Moment";
                  used.add(title);
                  return title;
                });
                const times = chapters.map(([first]) => first.start);
                context.report("Picking pictures");
                const pictures = await readFrames(source, times.map((time) => time + 0.5), context);
                return {
                  sentences: pickSummary(sentences, Math.min(COUNT[length], Math.ceil(sentences.length * 0.6))),
                  topics: phrases.length ? pickTopics(phrases, vectors, sentences, 6) : [],
                  moments: chapters.map((chapter, i) => ({ time: times[i], title: titles[i], text: pickSummary(chapter, 1)[0].text, picture: pictures[i] })),
                  transcript: segments,
                  notes: translatedNote(language),
                };
              })
            }
          >
            {state.status === "done" ? "Summarise again" : "Summarise video"}
          </Button>
          <Hint>The AI writes down the speech, then picks the sentences that carry the most meaning. They are the speaker&apos;s own words, so nothing is invented.</Hint>
        </>
      )}
    >
      {({ video, state, play }) => {
        if (state.status !== "done") return null;
        const { sentences, topics, moments, transcript, notes } = state.result;
        const text = plain(video.file.name, state.result);
        return (
          <section aria-label="Result" className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <ResultHeading>{transcript.length > 0 && sentences.length > 1 ? "Summary" : "What changes on screen"}</ResultHeading>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false))}>
                  {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />} {copied ? "Copied" : "Copy"}
                </Button>
                <Button onClick={() => downloadBlob(new Blob([text], { type: "text/plain" }), `${baseName(video.file.name)}-summary.txt`)}><Download aria-hidden className="size-4" /> Download TXT</Button>
              </div>
            </div>
            {notes.map((note) => <p key={note} className="mt-4 text-sm leading-relaxed text-warning">{note}</p>)}
            {sentences.length > 1 && (
              <ul className="mt-5 space-y-3">
                {sentences.map(({ start, text: line }) => (
                  <li key={start} className="flex items-start gap-3 text-lg leading-relaxed"><TimeButton from={start} play={play} /> <span className="pt-0.5">{line}</span></li>
                ))}
              </ul>
            )}
            {topics.length > 0 && (
              <div className="mt-7">
                <h3 className="font-ui font-semibold">Topics</h3>
                <ul className="mt-3 flex flex-wrap gap-2">{topics.map((topic) => <li key={topic}><Badge>{topic}</Badge></li>)}</ul>
              </div>
            )}
            <h3 className="mt-7 font-ui font-semibold">Key moments</h3>
            <ol className="mt-3 divide-y divide-line border-y border-line">
              {moments.map(({ time, title, text: line, picture }) => (
                <li key={time} className="flex flex-wrap items-start gap-4 py-4 sm:flex-nowrap">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a frame made on this device */}
                  {picture && <img src={picture} alt="" className="w-32 shrink-0 rounded-control border border-line" />}
                  <div className="min-w-0 flex-1 basis-48">
                    <div className="flex flex-wrap items-center gap-3"><TimeButton from={time} play={play} /><p className="font-ui font-semibold">{title}</p></div>
                    {line && <p className="mt-2 leading-relaxed text-muted">{line}</p>}
                  </div>
                </li>
              ))}
            </ol>
            {transcript.length > 0 && (
              <details className="group mt-6">
                <summary className="font-button text-accent hover:text-white">Read the full transcript</summary>
                <ol className="mt-4 max-h-96 space-y-2 overflow-y-auto">
                  {transcript.map(({ start, text: line }) => <li key={start} className="flex items-start gap-3"><TimeButton from={start} play={play} /><span className="pt-1.5 leading-relaxed text-white/85">{line}</span></li>)}
                </ol>
              </details>
            )}
          </section>
        );
      }}
    </VideoWorkspace>
  );
}
