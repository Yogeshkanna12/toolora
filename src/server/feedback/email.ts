import { createTransport } from "nodemailer";
import { siteConfig } from "@/config/site";
import { RATINGS, isEmail, type Feedback } from "@/features/feedback/feedback";

/** Sends feedback through a Gmail account. Server only: the addresses and the password never leave this file. */

function settings() {
  const user = process.env.GMAIL_USER?.trim();
  // Google shows the app password in four groups. The spaces are not part of it.
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  const recipient = process.env.FEEDBACK_RECIPIENT_EMAIL?.trim();
  return user && pass && recipient && isEmail(user) && isEmail(recipient) ? { user, pass, recipient } : null;
}

/** Why it failed, for the logs, in words of our own. Gmail's answer is never logged, because it can hold addresses. */
function reasonOf(error: unknown): string {
  const { code, responseCode, response } = (typeof error === "object" && error !== null ? error : {}) as { code?: unknown; responseCode?: unknown; response?: unknown };
  const status = typeof responseCode === "number" ? ` ${responseCode}` : "";
  const text = typeof response === "string" ? response : "";
  if (/5\.4\.5|sending (limit|quota)/i.test(text)) return `the daily sending limit of the Gmail account is used up${status}`;
  if (/5\.7\.9|application-specific/i.test(text)) return `Gmail wants an app password, not the normal password${status}`;
  if (code === "EAUTH") return `Gmail did not accept the address or the app password${status}`;
  if (code === "EENVELOPE") return `Gmail refused the sender or the recipient${status}`;
  if (["ETIMEDOUT", "ECONNECTION", "ECONNREFUSED", "ESOCKET", "EDNS", "ETLS"].includes(String(code))) return "Gmail could not be reached";
  return `no known reason${status}`;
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

/** True only when Gmail has confirmed that it accepted the message for the recipient. */
export async function deliver(feedback: Feedback): Promise<boolean> {
  const config = settings();
  if (!config) {
    console.error("feedback: email delivery is not set up");
    return false;
  }
  // The other address is for the tests only. Gmail is always reached over an encrypted connection.
  const testPort = Number(process.env.FEEDBACK_TEST_SMTP_PORT);
  const transport = createTransport({
    ...(testPort ? { host: "localhost", port: testPort, secure: false, ignoreTLS: true } : { host: "smtp.gmail.com", port: 465, secure: true }),
    auth: { user: config.user, pass: config.pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  try {
    const { accepted } = await transport.sendMail({ from: { name: siteConfig.name, address: config.user }, to: config.recipient, replyTo: feedback.email, ...compose(feedback) });
    if (accepted.length === 1) return true;
    console.error("feedback: Gmail did not confirm the message");
  } catch (error) {
    console.error(`feedback: email was not sent (${reasonOf(error)})`);
  } finally {
    transport.close();
  }
  return false;
}
