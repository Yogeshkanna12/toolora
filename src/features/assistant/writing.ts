import type { Language } from "@/lib/ai/text/languages";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { ask } from "./client";
import { estimateTokens, REQUEST_TOKENS, type Form, type Task } from "./protocol";
import { onlySafe, withoutPreamble } from "./summarise";
import { findAdditions, findLosses } from "./text";

export type { Form, Task };

export interface Version {
  text: string;
  /** In the result but not in what the visitor wrote. */
  added: string[];
  /** Figures from the original that are missing. */
  lost: string[];
  cut: boolean;
}

export interface Request {
  task: Task;
  form: Form;
  input: string;
  language: Language;
  output: Language;
  /** 0 is the first version. Others are worded differently. */
  variation: number;
}

export async function compose({ task, form, input, language, output, variation }: Request, context: TaskContext, onText: (text: string) => void): Promise<Version> {
  if (estimateTokens(input) > REQUEST_TOKENS.write) throw new ToolError("This text is too long to rewrite in one go. Work on one section at a time.");
  context.report(variation ? "Writing another version" : "Writing");
  const { text, cut } = await ask({ kind: "write", task, form, text: input, language: output, variation }, context, (draft) => onText(withoutPreamble(draft)));
  const clean = withoutPreamble(text).replace(/^["“]([^]*)["”]$/, "$1");
  return {
    cut,
    text: clean,
    // Gaps such as [Your name] are for the visitor to fill in.
    added: onlySafe(findAdditions(input, clean.replace(/\[[^\]]*\]/g, "")), language === "en" ? output : language).filter((item) => !/^(Dear|Subject|Best|Kind|Sincerely|Regards|Hi|Hello|Thank|Thanks|Yours|Warm)\b/.test(item)),
    lost: findLosses(input, clean),
  };
}
