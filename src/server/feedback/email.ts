import { siteConfig } from "@/config/site";
import { RATINGS, isEmail, type Feedback } from "@/features/feedback/feedback";

/** Delivers feedback by email. Server only: the recipient and the key never leave this file. */

const TIMEOUT = 10_000;
/** Resend's shared sender. It only delivers to the address that owns the Resend account. */
const DEFAULT_SENDER = `${siteConfig.name} <onboarding@resend.dev>`;

function settings() {
  const key = process.env.RESEND_API_KEY?.trim();
  const recipient = process.env.FEEDBACK_RECIPIENT_EMAIL?.trim();
  return key && recipient && isEmail(recipient) ? { key, recipient, sender: process.env.FEEDBACK_SENDER?.trim() || DEFAULT_SENDER } : null;
}

/**
 * Why Resend refused, for the logs, in words of our own. Its answer is never logged,
 * because it can name the owner of the account, and 403 alone has several meanings.
 */
function reasonOf(answer: unknown, key: string): string {
  const { name, message } = (typeof answer === "object" && answer !== null ? answer : {}) as { name?: unknown; message?: unknown };
  const text = typeof message === "string" ? message : "";
  if (/testing emails/i.test(text)) return "the recipient is not the address that owns the Resend account";
  if (/not verified/i.test(text)) return "the domain of the sender is not verified";
  if (/api key/i.test(text) || name === "invalid_api_key") return key.startsWith("re_") ? "the key is not valid" : "the key is not valid and does not look like a Resend key";
  return typeof name === "string" && /^[a-z_]{3,40}$/.test(name) ? name : "no reason given";
}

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

/** True only when the email service has confirmed that it accepted the message. */
export async function deliver(feedback: Feedback): Promise<boolean> {
  const config = settings();
  if (!config) {
    console.error("feedback: email delivery is not set up");
    return false;
  }
  try {
    const response = await fetch(process.env.FEEDBACK_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: config.sender, to: [config.recipient], reply_to: feedback.email, ...compose(feedback) }),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    if (response.ok) {
      if (typeof (await response.json())?.id === "string") return true;
      console.error("feedback: email service did not confirm the message");
      return false;
    }
    console.error(`feedback: email service answered ${response.status} (${reasonOf(await response.json().catch(() => null), config.key)})`);
  } catch {
    console.error("feedback: email service could not be reached or did not answer properly");
  }
  return false;
}
