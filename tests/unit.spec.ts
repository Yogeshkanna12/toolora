import { expect, test } from "@playwright/test";
import { tools } from "../src/config/tools";
import { layoutImage } from "../src/features/pdf/converters/jpg-to-pdf";
import { undoPngPredictor } from "../src/features/pdf/compression/streams";
import { parseFontName } from "../src/features/pdf/pdf-to-word/read";
import { formatPageRanges, parsePageRanges } from "../src/features/pdf/utils/page-ranges";
import { matchFamily } from "../src/features/pdf/word-to-pdf/fonts";
import { paginate } from "../src/features/pdf/word-to-pdf/paginate";
import { blur, combine, refineMask, subjectColours } from "../src/features/photo/cutout-mask";
import { pickDamage, spareLostFeatures } from "../src/features/photo/restore/damage";
import { mixStrip, suggestNoise, type Settings, type Strips } from "../src/features/photo/restore/mix";
import { mirror, pieceStarts } from "../src/features/photo/restore/pieces";
import { measureTone } from "../src/features/photo/restore/tone";
import { toCaptions, toSrt, toVtt } from "../src/features/video/captions";
import { toSentences } from "../src/features/video/meaning";
import { findSilences, keepOutside } from "../src/features/video/silence";
import { clock, parseClock } from "../src/features/video/time";
import { cutRepetition, snapToVoice } from "../src/lib/ai/whisper";
import { formatSize } from "../src/lib/format-size";
import { searchTools } from "../src/lib/search";

test("search understands names, tasks and categories", () => {
  const first = (query: string) => searchTools(query)[0]?.name;
  expect(first("JPG to PDF")).toBe("JPG to PDF");
  expect(first("pdf to jpg")).toBe("PDF to JPG");
  expect(first("Compress my PDF")).toBe("Compress PDF");
  expect(first("Reduce image size")).toBe("Image Compressor");
  expect(first("resize photo")).toBe("Image Resizer");
  expect(first("webp to jpg")).toBe("Image Converter");
  expect(first("jpeg to png")).toBe("Image Converter");
  expect(first("remove bg")).toBe("Background Remover");
  expect(first("erase person from photo")).toBe("Object Remover");
  expect(first("enlarge image")).toBe("Image Upscaler");
  expect(first("fix old photo")).toBe("Photo Restoration");
  expect(first("captions for video")).toBe("Subtitle Generator");
  expect(first("summarize a lecture")).toBe("Video Summarizer");
  expect(first("cut pauses")).toBe("Silence Remover");
  expect(first("Calculate attendance")).toBe("Attendance Calculator");
  expect(first("Convert Word document")).toBe("Word to PDF");
  expect(first("combine pdf files")).toBe("Merge & Split PDF");
  expect(first("summarize text")).toBe("AI Text Summarizer");
  expect(first("write an email")).toBe("AI Writing Assistant");
  expect(first("translate to spanish")).toBe("AI Translator");
  expect(first("grammar check")).toBe("Grammar & Proofreading");
  expect(first("explain")).toBe("AI Explain & Learn");
  expect(searchTools("photos").length).toBeGreaterThan(1);
  expect(searchTools("zzzz")).toEqual([]);
  expect(searchTools("  ")).toEqual([]);
});

test("planned tools are never links", () => {
  const live = new Set(tools.map((tool) => tool.name));
  for (const result of searchTools("calculator image audio".split(" ")[1])) expect(Boolean(result.href)).toBe(live.has(result.name));
});

test("page ranges parse, reject and format", () => {
  expect(parsePageRanges("1-3, 5, 8-", 10)).toEqual({ ok: true, pages: [1, 2, 3, 5, 8, 9, 10], groups: [[1, 2, 3], [5], [8, 9, 10]] });
  expect(parsePageRanges("2, 1-3", 3)).toMatchObject({ ok: true, pages: [1, 2, 3] });
  for (const bad of ["", "0", "11", "3-1", "a", "1--3", "-", "1-99"]) expect(parsePageRanges(bad, 10).ok, bad).toBe(false);
  expect(formatPageRanges([5, 1, 2, 3, 9])).toBe("1-3, 5, 9");
});

