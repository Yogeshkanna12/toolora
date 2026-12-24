import { paintCode, type CodeRun } from "./code";
import type { Deck, Slide, SlideCode } from "./protocol";
import { measure, MONO, SANS, SERIF, wrapRuns, type Measure, type Run } from "./wrap";

/** Slides are 960 × 540 points, PowerPoint's wide format. Preview and file are made from the same layout. */
export const WIDTH = 960;
export const HEIGHT = 540;
const SIDE = 60;
/** Lines are measured a little wider than they are, because fonts differ between computers. */
const SPARE = 1.06;
export const SPACING = 1.22;

export const THEMES = {
  violet: { name: "Violet", back: "171321", title: "FFFFFF", text: "E4E0EE", accent: "A67CFF", card: "251D38", muted: "AAA5B7", code: "0D0916", codeText: "F1EDFA", keyword: "CBA8FF", string: "9BE3B0", number: "FFC58A", comment: "A49DB5", call: "8CC8FF" },
  white: { name: "White", back: "FFFFFF", title: "1B1530", text: "3A3547", accent: "6A2BE8", card: "F3EFFC", muted: "6E687C", code: "1E1832", codeText: "F4F1FB", keyword: "CBA8FF", string: "9BE3B0", number: "FFC58A", comment: "ABA4BD", call: "8CC8FF" },
  paper: { name: "Warm", back: "FBF6EC", title: "33241A", text: "4C3D32", accent: "B4531F", card: "F2E8D6", muted: "736354", code: "2B211A", codeText: "FBF3E7", keyword: "FFB07A", string: "BFDD9A", number: "FFD27D", comment: "B9A896", call: "9FD0E8" },
} as const;
export type ThemeId = keyof typeof THEMES;
export type Colour = Exclude<keyof (typeof THEMES)["violet"], "name">;

export interface TextBox {
  kind: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  serif: boolean;
  colour: Colour;
  align: "left" | "right";
  bullets: boolean;
  /** Space between paragraphs. */
  gap: number;
  paragraphs: { runs: Run[]; lines: Run[][] }[];
}
export interface Shape {
  kind: "shape";
  x: number;
  y: number;
  width: number;
  height: number;
  fill: Colour;
}
/** Program code or its output. Each line stays a line, with its spaces. */
export interface CodeBox {
  kind: "code";
  x: number;
  y: number;
  width: number;
  height: number;
  size: number;
  lines: CodeRun[][];
}
export interface LaidOut {
  parts: (TextBox | Shape | CodeBox)[];
  notes: string;
  title: string;
  /** Which slide of the deck it shows, or null for the title slide. */
  source: number | null;
}

const BULLET = 26;

const tall = ({ paragraphs, size, gap }: Pick<TextBox, "paragraphs" | "size" | "gap">) =>
  paragraphs.reduce((sum, { lines }) => sum + lines.length * size * SPACING, 0) + Math.max(0, paragraphs.length - 1) * gap;

interface Wanted {
  x: number;
  y: number;
  width: number;
  /** Most it may take. */
  height: number;
  sizes: number[];
  runs: Run[][];
  serif?: boolean;
  colour: Colour;
  align?: "left" | "right";
  bullets?: boolean;
  gap?: number;
}

/** The largest of the sizes at which the text fits, or null when none does. */
function fit({ x, y, width, height, sizes, runs, serif = false, colour, align = "left", bullets = false, gap = 0 }: Wanted, by: Measure): TextBox | null {
  for (const size of sizes) {
    const font = serif ? SERIF : SANS;
    const paragraphs = runs.map((line) => ({ runs: line, lines: wrapRuns(line, (width - (bullets ? BULLET : 0)) / SPARE, size, font, by) }));
    const box: TextBox = { kind: "text", x, y, width, height: 0, size, serif, colour, align, bullets, gap, paragraphs };
    box.height = tall(box);
    if (box.height <= height) return box;
  }
  return null;
}

