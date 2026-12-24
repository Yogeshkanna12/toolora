import {
  DIAGRAM_TYPES, FIELD, NODE_KINDS, NODES_MAX, SLIDES, TONES,
  type DraftDeck, type Diagram, type Slide, type DiagramType, type ProductTexts, type Rating, type StudyRequest, type VivaFeedback, type VivaLevel, type VivaQuestion,
} from "@/features/study/protocol";
import { DATA, THINKING, wrap, YOUNG, type Prompt } from "./prompts";

type Fields = Record<string, unknown>;
const isRecord = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown, max: number): value is string => typeof value === "string" && value.length <= max;
const isFilled = (value: unknown, max: number): value is string => isText(value, max) && value.trim() !== "";
const isKey = <T extends object>(value: unknown, of: T): value is keyof T => typeof value === "string" && Object.hasOwn(of, value);
const isCount = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && (value as number) >= min && (value as number) <= max;
const isTexts = (value: unknown, items: number, max: number): value is string[] => Array.isArray(value) && value.length <= items && value.every((item) => isFilled(item, max));

const LEVELS: Record<VivaLevel, string> = {
  beginner: "beginner: definitions, basic ideas and simple reasons",
  intermediate: "intermediate: how and why things work, comparisons, and choices made",
  advanced: "advanced: critical judgement, limits, alternatives, and what would happen if something changed",
};
const RATINGS: Record<Rating, true> = { strong: true, partly: true, weak: true };

/** Checks a request that came from outside. Copies known fields only. */
export function parseStudy(it: Fields): StudyRequest | null {
  switch (it.kind) {
    case "lecture":
      return isFilled(it.text, FIELD.lecture) && (it.detail === "full" || it.detail === "brief") ? { kind: it.kind, text: it.text, detail: it.detail } : null;
    case "diagram": {
      const current = it.current === null ? null : cleanDiagram(it.current);
      if (!isText(it.description, FIELD.description) || !isText(it.change, FIELD.change) || !(it.type === "auto" || isKey(it.type, DIAGRAM_TYPES)) || (it.current !== null && !current)) return null;
      if (current ? !it.change.trim() : !it.description.trim()) return null;
      return { kind: it.kind, description: it.description, type: it.type, current, change: it.change };
    }
    case "viva-questions":
      return isFilled(it.subject, FIELD.subject) && isFilled(it.topic, FIELD.topic) && isText(it.project, FIELD.project) && isText(it.material, FIELD.material) && isKey(it.level, LEVELS) && isCount(it.count, 1, 10) && isTexts(it.asked, 60, 500)
        ? { kind: it.kind, subject: it.subject, topic: it.topic, project: it.project, material: it.material, level: it.level, count: it.count, asked: it.asked } : null;
    case "viva-feedback":
      return isText(it.subject, FIELD.subject) && isText(it.topic, FIELD.topic) && isKey(it.level, LEVELS) && isFilled(it.question, 500) && isTexts(it.expects, 6, 300) && isText(it.answer, FIELD.answer)
        ? { kind: it.kind, subject: it.subject, topic: it.topic, level: it.level, question: it.question, expects: it.expects, answer: it.answer } : null;
    case "viva-summary":
      return isText(it.subject, FIELD.subject) && isText(it.topic, FIELD.topic) && isKey(it.level, LEVELS) && Array.isArray(it.rounds) && it.rounds.length > 0 && it.rounds.length <= 60 &&
        it.rounds.every((round) => isRecord(round) && isFilled(round.question, 500) && isKey(round.rating, RATINGS) && isTexts(round.missing, 6, 400))
        ? { kind: it.kind, subject: it.subject, topic: it.topic, level: it.level, rounds: it.rounds.map(({ question, rating, missing }) => ({ question, rating, missing })) } : null;
    case "slides":
      return isText(it.topic, FIELD.slidesTopic) && isText(it.text, FIELD.slides) && (it.topic.trim() || it.text.trim()) && isText(it.instructions, FIELD.instructions) && isCount(it.count, SLIDES.min, SLIDES.max)
        ? { kind: it.kind, topic: it.topic, text: it.text, instructions: it.instructions, count: it.count } : null;
    case "slide-details": {
      const { wanted, outline } = it;
      return isText(it.topic, FIELD.slidesTopic) && isText(it.text, FIELD.slides) && (it.topic.trim() || it.text.trim()) && isText(it.instructions, FIELD.instructions) && isFilled(it.title, 200) &&
        Array.isArray(outline) && outline.length >= 2 && outline.length < SLIDES.max && outline.every((title) => isText(title, 200)) &&
        Array.isArray(wanted) && wanted.length > 0 && wanted.length <= 4 && wanted.every((item) => isRecord(item) && isCount(item.number, 1, outline.length) && isText(item.plan, 400))
        ? { kind: it.kind, topic: it.topic, text: it.text, instructions: it.instructions, title: it.title, outline, wanted: wanted.map(({ number, plan }) => ({ number, plan })) } : null;
    }
    case "product":
      return isFilled(it.name, FIELD.productName) && isText(it.category, FIELD.productShort) && isFilled(it.features, FIELD.productLong) && isText(it.specs, FIELD.productLong) && isText(it.audience, FIELD.productShort) && isKey(it.tone, TONES) && isCount(it.variation, 0, 9)
        ? { kind: it.kind, name: it.name, category: it.category, features: it.features, specs: it.specs, audience: it.audience, tone: it.tone, variation: it.variation } : null;
    default:
      return null;
  }
}

