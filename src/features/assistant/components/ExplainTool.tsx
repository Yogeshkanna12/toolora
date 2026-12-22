"use client";

import { RotateCcw, Send } from "lucide-react";
import { useId, useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { detectLanguage } from "@/lib/ai/text/languages";
import { cn } from "@/lib/cn";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { explain, outOfReach, type Level, type Style, type Turn } from "../explain";
import { Caution, CopyButton, DownloadButton, field, ModelNotice, panel, plainText, RichText, useWriter } from "./parts";
import { TextInput } from "./TextInput";

const EXAMPLES = {
  topic: "Why do we have seasons?",
  text: "Photosynthesis takes place in the chloroplasts, where chlorophyll absorbs light energy. This energy drives the conversion of carbon dioxide and water into glucose, releasing oxygen as a by-product. The glucose is used for respiration or stored as starch.",
};

export function ExplainTool() {
  const questionId = useId();
  const [about, setAbout] = useState<"topic" | "text">("topic");
  const [question, setQuestion] = useState("");
  const [passage, setPassage] = useState("");
  const [level, setLevel] = useState<Level>("beginner");
  const [style, setStyle] = useState<Style>("simple");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [next, setNext] = useState("");
  const [pending, setPending] = useState<{ question: string; draft: string } | null>(null);
  const { state, run, reset } = useTask<Turn>();
  useWriter();
  const working = state.status === "working";
  const started = turns.length > 0 || pending !== null;

  const ask = (asked: string, earlier: Turn[], anyway = false) => {
    setPending({ question: asked, draft: "" });
    const text = about === "text" ? passage.trim() : "";
    void run(async (context) => {
      const found = await detectLanguage(text || asked);
      if (found.language !== "en" && (found.language || found.other) && (text || asked).length > 25) throw new ToolError("The model explains reliably in English only. Translate your text with AI Translator first.");
      return explain({ question: asked, passage: text, level, style, turns: earlier.filter((turn) => turn.answer), anyway }, context, (draft) => setPending({ question: asked, draft }));
    }).then((turn) => {
      setPending(null);
      if (turn) {
        setTurns([...earlier, turn]);
        setNext("");
      }
    });
  };

  const restart = () => {
    reset();
    setPending(null);
    setTurns([]);
    setNext("");
  };

  const transcript = turns.filter((turn) => turn.answer).map((turn) => `${turn.question || "What does this text mean?"}\n\n${turn.core ? `${turn.core}\n\n` : ""}${plainText(turn.answer)}`).join("\n\n---\n\n");
  const ready = about === "topic" ? question.trim() : passage.trim();

  return (
    <ToolWorkspace
      main={
        <>
          {about === "topic" ? (
            <TextInput label="What do you want to understand?" placeholder="A question or a topic, for example: How do solar panels work?" rows={3} limit={500} value={question} example={EXAMPLES.topic} disabled={working || turns.length > 0} onChange={(text) => { setQuestion(text); restart(); }} />
          ) : (
            <div className={panel}>
              <TextInput bare upload label="Text to explain" placeholder="Paste up to about 900 words" rows={7} value={passage} example={EXAMPLES.text} disabled={working || turns.length > 0} onChange={(text) => { setPassage(text); restart(); }} />
              <label htmlFor={questionId} className="mt-5 block text-sm font-medium">Your question about it <span className="font-normal text-muted">(optional)</span></label>
              <input id={questionId} type="text" maxLength={500} value={question} disabled={working || turns.length > 0} onChange={(event) => setQuestion(event.target.value)} placeholder="Leave empty to explain all of it" className={cn(field, "mt-2.5")} />
            </div>
          )}
          {started && (
            <section aria-label="Explanation" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-ui text-2xl font-semibold tracking-tight">Explanation</h2>
                <div className="flex flex-wrap gap-2">
                  {transcript && !working && <><CopyButton text={transcript} /><DownloadButton text={transcript} name="explanation.txt" /></>}
                  {!working && <Button variant="ghost" size="sm" onClick={restart}><RotateCcw aria-hidden className="size-4" /> Start over</Button>}
                </div>
              </div>
              <ol className="mt-5 space-y-7">
                {turns.map((turn, i) => {
                  const last = i === turns.length - 1;
                  return (
                    <li key={i} className="border-t border-line pt-5 first:border-0 first:pt-0">
                      {turn.question && <p dir="auto" className="mb-3 font-ui font-semibold text-accent wrap-anywhere">{turn.question}</p>}
                      {turn.core && <p dir="auto" className="mb-4 text-lg leading-relaxed font-medium">{turn.core}</p>}
                      {turn.answer ? <RichText text={turn.answer} /> : (
                        <div className="space-y-4">
                          <Caution>{outOfReach(turn.question) ?? "The model does not seem to know this well: it gave different answers when asked several times. An explanation could be wrong or made up."}</Caution>
                          <p className="leading-relaxed text-muted">For a dependable answer, find a text about it and choose “A text I have”. The explanation is then based on that text.</p>
                          {last && !working && <Button variant="secondary" size="sm" onClick={() => ask(turn.question, turns.slice(0, -1), true)}>Explain anyway</Button>}
                        </div>
                      )}
                      {turn.answer && (
                        <div className="mt-4 space-y-2">
                          {!turn.sure && <Caution>The model was not sure about this. Treat the answer as a guess and check it elsewhere.</Caution>}
                          {turn.sure && !turn.passage && <Caution>{turn.core ? "The first sentence is the answer the model gave most consistently when asked five times. The details below it" : "These details"} can contain mistakes. Check what matters to you.</Caution>}
                          {turn.doubts.length > 0 && <Caution>Not in your text: {turn.doubts.join(", ")}. The model added this itself, so check it.</Caution>}
                          {turn.sums && <Caution>Small AI models are poor at arithmetic. Check the amounts with a calculator.</Caution>}
                        </div>
                      )}
                    </li>
                  );
                })}
                {pending && (
                  <li className="border-t border-line pt-5 first:border-0 first:pt-0">
                    {pending.question && <p dir="auto" className="mb-3 font-ui font-semibold text-accent wrap-anywhere">{pending.question}</p>}
                    <RichText text={pending.draft} />
                  </li>
                )}
              </ol>
              {turns.some((turn) => turn.answer) && !working && (
                <form className="mt-7 flex flex-wrap gap-3 border-t border-line pt-6" onSubmit={(event) => { event.preventDefault(); if (next.trim()) ask(next.trim(), turns); }}>
                  <input type="text" aria-label="Follow-up question" placeholder="Ask a follow-up question" maxLength={500} value={next} onChange={(event) => setNext(event.target.value)} className={cn(field, "min-w-0 flex-1 basis-52")} />
                  <Button type="submit" disabled={!next.trim()}><Send aria-hidden className="size-4" /> Ask</Button>
                </form>
              )}
            </section>
          )}
          <ProcessingStatus state={state} onCancel={() => { reset(); setPending(null); }} />
        </>
      }
      settings={
        <>
          <OptionGroup<"topic" | "text"> legend="Explain" value={about} onChange={(value) => { setAbout(value); setQuestion(""); restart(); }} disabled={working} options={[{ value: "topic", label: "A topic" }, { value: "text", label: "A text I have" }]} />
          <OptionGroup<Level> legend="Level" value={level} onChange={setLevel} disabled={working} options={[{ value: "child", label: "Child" }, { value: "beginner", label: "Beginner" }, { value: "student", label: "Student" }]} />
          <OptionGroup<Style>
            legend="Style" layout="rows" value={style} onChange={setStyle} disabled={working || turns.length > 0}
            options={[{ value: "simple", label: "Simple explanation" }, { value: "steps", label: "Step by step" }, { value: "example", label: "With a practical example" }, { value: "terms", label: "Explain difficult words" }]}
          />
          <Button size="lg" className="w-full" disabled={working || !ready || question.length > 500 || turns.length > 0} onClick={() => ask(question.trim(), [])}>Explain</Button>
          <p className="text-sm leading-relaxed text-muted">This is a small AI model. It can be wrong, even when it sounds certain. Do not rely on it for health, legal or money decisions.</p>
          <ModelNotice models={["writer"]} refresh={state.status} />
        </>
      }
    />
  );
}
