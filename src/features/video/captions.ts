import type { Segment } from "@/lib/ai/protocol";
import { stamp } from "./time";

const LINE = 42;
const LONGEST = 6;

/** Breaks long stretches of speech into captions of at most two short lines, at natural pauses where possible. */
export function toCaptions(segments: Segment[]): Segment[] {
  const captions: Segment[] = [];
  for (const { start, end, text } of segments) {
    const count = Math.max(Math.ceil(text.length / (LINE * 2)), Math.ceil((end - start) / LONGEST), 1);
    const target = text.length / count;
    let at = 0;
    const cuts = [0];
    const spaces = [...text.matchAll(/\s+/g)].map((match) => match.index + match[0].length);
    for (let i = 1; i < count; i++) {
      const goal = target * i;
      let choice = 0;
      let cost = Infinity;
      for (const space of spaces) {
        if (space <= at + 8 || space >= text.length - 4) continue;
        const pause = /[.!?,;:]\s+$/.test(text.slice(0, space)) ? -14 : 0;
        if (Math.abs(space - goal) + pause < cost) [cost, choice] = [Math.abs(space - goal) + pause, space];
      }
      if (!choice) break;
      cuts.push(choice);
      at = choice;
    }
    cuts.push(text.length);
    const time = (index: number) => start + ((end - start) * index) / Math.max(1, text.length);
    for (let i = 0; i < cuts.length - 1; i++) {
      const line = text.slice(cuts[i], cuts[i + 1]).trim();
      if (line) captions.push({ start: time(cuts[i]), end: time(cuts[i + 1]), text: line });
    }
  }
  return captions;
}

/** Two lines of similar length read more easily than one long and one short. */
export function wrap(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= LINE) return clean;
  const spaces = [...clean.matchAll(/ /g)].map((match) => match.index);
  const middle = clean.length / 2;
  const cut = spaces.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a), spaces[0] ?? 0);
  return cut ? `${clean.slice(0, cut)}\n${clean.slice(cut + 1)}` : clean;
}

export const toSrt = (captions: Segment[]) =>
  captions.map(({ start, end, text }, index) => `${index + 1}\n${stamp(start, ",")} --> ${stamp(end, ",")}\n${wrap(text)}\n`).join("\n");

const escapeVtt = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const toVtt = (captions: Segment[]) =>
  `WEBVTT\n\n${captions.map(({ start, end, text }) => `${stamp(start, ".")} --> ${stamp(end, ".")}\n${escapeVtt(wrap(text))}\n`).join("\n")}`;
