"use client";

import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { ask, askJson } from "@/features/assistant/client";
import { Caution, panel, plainText, RichText, ServiceNotice, useConsent } from "@/features/assistant/components/parts";
import { TextInput } from "@/features/assistant/components/TextInput";
import { withoutPreamble } from "@/features/assistant/summarise";
import { cn } from "@/lib/cn";
import { useTask } from "@/lib/use-task";
import { FIELD, type Rating, type VivaFeedback, type VivaLevel, type VivaQuestion } from "../protocol";
import { Field, Small, TextActions } from "./shared";

interface Round {
  question: string;
  answer: string;
  feedback: VivaFeedback;
}

const RATINGS: Record<Rating, { label: string; tone: string }> = {
  strong: { label: "Strong answer", tone: "border-success/50 text-success" },
  partly: { label: "Partly there", tone: "border-warning/50 text-warning" },
  weak: { label: "Needs work", tone: "border-danger/50 text-danger" },
};
const EXAMPLE = {
  subject: "Computer science", topic: "Final-year project: a plant watering system",
  project: "A small device measures the moisture of the soil with a sensor. An Arduino board reads it every ten minutes. When the soil is too dry, a pump gives water for five seconds. The values are shown on a web page.",
};

const List = ({ title, items }: { title: string; items: string[] }) => items.length > 0 && (
  <div>
    <h4 className="font-ui font-semibold">{title}</h4>
    <RichText text={items.map((item) => `- ${item}`).join("\n")} className="mt-2" />
  </div>
);

