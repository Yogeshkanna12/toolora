"use client";

import { ExternalLink, Mail, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, buttonClass } from "@/components/ui/Button";
import { CopyButton } from "@/features/assistant/components/parts";
import { cn } from "@/lib/cn";
import { FEATURES, LIMITS, TYPES, checkFeedback, cleanMessage, type Feedback, type FeedbackErrors } from "./feedback";
import { draftOf, type Draft } from "./gmail";
import { StarRating } from "./StarRating";

const EMPTY: Feedback = { name: "", email: "", feature: "", type: "", rating: 0, message: "" };
const ORDER = ["name", "email", "feature", "type", "rating", "message"] as const;
const control = "mt-2 w-full rounded-control border bg-background px-4 text-white transition-colors placeholder:text-muted focus-visible:border-primary disabled:opacity-60";

/** `blocked`: the browser did not let the new tab open. */
type Opened = { draft: Draft; blocked: boolean };

function Field({ id, label, optional, error, children }: { id: string; label: string; optional?: boolean; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="font-ui text-sm font-medium">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm text-danger">{error}</p>}
    </div>
  );
}

export function FeedbackForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<FeedbackErrors>({});
  const [opened, setOpened] = useState<Opened | null>(null);
  const form = useRef<HTMLFormElement>(null);
  /** Set at once, so that a second click cannot open a second window before the page has been drawn again. */
  const busy = useRef(false);
  const answer = useRef<HTMLDivElement>(null);
  // On a phone the answer would otherwise appear below the screen.
  useEffect(() => { if (opened) answer.current?.scrollIntoView({ block: "nearest" }); }, [opened]);
  const length = cleanMessage(values.message).length;

  const set = <K extends keyof Feedback>(key: K, value: Feedback[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setOpened(null);
    busy.current = false;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const { feedback, errors: found } = checkFeedback({ ...values });
    setErrors(found);
    const first = ORDER.find((key) => found[key]);
    if (first) return form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    busy.current = true;
    const draft = draftOf(feedback);
    // Without waiting for anything first: browsers only allow a new tab as the direct result of a click.
    // "noopener" would always return null, so that a blocked tab could not be told from an open one.
    const tab = window.open(draft.gmail, "_blank");
    if (tab) tab.opener = null;
    setOpened({ draft, blocked: !tab });
  };

  const props = (key: keyof Feedback) => ({
    id: key,
    name: key,
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
    className: cn(control, "h-12", errors[key] ? "border-danger" : "border-line hover:border-line-strong"),
  });

  return (
    <form ref={form} noValidate onSubmit={submit} aria-label="Feedback" className="relative flex flex-col gap-6 overflow-x-clip rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
      <div className="grid gap-6 sm:grid-cols-2">
        <Field id="name" label="Name" error={errors.name}>
          <input {...props("name")} type="text" autoComplete="name" required placeholder="Enter your name" value={values.name} onChange={(event) => set("name", event.target.value)} />
        </Field>
        <Field id="email" label="Email" error={errors.email}>
          <input {...props("email")} type="email" autoComplete="email" required placeholder="Enter your email address" value={values.email} onChange={(event) => set("email", event.target.value)} />
        </Field>
        <Field id="feature" label="What is it about?" error={errors.feature}>
          <select {...props("feature")} required value={values.feature} onChange={(event) => set("feature", event.target.value)}>
            <option value="" disabled>Choose a feature</option>
            {FEATURES.map((feature) => <option key={feature}>{feature}</option>)}
          </select>
        </Field>
        <Field id="type" label="Type of feedback" optional error={errors.type}>
          <select {...props("type")} value={values.type} onChange={(event) => set("type", event.target.value)}>
            <option value="">No type chosen</option>
            {TYPES.map((type) => <option key={type}>{type}</option>)}
          </select>
        </Field>
      </div>
      <StarRating value={values.rating} onChange={(rating) => set("rating", rating)} error={errors.rating} />
      <div>
        <Field id="message" label="Your feedback" error={errors.message}>
          <textarea
            {...props("message")}
            aria-describedby={cn(errors.message && "message-error", "message-count")}
            required
            rows={6}
            placeholder="Tell us what you liked, what was difficult, what went wrong, or what you would like us to improve..."
            value={values.message}
            onChange={(event) => set("message", event.target.value)}
            className={cn(control, "block min-h-36 resize-y py-3 leading-relaxed", errors.message ? "border-danger" : "border-line hover:border-line-strong")}
          />
        </Field>
        <p id="message-count" className={cn("mt-1.5 text-right text-sm tabular-nums", length > LIMITS.message ? "text-danger" : "text-muted")}>
          {length.toLocaleString("en")} / {LIMITS.message.toLocaleString("en")} characters{length < LIMITS.messageMin && `, at least ${LIMITS.messageMin}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-line pt-6">
        <Button type="submit" size="lg" disabled={opened !== null} className="w-full sm:w-auto">
          <Mail aria-hidden className="size-4" /> Continue in Gmail
        </Button>
        <p className="min-w-60 flex-1 text-sm leading-relaxed text-muted">
          Gmail opens in a new tab with your feedback filled in. Nothing is sent until you press Send there. This website does not store your feedback. Your name and email address are part of the message and are used to respond to you. Your details will not be displayed publicly.
        </p>
      </div>
      <div role="status" className="empty:-mt-6">
        {opened && (
          <div ref={answer} className={cn("scroll-mb-4 rounded-card border px-4 py-4 leading-relaxed sm:px-5", opened.blocked ? "border-danger/40 bg-danger/10" : "border-line-strong bg-background")}>
            <p className="flex gap-3 font-medium">
              {opened.blocked ? <TriangleAlert aria-hidden className="mt-1 size-5 shrink-0 text-danger" /> : <Mail aria-hidden className="mt-1 size-5 shrink-0" />}
              {opened.blocked ? "Your browser blocked the Gmail window. Use the button below to open it." : "Almost done: press Send in the Gmail tab. Your feedback has not been sent yet."}
            </p>
            {!opened.draft.complete && <p className="mt-2">Your feedback is too long to be filled in automatically. Choose &ldquo;Copy feedback&rdquo;, then paste it into the email where it says so.</p>}
            <div className="mt-4 flex flex-wrap gap-3">
              <a href={opened.draft.gmail} target="_blank" rel="noopener noreferrer" className={buttonClass(opened.blocked ? "primary" : "ghost", "sm")}><ExternalLink aria-hidden className="size-4" /> {opened.blocked ? "Open Gmail" : "Open Gmail again"}</a>
              <a href={opened.draft.mailto} className={buttonClass("ghost", "sm")}><Mail aria-hidden className="size-4" /> Open your email app</a>
              <CopyButton text={opened.draft.text} label={opened.draft.complete ? "Copy message" : "Copy feedback"} />
            </div>
            <p className="mt-3 text-sm text-muted">If you only see your inbox, as can happen on phones, or do not use Gmail, open your email app instead.</p>
          </div>
        )}
      </div>
    </form>
  );
}
