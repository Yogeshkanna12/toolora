import { siteConfig } from "@/config/site";
import { RATINGS, type Feedback } from "./feedback";

/** Public by design: it stands in the address of the Gmail window that the visitor opens. */
export const RECIPIENT = "ah4royal@gmail.com";
export const SUBJECT = `New ${siteConfig.name} Feedback`;
/** Our own limit, not a documented one of Gmail. Servers refuse very long addresses, and one Hindi letter or emoji takes 9 to 12 characters. */
export const MAX_ADDRESS = 6000;
const PASTE_HERE = `[Your feedback is too long to be filled in here. Go back to ${siteConfig.name}, choose "Copy feedback" and paste it over this text.]`;

export interface Draft {
  /** Opens Gmail with the message filled in. */
  gmail: string;
  /** The same message for the visitor's own email app. */
  mailto: string;
  /** For copying: the whole message, or only the feedback when the rest is already filled in. */
  text: string;
  /** False when the feedback did not fit into the addresses and has to be pasted. */
  complete: boolean;
}

export const messageText = (feedback: Feedback) =>
  [
    `New Feedback – ${siteConfig.name}`,
    "",
    `Name: ${feedback.name}`,
    `Email: ${feedback.email}`,
    `Selected Feature: ${feedback.feature}`,
    `Feedback Type: ${feedback.type || "Not chosen"}`,
    `Rating: ${feedback.rating}/${RATINGS.length} – ${RATINGS[feedback.rating - 1]}`,
    "",
    "Feedback:",
    feedback.message,
  ].join("\n");

/** URLSearchParams writes a space as "+", which some email apps show as a plus sign. A real plus is already "%2B". */
const encode = (values: Record<string, string>) => new URLSearchParams(values).toString().replaceAll("+", "%20");

/** Expects feedback that `checkFeedback` has cleaned and accepted. */
export function draftOf(feedback: Feedback): Draft {
  const text = messageText(feedback);
  const gmailWith = (body: string) => `https://mail.google.com/mail/?${encode({ view: "cm", fs: "1", to: RECIPIENT, su: SUBJECT, body })}`;
  const complete = gmailWith(text).length <= MAX_ADDRESS;
  const body = complete ? text : messageText({ ...feedback, message: PASTE_HERE });
  return { gmail: gmailWith(body), mailto: `mailto:${RECIPIENT}?${encode({ subject: SUBJECT, body: body.replaceAll("\n", "\r\n") })}`, text: complete ? text : feedback.message, complete };
}