/** Shortens a text until it fits. Only reached with extremely long words or titles typed by hand. */
function force(wanted: Wanted, by: Measure): TextBox {
  for (let text = wanted.runs[0][0].text; text.length > 1; text = text.slice(0, Math.floor(text.length * 0.9))) {
    const box = fit({ ...wanted, runs: [[{ ...wanted.runs[0][0], text: text === wanted.runs[0][0].text ? text : `${text.trimEnd()}…` }]] }, by);
    if (box) return box;
  }
  return { ...wanted, kind: "text", height: 0, size: 12, serif: false, align: "left", bullets: false, gap: 0, paragraphs: [] };
}

const PAD = 16;
const LABEL = 22;
const panelHeight = (lines: number, size: number) => PAD + LABEL + lines * size * SPACING + PAD - 4;
const widthOf = (lines: CodeRun[][], size: number, by: Measure) => Math.max(0, ...lines.map((line) => by(line.map((run) => run.text).join(""), size, true, MONO))) * 1.02;
const paint = (text: string, language?: string): CodeRun[][] => {
  const plain = text.replace(/\t/g, "    ").replace(/\s+$/, "");
  return language === undefined ? plain.split("\n").map((line) => (line ? [{ text: line, colour: "text" as const }] : [])) : paintCode(plain, language);
};

/** Breaks lines that are too long even at the smallest size, so nothing is cut off. */
function breakLines(lines: CodeRun[][], width: number, size: number, by: Measure): CodeRun[][] {
  return lines.flatMap((line) => {
    if (widthOf([line], size, by) <= width) return [line];
    const out: CodeRun[][] = [[]];
    let used = 0;
    for (const { text, colour } of line) for (const char of text) {
      const step = by(char, size, true, MONO) * 1.02;
      if (used + step > width) {
        out.push([]);
        used = 0;
      }
      const now = out[out.length - 1];
      if (now[now.length - 1]?.colour === colour) now[now.length - 1].text += char;
      else now.push({ text: char, colour });
      used += step;
    }
    return out;
  });
}

function panel(label: string, lines: CodeRun[][], fill: "code" | "card", { x, y, width, size }: { x: number; y: number; width: number; size: number }, by: Measure): LaidOut["parts"] {
  const height = panelHeight(lines.length, size);
  const name = force({ x: x + PAD, y: y + 11, width: width - PAD * 2, height: 20, sizes: [12], runs: [[{ text: label, bold: true }]], colour: fill === "code" ? "comment" : "muted" }, by);
  return [{ kind: "shape", x, y, width, height, fill }, { kind: "shape", x, y, width: 4, height, fill: "accent" }, name, { kind: "code", x: x + PAD, y: y + PAD + LABEL - 4, width: width - PAD * 2, height: lines.length * size * SPACING, size, lines }];
}

/**
 * A slide with code: what it does, the code with its output, and how it works beside it.
 * What does not fit next to each other in a readable size continues on further slides.
 */
