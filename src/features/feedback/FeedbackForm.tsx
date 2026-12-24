"use client";

import { CircleCheck, LoaderCircle, Send, TriangleAlert } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { FEATURES, LIMITS, TYPES, checkFeedback, cleanMessage, type Feedback, type FeedbackErrors } from "./feedback";
import { StarRating } from "./StarRating";

const EMPTY: Feedback = { name: "", email: "", feature: "", type: "", rating: 0, message: "" };
const ORDER = ["name", "email", "feature", "type", "rating", "message"] as const;
const FAILED = "Your feedback could not be submitted right now. Please try again later.";
const control = "mt-2 w-full rounded-control border bg-background px-4 text-white transition-colors placeholder:text-muted focus-visible:border-primary disabled:opacity-60";

type State = { status: "idle" | "sending" | "sent" } | { status: "failed"; message: string };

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
  const [state, setState] = useState<State>({ status: "idle" });
  const form = useRef<HTMLFormElement>(null);
  const website = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const sending = state.status === "sending";
  const length = cleanMessage(values.message).length;

  const set = <K extends keyof Feedback>(key: K, value: Feedback[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    if (state.status !== "sending") setState({ status: "idle" });
  };

  const showErrors = (found: FeedbackErrors) => {
    setErrors(found);
    const first = ORDER.find((key) => found[key]);
    // After the next paint: the fields are disabled while a message is being sent.
    if (first) requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus());
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy.current) return;
    const { feedback, errors: found } = checkFeedback({ ...values });
    if (Object.keys(found).length) {
      setState({ status: "idle" });
      return showErrors(found);
    }
    busy.current = true;
    setErrors({});
    setState({ status: "sending" });
    try {
      const response = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...feedback, website: website.current?.value ?? "" }), signal: AbortSignal.timeout(20_000) });
      const result: { ok?: boolean; error?: string; errors?: FeedbackErrors } = await response.json();
      if (response.ok && result.ok) {
        setValues(EMPTY);
        setState({ status: "sent" });
      } else {
        setState({ status: "failed", message: result.error ?? FAILED });
        if (result.errors) showErrors(result.errors);
      }
    } catch {
      setState({ status: "failed", message: FAILED });
    } finally {
      busy.current = false;
    }
  };

  const props = (key: keyof Feedback) => ({
    id: key,
    name: key,
    disabled: sending,
    "aria-invalid": Boolean(errors[key]),
    "aria-describedby": errors[key] ? `${key}-error` : undefined,
    className: cn(control, "h-12", errors[key] ? "border-danger" : "border-line hover:border-line-strong"),
  });

  return (
    <form ref={form} noValidate onSubmit={submit} aria-label="Feedback" aria-busy={sending} className="relative flex flex-col gap-6 overflow-x-clip rounded-panel border border-line bg-surface p-5 shadow-panel sm:p-8">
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
      <StarRating value={values.rating} onChange={(rating) => set("rating", rating)} disabled={sending} error={errors.rating} />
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
      {/* Only programs that fill in every field find this one. */}
      <div aria-hidden className="absolute -left-[200vw] top-0">
        <label>Website<input ref={website} type="text" name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-line pt-6">
        <Button type="submit" size="lg" disabled={sending} className="w-full sm:w-auto">
          {sending ? <LoaderCircle aria-hidden className="size-4 motion-safe:animate-spin" /> : <Send aria-hidden className="size-4" />}
          {sending ? "Sending…" : "Send feedback"}
        </Button>
        <p className="min-w-60 flex-1 text-sm leading-relaxed text-muted">
          Your feedback and email address are used to respond to your submission and improve Toolsmith. Your details will not be displayed publicly. An email service, Resend, delivers your message to us.
        </p>
      </div>
      <div role="status" className="empty:-mt-6">
        {state.status === "sent" && <p className="flex gap-3 rounded-card border border-success/40 bg-success/10 px-4 py-3 leading-relaxed"><CircleCheck aria-hidden className="mt-1 size-5 shrink-0 text-success" />Thank you for your feedback! Your response has been received successfully. We appreciate your help in improving Toolsmith.</p>}
      </div>
      <div role="alert" className="empty:-mt-6">
        {state.status === "failed" && <p className="flex gap-3 rounded-card border border-danger/40 bg-danger/10 px-4 py-3 leading-relaxed"><TriangleAlert aria-hidden className="mt-1 size-5 shrink-0 text-danger" />{state.message}</p>}
      </div>
    </form>
  );
}
