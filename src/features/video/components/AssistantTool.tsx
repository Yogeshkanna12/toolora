"use client";

import { ArrowUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { Button } from "@/components/ui/Button";
import type { AiEngine } from "@/lib/ai/engine";
import { ToolError, toUserMessage } from "@/lib/errors";
import { useEngine } from "@/lib/ai/use-engine";
import { reply, type Reply } from "../assistant";
import type { Sentence } from "../meaning";
import { translatedNote, understand } from "../understand";
import { Hint, panel, TimeButton } from "./parts";
import { VideoWorkspace } from "./VideoWorkspace";

interface Studied {
  sentences: Sentence[];
  notes: string[];
}

const STARTERS = ["What is this video about?", "What are the main topics?", "What happens at the end?"];

export function AssistantTool() {
  return (
    <VideoWorkspace<Studied>
      settings={({ video, state, working, run, startOver }) =>
        state.status === "done" ? (
          <>
            <Hint>Answers are quoted from what is said in this video, with the moment it was said. The assistant does not see the picture, and has no outside knowledge.</Hint>
            <Button variant="ghost" className="w-full" onClick={startOver}>Use another video</Button>
          </>
        ) : (
          <>
            <Hint>The AI listens to the whole video once. After that, ask as many questions as you like.</Hint>
            <Button
              size="lg"
              className="w-full"
              disabled={working || !video.hasSound}
              onClick={() =>
                run(async (source, engine, context) => {
                  const { language, sentences } = await understand(engine, source, context);
                  if (!sentences.length) throw new ToolError("No speech was found in this video, so there is nothing to answer questions from.");
                  return { sentences, notes: translatedNote(language) };
                })
              }
            >
              Listen to the video
            </Button>
            {!video.hasSound && <Hint>This video has no sound. The assistant works from what is said, so it cannot help here.</Hint>}
          </>
        )
      }
    >
      {({ state, play }) => state.status === "done" && <Conversation studied={state.result} play={play} />}
    </VideoWorkspace>
  );
}

interface Turn {
  id: number;
  question: string;
  answer?: Reply;
  error?: string;
}

function Conversation({ studied, play }: { studied: Studied; play: (from: number, to?: number) => void }) {
  const engine: AiEngine = useEngine();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (turns.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [turns]);

  const ask = async (question: string) => {
    const asked = question.trim();
    if (!asked || status) return;
    setText("");
    const id = turns.length;
    setTurns((list) => [...list, { id, question: asked }]);
    setStatus("Looking through the video");
    controller.current = new AbortController();
    const { signal } = controller.current;
    let result: Partial<Turn>;
    try {
      result = { answer: await reply(engine, studied.sentences, asked, { signal, report: (label) => setStatus(label) }) };
    } catch (error) {
      if (signal.aborted) return;
      result = { error: toUserMessage(error) };
    }
    setTurns((list) => list.map((turn) => (turn.id === id ? { ...turn, ...result } : turn)));
    setStatus(null);
  };

  return (
    <section aria-label="Conversation" className={panel}>
      <ResultHeading>Ask about this video</ResultHeading>
      {studied.notes.map((note) => <p key={note} className="mt-3 text-sm leading-relaxed text-warning">{note}</p>)}
      <div role="log" aria-live="polite" className="mt-5 max-h-[32rem] space-y-6 overflow-y-auto">
        {turns.map((turn) => (
          <div key={turn.id}>
            <p className="ml-auto w-fit max-w-[85%] rounded-card bg-primary/25 px-4 py-2.5 leading-relaxed wrap-anywhere">{turn.question}</p>
            {turn.error && <p className="mt-3 text-danger">{turn.error}</p>}
            {turn.answer && (
              <div className="mt-3 max-w-[95%]">
                <p className="text-lg leading-relaxed">{turn.answer.text}</p>
                <ul className="mt-3 space-y-2 border-l-2 border-primary pl-4">
                  {turn.answer.quotes.map((quote) => (
                    <li key={quote.start} className="flex items-start gap-3"><TimeButton from={quote.start} play={play} /><span className="pt-1 leading-relaxed text-muted">{quote.text}</span></li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ))}
        {status && <p className="animate-pulse text-muted">{status}…</p>}
        <div ref={end} />
      </div>
      {!turns.length && (
        <ul className="flex flex-wrap gap-2">
          {STARTERS.map((starter) => <li key={starter}><Button variant="ghost" size="sm" onClick={() => void ask(starter)}>{starter}</Button></li>)}
        </ul>
      )}
      <form
        className="mt-5 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(text);
        }}
      >
        <input
          type="text"
          value={text}
          maxLength={300}
          onChange={(event) => setText(event.target.value)}
          aria-label="Your question, in English"
          placeholder="Ask in English"
          className="h-12 min-w-0 flex-1 rounded-control border border-line-strong bg-background px-4"
        />
        <Button type="submit" aria-label="Ask" disabled={!text.trim() || Boolean(status)} className="size-12 px-0"><ArrowUp aria-hidden className="size-5" /></Button>
      </form>
    </section>
  );
}