test("images keep their proportions on every page size", () => {
  for (const format of ["a4", "letter", "fit"] as const) {
    const { page, box } = layoutImage({ width: 4000, height: 3000 }, { format, orientation: "auto", marginMm: 10 });
    expect(box.width / box.height).toBeCloseTo(4 / 3, 5);
    expect(page.width).toBeGreaterThan(page.height);
    expect(box.x + box.width).toBeLessThan(page.width);
  }
  expect(layoutImage({ width: 100, height: 60_000 }, { format: "fit", orientation: "auto", marginMm: 0 }).page.height).toBeLessThanOrEqual(14_400);
});

test("pagination never cuts an atom that fits on a page", () => {
  const lines = Array.from({ length: 100 }, (_, i) => ({ top: i * 15, bottom: i * 15 + 14 }));
  const slices = paginate(lines, 1500, 200, 200);
  for (const { top, bottom } of lines) {
    expect(slices.filter((slice) => top >= slice.start - 0.5 && bottom <= slice.end + 0.5)).toHaveLength(1);
  }
  // An oversized image still has to end up somewhere, and the loop has to finish.
  expect(paginate([{ top: 0, bottom: 950 }], 950, 200, 200).length).toBe(5);
  expect(paginate([], 0, 200, 200)).toHaveLength(1);
});

test("PNG predictors are reversed", () => {
  // Filters: Sub, Up, Average, Paeth. One byte per pixel, three pixels per row.
  const data = new Uint8Array([1, 1, 1, 1, 2, 1, 1, 1, 3, 1, 1, 1, 4, 1, 1, 1]);
  expect([...undoPngPredictor(data, 3, 1, 4)!]).toEqual([1, 2, 3, 2, 3, 4, 2, 3, 4, 3, 4, 5]);
  expect(undoPngPredictor(data.slice(0, 5), 3, 1, 4)).toBeNull();
});

test("fonts map to stand-ins", () => {
  expect(matchFamily("Calibri")).toEqual({ id: "carlito", exact: true });
  expect(matchFamily('"Times New Roman"')).toEqual({ id: "serif", exact: true });
  expect(matchFamily("Georgia")).toEqual({ id: "serif", exact: false });
  expect(matchFamily("Open Sans")).toEqual({ id: "carlito", exact: false });
  expect(parseFontName("ABCDEF+Calibri-BoldItalic")).toEqual({ family: "Calibri", bold: true, italic: true });
  expect(parseFontName("TimesNewRomanPSMT").family).toBe("Times New Roman");
  expect(parseFontName("Helvetica-Bold")).toEqual({ family: "Arial", bold: true, italic: false });
});

test("sizes read naturally", () => {
  expect([500, 1536, 5 * 1024 * 1024, 150 * 1024 * 1024].map(formatSize)).toEqual(["500 B", "1.5 KB", "5.0 MB", "150 MB"]);
});

test("captions are short, wrapped and written as valid SRT and VTT", () => {
  const text = "This is a long sentence that nobody could read on a single line, so it has to be divided into several captions that follow each other.";
  const captions = toCaptions([{ start: 10, end: 20, text }]);
  expect(captions.map((caption) => caption.text).join(" ")).toBe(text);
  expect(captions[0].start).toBe(10);
  expect(captions.at(-1)!.end).toBe(20);
  for (const caption of captions) expect(caption.text.length).toBeLessThan(90);
  expect(toSrt([{ start: 3661.5, end: 3663, text: "Hi" }])).toBe("1\n01:01:01,500 --> 01:01:03,000\nHi\n");
  expect(toVtt([{ start: 0, end: 1, text: "a <b> & c" }])).toBe("WEBVTT\n\n00:00:00.000 --> 00:00:01.000\na &lt;b&gt; &amp; c\n");
});

test("typed times are read in every usual form", () => {
  expect([parseClock("83.4"), parseClock("1:23,4"), parseClock("1:02:03"), parseClock("1:75"), parseClock("soon")]).toEqual([83.4, 83.4, 3723, null, null]);
  expect([clock(59.99), clock(3723)]).toEqual(["0:59", "1:02:03"]);
});

test("sentences are joined across captions and split inside them", () => {
  const sentences = toSentences([{ start: 0, end: 2, text: "It costs 3.5 euros" }, { start: 2, end: 4, text: "today. Dr. A. Smith agrees." }, { start: 9, end: 10, text: "no full stop" }, { start: 14, end: 15, text: "a new thought" }]);
  expect(sentences.map(({ text }) => text)[0]).toBe("It costs 3.5 euros today.");
  expect(sentences.at(-2)!.text).toBe("no full stop");
  expect(sentences.at(-1)!.start).toBe(14);
});

