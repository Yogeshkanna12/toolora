import { siteConfig } from "@/config/site";
import { RATINGS, type Feedback } from "@/features/feedback/feedback";

/**
 * Hands feedback to the owner's own Google Apps Script, scripts/feedback-mailer.gs, which emails it.
 * Server only: the address of the script and the secret code never leave this file. The recipient is only known to the script.
 */

/** A script can take a few seconds to wake up. The form itself waits 20 seconds. */
const TIMEOUT = 16_000;
/** The address ending in /dev only works for the owner. Tests use a script on this computer. */
const SCRIPT_URL = /^(https:\/\/script\.google\.com\/(a\/)?macros\/[\w./-]+\/exec|http:\/\/localhost:\d+\/[\w/-]*)$/;

/** What the script answers when it did not send, in words for the logs. */
const REASONS: Record<string, string> = {
  setup: "the script has no address or secret code yet: run setup in it",
  secret: "the script does not accept the secret code",
  request: "the script found the message incomplete",
  quota: "the daily sending limit of the Google account is used up",
  failed: "Google did not send the email",
};

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** What the customer wrote is always shown as plain text, never as markup. */
export function compose(feedback: Feedback, now = new Date()) {
  const rows = [
    ["Name", feedback.name],
    ["Email", feedback.email],
    ["About", feedback.feature],
    ["Type", feedback.type || "Not chosen"],
    ["Rating", `${"★".repeat(feedback.rating)}${"☆".repeat(RATINGS.length - feedback.rating)} ${feedback.rating}/${RATINGS.length}, ${RATINGS[feedback.rating - 1]}`],
    ["Sent", `${now.toLocaleString("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: "UTC" })} UTC`],
    ["Application", siteConfig.name],
  ];
  const cell = "padding:8px 0;border-bottom:1px solid #e3e9e5;vertical-align:top";
  return {
    subject: `New ${siteConfig.name} Customer Feedback — ${feedback.rating}/${RATINGS.length}`,
    text: `${rows.map(([label, value]) => `${label}: ${value}`).join("\n")}\n\nFeedback:\n${feedback.message}\n`,
    html: `<!doctype html><html lang="en"><body style="margin:0;padding:24px;background:#f3f6f4;color:#14231b;font:16px/1.6 Arial,sans-serif"><div style="max-width:600px;margin:0 auto;padding:28px;background:#fff;border-radius:12px"><h1 style="margin:0 0 16px;font-size:20px;color:#1b4332">New customer feedback</h1><table style="width:100%;border-collapse:collapse;font-size:15px">${rows.map(([label, value]) => `<tr><td style="${cell};width:110px;color:#5b6b62">${label}</td><td style="${cell}">${escapeHtml(value)}</td></tr>`).join("")}</table><h2 style="margin:24px 0 8px;font-size:16px;color:#1b4332">Feedback</h2><p style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere">${escapeHtml(feedback.message)}</p><p style="margin:24px 0 0;font-size:13px;color:#5b6b62">Reply to this email to answer the customer. The address was typed in by the sender and has not been confirmed.</p></div></body></html>`,
  };
}

/** True only when the script has confirmed that Google took the message. */
export async function deliver(feedback: Feedback): Promise<boolean> {
  const failed = (reason: string) => {
    console.error(`feedback: email was not sent (${reason})`);
    return false;
  };
  const url = process.env.FEEDBACK_SCRIPT_URL?.trim();
  const secret = process.env.FEEDBACK_SCRIPT_SECRET?.trim();
  if (!url || !secret) return failed("email delivery is not set up");
  if (!SCRIPT_URL.test(url)) return failed("the address of the script is not a web app address ending in /exec");
  let answer: unknown;
  try {
    // Google answers with a redirect to the result. Following it does not send the message, or the secret code, again.
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret, replyTo: feedback.email, ...compose(feedback) }), signal: AbortSignal.timeout(TIMEOUT) });
    if (!response.ok) return failed(`the script answered ${response.status}`);
    // Without public access, Google shows its sign-in page instead.
    if (!response.headers.get("content-type")?.includes("json")) return failed("the script showed a page instead of an answer: check that access is set to Anyone");
    answer = await response.json();
  } catch {
    return failed("the script could not be reached or did not answer in time");
  }
  const { ok, reason } = (typeof answer === "object" && answer !== null ? answer : {}) as { ok?: unknown; reason?: unknown };
  return ok === true || failed((typeof reason === "string" && Object.hasOwn(REASONS, reason) && REASONS[reason]) || "the script gave no known reason");
}
