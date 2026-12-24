import { categories } from "@/config/categories";

/** The form and the server share these rules. The server never relies on the form having applied them. */

export const FEATURES: readonly string[] = [
  ...categories.map((category) => category.name),
  "Website Design & User Experience",
  "Performance & Loading",
  "Mobile Experience",
  "General Application Feedback",
  "Other",
];

export const TYPES = ["Feature improvement suggestion", "Difficult to use", "Bug or technical issue", "Feature request", "General review", "Other"] as const;

/** Index 0 is one star. */
export const RATINGS = ["Poor", "Fair", "Good", "Very Good", "Excellent"] as const;

export const LIMITS = { name: 80, email: 254, messageMin: 20, message: 3000 };

export interface Feedback {
  name: string;
  email: string;
  feature: string;
  /** Empty when the customer did not choose one. */
  type: string;
  rating: number;
  message: string;
}

export type FeedbackErrors = Partial<Record<keyof Feedback, string>>;

const text = (value: unknown) => (typeof value === "string" ? value : "");
/** Control characters, and marks that make text appear in another order than it was written. */
const HIDDEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u200B\u200E\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;
const oneLine = (value: unknown) => text(value).replace(/\s+/g, " ").replace(HIDDEN, "").trim();
export const cleanMessage = (value: unknown) => text(value).replace(/\r\n?/g, "\n").replace(HIDDEN, "").trim();

/** Strict on purpose: the address ends up in the Reply-To line of an email. */
export function isEmail(value: string): boolean {
  return value.length <= LIMITS.email && /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(value) && !/^\.|\.\.|\.@/.test(value);
}

export function checkFeedback(input: Record<string, unknown>): { feedback: Feedback; errors: FeedbackErrors } {
  const feedback: Feedback = {
    name: oneLine(input.name),
    email: text(input.email).trim(),
    feature: text(input.feature),
    type: text(input.type),
    rating: typeof input.rating === "number" ? input.rating : 0,
    message: cleanMessage(input.message),
  };
  const errors: FeedbackErrors = {};
  if (!feedback.name) errors.name = "Enter your name.";
  else if (feedback.name.length > LIMITS.name) errors.name = `Use at most ${LIMITS.name} characters.`;
  else if (!/\p{L}/u.test(feedback.name)) errors.name = "Enter a name with at least one letter.";
  if (!feedback.email) errors.email = "Enter your email address.";
  else if (!isEmail(feedback.email)) errors.email = "Enter a valid email address, such as name@example.com.";
  if (!FEATURES.includes(feedback.feature)) errors.feature = "Choose what your feedback is about.";
  if (feedback.type && !(TYPES as readonly string[]).includes(feedback.type)) errors.type = "Choose one of the listed types, or leave it empty.";
  if (!Number.isInteger(feedback.rating) || feedback.rating < 1 || feedback.rating > RATINGS.length) errors.rating = "Choose a rating from 1 to 5 stars.";
  if (!feedback.message) errors.message = "Write your feedback.";
  else if (feedback.message.length < LIMITS.messageMin) errors.message = `Write at least ${LIMITS.messageMin} characters.`;
  else if (feedback.message.length > LIMITS.message) errors.message = `Use at most ${LIMITS.message.toLocaleString("en")} characters.`;
  return { feedback, errors };
}