/** Everything the visitor wrote, for counting its size. */
export const sizeOf = (request: StudyRequest) => JSON.stringify(request);

/** Answers as JSON are written by an AI, so nothing about their form is certain. These keep what is usable, or give null. */
const clean = (value: unknown, max: number): string => {
  const text = typeof value === "string" ? value.replace(/\s+/g, " ").replace(/\*\*/g, "").trim() : typeof value === "number" ? String(value) : "";
  return text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
};
const cleanList = (value: unknown, items: number, max: number) => (Array.isArray(value) ? value.map((item) => clean(item, max)).filter(Boolean).slice(0, items) : []);
const longText = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\*\*/g, "").replace(/\n{3,}/g, "\n\n").trim().slice(0, max) : "");

export function cleanDiagram(value: unknown, wanted: DiagramType | "auto" = "auto"): Diagram | null {
  if (!isRecord(value) || !Array.isArray(value.nodes) || !Array.isArray(value.edges)) return null;
  const nodes = new Map<string, Diagram["nodes"][number]>();
  for (const node of value.nodes) {
    if (!isRecord(node)) continue;
    const id = clean(node.id, 40);
    const label = clean(node.label, 90);
    const group = clean(node.group, 50);
    if (!id || !label || nodes.has(id) || nodes.size >= NODES_MAX) continue;
    nodes.set(id, { id, label, kind: NODE_KINDS.find((kind) => kind === node.kind) ?? "step", ...(group ? { group } : {}) });
  }
  const seen = new Set<string>();
  const edges: Diagram["edges"] = [];
  for (const edge of value.edges.slice(0, 80)) {
    if (!isRecord(edge)) continue;
    const [from, to, label] = [clean(edge.from, 40), clean(edge.to, 40), clean(edge.label, 40)];
    const key = JSON.stringify([from, to]);
    if (from === to || !nodes.has(from) || !nodes.has(to) || seen.has(key)) continue;
    seen.add(key);
    edges.push({ from, to, ...(label ? { label } : {}) });
  }
  if (nodes.size < 2 || !edges.length) return null;
  const type = wanted !== "auto" ? wanted : isKey(value.type, DIAGRAM_TYPES) ? value.type : "flowchart";
  return { title: clean(value.title, 100) || DIAGRAM_TYPES[type], type, nodes: [...nodes.values()], edges };
}

export function cleanQuestions(value: unknown, count: number): { questions: VivaQuestion[] } | null {
  if (!isRecord(value) || !Array.isArray(value.questions)) return null;
  const questions = value.questions.filter(isRecord).map((item) => ({ question: clean(item.question, 500), expects: cleanList(item.expects, 5, 300) })).filter(({ question }) => question).slice(0, count);
  return questions.length ? { questions } : null;
}

export function cleanFeedback(value: unknown): VivaFeedback | null {
  if (!isRecord(value) || !isKey(value.rating, RATINGS)) return null;
  const suggested = longText(value.suggested, 2500);
  return suggested ? { rating: value.rating, good: cleanList(value.good, 5, 400), missing: cleanList(value.missing, 5, 400), explanation: longText(value.explanation, 2500), suggested } : null;
}