test("silences keep a margin, and what is left adds up", () => {
  const active = Array.from({ length: 100 }, (_, i) => i < 20 || (i >= 60 && i < 90)); // Tenths of a second
  const silences = findSilences(active, 0.1, 10, 0.8, 0.2);
  expect(silences.map(({ start, end }) => [+start.toFixed(1), +end.toFixed(1)])).toEqual([[2.2, 5.8], [9.2, 10]]);
  expect(keepOutside(silences, 10).map(({ start, end }) => [+start.toFixed(1), +end.toFixed(1)])).toEqual([[0, 2.2], [5.8, 9.2]]);
});

test("speech times snap to nearby pauses", () => {
  const voice = Array.from({ length: 200 }, (_, i) => (i > 90 && i < 130 ? 0 : 1)); // A pause from 2.9 to 4.2 seconds
  const [first, second] = snapToVoice([{ start: 0, end: 3.4, text: "a" }, { start: 4, end: 6, text: "b" }], voice);
  expect(first.end).toBeCloseTo(3.01, 1);
  expect(second.start).toBeCloseTo(4.11, 1);
});

test("speech that repeats itself is cut", () => {
  expect(cutRepetition([1, 2, 3, 4, 5])).toBeNull();
  expect(cutRepetition([9, 1, 2, 3, 4, 1, 2, 3, 4, 1, 2, 3, 4])).toBe(5);
});

test("dark legs that one model misses are filled in, and furniture is left out", () => {
  const size = 256;
  const area = (test: (x: number, y: number) => boolean) => Float32Array.from({ length: size * size }, (_, i) => (test(i % size, Math.floor(i / size)) ? 1 : 0));
  // A figure from row 30 to 230. The exact model stops at the hips and takes in a chair on the right.
  const front = area((x, y) => (x >= 100 && x < 150 && y >= 30 && y < 130) || (x >= 190 && x < 230 && y >= 100 && y < 230));
  const body = area((x, y) => x >= 100 && x < 150 && y >= 30 && y < 230);
  const at = (mask: Float32Array, x: number, y: number) => mask[y * size + x];

  const person = combine({ person: true, front, body }, "auto", size);
  expect(at(person, 125, 60)).toBe(1);
  expect(at(person, 125, 200)).toBeGreaterThan(0.95); // Leg
  expect(at(person, 102, 200)).toBeGreaterThan(0.9); // Edge of the leg
  expect(at(person, 210, 160)).toBe(0); // Chair
  expect(at(person, 60, 200)).toBe(0);
  expect(at(combine({ person: true, front, body }, "all", size), 210, 160)).toBe(1);
  // Something held stays, unless only people are wanted. A cushion that only the rough model sees is not added.
  const bag = (x: number, y: number) => x >= 150 && x < 180 && y >= 90 && y < 120;
  const cushion = (x: number, y: number) => x >= 10 && x < 50 && y >= 150 && y < 190;
  const withBag = { person: true, front: front.map((value, i) => (bag(i % size, Math.floor(i / size)) ? 1 : value)), body: body.map((value, i) => (cushion(i % size, Math.floor(i / size)) ? 1 : value)) };
  expect(at(combine(withBag, "auto", size), 170, 105)).toBeGreaterThan(0.95);
  expect(at(combine(withBag, "person", size), 172, 105)).toBeLessThan(0.05);
  expect(at(combine(withBag, "auto", size), 30, 170)).toBe(0);
  // A small gap in the rough answer leaves no hole in what the exact one is sure of, but real gaps stay open.
  const holed = area((x, y) => x >= 60 && x < 190 && y >= 30 && y < 230 && !(x >= 118 && x < 132 && y >= 70 && y < 84));
  const sure = area((x, y) => x >= 60 && x < 190 && y >= 30 && y < 230);
  expect(at(combine({ person: true, front: sure, body: holed }, "auto", size), 125, 77)).toBe(1);
  expect(at(combine({ person: true, front: holed, body: holed }, "auto", size), 125, 77)).toBeLessThan(0.05);
  // Without a person, nothing changes.
  expect(combine({ person: false, front, body: null }, "auto", size)).toEqual(front);
});

