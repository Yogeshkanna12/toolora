import { expect, test } from "@playwright/test";
import { tools } from "../src/config/tools";
import { layoutImage } from "../src/features/pdf/converters/jpg-to-pdf";
import { undoPngPredictor } from "../src/features/pdf/compression/streams";
import { parseFontName } from "../src/features/pdf/pdf-to-word/read";
import { formatPageRanges, parsePageRanges } from "../src/features/pdf/utils/page-ranges";
import { matchFamily } from "../src/features/pdf/word-to-pdf/fonts";
import { paginate } from "../src/features/pdf/word-to-pdf/paginate";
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
