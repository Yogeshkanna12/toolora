import type { Deck, Slide } from "./protocol";
import { measure, SANS, SERIF, wrapRuns, type Measure, type Run } from "./wrap";

/** Slides are 960 × 540 points, PowerPoint's wide format. Preview and file are made from the same layout. */
export const WIDTH = 960;
export const HEIGHT = 540;
const SIDE = 60;
/** Lines are measured a little wider than they are, because fonts differ between computers. */
const SPARE = 1.06;
export const SPACING = 1.22;

export const THEMES = {
  violet: { name: "Violet", back: "171321", title: "FFFFFF", text: "E4E0EE", accent: "A67CFF", card: "251D38", muted: "AAA5B7" },
  white: { name: "White", back: "FFFFFF", title: "1B1530", text: "3A3547", accent: "6A2BE8", card: "F3EFFC", muted: "6E687C" },
  paper: { name: "Warm", back: "FBF6EC", title: "33241A", text: "4C3D32", accent: "B4531F", card: "F2E8D6", muted: "7A6A5B" },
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
export interface LaidOut {
  parts: (TextBox | Shape)[];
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

function laySlide(slide: Slide, source: number, by: Measure): LaidOut[] {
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