test("masks scale without shifting, and brush marks win", () => {
  const mask = Float32Array.from({ length: 64 * 64 }, (_, i) => (i % 64 < 32 ? 1 : 0));
  const touch = new Uint8ClampedArray(128 * 40 * 4);
  touch.set([0, 255, 0, 255], (10 * 128 + 100) * 4);
  touch.set([255, 0, 0, 255], (10 * 128 + 20) * 4);
  const alpha = refineMask(mask, 128, 40, { edge: 0.5, feather: 0 }, touch, 64);
  expect([alpha[60], alpha[67], alpha[10 * 128 + 100], alpha[10 * 128 + 20]]).toEqual([255, 0, 255, 0]);
  const soft = refineMask(mask, 128, 40, { edge: 0.5, feather: 12 }, undefined, 64);
  expect(soft[64]).toBeGreaterThan(90);
  expect(soft[64]).toBeLessThan(160);
  expect([soft[40], soft[90]]).toEqual([255, 0]);
  expect(Math.max(...blur(new Float32Array(100).fill(1), 10, 10, 3).map((value) => Math.abs(value - 1)))).toBeLessThan(1e-6);
});

test("outline colours come from the subject, not from the old background", () => {
  const alpha = Uint8ClampedArray.from({ length: 60 * 20 }, (_, i) => (i % 60 < 30 ? 255 : i % 60 < 32 ? 128 : 0));
  const pixels = Uint8ClampedArray.from({ length: 60 * 20 * 4 }, (_, i) => (i % 4 === 3 ? 255 : Math.floor(i / 4) % 60 < 30 ? [200, 40, 40][i % 4] : [40, 220, 40][i % 4]));
  const colours = subjectColours(pixels, alpha, 60, 20);
  expect([...colours.slice(31 * 4, 31 * 4 + 4)]).toEqual([200, 40, 40, 255]);
});

/** A picture from a rule, in the shape the browser gives. */
const picture = (width: number, height: number, colour: (x: number, y: number) => number[]) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set([...colour(i % width, Math.floor(i / width)), 255], i * 4);
  return { data, width, height } as ImageData;
};
const ALL: Settings = { strength: 100, damage: 100, noise: 100, sharpness: 0, light: 0, evenness: 0, colour: 0, mono: false, keepTone: true };
const mixed = (strips: Partial<Strips> & { original: Uint8ClampedArray }, tone: ReturnType<typeof measureTone>, settings: Partial<Settings>, width: number) => {
  const { original } = strips;
  const out = new Uint8ClampedArray(original.length);
  mixStrip({ repaired: original, worked: original, quiet: original, sharp: original, faces: new Uint8ClampedArray(original.length), ...strips }, tone, { ...ALL, ...settings }, { y: 0, width, height: original.length / 4 / width }, out);
  return out;
};

test("pieces cover a whole picture without gaps", () => {
  for (const length of [40, 256, 257, 300, 1000, 1234]) {
    const starts = pieceStarts(length, 256, 12);
    expect(starts[0]).toBe(0);
    if (length > 256) expect(starts.at(-1)).toBe(length - 256);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeLessThanOrEqual(256 - 24);
  }
  expect([-2, -1, 0, 4, 5, 6].map((at) => mirror(at, 5))).toEqual([2, 1, 0, 4, 3, 2]);
});

test("sepia is recognised and kept, and real colours are not mistaken for it", () => {
  const sepia = picture(64, 64, (x, y) => { const v = 90 + ((x + y) % 64); return [v + 16, v, v - 22]; });
  const tone = measureTone(sepia);
  expect(tone.mono).toBe(true);
  expect(measureTone(picture(64, 64, (x) => (x < 32 ? [200, 60, 60] : [60, 90, 200]))).mono).toBe(false);
  // Muted colours, as in early colour photographs, are colours.
  expect(measureTone(picture(64, 64, (x, y) => { const v = 60 + ((x + y) % 64); return x % 32 < 16 ? [v + 14, v, v - 18] : [v - 2, v + 4, v - 4]; })).mono).toBe(false);
  const lit = mixed({ original: sepia.data }, tone, { mono: true, light: 100, colour: 100 }, 64);
  const spread = (data: Uint8ClampedArray) => { const reds = data.filter((_, i) => i % 4 === 0); return Math.max(...reds) - Math.min(...reds); };
  expect(spread(lit)).toBeGreaterThan(spread(sepia.data) * 1.5);
  expect(lit[2000 * 4] - lit[2000 * 4 + 2]).toBeGreaterThan(30); // Still brown
  const grey = mixed({ original: sepia.data }, tone, { mono: true, keepTone: false }, 64);
  expect(Math.abs(grey[2000 * 4] - grey[2000 * 4 + 2])).toBeLessThanOrEqual(1);
  // A coloured stain is evened out without losing what lies under it.
  const stained = picture(64, 64, (x, y) => { const v = 90 + ((x + y) % 64); return x === 5 && y < 9 ? [v + 40, v + 4, v - 70] : [v + 16, v, v - 22]; });
  const clean = mixed({ original: stained.data }, measureTone(stained), { mono: true, colour: 100 }, 64);
  expect(clean[5 * 4] - clean[5 * 4 + 2]).toBeLessThan(50);
});

