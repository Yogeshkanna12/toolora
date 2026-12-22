"use client";

import { RefreshCw } from "lucide-react";
import { useId, useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button, buttonClass } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { detectLanguage, type Language } from "@/lib/ai/text/languages";
import { routeOf } from "@/lib/ai/text/translator";
import { cn } from "@/lib/cn";
import { LIMITS } from "@/lib/constants";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { compose, type Form, type Task, type Version } from "../writing";
import { Caution, CopyButton, DownloadButton, field, LanguageSelect, ModelNotice, panel, plainText, useTranslator, useWriter } from "./parts";
import { isTooLong, TextInput } from "./TextInput";

const TASKS: { value: Task; label: string; hint: string }[] = [
  { value: "write", label: "Write from notes", hint: "Turn a topic or notes into text" },
  { value: "clear", label: "Make it clearer", hint: "Plain words, short sentences" },
  { value: "formal", label: "More formal", hint: "For work and official letters" },
  { value: "casual", label: "More casual", hint: "Friendly and relaxed" },
  { value: "shorten", label: "Shorten", hint: "About half the length" },
  { value: "expand", label: "Expand", hint: "Fuller sentences" },
];

const FORMS: { value: Form; label: string }[] = [
  { value: "email", label: "Email" }, { value: "message", label: "Message" }, { value: "announcement", label: "Announcement" }, { value: "description", label: "Description" }, { value: "text", label: "General text" },
];

const EXAMPLES: Record<Task, string> = {
  write: "ask the landlord to repair the kitchen tap, dripping since Monday, I am home Thursday after 4pm",
  clear: "In the event that payment is not received within 14 days of the date of this notice, we shall be obliged to suspend the provision of all services to your account until such time as the outstanding balance has been settled.",
  formal: "hi mark, cant make the 2pm meeting on tuesday, my train got cancelled. can we do wednesday at 11 instead?",
  casual: "Please be informed that the staff kitchen will be unavailable on Friday 6 June due to maintenance. We apologise for any inconvenience caused.",
  shorten: "The swimming pool on Park Street, which has been popular with local families for more than twenty years, will be closed from 3 March until 14 March so that the old lights can be replaced, and during this time all swimming lessons will take place at the sports centre on Hill Road at the usual times.",
  expand: "Yard sale Saturday 9am to 1pm, 14 Rose Lane. Books, toys, bikes. Cash only.",
};

type Output = Language | "same";

