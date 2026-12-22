import type { AiEngine } from "@/lib/ai/engine";
import type { Segment } from "@/lib/ai/protocol";
import type { TaskContext } from "@/lib/use-task";
import { findPhrases, pickSummary, pickTopics, searchPassages, toPassages, type Sentence } from "./meaning";

export interface Reply {
  text: string;
  /** What was actually said, so that every answer can be checked. */
  quotes: Segment[];
}

const list = (items: string[]) => (items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Below this, a passage and a question are about different things. */
const RELATED = 0.24;

/** Answers from the transcript only. When the video does not say, so does the reply. */
export async function reply(engine: AiEngine, sentences: Sentence[], question: string, context: TaskContext): Promise<Reply> {
  const asked = question.toLowerCase();
  if (/\b(topics?|subjects?|themes?)\b/.test(asked) && /\b(main|what|which|list|key)\b/.test(asked)) {
    const phrases = findPhrases(sentences.map(({ text }) => text).join(" "));
    const vectors = await engine.call("embed", { texts: phrases }, context);
    const topics = phrases.length ? pickTopics(phrases, vectors, sentences, 5) : [];
    if (topics.length) return { text: `The main topics: ${list(topics)}.`, quotes: pickSummary(sentences, 3) };
  }
  if (/\b(summar\w*|overview|recap|main (points?|ideas?)|key (points?|ideas?|takeaways?)|gist)\b|\bvideo (is )?about\b|\bwhat('s| is) (this|it|the video) about\b/.test(asked)) {
    return { text: "These lines sum it up best:", quotes: pickSummary(sentences, 4) };
  }
  if (/\b(at the end|ends?|ending|conclusion|conclude|finish(es)?)\b/.test(asked) && asked.split(" ").length < 9) {
    return { text: "The video ends with:", quotes: sentences.slice(-3) };
  }
  if (/\b(at the (start|beginning)|begins?|starts?|introduction)\b/.test(asked) && asked.split(" ").length < 8) {
    return { text: "The video starts with:", quotes: sentences.slice(0, 3) };
  }

  const [vector] = await engine.call("embed", { texts: [question] }, context);
  const near = searchPassages(toPassages(sentences), vector, 4);
  if (!near.length || near[0].likeness < RELATED) {
    return { text: "I could not find anything about that in this video. Try other words, or ask about something the speaker mentions.", quotes: [] };
  }
  context.report("Reading the closest parts");
  const found = await engine.call("answer", { question, passages: near.map(({ text }) => text) }, context);
  if (!found || found.confidence < 0.12) return { text: "I am not sure of an exact answer. These parts come closest:", quotes: pickNear(near) };
  const passage = near[found.passage];
  let at = 0;
  const source = passage.sentences.find((sentence) => (at += sentence.text.length + 1) > found.start) ?? passage.sentences[0];
  const answer = passage.text.slice(found.start, found.end).replace(/[\s,;:.]+$/, "");
  return { text: `${answer[0].toUpperCase()}${answer.slice(1)}.`, quotes: /^(please )?(explain|describe|tell me|how (do|to|can|should)|why)\b/.test(asked) ? passage.sentences : [source] };
}

function pickNear(near: { sentences: Sentence[] }[]): Segment[] {
  const seen = new Map<number, Segment>();
  for (const { sentences } of near.slice(0, 2)) seen.set(sentences[Math.min(1, sentences.length - 1)].start, sentences[Math.min(1, sentences.length - 1)]);
  return [...seen.values()].sort((a, b) => a.start - b.start);
}