test("settings at zero give back the original, and strength leaves the repair alone", () => {
  const original = picture(32, 32, (x, y) => [(x * 7) % 256, (y * 5) % 256, 90]).data;
  const other = original.map((value, i) => (i % 4 === 3 ? 255 : value + 30));
  const tone = measureTone({ data: original, width: 32, height: 32 } as ImageData);
  expect(mixed({ original, repaired: other, worked: other, quiet: original, sharp: other }, tone, { damage: 0, strength: 0, sharpness: 80, light: 90, colour: 90, evenness: 50 }, 32)).toEqual(original);
  expect(mixed({ original, repaired: other, worked: other, quiet: original, sharp: other }, tone, { strength: 0 }, 32)).toEqual(other);
  // Faces get half the sharpening.
  const flat = picture(8, 8, (x) => [100 + x * 9, 60, 200 - x * 9]).data;
  const crisp = flat.map((value, i) => (i % 4 === 3 ? 255 : value + 20));
  const faces = new Uint8ClampedArray(flat.length).map((_, i) => (i % 4 === 3 && i < 4 * 8 ? 255 : 0));
  const out = mixed({ original: flat, sharp: crisp, faces }, measureTone({ data: flat, width: 8, height: 8 } as ImageData), { sharpness: 100 }, 8);
  expect([out[0] - flat[0], out[4 * 40] - flat[4 * 40]]).toEqual([10, 20]);
});

test("noise reduction is suggested from the grain that is there", () => {
  const flat = picture(64, 64, () => [120, 120, 120]).data;
  const grainy = (amount: number) => flat.map((value, i) => (i % 4 === 3 ? 255 : value + (Math.floor(i / 4) % 7 < 4 ? amount : -amount)));
  expect(suggestNoise(flat, flat)).toBe(20);
  expect(suggestNoise(grainy(3), flat)).toBeGreaterThan(suggestNoise(grainy(1), flat));
  expect(suggestNoise(grainy(30), flat)).toBe(90);
});

test("an eye that is mostly gone is left as it was, a scratched one is repaired", () => {
  const map = (covered: (x: number, y: number) => boolean) => ({ width: 200, height: 200, values: Uint8Array.from({ length: 40000 }, (_, i) => (covered(i % 200, Math.floor(i / 200)) ? 250 : 0)) });
  const faces = [{ x: 0.2, y: 0.2, width: 0.6, height: 0.6, features: [{ x: 0.35, y: 0.4, radius: 0.06 }, { x: 0.65, y: 0.4, radius: 0.06 }, { x: 0.5, y: 0.7, radius: 0.08 }] }];
  const gone = pickDamage(map((x, y) => Math.hypot(x - 70, y - 80) < 30), 0.6);
  expect(gone[80 * 200 + 70]).toBe(1);
  expect(spareLostFeatures(gone, 200, 200, faces)).toBe(1);
  expect(gone[80 * 200 + 70]).toBe(0);
  expect(gone[80 * 200 + 92]).toBe(1); // The skin beside it is still repaired
  const scratched = pickDamage(map((_, y) => y === 80), 0.6);
  expect(spareLostFeatures(scratched, 200, 200, faces)).toBe(0);
  expect(scratched[80 * 200 + 70]).toBe(1);
  expect(pickDamage(map(() => true), 0).some(Boolean)).toBe(false);
  // Marks have a margin, except on a face.
  const line = pickDamage(map((_, y) => y === 80), 0.6, faces);
  expect([line[81 * 200 + 10], line[81 * 200 + 100], line[80 * 200 + 100]]).toEqual([1, 0, 1]);
});