function layCode(slide: Slide, { text, output, language }: SlideCode, source: number, by: Measure): LaidOut[] {
  const heading = (name: string) => {
    const title = force({ x: SIDE, y: 36, width: WIDTH - SIDE * 2, height: 72, sizes: [30, 27, 24], runs: [[{ text: name }]], serif: true, colour: "title" }, by);
    return { parts: [{ kind: "shape", x: 0, y: 0, width: 12, height: HEIGHT, fill: "accent" }, title] as LaidOut["parts"], end: title.y + title.height };
  };
  const points = slide.points.filter((point) => point.text.trim() || point.head?.trim());
  const say = ({ head, text }: Slide["points"][number]): Run[] => (head?.trim() ? [{ text: `${head.trim().replace(/:$/, "")}: `, bold: true }, { text }] : [{ text }]);
  const name = language.trim() || "Code";
  const [code, printed] = [paint(text, language), output.trim() ? paint(output) : []];
  const width = WIDTH - SIDE * 2;
  const bottom = HEIGHT - 44;
  const top = heading(slide.title);
  const intro = points.length ? fit({ x: SIDE, y: top.end + 8, width, height: 58, sizes: [20, 18, 17, 16], runs: [say(points[0])], colour: "text" }, by) : null;
  const rest = intro ? points.slice(1) : points;
  const start = (intro ? intro.y + intro.height : top.end) + 18;
  const first = [...top.parts, ...(intro ? [intro] : [])];

  for (const size of [24, 22, 20, 18, 17, 16, 15, 14]) {
    const wide = Math.max(widthOf(code, size, by), widthOf(printed, size, by)) + PAD * 2;
    const left = rest.length ? Math.max(440, wide) : width;
    const high = panelHeight(code.length, size) + (printed.length ? 12 + panelHeight(printed.length, size) : 0);
    if (wide > (rest.length ? 572 : width) || start + high > bottom) continue;
    const x = SIDE + left + 26;
    const how = rest.length ? fit({ x, y: start + 34, width: WIDTH - SIDE - x, height: bottom - start - 34, sizes: size > 18 ? [18, 17, 16] : [18, 17, 16, 15, 14], runs: rest.map(say), colour: "text", bullets: true, gap: 11 }, by) : null;
    if (rest.length && !how) continue;
    const y = start + panelHeight(code.length, size) + 12;
    return [{
      parts: [
        ...first, ...panel(name, code, "code", { x: SIDE, y: start, width: left, size }, by), ...(printed.length ? panel("Output", printed, "card", { x: SIDE, y, width: left, size }, by) : []),
        ...(how ? [force({ x, y: start + 6, width: WIDTH - SIDE - x, height: 24, sizes: [15], runs: [[{ text: "How it works", bold: true }]], colour: "accent" }, by), how] : []),
      ], notes: slide.notes, title: slide.title, source,
    }];
  }

  // Over the full width, on as many slides as the code needs.
  const more = `${slide.title.replace(/ \(continued\)$/, "")} (continued)`;
  const pages: LaidOut[] = [{ parts: [...first], notes: slide.notes, title: slide.title, source }];
  let y = start;
  const next = () => {
    const { parts, end } = heading(more);
    pages.push({ parts: [...parts], notes: "", title: more, source });
    y = end + 18;
  };
  const place = (lines: CodeRun[][], label: string, fill: "code" | "card") => {
    const room = width - PAD * 2;
    const size = [17, 16, 15, 14, 13].find((size) => widthOf(lines, size, by) <= room) ?? 13;
    let left = breakLines(lines, room, size, by);
    while (left.length) {
      const most = Math.floor((bottom - y - panelHeight(0, size)) / (size * SPACING));
      // Not two lonely lines at the end of a slide.
      if (most < Math.min(4, left.length)) {
        next();
        continue;
      }
      let cut = Math.min(most, left.length);
      if (cut < left.length) for (let i = cut; i > cut / 2; i--) if (!left[i].length) { cut = i; break; }
      const part = left.slice(0, cut);
      left = left.slice(cut);
      while (left.length && !left[0].length) left = left.slice(1);
      pages[pages.length - 1].parts.push(...panel(label, part, fill, { x: SIDE, y, width, size }, by));
      y += panelHeight(part.length, size) + 12;
    }
  };
  place(code, name, "code");
  if (printed.length) place(printed, "Output", "card");
  return [...pages, ...(rest.length ? laySlide({ title: more, points: rest, notes: "" }, source, by) : [])];
}

