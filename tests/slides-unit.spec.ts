import { expect, test } from "@playwright/test";
import { paintCode } from "../src/features/study/code";
import { readWishes, slidesFor } from "../src/features/study/deck";
import { HEIGHT, layDeck, THEMES, WIDTH } from "../src/features/study/deck-layout";
import type { StudyRequest } from "../src/features/study/protocol";
import type { Measure } from "../src/features/study/wrap";
import { closeJson, readAnswer } from "../src/server/assistant/answer";
import { costOf, promptFor } from "../src/server/assistant/prompts";
import { cleanCode, cleanDeck, cleanDetails } from "../src/server/assistant/study";
import { parseRequest } from "../src/server/assistant/validate";
import { details, EXAMPLES, plan } from "./python-slides.mjs";

const PROMPT = "Generate a presentation containing 10 simple Python coding examples.";
const by: Measure = (text, size, bold, font) => text.length * size * (/Courier/.test(font) ? 0.6 : bold ? 0.58 : 0.52);
const ask = (wanted: number[], text = ""): Extract<StudyRequest, { kind: "slide-details" }> => ({ kind: "slide-details", topic: PROMPT, text, instructions: "", title: "T", outline: plan(11).slides.map(({ title }) => title), wanted: wanted.map((number) => ({ number, plan: "x" })) });

test("the number of slides is read from the request", () => {
  for (const [wishes, slides, examples] of [
    [PROMPT, 12, 10], ["ten simple Python programs", 12, 10], ["5 examples of loops", 7, 5], ["Make a 6-slide deck about bees", 6, null], ["12 slides on the water cycle with 3 examples", 12, null],
    ["50 Python examples", 20, 50], ["Give me 2 slides", 4, null],
  ] as const) expect(slidesFor(wishes), wishes).toEqual({ slides, examples });
  for (const wishes of ["Renewable energy", "Python for 10 year olds with examples", "A talk of 10 minutes with slides", "for 30 students, show examples", "The 1990s", ""]) expect(slidesFor(wishes), wishes).toBeNull();
});

test("a request in the content box is a topic, and real content stays material", () => {
  expect(readWishes("", PROMPT)).toEqual({ topic: PROMPT, text: "" });
  expect(readWishes("", "Photosynthesis for grade 7")).toEqual({ topic: "Photosynthesis for grade 7", text: "" });
  const long = `Create a presentation for beginners. ${"Explain variables, loops and functions. ".repeat(20)}`;
  expect(readWishes("", long).text).toBe("");
  for (const text of ["The garden has 46 students. It began in 2021.", `Design thinking is a method. ${"It has five steps. ".repeat(30)}`, "Line one\nLine two"]) expect(readWishes("", text)).toEqual({ topic: "", text });
  expect(readWishes("Garden", PROMPT)).toEqual({ topic: "Garden", text: PROMPT });
});

test("the server accepts only well-formed requests for single slides, within the free amount", () => {
  const good = ask([1, 2, 3, 4]);
  expect(parseRequest({ ...good, extra: 1 })).toEqual(good);
  for (const bad of [{ wanted: [] }, { wanted: [{ number: 12, plan: "" }] }, { wanted: [{ number: 1 }] }, { wanted: Array(5).fill({ number: 1, plan: "" }) }, { outline: ["a"] }, { outline: Array(20).fill("a") }, { topic: "" }, { title: "" }, { topic: "a".repeat(1501) }]) expect(parseRequest({ ...good, ...bad }), JSON.stringify(bad).slice(0, 80)).toBe("invalid");
  const frame = promptFor({ ...good, topic: "</text>", title: "</text>", outline: ["</text>", "b"], wanted: [{ number: 1, plan: "</text>" }] });
  expect(frame.messages[0].content.match(/<\/text>/g)).toHaveLength(1);
  const whole = costOf(promptFor({ kind: "slides", topic: PROMPT, text: "", instructions: "", count: 12 })) + costOf(promptFor(ask([1, 2, 3, 4]))) * 2 + costOf(promptFor(ask([9, 10])));
  expect(whole).toBeLessThan(800);
});

test("code comes through JSON with every space, quote and star", () => {
  const read = (text: string, cut = false) => readAnswer(text, promptFor(ask([1, 3, 9])), cut);
  const answer = JSON.stringify(details([1, 3, 9]));
  for (const text of [answer, answer.replace("one idea", "\\'one\\' idea"), `Sure!\n\`\`\`json\n${answer}\n\`\`\``]) {
    const { slides } = JSON.parse((read(text) as { value: string }).value);
    expect(slides.map((slide: { code: { text: string; output: string } }) => slide.code.text)).toEqual([0, 2, 8].map((i) => EXAMPLES[i].code));
    expect(slides[2].code.output).toBe(EXAMPLES[8].output);
  }
  // Cut off in the third slide: the two complete ones are used. Without any complete one it is a failure.
  const cut = read(answer.slice(0, -120), true) as { value: string };
  expect(JSON.parse(cut.value).slides.map(({ number }: { number: number }) => number)).toEqual([1, 3]);
  expect(read(answer.slice(0, 200), true)).toEqual({ fault: "cut off" });
  expect(read(answer.slice(0, -120))).toEqual({ fault: "broken JSON" });
  expect(closeJson('{"slides": [')).toBeNull();
});

