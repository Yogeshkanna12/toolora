import { expect, test } from "@playwright/test";
import { tools } from "../src/config/tools";
import { layoutImage } from "../src/features/pdf/converters/jpg-to-pdf";
import { undoPngPredictor } from "../src/features/pdf/compression/streams";
import { parseFontName } from "../src/features/pdf/pdf-to-word/read";
import { formatPageRanges, parsePageRanges } from "../src/features/pdf/utils/page-ranges";
import { matchFamily } from "../src/features/pdf/word-to-pdf/fonts";
import { paginate } from "../src/features/pdf/word-to-pdf/paginate";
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