export function VivaTool() {
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [project, setProject] = useState("");
  const [material, setMaterial] = useState("");
  const [level, setLevel] = useState<VivaLevel>("beginner");
  const [count, setCount] = useState<"3" | "5" | "8">("5");
  const [waiting, setWaiting] = useState<VivaQuestion[]>([]);
  const [rounds, setRounds] = useState<Round[]>([]);
  const [asked, setAsked] = useState<string[]>([]);
  const [answer, setAnswer] = useState("");
  /** Feedback is on screen, and the next question waits for a click. */
  const [reading, setReading] = useState(false);
  const [summary, setSummary] = useState("");
  const [draft, setDraft] = useState("");
  const { state, run, reset } = useTask<unknown>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const started = asked.length > 0;
  const question = reading ? undefined : waiting[0];
  const latest = rounds.at(-1);
  const total = rounds.length + waiting.length;

  const prepare = () => void run(async (context) => {
    context.report("Preparing your questions");
    const { questions } = await askJson<{ questions: VivaQuestion[] }>({ kind: "viva-questions", subject, topic, project, material, level, count: Number(count), asked: asked.slice(-60) }, context);
    setWaiting(questions);
    setAsked((known) => [...known, ...questions.map((item) => item.question)]);
    setReading(false);
    setSummary("");
    setAnswer("");
  });

  const submit = (text: string) => question && void run(async (context) => {
    context.report("Reading your answer");
    const feedback = await askJson<VivaFeedback>({ kind: "viva-feedback", subject, topic, level, question: question.question, expects: question.expects, answer: text }, context);
    setRounds((known) => [...known, { question: question.question, answer: text, feedback }]);
    setWaiting((known) => known.slice(1));
    setReading(true);
    setAnswer("");
  });

  const finish = () => void run(async (context) => {
    context.report("Writing your summary");
    const { text } = await ask({ kind: "viva-summary", subject, topic, level, rounds: rounds.slice(-60).map((round) => ({ question: round.question, rating: round.feedback.rating, missing: round.feedback.missing })) }, context, (part) => setDraft(withoutPreamble(part)));
    setSummary(withoutPreamble(text));
  }).then(() => setDraft(""));

  const restart = () => { reset(); setWaiting([]); setRounds([]); setAsked([]); setReading(false); setSummary(""); setDraft(""); setAnswer(""); };
  const counts = (rating: Rating) => rounds.filter((round) => round.feedback.rating === rating).length;
  const record = [
    `# Viva practice: ${topic}`, `Subject: ${subject}. Strong: ${counts("strong")}, partly: ${counts("partly")}, needs work: ${counts("weak")}.`, summary,
    ...rounds.map((round, i) => [`## Question ${i + 1}: ${round.question}`, `**Your answer:** ${round.answer || "(I do not know)"}`, `**Result:** ${RATINGS[round.feedback.rating].label}`, round.feedback.explanation, `**Suggested answer:** ${round.feedback.suggested}`].join("\n\n")),
  ].filter(Boolean).join("\n\n");

  return (
    <ToolWorkspace
      main={
        <>
          {!started && (
            <div className={cn(panel, "space-y-5")}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-ui text-xl font-semibold tracking-tight">What is your viva about?</h2>
                <Button variant="ghost" size="sm" disabled={working} onClick={() => { setSubject(EXAMPLE.subject); setTopic(EXAMPLE.topic); setProject(EXAMPLE.project); }}>Try an example</Button>
              </div>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="Subject" value={subject} max={FIELD.subject} placeholder="For example: Biology" disabled={working} onChange={setSubject} />
                <Field label="Topic" value={topic} max={FIELD.topic} placeholder="For example: Cell division" disabled={working} onChange={setTopic} />
              </div>
              <Field label="Project description" optional rows={5} value={project} max={FIELD.project} placeholder="What you did, how, and what came out" disabled={working} onChange={setProject} />
              <TextInput bare upload label="Study material (optional)" placeholder="Paste notes or open a document. Questions are then based on it." rows={5} limit={FIELD.material} value={material} example="A cell divides in mitosis. First the chromosomes are copied. Then they line up in the middle, are pulled apart, and two identical cells form." disabled={working} onChange={setMaterial} />
            </div>
          )}

          {question && (
            <section aria-label="Question" className={panel}>
              <p className="text-sm text-muted">Question {rounds.length + 1} of {total}</p>
              <ResultHeading key={question.question}><span dir="auto" className="mt-2 block leading-snug wrap-anywhere">{question.question}</span></ResultHeading>
              <div className="mt-5"><Field label="Your answer" rows={6} value={answer} max={FIELD.answer} disabled={working} hint="Say it out loud first, then write down what you said." onChange={setAnswer} /></div>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button disabled={working || !answer.trim()} onClick={() => submit(answer.trim())}>Check my answer</Button>
                <Button variant="ghost" disabled={working} onClick={() => submit("")}>I don&apos;t know</Button>
              </div>
            </section>
          )}

          {reading && latest && !summary && (
            <section aria-label="Feedback" className={cn(panel, "space-y-5")}>
              <p dir="auto" className="font-ui font-semibold text-accent wrap-anywhere">{latest.question}</p>
              <ResultHeading key={rounds.length}><span className={cn("inline-block rounded-full border px-4 py-1 text-lg", RATINGS[latest.feedback.rating].tone)}>{RATINGS[latest.feedback.rating].label}</span></ResultHeading>
              <div><h4 className="font-ui font-semibold">Your answer</h4><p dir="auto" className="mt-2 leading-relaxed whitespace-pre-wrap text-muted wrap-anywhere">{latest.answer || "I don't know"}</p></div>
              <List title="What was good" items={latest.feedback.good} />
              <List title="What was missing" items={latest.feedback.missing} />
              {latest.feedback.explanation && <div><h4 className="font-ui font-semibold">Explained simply</h4><RichText text={latest.feedback.explanation} className="mt-2" /></div>}
              <div className="rounded-control bg-elevated p-4 md:p-5"><h4 className="font-ui font-semibold">Suggested answer</h4><RichText text={latest.feedback.suggested} className="mt-2" /></div>
              <Caution>AI can judge wrongly. If it disagrees with your textbook or teacher, trust them.</Caution>
              <div className="flex flex-wrap gap-3">
                {waiting.length > 0 && <Button disabled={working} onClick={() => { setReading(false); reset(); }}>Next question</Button>}
                <Button variant={waiting.length ? "ghost" : "primary"} disabled={working} onClick={finish}>{waiting.length ? "Finish now" : "See my summary"}</Button>
              </div>
            </section>
          )}

          {(summary || draft) && (
            <section aria-label="Summary" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                {summary ? <ResultHeading>Your practice summary</ResultHeading> : <h2 className="font-ui text-2xl font-semibold tracking-tight">Writing</h2>}
                {summary && <TextActions text={record} name="viva-practice" title={`Viva practice: ${plainText(topic)}`} />}
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-3 text-center">
                {(Object.keys(RATINGS) as Rating[]).map((rating) => <div key={rating} className={cn("flex flex-col-reverse rounded-control border p-3", RATINGS[rating].tone)}><dt className="text-sm">{RATINGS[rating].label}</dt><dd className="font-display text-3xl">{counts(rating)}</dd></div>)}
              </dl>
              <RichText text={summary || draft} className="mt-5" />
              {summary && <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-6"><Button disabled={working} onClick={() => guard(prepare)}>Practise {count} more questions</Button></div>}
            </section>
          )}
          <ProcessingStatus state={state} onCancel={() => { reset(); setDraft(""); }} />
        </>
      }
      settings={
        <>
          <OptionGroup<VivaLevel> legend="Difficulty" layout="rows" value={level} disabled={working} onChange={setLevel} options={[{ value: "beginner", label: "Beginner", hint: "Definitions and basic ideas" }, { value: "intermediate", label: "Intermediate", hint: "How and why" }, { value: "advanced", label: "Advanced", hint: "Judgement, limits and alternatives" }]} />
          <OptionGroup<"3" | "5" | "8"> legend="Questions in a round" value={count} disabled={working} onChange={setCount} options={[{ value: "3", label: "3" }, { value: "5", label: "5" }, { value: "8", label: "8" }]} />
          {started
            ? <><Small>Changes here apply to your next round.</Small><Button variant="secondary" className="w-full" disabled={working} onClick={restart}><RotateCcw aria-hidden className="size-4" /> Start over</Button></>
            : <Button size="lg" className="w-full" disabled={working || !subject.trim() || !topic.trim() || material.length > FIELD.material} onClick={() => guard(prepare)}>Start practising</Button>}
          <Small>These are practice questions written by AI. Your examiner may ask something else.</Small>
          <div><ServiceNotice />{dialog}</div>
        </>
      }
    />
  );
}