function laySlide(slide: Slide, source: number, by: Measure): LaidOut[] {
  if (slide.code?.text.trim()) return layCode(slide, slide.code, source, by);
  const title = force({ x: SIDE, y: 44, width: WIDTH - SIDE * 2, height: 84, sizes: [34, 30, 27, 24], runs: [[{ text: slide.title }]], serif: true, colour: "title" }, by);
  const top = title.y + title.height + 34;
  const room = HEIGHT - 62 - top;
  const head: LaidOut["parts"] = [{ kind: "shape", x: 0, y: 0, width: 12, height: HEIGHT, fill: "accent" }, title, { kind: "shape", x: SIDE, y: title.y + title.height + 10, width: 56, height: 3, fill: "accent" }];
  const finish = (parts: LaidOut["parts"]): LaidOut[] => [{ parts: [...head, ...parts], notes: slide.notes, title: slide.title, source }];
  const points = slide.points.filter((point) => point.text.trim() || point.head?.trim());
  if (!points.length) return finish([]);

  if (points.length >= 2 && points.length <= 4 && points.every((point) => point.head?.trim())) {
    const across = points.length === 4 ? 2 : points.length;
    const gap = 20;
    const width = (WIDTH - SIDE * 2 - gap * (across - 1)) / across;
    const height = points.length === 4 ? (room - gap) / 2 : Math.min(room, 280);
    const cards = points.map((point, i): LaidOut["parts"] | null => {
      const [x, y] = [SIDE + (i % across) * (width + gap), top + Math.floor(i / across) * (height + gap)];
      const name = fit({ x: x + 20, y: y + 20, width: width - 40, height: 54, sizes: [21, 19, 17], runs: [[{ text: point.head!, bold: true }]], colour: "title" }, by);
      const text = name && fit({ x: x + 20, y: name.y + name.height + 8, width: width - 40, height: height - 48 - name.height, sizes: [22, 20, 18, 17, 16, 15, 14], runs: [[{ text: point.text }]], colour: "text" }, by);
      return text ? [{ kind: "shape", x, y, width, height, fill: "card" }, { kind: "shape", x, y, width, height: 4, fill: "accent" }, name, text] : null;
    });
    if (cards.every((card) => card !== null)) {
      // One size for all cards of a slide.
      const texts = cards.map((card) => card[3] as TextBox);
      const size = Math.min(...texts.map((text) => text.size));
      cards.forEach((card, i) => { card[3] = fit({ ...texts[i], height, sizes: [size], runs: texts[i].paragraphs.map(({ runs }) => runs) }, by)!; });
      // Cards are only as tall as the fullest one needs, and all the same.
      const needed = Math.max(130, ...cards.map((card) => card[3].y + card[3].height + 24 - card[0].y));
      if (needed < height) cards.forEach((card, i) => {
        const up = Math.floor(i / across) * (height - needed);
        card[0].height = needed;
        for (const part of card) part.y -= up;
      });
      return finish(cards.flat());
    }
  }

  const runs = points.map((point): Run[] => (point.head?.trim() ? [{ text: `${point.head.trim().replace(/:$/, "")}: `, bold: true }, { text: point.text }] : [{ text: point.text }]));
  const list = { x: SIDE, y: top, width: WIDTH - SIDE * 2, runs, colour: "text", bullets: true } as const;
  // Few words get larger type and more air, as long as that does not fill the slide.
  const body = fit({ ...list, height: room * 0.75, sizes: [28], gap: 20 }, by) ?? fit({ ...list, height: room, sizes: [24, 22, 20, 18, 16], gap: 13 }, by);
  if (body) return finish([body]);
  if (points.length > 1) {
    const half = Math.ceil(points.length / 2);
    const title = slide.title.replace(/ \(continued\)$/, "");
    return [...laySlide({ ...slide, points: points.slice(0, half) }, source, by), ...laySlide({ title: `${title} (continued)`, points: points.slice(half), notes: "" }, source, by)];
  }
  return finish([force({ x: SIDE, y: top, width: WIDTH - SIDE * 2, height: room, sizes: [16], runs: [[{ text: runs[0].map((run) => run.text).join("") }]], colour: "text" }, by)]);
}

/** Places everything. Text that does not fit gets smaller, then moves to a slide of its own, so nothing runs over an edge. */
export function layDeck(deck: Deck, by: Measure = measure): LaidOut[] {
  const title = force({ x: 90, y: 150, width: 760, height: 170, sizes: [54, 48, 42, 36, 30], runs: [[{ text: deck.title }]], serif: true, colour: "title" }, by);
  const cover: LaidOut["parts"] = [{ kind: "shape", x: 0, y: 0, width: 36, height: HEIGHT, fill: "accent" }, { kind: "shape", x: 90, y: title.y - 26, width: 84, height: 4, fill: "accent" }, title];
  if (deck.subtitle.trim()) cover.push(force({ x: 90, y: title.y + title.height + 18, width: 760, height: 80, sizes: [22, 20, 18, 16], runs: [[{ text: deck.subtitle }]], colour: "muted" }, by));
  const slides = [{ parts: cover, notes: "", title: deck.title, source: null }, ...deck.slides.flatMap((slide, i) => laySlide(slide, i, by))];
  return slides.map((slide, i) => (i ? { ...slide, parts: [...slide.parts, fit({ x: WIDTH - SIDE - 80, y: HEIGHT - 36, width: 80, height: 20, sizes: [12], runs: [[{ text: `${i + 1}` }]], colour: "muted", align: "right" }, by)!] } : slide));
}
