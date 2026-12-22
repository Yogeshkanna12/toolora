import type { Language } from "@/lib/ai/text/languages";
import type { Translator } from "@/lib/ai/text/translator";
import { CONTEXT, countTokens, prepareWriter, write, type Message } from "@/lib/ai/text/writer";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { withoutPreamble } from "./summarise";
import { findAdditions, findLosses } from "./text";
import { translateText } from "./translate-text";

export type Task = "write" | "clear" | "formal" | "casual" | "shorten" | "expand";
export type Form = "email" | "message" | "announcement" | "description" | "text";

export interface Version {
  text: string;
  /** In the result but not in what the visitor wrote. */
  added: string[];
  /** Figures from the original that are missing. */
  lost: string[];
  cut: boolean;
}

/** About 900 words: what is left over must be enough to write the new version. */
const MAX_TOKENS = 1500;

const FORMS: Record<Form, string> = {
  email: "an email with a subject line, a greeting, a short body and a closing",
  message: "a short, polite professional message of 2 to 4 sentences, without a subject line",
  announcement: "a short announcement that begins with the most important news",
  description: "a clear description of about 80 words",
  text: "a clear, well organised text of about 120 words",
};

const ONLY = "Reply with the new text only, without comments.";
const EDITS: Record<Exclude<Task, "write">, string> = {
  clear: `Rewrite the text in plain, simple English that is easy to understand. Use short sentences and everyday words. Keep every fact, name, number and date. ${ONLY}`,
  formal: `Rewrite the text in a formal, polite tone. Keep every fact, name, number, day and time. Do not add reasons or details. ${ONLY}`,
  casual: `Rewrite the text in a relaxed, friendly tone, as if to a colleague you know well. Keep every fact, name, number and date. ${ONLY}`,
  shorten: `Make the text about half as long. Keep the most important facts, exactly as they are. ${ONLY}`,
  expand: `Make the text longer and smoother, in full sentences. Keep every fact. Do not add new facts, names or numbers. ${ONLY}`,
};

/** One worked example each. It keeps a small model from commenting on the text or copying it unchanged. */
const EXAMPLES: Record<Exclude<Task, "write">, [string, string]> = {
  clear: [
    "Applicants are hereby advised that failure to furnish the requisite documents within 14 days shall result in the application being rejected.",
    "Please send us the documents within 14 days. If you do not, we will reject your application.",
  ],
  formal: ["hi tom, cant come at 4, car broke down. can u send me the notes?", "Dear Tom,\n\nI am unable to attend at 4:00, as my car has broken down. Could you please send me the notes?"],
  casual: ["Please be advised that the office will close at 3 p.m. on 9 May.", "Quick heads-up: the office closes at 3 p.m. on 9 May!"],
  shorten: [
    "Our library, which has served the town since 1974, will be closed for repairs to the roof from 2 June until 20 June, and during that time visitors are welcome to use the branch in Oak Street instead.",
    "The library is closed for roof repairs from 2 to 20 June. Please use the Oak Street branch.",
  ],
  expand: ["Car wash Saturday, 10am, school yard. 5 dollars. Bring friends.", "We are holding a car wash this Saturday at 10am in the school yard. It costs 5 dollars. You are welcome to come along, and please bring your friends with you."],
};

const WRITTEN: Record<Form, [string, string]> = {
  email: [
    "ask the library to extend my loan of 3 books until 14 May, card number 5521",
    "Subject: Request to extend my loan, card 5521\n\nDear Library Team,\n\nI would like to extend the loan of my 3 books until 14 May. My card number is 5521.\n\nCould you please let me know if this is possible?\n\nKind regards,\n[Your name]",
  ],
  message: ["tell sam the 3pm call moves to 4pm, ask if ok", "Hi Sam, our 3pm call has moved to 4pm. Does that work for you?"],
  announcement: ["swimming pool closed 2-5 July for cleaning, reopens 6 July 8am", "The swimming pool will be closed from 2 to 5 July for cleaning. We will open again on 6 July at 8am. Thank you for your patience!"],
  description: [
    "blue wool scarf, 180 cm long, knitted by hand in Peru, 28 euros",
    "Stay warm in this blue wool scarf, knitted by hand in Peru. At 180 cm, it is long enough to wrap around twice. It goes well with a winter coat and makes a thoughtful gift. Price: 28 euros.",
  ],
  text: [
    "why walking is good for you",
    "Walking is one of the easiest ways to look after yourself. It costs nothing, needs no equipment and fits into most days.\n\nA regular walk gets your body moving and gives your mind a break. Many people find it easier to think clearly after some time outside. Start small, for example with ten minutes after lunch, and add a little more each week.",
  ],
};

function promptFor(task: Task, form: Form, input: string): Message[] {
  if (task === "write") {
    const ask = `Write ${FORMS[form]}, based on the notes. Include every name, number, date and fact from the notes exactly as written. Do not invent studies, names, dates or other facts. ${ONLY}`;
    const [notes, result] = WRITTEN[form];
    return [
      { role: "user", content: `${ask}\n\nNotes: ${notes}` },
      { role: "assistant", content: result },
      { role: "user", content: `${ask}\n\nNotes: ${input}` },
    ];
  }
  const [before, after] = EXAMPLES[task];
  return [
    { role: "user", content: `${EDITS[task]}\n\nText: ${before}` },
    { role: "assistant", content: after },
    { role: "user", content: `${EDITS[task]}\n\nText: ${input}` },
  ];
}

export interface Request {
  task: Task;
  form: Form;
  input: string;
  language: Language;
  output: Language;
  /** 0 is the most faithful version. Others are worded differently. */
  variation: number;
}

export async function compose({ task, form, input, language, output, variation }: Request, translator: Translator, context: TaskContext, onText: (text: string) => void): Promise<Version> {
  const source = language === "en" ? input : await translateText(input, language, "en", translator, context);
  const size = countTokens(source);
  if (size > MAX_TOKENS) throw new ToolError("This text is too long to rewrite in one go. The limit is about 900 words. Work on one section at a time.");
  await prepareWriter(context);
  context.report(variation ? "Writing another version" : "Writing");
  const messages = promptFor(task, form, source);
  const room = CONTEXT - countTokens(messages.map(({ content }) => content).join("\n")) - 100;
  const wanted = task === "write" ? 400 : task === "expand" ? size * 2 + 120 : size * 1.5 + 60;
  const { text, cut } = await write(messages, {
    maxTokens: Math.round(Math.min(room, wanted)), temperature: variation ? 0.8 : 0, seed: variation * 7919,
    onText: (draft) => {
      if (output === "en") onText(withoutPreamble(draft));
    },
  }, context);
  const clean = withoutPreamble(text).replace(/^["“]([^]*)["”]$/, "$1");
  const result = {
    cut,
    // Gaps such as [Your name] are for the visitor to fill in.
    added: findAdditions(source, clean.replace(/\[[^\]]*\]/g, "")).filter((item) => !/^(Dear|Subject|Best|Kind|Sincerely|Regards|Hi|Hello|Thank|Thanks|Yours|Warm)\b/.test(item)),
    lost: findLosses(source, clean),
  };
  return { ...result, text: output === "en" ? clean : await translateText(clean, "en", output, translator, context) };
}
