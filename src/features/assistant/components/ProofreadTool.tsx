"use client";

import { useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { detectLanguage } from "@/lib/ai/text/languages";
import type { Dialect } from "@/lib/ai/text/proofreader";
import { LIMITS } from "@/lib/constants";
import { ToolError } from "@/lib/errors";
import { useTask } from "@/lib/use-task";
import { check, type Checked, type Proof } from "../proofread";
import { compare } from "../text";
import { CopyButton, DownloadButton, panel, ServiceNotice, useConsent } from "./parts";
import { isTooLong, TextInput } from "./TextInput";

const EXAMPLE = `Hello Mr Ahmed,

I am writing about the the order I has placed on monday. The shoes was the wrong size and one of them have a small hole. I tryed to call you're shop three times but nobody answer the phone.

Please can you tell me how do I send them back? I look forward to hear from you soon.

Kind regards,
Marta`;

/** One side of the comparison, with the differences marked. */
function Side({ parts, side, kept }: { parts: Checked[]; side: "before" | "after"; kept: Set<number> }) {
  return (
    <p dir="auto" className="leading-relaxed whitespace-pre-wrap wrap-anywhere">
      {parts.map((part, i) => {
        if (part.before === part.after || kept.has(i)) return <span key={i}>{part.before}</span>;
        return compare(part.before, part.after).map((piece, k) => {
          if (piece.kind === "same") return <span key={`${i}-${k}`}>{piece.text}</span>;
          if (side === "before") return piece.kind === "removed" ? <del key={`${i}-${k}`} className="rounded-sm bg-danger/15 text-danger decoration-danger/60">{piece.text}</del> : null;
          return piece.kind === "added" ? <ins key={`${i}-${k}`} className="rounded-sm bg-success/15 text-success no-underline">{piece.text}</ins> : null;
        });
      })}
    </p>
  );
}

export function ProofreadTool() {
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"deep" | "quick">("deep");
  const [dialect, setDialect] = useState<Dialect>("us");
  const [draft, setDraft] = useState<Proof | null>(null);
  const [kept, setKept] = useState<Set<number>>(new Set());
  const { state, run, reset } = useTask<Proof>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const proof = state.status === "done" ? state.result : draft;
  const changed = proof?.parts.flatMap((part, index) => (part.before === part.after ? [] : [{ ...part, index }])) ?? [];
  const corrected = proof?.parts.map((part, i) => (kept.has(i) ? part.before : part.after)).join("") ?? "";

  const start = () => {
    setDraft(null);
    setKept(new Set());
    void run(async (context) => {
      const found = await detectLanguage(text);
      if (found.language !== "en" && (found.language || found.other) && text.length > 40) throw new ToolError("This tool checks English only, because its rules and tests are for English. Paste an English text.");
      return check(text, dialect, mode === "deep", context, setDraft);
    });
  };

  return (
    <ToolWorkspace
      main={
        <>
          <TextInput
            label="Your English text" placeholder="Paste or type the text to check" value={text} example={EXAMPLE} upload limit={LIMITS.proofreadCharacters} disabled={working}
            onChange={(next) => { setText(next); setDraft(null); reset(); }}
          />
          <ProcessingStatus state={state} onCancel={reset} />
          {proof && (
            <section aria-label="Result" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                {state.status === "done" ? <ResultHeading>{changed.length ? "Corrected text" : "No mistakes found"}</ResultHeading> : <h2 className="font-ui text-2xl font-semibold tracking-tight">{working ? "Checking" : "Checked so far"}</h2>}
                {!working && <div className="flex flex-wrap gap-2"><CopyButton text={corrected} label="Copy corrected text" /><DownloadButton text={corrected} name="corrected.txt" /></div>}
              </div>
              {!changed.length && state.status === "done" && <p className="mt-3 leading-relaxed text-muted">{mode === "deep" ? "That is a good sign, not a guarantee. Read important texts once more yourself." : "Only the rules were used. The thorough check also finds mistakes that depend on the whole sentence."}</p>}
              <div className="mt-5 grid gap-4 md:grid-cols-2">
                {(["before", "after"] as const).map((side) => (
                  <div key={side} className="min-w-0 rounded-control border border-line bg-background p-4">
                    <h3 className="mb-3 text-sm font-medium text-muted">{side === "before" ? "Original" : "Corrected"}</h3>
                    <Side parts={proof.parts} side={side} kept={kept} />
                  </div>
                ))}
              </div>
              {changed.length > 0 && (
                <div className="mt-7">
                  <h3 className="font-ui font-semibold">What changed and why</h3>
                  <ul className="mt-3 divide-y divide-line border-y border-line">
                    {changed.map(({ index, changes }) => (
                      <li key={index} className="flex flex-wrap items-start justify-between gap-4 py-4">
                        <ul className={kept.has(index) ? "min-w-0 flex-1 basis-60 space-y-3 opacity-45" : "min-w-0 flex-1 basis-60 space-y-3"}>
                          {changes.map((change, i) => (
                            <li key={i} className="leading-relaxed">
                              <Badge>{change.kind}</Badge>{" "}
                              <span className="ml-1.5 wrap-anywhere">
                                {change.before && <del className="text-danger decoration-danger/60">{change.before}</del>}{change.before && change.after && <span aria-label="becomes"> → </span>}{change.after ? <ins className="text-success no-underline">{change.after}</ins> : <span className="text-muted"> removed</span>}
                              </span>
                              <span className="mt-1 block text-sm text-muted">{change.why}</span>
                            </li>
                          ))}
                        </ul>
                        {!working && (
                          <Button variant="ghost" size="sm" aria-pressed={kept.has(index)} onClick={() => setKept((known) => { const next = new Set(known); if (!next.delete(index)) next.add(index); return next; })}>
                            {kept.has(index) ? "Use correction" : "Keep original"}
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {proof.suggestions.length > 0 && !working && (
                <details className="mt-6">
                  <summary className="font-button text-accent hover:text-white">Optional suggestions ({proof.suggestions.length})</summary>
                  <ul className="mt-3 space-y-3">{proof.suggestions.map(({ text: marked, why }, i) => <li key={i} className="leading-relaxed wrap-anywhere">“{marked}” <span className="block text-sm text-muted">{why}</span></li>)}</ul>
                </details>
              )}
            </section>
          )}
        </>
      }
      settings={
        <>
          <OptionGroup<"deep" | "quick">
            legend="How to check" layout="rows" value={mode} onChange={setMode} disabled={working}
            options={[
              { value: "deep", label: "Thorough", hint: "Rules and AI. Finds the most." },
              { value: "quick", label: "Quick", hint: "Spelling, repeated words and common mistakes, in seconds" },
            ]}
          />
          <OptionGroup<Dialect> legend="English" value={dialect} onChange={setDialect} disabled={working} options={[{ value: "us", label: "US" }, { value: "uk", label: "UK" }, { value: "in", label: "India" }]} />
          <Button size="lg" className="w-full" disabled={working || !text.trim() || isTooLong(text, LIMITS.proofreadCharacters)} onClick={() => (mode === "deep" ? guard(start) : start())}>{state.status === "done" ? "Check again" : "Check text"}</Button>
          <div>{mode === "deep" ? <ServiceNotice /> : <p className="border-t border-line pt-5 text-sm leading-relaxed text-muted">The quick check runs on your device, and your text is not sent anywhere. The first use loads a dictionary of about 8 MB.</p>}{dialog}</div>
        </>
      }
    />
  );
}
