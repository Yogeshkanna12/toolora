"use client";

import { useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { detectLanguage } from "@/lib/ai/text/languages";
import { routeOf } from "@/lib/ai/text/translator";
import type { Language } from "@/lib/ai/text/languages";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { summarise, type Length, type Summary } from "../summarise";
import { Caution, CopyButton, DownloadButton, ModelNotice, panel, plainText, RichText, useTranslator, useWriter } from "./parts";
import { isTooLong, TextInput } from "./TextInput";

const EXAMPLE = `Hi everyone,

Thank you for joining this morning's planning call about the community garden. We now have 46 members, up from 31 last year, and the waiting list has grown to 12 families. Because of this, the group agreed to open the unused field behind the school as a second garden in April.

The school has offered the land for free for three years. In return, we will run one gardening lesson a month for its pupils. The biggest cost is water. A new pipe would cost about $1,800, while two rain tanks would cost $950 and could be installed by volunteers. Most people preferred the tanks, although Daniel pointed out that they may run dry in August.

Leila will ask the council for permission by 14 February. Daniel needs to compare prices for the rain tanks before our next meeting. Everyone should send their preferred plot size to Leila this week. We also need two more volunteers for the monthly lessons.

Our next meeting is on Tuesday 20 February at 6 p.m. in the library.`;

const asText = (summary: Partial<Summary>) =>
  [
    "Summary", plainText(summary.text ?? ""),
    ...(summary.points?.length ? ["", "Key points, quoted from the text", ...summary.points.map((point) => `- ${point}`)] : []),
    ...(summary.actions?.length ? ["", "Things to do, quoted from the text", ...summary.actions.map((action) => `- ${action}`)] : []),
  ].join("\n");

export function SummariseTool() {
  const [text, setText] = useState("");
  const [length, setLength] = useState<Length>("medium");
  const [draft, setDraft] = useState<Partial<Summary> | null>(null);
  const [language, setLanguage] = useState<Language>("en");
  const { state, run, reset } = useTask<Summary>();
  const translator = useTranslator();
  useWriter();
  const working = state.status === "working";
  const shown = state.status === "done" ? state.result : draft;

  const start = () => {
    setDraft(null);
    void run(async (context) => {
      context.report("Reading your text");
      const found = await detectLanguage(text);
      if (!found.language && found.other) throw new ToolError(`This text seems to be in ${found.other}, which this tool does not handle reliably. Its languages are listed on the AI Translator page.`);
      const spoken = found.language ?? "en";
      setLanguage(spoken);
      return summarise(text, length, spoken, translator, context, setDraft);
    });
  };

  return (
    <ToolWorkspace
      main={
        <>
          <TextInput
            label="Your text" placeholder="Paste an article, report, email or notes" value={text} example={EXAMPLE} upload disabled={working}
            onChange={(next) => { setText(next); setDraft(null); reset(); }}
          />
          <ProcessingStatus state={state} onCancel={reset} />
          {shown?.points && (
            <section aria-label="Result" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                {state.status === "done" ? <ResultHeading>Summary</ResultHeading> : <h2 className="font-ui text-2xl font-semibold tracking-tight">Summary</h2>}
                {state.status === "done" && <div className="flex flex-wrap gap-2"><CopyButton text={asText(shown)} /><DownloadButton text={asText(shown)} name="summary.txt" /></div>}
              </div>
              {shown.text ? <RichText text={shown.text} className="mt-4 text-lg" /> : <p className="mt-4 text-muted">{working ? "The AI is reading. The points below are ready to use." : "No summary was written."}</p>}
              <div className="mt-4 space-y-2">
                {shown.doubts && shown.doubts.length > 0 && <Caution>Not found in your text: {shown.doubts.join(", ")}. Check this against the original.</Caution>}
                {shown.notes?.map((note) => <p key={note} className="text-sm leading-relaxed text-muted">{note}</p>)}
              </div>
              {([["Key points", shown.points], ["Things to do", shown.actions ?? []]] as const).map(([title, list]) => list.length > 0 && (
                <div key={title} className="mt-7 border-t border-line pt-6">
                  <h3 className="font-ui font-semibold">{title} <span className="ml-1 text-sm font-normal text-muted">quoted from your text</span></h3>
                  <ul dir="auto" className="mt-3 space-y-2.5">
                    {list.map((item, i) => <li key={i} className="flex gap-3 leading-relaxed"><span aria-hidden className="text-accent">•</span><span className="min-w-0 wrap-anywhere">{item}</span></li>)}
                  </ul>
                </div>
              ))}
            </section>
          )}
        </>
      }
      settings={
        <>
          <OptionGroup<Length>
            legend="Length" layout="rows" value={length} onChange={setLength} disabled={working}
            options={[
              { value: "short", label: "Short", hint: "One or two sentences" },
              { value: "medium", label: "Medium", hint: "One paragraph" },
              { value: "detailed", label: "Detailed", hint: "Notes with headings" },
            ]}
          />
          <Button size="lg" className="w-full" disabled={working || !text.trim() || isTooLong(text)} onClick={start}>{state.status === "done" ? "Summarise again" : "Summarise"}</Button>
          <ModelNotice models={["writer", ...routeOf(language, "en"), ...routeOf("en", language)]} refresh={state.status} />
        </>
      }
    />
  );
}