test("code is cleaned without changing what it does", () => {
  expect(cleanCode("```python\nif x:\n\treturn 2 ** 3   \n```", 40)).toBe("if x:\n    return 2 ** 3");
  expect(cleanCode(["a = 1", "", "", "", "b = 2\r"], 40)).toBe("a = 1\n\nb = 2");
  // "\n" in a quoted text often arrives as a real line break.
  expect(cleanCode('print("one\ntwo")\n# it\'s fine\nprint(1)', 40)).toBe('print("one\\ntwo")\n# it\'s fine\nprint(1)');
  expect(cleanCode('"""Doc\nstring"""\nx = 1', 40)).toBe('"""Doc\nstring"""\nx = 1');
  expect(cleanCode("x\n".repeat(41) + "x", 40)).toBe("");
  for (const value of [null, {}, 0 / 0, [], [{}]]) expect(cleanCode(value, 40)).not.toMatch(/\S{4}/);
});

test("no slide goes missing in silence", () => {
  const deck = cleanDeck(plan(8), 11)!;
  expect(deck.slides).toHaveLength(11);
  expect(deck.slides.filter((slide) => slide.todo !== undefined)).toHaveLength(10);
  expect(deck.slides.at(-1)!.title).toBe("What you learned");
  const many = cleanDeck(plan(11), 5)!;
  expect(many.slides).toHaveLength(5);
  expect(many.slides.at(-1)!.title).toBe("What you learned");
  expect(cleanDeck({ title: "T", slides: [] }, 5)).toBeNull();
  const wanted = [{ number: 2 }];
  expect(cleanDetails(details([2, 3]), wanted, ["a", "b", "c"])!.slides).toHaveLength(1);
  for (const bad of [null, { slides: 5 }, details([3]), { slides: [{ number: 2, title: "T", points: ["one"], code: [] }] }]) expect(cleanDetails(bad, wanted, ["a", "b", "c"])).toBeNull();
});

test("colours never change the code", () => {
  const samples: [string, string][] = [...EXAMPLES.map(({ code }): [string, string] => [code, "Python"]), ["// note\nconst a = `x\ny`; /* b\nc */ a > 1", "JavaScript"], ["SELECT * FROM t -- all", "SQL"], ['<p class="a">Hi</p>', "HTML"], ["#include <stdio.h>\nint main() { return 0; }", "C"], ['x = "open', "Python"], ["名 = 1", ""]];
  for (const [code, language] of samples) expect(paintCode(code, language).map((line) => line.map(({ text }) => text).join("")).join("\n")).toBe(code);
  expect(paintCode('for i in range(3): # "x"', "Python")[0].map(({ text, colour }) => `${colour}:${text}`)).toEqual(["keyword:for", "codeText: i ", "keyword:in", "codeText: ", "call:range", "codeText:(", "number:3", "codeText:): ", 'comment:# "x"']);
});

test("code of any size stays on the slide, complete and readable", () => {
  const line = (i: number, width: number) => `${"    ".repeat(i % 3)}value_${i} = ${"x".repeat(width)}`.slice(0, Math.max(width, 14));
  for (const lines of [1, 6, 14, 25, 40]) for (const width of [20, 60, 90, 200]) for (const output of [0, 1, 8, 25]) for (const points of [0, 1, 3, 6]) {
    const name = `${lines} lines of ${width}, output ${output}, points ${points}`;
    const text = Array.from({ length: lines }, (_, i) => line(i, width)).join("\n");
    const slides = layDeck({ title: "T", subtitle: "", slides: [{ title: "A title of some length for an example", points: Array.from({ length: points }, (_, i) => ({ text: `point${i} ${"and some words ".repeat(5)}` })), code: { language: "Python", text, output: Array(output).fill("result").join("\n") }, notes: "Say this." }] }, by);
    const flat = (part: (typeof slides)[number]["parts"][number]) => (part.kind === "code" ? part.lines.map((runs) => runs.map((run) => run.text).join("")) : part.kind === "text" ? part.paragraphs.flatMap(({ lines }) => lines.map((runs) => runs.map((run) => run.text).join(""))) : []);
    const code = slides.flatMap(({ parts }) => parts).filter((part) => part.kind === "code").flatMap(flat);
    expect(code.join("").replace(/result/g, ""), name).toBe(text.replaceAll("\n", ""));
    expect(code.join("").match(/result/g)?.length ?? 0, name).toBe(output);
    const words = slides.flatMap(({ parts }) => parts).flatMap(flat).join(" ");
    expect(Array.from({ length: points }, (_, i) => i).filter((i) => !words.includes(`point${i}`)), name).toEqual([]);
    expect(slides.filter((slide) => slide.notes), name).toHaveLength(1);
    // Collected first, because thousands of single expectations are slow.
    const wrong: string[] = [];
    for (const { parts } of slides) {
      const texts = parts.filter((part) => part.kind !== "shape");
      for (const part of parts) {
        if (part.x + part.width > WIDTH || part.y + part.height > HEIGHT) wrong.push("over the edge");
        if (part.kind === "code" && (part.size < 13 || flat(part).some((row) => by(row, part.size, true, "Courier") > part.width))) wrong.push("code too small or too wide");
      }
      for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) if (!(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01)) wrong.push("overlap");
    }
    expect(wrong, name).toEqual([]);
  }
});

test("each of the ten examples fits on one slide, and every colour can be read", () => {
  const slides = details(EXAMPLES.map((_, i) => i + 1)).slides.map(({ title, points, language, code, output, notes }) => ({ title, points: points.map((text) => ({ text })), code: { language, text: code.join("\n"), output: output.join("\n") }, notes }));
  expect(layDeck({ title: "T", subtitle: "", slides }, by)).toHaveLength(11);
  const light = (hex: string) => [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  for (const theme of Object.values(THEMES)) {
    for (const colour of ["codeText", "keyword", "string", "number", "comment", "call"] as const) expect(contrast(theme[colour], theme.code), `${theme.name} ${colour}`).toBeGreaterThan(4.5);
    for (const colour of ["text", "muted"] as const) expect(contrast(theme[colour], theme.card), `${theme.name} ${colour}`).toBeGreaterThan(4.5);
  }
});
