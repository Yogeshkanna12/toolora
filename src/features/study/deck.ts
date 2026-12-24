import { askJson, Unusable } from "@/features/assistant/client";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { FIELD, SLIDES, type Deck, type DraftDeck, type StudyRequest } from "./protocol";

type SlidesRequest = Extract<StudyRequest, { kind: "slides" }>;

const ORDER = /^(?:please |kindly |can you |could you |i (?:want|need) (?:you to |an? )?)?(?:generate|create|make|write|prepare|build|design|give|show|teach|explain|presentation|slides?)\b/i;

const ABOUT = /\b(presentation|slides?|slideshow|deck|ppt|powerpoint|examples?)\b/i;
const PROGRAMMING = /\b(python|java|javascript|typescript|html|css|sql|php|ruby|kotlin|swift|golang|coding|code|programming)\b|\bC(\+\+|#)/i;

/**
 * People often type their request into the large box for content. A few words, or an
 * order to make something, are a topic and not material that the slides must keep to.
 */
export function readWishes(topic: string, text: string): { topic: string; text: string } {
  const words = text.trim();
  const short = words.split(/\s+/).length <= 15 && !/[.!?]\s|\n/.test(words);
  const order = ORDER.test(words) && (words.length <= 300 || (words.length <= FIELD.slidesTopic && ABOUT.test(words)));
  return !topic.trim() && words && (short || order) ? { topic: words, text: "" } : { topic, text };
}

const NUMBERS = ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen"];
const AMOUNT = `(\\d{1,2}|${NUMBERS.join("|")})`;
/** Words after a number that show it counts something else, as in "for 10 year olds with examples". */
const BETWEEN = "(?:(?!(?:years?|yrs?|olds?|minutes?|mins?|hours?|students?|people|pupils|with|and|or|of|for|to|in|on|slides?)\\b)[\\p{L}+#-]+ )";
const valueOf = (word: string) => (/\d/.test(word) ? Number(word) : NUMBERS.indexOf(word.toLowerCase()) + 2);

/** The number of slides that a request speaks of. Examples need a title slide and a summary as well. */
export function slidesFor(wishes: string): { slides: number; examples: number | null } | null {
  const fit = (count: number) => Math.min(SLIDES.max, Math.max(SLIDES.min, count));
  const slides = new RegExp(`\\b${AMOUNT}[ -]${BETWEEN}{0,2}?slides?\\b`, "iu").exec(wishes);
  if (slides) return { slides: fit(valueOf(slides[1])), examples: null };
  const examples = new RegExp(`\\b${AMOUNT} ${BETWEEN}{0,5}?(?:examples|programs|programmes|exercises|snippets|scripts)\\b`, "iu").exec(wishes);
  const count = examples ? valueOf(examples[1]) : 0;
  return count ? { slides: fit(count + 2), examples: count } : null;
}

export interface Kept {
  key: string;
  draft: DraftDeck;
  bare: number[];
}

/** Slides with code are long, so a few at a time are written, each time with room to spare. */
const BATCH = 4;

/**
 * Plans the slides, and then has the ones with code, and any that were left out, written.
 * Each slide is asked for at most twice. What is done stays in `kept`, so that another
 * attempt goes on from there. Gives back a complete presentation or fails, never a part.
 * `bare` lists the slides (the title slide is 1) that should have code but came without.
 */
export async function createDeck(request: SlidesRequest, context: TaskContext, kept: { current: Kept | null }): Promise<{ deck: Deck; bare: number[] }> {
  const key = JSON.stringify(request);
  if (kept.current?.key !== key) {
    context.report("Planning your slides");
    const plan = () => askJson<DraftDeck>(request, context);
    const wishes = `${request.topic} ${request.instructions}`;
    const needsCode = PROGRAMMING.test(wishes) && /\b(examples?|programs?|snippets?|scripts?)\b/i.test(wishes);
    let draft = await plan().catch((error) => {
      if (error instanceof Unusable) return null;
      throw error;
    });
    if (!draft || (needsCode && !draft.slides.some((slide) => slide.todo !== undefined))) {
      context.report("Planning your slides again");
      draft = await plan();
    }
    kept.current = { key, draft, bare: [] };
  }
  const { draft, bare } = kept.current;
  const open = () => draft.slides.flatMap((slide, i) => (slide.todo === undefined ? [] : [i]));
  for (const last of [false, true]) {
    const missing = open();
    for (let from = 0; from < missing.length; from += BATCH) {
      const batch = missing.slice(from, from + BATCH);
      const done = draft.slides.length - open().length;
      // The title slide is number 1.
      context.report(`Writing slide ${batch.map((i) => i + 2).join(", ")} of ${draft.slides.length + 1}`, (done + 1) / (draft.slides.length + 1));
      const { topic, text, instructions } = request;
      const answer = await askJson<{ slides: ({ number: number } & Deck["slides"][number])[] }>({
        kind: "slide-details", topic, text, instructions, title: draft.title, outline: draft.slides.map((slide) => slide.title),
        wanted: batch.map((i) => ({ number: i + 1, plan: draft.slides[i].todo ?? "" })),
      }, context).catch((error) => {
        if (error instanceof Unusable) return { slides: [] };
        throw error;
      });
      for (const { number, ...slide } of answer.slides) {
        const i = number - 1;
        // Planned with code, so the first time only an answer with code will do.
        if (!batch.includes(i) || (!slide.code && draft.slides[i].todo && !last)) continue;
        if (!slide.code && draft.slides[i].todo) bare.push(i + 2);
        draft.slides[i] = slide;
      }
    }
  }
  const missing = open();
  if (missing.length) throw new ToolError(`The AI left out ${missing.length} of ${draft.slides.length + 1} slides. Press the button again to go on from here. The finished slides are kept.`);
  kept.current = null;
  return { deck: draft, bare: bare.sort((a, b) => a - b) };
}