export function WritingTool() {
  const formId = useId();
  const editId = useId();
  const [task, setTask] = useState<Task>("write");
  const [form, setForm] = useState<Form>("email");
  const [input, setInput] = useState("");
  const [output, setOutput] = useState<Output>("same");
  const [language, setLanguage] = useState<Language>("en");
  const [draft, setDraft] = useState("");
  const [versions, setVersions] = useState<Version[]>([]);
  const [active, setActive] = useState(0);
  const { state, run, reset } = useTask<Version>();
  const translator = useTranslator();
  useWriter();
  const working = state.status === "working";
  const version = versions[active];
  const target = output === "same" ? language : output;

  const clear = () => {
    reset();
    setDraft("");
    setVersions([]);
    setActive(0);
  };

  const start = (variation: number) => {
    setDraft("");
    void run(async (context) => {
      const found = await detectLanguage(input);
      if (!found.language && found.other) throw new ToolError(`This text seems to be in ${found.other}, which this tool does not handle reliably. Its languages are in the list on this page.`);
      const spoken = found.language ?? "en";
      setLanguage(spoken);
      return compose({ task, form, input, language: spoken, output: output === "same" ? spoken : output, variation }, translator, context, setDraft);
    }).then((result) => {
      setDraft("");
      if (!result) return;
      const next = { ...result, text: plainText(result.text) };
      setVersions((known) => (variation ? [...known, next] : [next]));
      setActive(variation ? versions.length : 0);
    });
  };

  return (
    <ToolWorkspace
      main={
        <>
          <TextInput
            label={task === "write" ? "What should it say?" : "Your text"} rows={task === "write" ? 5 : 8} upload={task !== "write"} limit={LIMITS.proofreadCharacters} disabled={working}
            placeholder={task === "write" ? "Write the topic and the facts to include, in any order" : "Paste the text to change"} value={input} example={EXAMPLES[task]}
            onChange={(next) => { setInput(next); clear(); }}
          />
          <ProcessingStatus state={state} onCancel={() => { reset(); setDraft(""); }} />
          {(draft || version) && (
            <section aria-label="Result" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                {version && !working ? <ResultHeading key={versions.length}>Your text</ResultHeading> : <h2 className="font-ui text-2xl font-semibold tracking-tight">Writing</h2>}
                {version && !working && <div className="flex flex-wrap gap-2"><CopyButton text={version.text} /><DownloadButton text={version.text} name="text.txt" /></div>}
              </div>
              {versions.length > 1 && !working && (
                <div role="group" aria-label="Versions" className="mt-4 flex flex-wrap gap-2">
                  {versions.map((_, i) => <button key={i} type="button" aria-pressed={i === active} onClick={() => setActive(i)} className={cn(buttonClass("ghost", "sm"), i === active && "border-primary bg-primary/20")}>Version {i + 1}</button>)}
                </div>
              )}
              {working ? (
                <p dir="auto" className="mt-4 leading-relaxed whitespace-pre-wrap wrap-anywhere">{plainText(draft)}</p>
              ) : version && (
                <>
                  <label htmlFor={editId} className="mt-4 block text-sm text-muted">You can edit this text.</label>
                  <textarea
                    id={editId} dir="auto" value={version.text} rows={Math.min(20, Math.max(5, version.text.split("\n").reduce((sum, line) => sum + 1 + Math.floor(line.length / 75), 1)))}
                    onChange={(event) => setVersions((known) => known.map((item, i) => (i === active ? { ...item, text: event.target.value } : item)))} className={cn(field, "mt-2 block resize-y")}
                  />
                  <div className="mt-4 space-y-2">
                    {version.added.length > 0 && <Caution>Not in what you wrote: {version.added.join(", ")}. The AI may have added it.</Caution>}
                    {version.lost.length > 0 && <Caution>{task === "shorten" ? "Left out" : "Missing from this version"}: {version.lost.join(", ")}.</Caution>}
                    {version.cut && <Caution>The text reached the length limit and stops early.</Caution>}
                    {/\[[^\]]+\]/.test(version.text) && <p className="text-sm leading-relaxed text-muted">Fill in the parts in square brackets before you send it.</p>}
                  </div>
                  {versions.length < 5 && <Button variant="secondary" className="mt-5" onClick={() => start(versions.length)}><RefreshCw aria-hidden className="size-4" /> Another version</Button>}
                </>
              )}
            </section>
          )}
        </>
      }
      settings={
        <>
          <OptionGroup<Task> legend="What to do" layout="rows" value={task} options={TASKS} disabled={working} onChange={(next) => { setTask(next); clear(); }} />
          {task === "write" && (
            <label htmlFor={formId} className="block">
              <span className="mb-2.5 block text-sm font-medium">Type of text</span>
              <select id={formId} value={form} disabled={working} onChange={(event) => { setForm(event.target.value as Form); clear(); }} className={cn(field, "min-h-11 py-2")}>
                {FORMS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          )}
          <LanguageSelect<Output> label="Language of the result" value={output} extra={[{ value: "same", label: "Same as my text" }]} disabled={working} onChange={(next) => { setOutput(next); clear(); }} />
          <Button size="lg" className="w-full" disabled={working || !input.trim() || isTooLong(input, LIMITS.proofreadCharacters)} onClick={() => start(0)}>{versions.length ? "Start again" : task === "write" ? "Write" : "Rewrite"}</Button>
          {target !== "en" && <p className="text-sm leading-relaxed text-muted">The model writes in English. The result is then translated on your device, so have someone who speaks the language check important texts.</p>}
          <ModelNotice models={["writer", ...routeOf(language, "en"), ...routeOf("en", target)]} refresh={state.status} />
        </>
      }
    />
  );
}
