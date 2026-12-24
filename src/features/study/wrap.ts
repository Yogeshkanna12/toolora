/** Splits text into lines that fit a width. Used for pictures and slides, where nothing wraps by itself. */

export interface Run {
  text: string;
  bold?: boolean;
}
export type Measure = (text: string, size: number, bold: boolean, font: string) => number;

export const SANS = "Arial, Helvetica, sans-serif";
export const SERIF = "Georgia, 'Times New Roman', serif";
/** Every letter is as wide as in the PowerPoint file, which uses Courier New. */
export const MONO = "'Courier New', 'Liberation Mono', monospace";

let context: CanvasRenderingContext2D | null = null;
export const measure: Measure = (text, size, bold, font) => {
  context ??= document.createElement("canvas").getContext("2d")!;
  context.font = `${bold ? "bold " : ""}${size}px ${font}`;
  return context.measureText(text).width;
};

/** Chinese and Japanese have no spaces, so a line may end after any of their characters. */
const TOKENS = /\s+|[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]|[^\s\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+/gu;

export function wrapRuns(runs: Run[], width: number, size: number, font: string, by: Measure): Run[][] {
  const lines: Run[][] = [];
  let line: Run[] = [];
  let used = 0;
  const finish = () => {
    const last = line.at(-1);
    if (last) last.text = last.text.trimEnd();
    lines.push(line);
    line = [];
    used = 0;
  };
  const add = (text: string, bold: boolean, wide: number) => {
    const last = line.at(-1);
    if (last && Boolean(last.bold) === bold) last.text += text;
    else line.push(bold ? { text, bold } : { text });
    used += wide;
  };
  for (const run of runs) {
    const bold = Boolean(run.bold);
    for (const token of run.text.match(TOKENS) ?? []) {
      const blank = !token.trim();
      if (blank && !line.length) continue;
      const wide = by(blank ? " " : token, size, bold, font);
      if (blank) add(" ", bold, wide);
      else if (used + wide <= width) add(token, bold, wide);
      else if (wide <= width) {
        finish();
        add(token, bold, wide);
      } else {
        // One word that is longer than the line, such as an address.
        for (const char of token) {
          const step = by(char, size, bold, font);
          if (used + step > width && line.length) finish();
          add(char, bold, step);
        }
      }
    }
  }
  if (line.length) finish();
  return lines;
}

export const wrapText = (text: string, width: number, size: number, font = SANS, bold = false, by: Measure = measure) =>
  wrapRuns([{ text, bold }], width, size, font, by).map((line) => line.map((run) => run.text).join(""));
