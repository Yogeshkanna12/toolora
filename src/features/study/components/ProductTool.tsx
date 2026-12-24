"use client";

import { RefreshCw } from "lucide-react";
import { useId, useState } from "react";
import { ProcessingStatus } from "@/components/tools/ProcessingStatus";
import { ResultHeading } from "@/components/tools/ResultHeading";
import { ToolWorkspace } from "@/components/tools/ToolWorkspace";
import { Button, buttonClass } from "@/components/ui/Button";
import { askJson } from "@/features/assistant/client";
import { Caution, CopyButton, DownloadButton, field, panel, RichText, ServiceNotice, useConsent } from "@/features/assistant/components/parts";
import { cn } from "@/lib/cn";
import { useTask } from "@/lib/use-task";
import { findClaims } from "../product";
import { FIELD, TONES, type ProductInput, type ProductTexts, type Tone } from "../protocol";
import { Empty, Field, Small } from "./shared";

const EMPTY: ProductInput = { name: "", category: "", features: "", specs: "", audience: "" };
const EXAMPLE: ProductInput = {
  name: "Harbor canvas backpack", category: "Bags", audience: "Students and people who cycle to work",
  features: "Padded sleeve for a laptop\nRoll top that closes with a metal hook\nTwo side pockets for bottles\nReflective strip on the front",
  specs: "18 litres\nCotton canvas\n780 g\nFits laptops up to 15 inches\nColours: navy, olive",
};

const PARTS = [
  { key: "short", title: "Short description" }, { key: "standard", title: "Standard description" }, { key: "detailed", title: "Detailed description" },
  { key: "highlights", title: "Product highlights" }, { key: "sellingPoints", title: "Key selling points" },
] as const;
const textOf = (value: string | string[]) => (typeof value === "string" ? value : value.map((item) => `- ${item}`).join("\n"));

export function ProductTool() {
  const toneId = useId();
  const [input, setInput] = useState<ProductInput>(EMPTY);
  const [tone, setTone] = useState<Tone>("professional");
  const [versions, setVersions] = useState<{ texts: ProductTexts; claims: string[] }[]>([]);
  const [active, setActive] = useState(0);
  const { state, run, reset } = useTask<ProductTexts>();
  const { guard, dialog } = useConsent();
  const working = state.status === "working";
  const version = versions[active];

  const clear = () => { reset(); setVersions([]); setActive(0); };
  const set = (key: keyof ProductInput) => (value: string) => { setInput((known) => ({ ...known, [key]: value })); if (versions.length || state.status !== "idle") clear(); };
  const start = (variation: number) => void run((context) => {
    context.report("Writing your descriptions");
    return askJson<ProductTexts>({ kind: "product", tone, variation, ...input }, context);
  }).then((texts) => {
    if (!texts) return;
    const next = { texts, claims: findClaims(input, texts) };
    setVersions((known) => (variation ? [...known, next] : [next]));
    setActive(variation);
  });

  const parts = PARTS.filter(({ key }) => version?.texts[key].length);
  const all = version ? parts.map(({ key, title }) => `${title}\n\n${textOf(version.texts[key])}`).join("\n\n\n") : "";
  return (
    <ToolWorkspace
      main={
        <>
          <div className={cn(panel, "space-y-5")}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-ui text-xl font-semibold tracking-tight">Your product</h2>
              <Button variant="ghost" size="sm" disabled={working} onClick={() => { setInput(EXAMPLE); clear(); }}>Try an example</Button>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Product name" value={input.name} max={FIELD.productName} disabled={working} onChange={set("name")} />
              <Field label="Category" optional value={input.category} max={FIELD.productShort} placeholder="For example: Kitchen" disabled={working} onChange={set("category")} />
            </div>
            <Field label="Features" rows={4} value={input.features} max={FIELD.productLong} placeholder="What it does and what is special, one on each line" disabled={working} onChange={set("features")} />
            <Field label="Specifications" optional rows={4} value={input.specs} max={FIELD.productLong} placeholder="Size, weight, material, colours, what is in the box" disabled={working} onChange={set("specs")} />
            <Field label="Target audience" optional value={input.audience} max={FIELD.productShort} placeholder="Who is it for?" disabled={working} onChange={set("audience")} />
          </div>
          <ProcessingStatus state={state} onCancel={reset} />
          {version && (
            <section aria-label="Descriptions" aria-busy={working} className={panel}>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <ResultHeading key={versions.length}>Your descriptions</ResultHeading>
                <div className="flex flex-wrap gap-2"><CopyButton text={all} label="Copy all" /><DownloadButton text={all} name="product-description.txt" /></div>
              </div>
              {versions.length > 1 && (
                <div role="group" aria-label="Versions" className="mt-4 flex flex-wrap gap-2">
                  {versions.map((_, i) => <button key={i} type="button" aria-pressed={i === active} onClick={() => setActive(i)} className={cn(buttonClass("ghost", "sm"), i === active && "border-primary bg-primary/20")}>Version {i + 1}</button>)}
                </div>
              )}
              <div className="mt-2 divide-y divide-line">
                {parts.map(({ key, title }) => (
                  <section key={key} aria-label={title} className="py-5">
                    <div className="flex items-center justify-between gap-3"><h3 className="font-ui text-lg font-semibold">{title}</h3><CopyButton text={textOf(version.texts[key])} /></div>
                    <RichText text={textOf(version.texts[key])} className="mt-2.5" />
                  </section>
                ))}
              </div>
              <div className="space-y-2 border-t border-line pt-5">
                {version.claims.length > 0 && <Caution>You did not mention: {version.claims.join(", ")}. Remove this before you publish, unless it is true.</Caution>}
                <Caution>You are responsible for what you publish. Check that every statement is true.</Caution>
              </div>
              {versions.length < 5 && <Button variant="secondary" className="mt-5" disabled={working} onClick={() => guard(() => start(versions.length))}><RefreshCw aria-hidden className="size-4" /> Another version</Button>}
            </section>
          )}
          {!version && !working && state.status === "idle" && <Empty>Your descriptions appear here, in three lengths, with highlights and selling points.</Empty>}
        </>
      }
      settings={
        <>
          <label htmlFor={toneId} className="block">
            <span className="mb-2.5 block text-sm font-medium">Tone</span>
            <select id={toneId} value={tone} disabled={working} onChange={(event) => { setTone(event.target.value as Tone); clear(); }} className={cn(field, "min-h-11 py-2")}>
              {Object.entries(TONES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <Button size="lg" className="w-full" disabled={working || !input.name.trim() || !input.features.trim()} onClick={() => guard(() => start(0))}>{version ? "Start again" : "Write descriptions"}</Button>
          <Small>The more facts you give, the better the text. The AI is told not to add any.</Small>
          <div><ServiceNotice />{dialog}</div>
        </>
      }
    />
  );
}