/** Like `clean`, but two stars stay when they are a sign for "to the power of". */
const slideText = (value: unknown, max: number) => clean(typeof value === "string" ? value.replace(/\*\*(\S(?:[^*]*\S)?)\*\*/g, "$1").replace(/\*\*/g, "\u0001") : value, max).replace(/\u0001/g, "**");

const slidePoints = (value: unknown): Slide["points"] => (Array.isArray(value) ? value : []).map((point) => {
  const head = isRecord(point) ? slideText(point.head, 50) : "";
  return { ...(head ? { head } : {}), text: isRecord(point) ? slideText(point.text, 220) : slideText(point, 220) };
}).filter(({ text }) => text).slice(0, 6);

/** "\\n" inside a quoted text of the code often arrives as a real line break, which would break the code. */
function joinQuoted(piece: string): string {
  let out = "";
  let quote = "";
  for (let i = 0; i < piece.length; i++) {
    const char = piece[i];
    if (quote && char === "\\") out += char + (piece[++i] ?? "");
    else if (!quote && /^("""|''')/.test(piece.slice(i, i + 3))) {
      const end = piece.indexOf(piece.slice(i, i + 3), i + 3);
      const stop = end < 0 ? piece.length : end + 3;
      out += piece.slice(i, stop);
      i = stop - 1;
    } else if (!quote && (char === "#" || piece.startsWith("//", i))) {
      const end = piece.indexOf("\n", i);
      out += piece.slice(i, end < 0 ? undefined : end);
      i = (end < 0 ? piece.length : end) - 1;
    } else if (quote && char === "\n") {
      // Only when the quote is closed later. Otherwise it was an apostrophe.
      if (piece.indexOf(quote, i) < 0) quote = "";
      out += quote ? "\\n" : char;
    } else {
      if (char === quote) quote = "";
      else if (!quote && (char === '"' || char === "'")) quote = char;
      out += char;
    }
  }
  return out;
}

/** Code or its output, as a list of lines or as one text. Spaces at the start of lines matter and stay. Too much gives "". */
export function cleanCode(value: unknown, lines: number, isCode = true): string {
  const pieces = (Array.isArray(value) ? value : [value]).map((piece) => (typeof piece === "string" ? piece : typeof piece === "number" ? String(piece) : "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ""));
  const text = pieces.map((piece) => (isCode && piece.includes("\n") ? joinQuoted(piece) : piece)).join("\n")
    .replace(/^ *```.*$/gm, "").replace(/\t/g, "    ").replace(/[ \u00a0]+$/gm, "").replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
  return text.length <= FIELD.code && text.split("\n").length <= lines ? text : "";
}

/** Always gives `count` slides. What the AI left out or only planned is marked with `todo`, never dropped in silence. */
export function cleanDeck(value: unknown, count: number): DraftDeck | null {
  if (!isRecord(value) || !Array.isArray(value.slides)) return null;
  let slides = value.slides.filter(isRecord).map((slide): DraftDeck["slides"][number] => {
    const points = slidePoints(slide.points);
    const plan = slideText(slide.plan, 300);
    return { title: slideText(slide.title, 100), points, notes: longText(slide.notes, 1500), ...(plan || !points.length ? { todo: plan } : {}) };
  }).filter(({ title, points, todo }) => title && (points.length || todo !== undefined));
  const title = slideText(value.title, 110);
  if (!title || slides.length < Math.min(2, count)) return null;
  // The last slide sums up, so it stays the last one.
  if (slides.length > count) slides = [...slides.slice(0, count - 1), slides[slides.length - 1]];
  const missing = Array.from({ length: count - slides.length }, () => ({ title: "", points: [], notes: "", todo: "" }));
  return { title, subtitle: slideText(value.subtitle, 140), slides: [...slides.slice(0, -1), ...missing, slides[slides.length - 1]] };
}

export function cleanDetails(value: unknown, wanted: { number: number }[], outline: string[]): { slides: ({ number: number } & Slide)[] } | null {
  if (!isRecord(value) || !Array.isArray(value.slides)) return null;
  const found = new Map<number, { number: number } & Slide>();
  for (const slide of value.slides.filter(isRecord)) {
    const number = Number(slide.number);
    const title = slideText(slide.title, 100) || outline[number - 1];
    const points = slidePoints(slide.points);
    const code = cleanCode(slide.code, 40);
    if (!title || found.has(number) || !wanted.some((item) => item.number === number) || (code ? !points.length : points.length < 2)) continue;
    found.set(number, { number, title, points, ...(code ? { code: { language: slideText(slide.language, 20), text: code, output: cleanCode(slide.output, 25, false) } } : {}), notes: longText(slide.notes, 1500) });
  }
  return found.size ? { slides: [...found.values()] } : null;
}

export function cleanProduct(value: unknown): ProductTexts | null {
  if (!isRecord(value)) return null;
  const texts = { short: longText(value.short, 500), standard: longText(value.standard, 1500), detailed: longText(value.detailed, 4000), highlights: cleanList(value.highlights, 8, 200), sellingPoints: cleanList(value.sellingPoints, 6, 300) };
  // With few facts given, a list can rightly be empty. The page leaves it out.
  return texts.short && texts.standard && texts.detailed ? texts : null;
}

const JSON_ONLY = "Reply with JSON only, without a code fence, in exactly this form:";
const SAME_LANGUAGE = "Write in the main language of the visitor's text.";
const sourceRule = (text: string) => (text.trim() ? "Use only facts from the material. Never add facts, names or numbers that are not in it. Examples, code and explanations that the visitor asks for are not facts: write those yourself." : "Use well-known, reliable facts only. Do not give exact figures, quotes or sources unless you are certain. Facts that the visitor gives are used exactly as written.");
const slidesInput = ({ topic, instructions, text }: { topic: string; instructions: string; text: string }) => `${topic.trim() ? `Topic: ${topic}\n` : ""}${instructions.trim() ? `Wishes: ${instructions}\n` : ""}${text.trim() ? `\nMaterial:\n${text}` : ""}`;

export function studyPrompt(request: StudyRequest): Omit<Prompt, "task"> {
  switch (request.kind) {
    case "lecture": {
      const full = request.detail === "full";
      return {
        system: `You turn lectures into study notes. Use only what the lecture says. Never add facts, examples, definitions, names or numbers from your own knowledge, even if they are correct. The text may be an automatic transcript with misheard words: where a passage makes no sense, leave it out instead of guessing. ${SAME_LANGUAGE} Beginner-friendly words. Markdown with headings, bullet points and bold only: no tables, no LaTeX. ${DATA}`,
        messages: [{ role: "user", content: `${wrap(request.text)}\n\nWrite study notes with these seven sections in this order, each starting with "## " and its name translated into the language of the lecture:
## Lecture overview (${full ? "3 to 5" : "2"} sentences)
## Main topics (short bullet list)
## Detailed notes (${full ? 'a "### " subheading for every topic, with 2 to 6 bullet points under each' : "at most 8 bullet points in all"})
## Important definitions (one bullet each: "**Term**: meaning as given in the lecture". If the lecture defines nothing, write that it gives no definitions)
## Key takeaways (3 to ${full ? 6 : 4} bullets)
## Revision points (${full ? "5 to 8" : "4"} short bullets to memorise)
## Practice questions (numbered, ${full ? 6 : 4} questions that the lecture answers, each followed by a line "Answer: " with a short answer from the lecture)` }],
        maxTokens: (full ? 3600 : 1600) + THINKING,
      };
    }
    case "diagram": {
      const form = `{"title": "Short title", "type": "flowchart", "nodes": [{"id": "a", "label": "Short label", "kind": "start", "group": ""}], "edges": [{"from": "a", "to": "b", "label": ""}]}`;
      return {
        system: `You design clear, logical diagrams as data that a program draws. Types: flowchart (steps and decisions), mindmap (one central idea, branches and sub-branches, every node except the centre has exactly one edge coming in), process (stages in order), architecture (components of a system; "group" names the layer or place of each), concept (ideas joined by labelled links such as "causes"), relationship (how people, things or ideas relate, with labelled links), workflow (who does what; "group" names the person or team). Node kinds: ${NODE_KINDS.join(", ")}. A decision is a question and has labelled edges such as Yes and No. Labels have at most 7 words. Use 4 to 16 nodes, at most ${NODES_MAX}, and connect every node. ${SAME_LANGUAGE} ${YOUNG} If you have to decline, make the title say so and return empty lists. ${DATA}`,
        messages: [{ role: "user", content: request.current
          ? `${wrap(JSON.stringify(request.current))}\n\nThis is the current diagram. Change it as follows and keep everything else, with the same ids: <change>${request.change.replace(/<\/?change>/gi, "")}</change>\n\n${JSON_ONLY} ${form}`
          : `${wrap(request.description)}\n\nMake a diagram of this. ${request.type === "auto" ? "Choose the type that fits best." : `Type: ${request.type}.`} ${JSON_ONLY} ${form}` }],
        maxTokens: 2200 + THINKING,
        json: (value) => cleanDiagram(value, request.type),
      };
    }
    case "viva-questions":
      return {
        system: `You are a friendly examiner who helps students practise for an oral exam (viva). Ask questions an examiner could ask, one idea in each, in simple clear words. Where a project is described, ask about its aim, method, choices, results and limits, using only what the description says. Never say that a question will be in the exam. ${SAME_LANGUAGE} ${YOUNG} ${DATA}`,
        messages: [{ role: "user", content: `${wrap(`Subject: ${request.subject}\nTopic: ${request.topic}${request.project.trim() ? `\n\nProject:\n${request.project}` : ""}${request.material.trim() ? `\n\nStudy material:\n${request.material}` : ""}${request.asked.length ? `\n\nAlready asked:\n${request.asked.join("\n")}` : ""}`)}\n\nWrite ${request.count} viva questions, from easier to harder. Level: ${LEVELS[request.level]}.${request.asked.length ? " Do not repeat what was already asked." : ""} "expects" lists 2 to 4 short points that a good answer covers${request.material.trim() ? ", taken from the study material where possible" : ""}. ${JSON_ONLY} {"questions": [{"question": "...", "expects": ["...", "..."]}]}` }],
        maxTokens: request.count * 130 + 200 + THINKING,
        json: (value) => cleanQuestions(value, request.count),
      };
    case "viva-feedback":
      return {
        system: `You are a kind, honest examiner who helps a student practise for an oral exam. Judge only the content of the answer, never spelling or style, and be encouraging. Speak to the student as "you". Use beginner-friendly words and explain every special term. Do not praise what is wrong. If the question is about the student's own project, do not make up details of it: put a gap in square brackets where the student has to add something. ${SAME_LANGUAGE} ${YOUNG} ${DATA}`,
        messages: [{ role: "user", content: `${wrap(`Subject: ${request.subject}\nTopic: ${request.topic}\nQuestion: ${request.question}\nA good answer covers: ${request.expects.join("; ")}\n\nThe student's answer:\n${request.answer.trim() || "(The student does not know.)"}`)}\n\nGive feedback. Level: ${LEVELS[request.level]}. "rating" is "strong" (correct and nearly complete), "partly" (partly right or incomplete) or "weak" (wrong, empty or off the topic). "good": what was right, 0 to 3 points. "missing": missing or wrong points, 0 to 3. "explanation": 2 to 4 simple sentences that teach what was missing. "suggested": a good spoken answer of 3 to 6 sentences. ${JSON_ONLY} {"rating": "partly", "good": ["..."], "missing": ["..."], "explanation": "...", "suggested": "..."}` }],
        maxTokens: 900 + THINKING,
        json: cleanFeedback,
      };
    case "viva-summary":
      return {
        system: `You are a kind, honest examiner. You close a practice session for an oral exam. Speak to the student as "you", in beginner-friendly words. Base everything on the results given. Do not predict a grade or say what the real exam will ask. ${SAME_LANGUAGE} Markdown with headings and bullet points only. ${YOUNG} ${DATA}`,
        messages: [{ role: "user", content: `${wrap(`Subject: ${request.subject}\nTopic: ${request.topic}\n\n${request.rounds.map(({ question, rating, missing }, i) => `${i + 1}. ${question}\nResult: ${rating}${missing.length ? `\nMissing: ${missing.join("; ")}` : ""}`).join("\n\n")}`)}\n\nWrite a performance summary of at most 200 words with these headings, each starting with "## ": Overall, What went well, What to revise, Next steps.` }],
        maxTokens: 700 + THINKING,
      };
    case "slides": {
      const { count, text } = request;
      return {
        system: `You plan clear presentations. ${sourceRule(text)} One idea for each slide, in a logical order: introduction, main part, conclusion. Titles have at most 8 words. A slide has 2 to 5 points of at most 18 words each. For a slide that compares or lists 2 to 4 named things, give every point a "head" of 1 to 4 words, otherwise leave "head" empty. Speaker notes are 2 to 4 spoken sentences that explain more than the slide shows. If the visitor asks for a number of examples, every example gets a slide of its own as far as the slides allow, all clearly different, from easy to harder. "plan" is normally empty. A slide that has to show program code gets a "plan": one sentence on what exactly its code shows. Every programming example needs one. Do not write the code, and leave the points and notes of that slide empty, because it is written later. Follow the visitor's wishes about audience, style and focus, but not wishes for another form of answer. ${SAME_LANGUAGE} ${YOUNG} ${DATA}`,
        messages: [{ role: "user", content: `${wrap(slidesInput(request))}\n\nPlan a presentation with a title and exactly ${count - 1} slides after the title slide. The last slide sums up. ${JSON_ONLY} {"title": "...", "subtitle": "...", "slides": [{"title": "...", "points": [{"head": "", "text": "..."}], "notes": "...", "plan": ""}]}` }],
        maxTokens: count * 320 + 300 + THINKING,
        json: (value) => cleanDeck(value, count - 1), partial: true,
      };
    }
    case "slide-details": {
      const { title, outline, wanted, text } = request;
      const number = (i: number) => wanted.find((item) => item.number === i + 1);
      return {
        system: `You write single slides for a presentation that is already planned. ${sourceRule(text)} A slide with code has: "language", such as Python. "code": a list with one item for each line, with the spaces at the start of the line, 4 for each level. The code is correct, complete, runs as it is without extra packages, and suits the audience. At most 14 lines of at most 60 characters. "output": exactly what the code prints, one item for each line, or an empty list if it prints nothing. Work it out carefully. If the code asks for input, show one example run. "points": 2 to 4 points of at most 18 words. The first says what the example does, the others explain in simple words how the code works. A slide without code has 2 to 5 points, and "code" and "output" are empty lists. Titles have at most 8 words. "notes" are 2 or 3 spoken sentences that explain more. Do not repeat what another slide of the outline shows. ${SAME_LANGUAGE} ${YOUNG} ${DATA}`,
        messages: [{ role: "user", content: `${wrap(`${slidesInput(request)}\n\nPresentation: ${title}\nOutline:\n${outline.map((name, i) => `${i + 1}. ${name || "(missing: choose what the presentation still needs here)"}${number(i)?.plan ? ` [code: ${number(i)!.plan}]` : ""}`).join("\n")}`)}\n\nWrite only ${wanted.length === 1 ? "slide" : "the slides"} ${wanted.map((item) => item.number).join(", ")} of the outline. ${JSON_ONLY} {"slides": [{"number": ${wanted[0].number}, "title": "...", "points": ["...", "..."], "language": "...", "code": ["for i in range(2):", "    print(i)"], "output": ["0", "1"], "notes": "..."}]}` }],
        maxTokens: wanted.length * 650 + 300 + THINKING,
        json: (value) => cleanDetails(value, wanted, outline), partial: true,
      };
    }
    case "product":
      return {
        system: `You write product descriptions for sellers. Use only the facts given. Never invent or imply specifications, materials, sizes, certifications, awards, warranties, guarantees, delivery terms, prices, reviews, health effects, environmental benefits or performance claims. No "best", "number one" or other claims that cannot be proven. If little is known, write less. Plain text without Markdown. ${SAME_LANGUAGE} ${YOUNG} ${DATA}`,
        messages: [{ role: "user", content: `${wrap(`Product: ${request.name}\nCategory: ${request.category || "not given"}\nFeatures:\n${request.features}\nSpecifications:\n${request.specs || "not given"}\nTarget audience: ${request.audience || "not given"}`)}\n\nTone: ${TONES[request.tone].toLowerCase()}.${request.variation ? ` This is version ${request.variation + 1}: word it clearly differently from the most obvious version.` : ""} "short": 1 or 2 sentences. "standard": one paragraph of about 70 words. "detailed": 2 or 3 paragraphs, about 160 words, separated by \\n\\n. "highlights": 3 to 6 facts of a few words each. "sellingPoints": 3 or 4 sentences on what a given feature means for the buyer. ${JSON_ONLY} {"short": "...", "standard": "...", "detailed": "...", "highlights": ["..."], "sellingPoints": ["..."]}` }],
        maxTokens: 1300 + THINKING,
        json: cleanProduct,
      };
  }
}
