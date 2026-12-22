import type { Fragment, PageContent, PageImage } from "./read";

/** Turns positioned text into paragraphs, tables and columns. Pure functions, no PDF or DOCX types. */

export interface Run {
  text: string;
  size: number;
  font: string;
  bold: boolean;
  italic: boolean;
}

/** Text on one line without a large gap in it. */
interface Segment {
  x: number;
  right: number;
  fragments: Fragment[];
}

interface Line {
  x: number;
  right: number;
  baseline: number;
  size: number;
  segments: Segment[];
  rtl: boolean;
}

export type Alignment = "left" | "center" | "right" | "justify";

export interface Paragraph {
  kind: "paragraph";
  runs: Run[];
  align: Alignment;
  /** 1 to 3 for headings. */
  heading: number | null;
  bullet: boolean;
  indent: number;
  firstLine: number;
  /** Positions of tab stops from the left margin; tab characters are in the runs. */
  tabs: number[];
  before: number;
  lineHeight: number;
  lineCount: number;
  rtl: boolean;
  top: number;
}

export interface TableBlock {
  kind: "table";
  columns: number[];
  indent: number;
  rowHeight: number;
  rows: Run[][][];
  before: number;
  top: number;
}

export interface ImageBlock {
  kind: "image";
  image: PageImage;
  align: Alignment;
  before: number;
  top: number;
}

export type Block = Paragraph | TableBlock | ImageBlock;

export interface Region {
  columns: Block[][];
  /** Space between two columns, in points. */
  gap: number;
  /** Space between this region and the one above it. */
  before: number;
}

export interface PageStructure {
  width: number;
  height: number;
  margins: { top: number; right: number; bottom: number; left: number };
  regions: Region[];
}

const BULLET = /^\s*[•◦▪▫●○■□‣⁃∙·➢►✓✔\uf0b7\uf0a7]\s*/;
const NUMBERED = /^\s*(\(?\d{1,3}[.)]|\(?[a-zA-Z][.)]|[ivx]{1,5}[.)])\s+/;

const MARKER_ONLY = /^([•◦▪▫●○■□‣⁃∙·➢►✓✔\uf0b7\uf0a7]|\(?\d{1,3}[.)])$/;

// --- Lines ----------------------------------------------------------------------

function buildLines(fragments: Fragment[]): Line[] {
  const rows: Fragment[][] = [];
  for (const fragment of [...fragments].sort((a, b) => a.baseline - b.baseline || a.x - b.x)) {
    // Superscripts and subscripts sit off the baseline but overlap the line.
    const row = rows.findLast((known) => {
      const anchor = known.reduce((max, item) => (item.size > max.size ? item : max));
      return Math.abs(anchor.baseline - fragment.baseline) < Math.max(anchor.size, fragment.size) * 0.4;
    });
    if (row) row.push(fragment);
    else rows.push([fragment]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    const main = row.reduce((max, item) => (item.size > max.size ? item : max));
    const segments: Segment[] = [];
    for (const fragment of row) {
      const last = segments.at(-1);
      // The gap after a bullet or number is part of the list, not a column.
      const afterMarker = segments.length === 1 && last && MARKER_ONLY.test(last.fragments.map((item) => item.text).join("").trim());
      const limit = main.size * (afterMarker ? 4 : 1.1);
      if (last && fragment.x - last.right < limit) {
        last.fragments.push(fragment);
        last.right = Math.max(last.right, fragment.right);
      } else segments.push({ x: fragment.x, right: fragment.right, fragments: [fragment] });
    }
    return {
      x: row[0].x,
      right: Math.max(...row.map((item) => item.right)),
      baseline: main.baseline,
      size: main.size,
      segments,
      rtl: row.filter((item) => item.rtl).length > row.length / 2,
    };
  }).sort((a, b) => a.baseline - b.baseline);
}

function toRuns(segment: Segment, rtl: boolean): Run[] {
  const runs: Run[] = [];
  let previous: Fragment | null = null;
  for (const fragment of rtl ? [...segment.fragments].reverse() : segment.fragments) {
    const gap = previous ? (rtl ? previous.x - fragment.right : fragment.x - previous.right) : 0;
    const last = runs.at(-1);
    const joined = last && !/\s$/.test(last.text) && !/^\s/.test(fragment.text) && gap > fragment.size * 0.12;
    pushRun(runs, { text: (joined ? " " : "") + fragment.text, size: Math.round(fragment.size * 2) / 2, font: fragment.font, bold: fragment.bold, italic: fragment.italic });
    previous = fragment;
  }
  return runs;
}

function pushRun(runs: Run[], run: Run): void {
  const last = runs.at(-1);
  if (last && last.size === run.size && last.font === run.font && last.bold === run.bold && last.italic === run.italic) last.text += run.text;
  else runs.push({ ...run });
}

const plainText = (runs: Run[]) => runs.map((run) => run.text).join("");

// --- Columns ----------------------------------------------------------------------

interface Band {
  lines: Fragment[][];
  gap: number;
}

/**
 * Looks for a two-column layout: a vertical gutter with well-filled text on
 * both sides. Tables also have gutters, but their cells rarely fill the width.
 */
function splitColumns(fragments: Fragment[], left: number, right: number): Band[] {
  const lines = buildLines(fragments);
  const whole = [{ lines: [fragments], gap: 0 }];
  if (lines.length < 8) return whole;
  const crosses = (line: Line, x: number) => line.segments.some((segment) => segment.x < x - 1 && segment.right > x + 1);
  let gutter = 0;
  let fewest = Infinity;
  for (let x = left + (right - left) * 0.35; x <= left + (right - left) * 0.65; x += 2) {
    const count = lines.filter((line) => crosses(line, x)).length;
    if (count < fewest) {
      fewest = count;
      gutter = x;
    }
  }
  if (fewest > lines.length * 0.6) return whole;

  const bands: { split: boolean; lines: Line[] }[] = [];
  for (const line of lines) {
    const split = !crosses(line, gutter);
    const last = bands.at(-1);
    if (last?.split === split) last.lines.push(line);
    else bands.push({ split, lines: [line] });
  }
  const result: Band[] = [];
  let found = false;
  for (const band of bands) {
    const parts = band.lines.flatMap((line) => line.segments.flatMap((segment) => segment.fragments));
    const sides = [parts.filter((item) => item.right <= gutter + 1), parts.filter((item) => item.right > gutter + 1)];
    const isColumns = band.split && sides.every((side) => {
      const sideLines = buildLines(side);
      if (sideLines.length < 5) return false;
      const start = Math.min(...sideLines.map((line) => line.x));
      const end = Math.max(...sideLines.map((line) => line.right));
      const fill = sideLines.reduce((sum, line) => sum + (line.right - line.x), 0) / sideLines.length / (end - start);
      return fill > 0.62 && end - start > (right - left) * 0.25;
    });
    if (isColumns) {
      found = true;
      const gap = Math.min(...sides[1].map((item) => item.x)) - Math.max(...sides[0].map((item) => item.right));
      result.push({ lines: sides, gap: Math.max(gap, 12) });
    } else {
      const last = result.at(-1);
      if (last && last.lines.length === 1) last.lines[0].push(...parts);
      else result.push({ lines: [parts], gap: 0 });
    }
  }
  return found ? result : whole;
}

// --- Tables ------------------------------------------------------------------------

interface TableMatch {
  columns: { x: number; right: number }[];
  cells: Segment[][][];
}

/** Rows of separate segments that line up under each other become a table. */
function matchTable(lines: Line[]): TableMatch | null {
  if (lines.length < 3) return null;
  const spans = lines.flatMap((line) => line.segments.map(({ x, right }) => ({ x, right }))).sort((a, b) => a.x - b.x);
  const columns: { x: number; right: number }[] = [];
  for (const span of spans) {
    const last = columns.at(-1);
    if (last && span.x < last.right + 2) last.right = Math.max(last.right, span.right);
    else columns.push({ ...span });
  }
  if (columns.length < 2) return null;
  const cells = lines.map((line) => {
    const row: Segment[][] = columns.map(() => []);
    for (const segment of line.segments) row[columns.findIndex((column) => segment.x < column.right + 1)]?.push(segment);
    return row;
  });
  const filled = cells.flat().filter((cell) => cell.length).length;
  return filled >= cells.length * columns.length * 0.6 ? { columns, cells } : null;
}

// --- Paragraphs -----------------------------------------------------------------------

interface Context {
  bodySize: number;
  headingSizes: number[];
}

function buildBlocks(fragments: Fragment[], images: PageImage[], context: Context, { left, right }: { left: number; right: number }): Block[] {
  const lines = buildLines(fragments);
  const width = right - left;
  const blocks: Block[] = [];

  for (let index = 0; index < lines.length; ) {
    // Tables first: a run of consecutive lines that each have several segments.
    let end = index;
    while (end < lines.length && lines[end].segments.length > 1 && (end === index || lines[end].baseline - lines[end - 1].baseline < lines[end].size * 4)) end++;
    const table = matchTable(lines.slice(index, end));
    if (table) {
      const { columns, cells } = table;
      const widths = columns.map((column, i) => (i + 1 < columns.length ? columns[i + 1].x - column.x : Math.min(column.right + 24, right + 6) - column.x));
      const rowHeight = (lines[end - 1].baseline - lines[index].baseline) / (end - index - 1);
      blocks.push({
        kind: "table",
        columns: widths.map((value) => Math.max(value, 18)),
        indent: columns[0].x - left,
        rowHeight,
        rows: cells.map((row) => row.map((cell) => cell.flatMap((segment) => toRuns(segment, false)))),
        before: 0,
        top: lines[index].baseline - lines[index].size,
      });
      index = end;
      continue;
    }

    const group = [lines[index]];
    let next = index + 1;
    while (next < lines.length && continues(group, lines[next], lines[next + 1], left, right)) group.push(lines[next++]);
    blocks.push(toParagraph(group, left, right, context));
    index = next;
  }

  for (const image of images) {
    const spaceLeft = image.x - left;
    const spaceRight = right - image.x - image.width;
    const align = spaceLeft > width * 0.05 && Math.abs(spaceLeft - spaceRight) < width * 0.08 ? "center" : spaceLeft > width * 0.3 && spaceRight < width * 0.05 ? "right" : "left";
    blocks.push({ kind: "image", image, align, before: 0, top: image.y });
  }
  blocks.sort((a, b) => a.top - b.top);
  return blocks;
}

const lineText = (line: Line) => line.segments.flatMap((segment) => segment.fragments.map((item) => item.text)).join(" ");

/** Decides whether `line` belongs to the same paragraph as the lines before it. */
function continues(group: Line[], line: Line, after: Line | undefined, left: number, right: number): boolean {
  const previous = group.at(-1)!;
  if (previous.segments.length > 1 || line.segments.length > 1) return false;
  if (Math.abs(line.size - previous.size) > previous.size * 0.08) return false;
  const leading = line.baseline - previous.baseline;
  if (leading > previous.size * 2.1) return false;
  if (group.length > 1 && leading > (previous.baseline - group.at(-2)!.baseline) * 1.25) return false;
  // One gap alone says little, so compare it with the gap that follows.
  if (group.length === 1 && after && after.segments.length === 1 && Math.abs(after.size - line.size) < 0.5) {
    const following = after.baseline - line.baseline;
    if (following > 0 && leading > following * 1.25) return false;
  }
  const text = lineText(line);
  if (BULLET.test(text) || NUMBERED.test(text)) return false;
  const allBold = (item: Line) => item.segments.every((segment) => segment.fragments.every((fragment) => fragment.bold));
  if (allBold(previous) !== allBold(line) && (allBold(previous) || allBold(line)) && group.length === 1 && previous.right < right - (right - left) * 0.25) return false;

  const width = right - left;
  const centred = (item: Line) => item.x - left > width * 0.04 && Math.abs(item.x - left - (right - item.right)) < width * 0.03;
  if (centred(previous) && centred(line)) return true;
  if (line.rtl) return right - previous.right < width * 0.05;

  // The strongest signal: would the next word have fitted on the previous line?
  const firstWord = text.trim().split(/\s/)[0];
  const averageCharacter = (line.right - line.x) / Math.max(text.length, 1);
  if (previous.right + (firstWord.length + 1) * averageCharacter < right - width * 0.03) return false;
  // A new indent opens a new paragraph, except after a hanging first line.
  const isListItem = BULLET.test(lineText(group[0])) || NUMBERED.test(lineText(group[0]));
  const bodyX = group.length > 1 ? group[1].x : null;
  if (bodyX !== null && Math.abs(line.x - bodyX) > line.size) return false;
  if (bodyX === null && !isListItem && line.x - previous.x > line.size * 0.8) return false;
  return true;
}

function toParagraph(lines: Line[], left: number, right: number, { bodySize, headingSizes }: Context): Paragraph {
  const first = lines[0];
  const width = right - left;
  const tabs: number[] = [];
  let runs: Run[] = [];
  for (const line of lines) {
    const segments = line.rtl ? [...line.segments].reverse() : line.segments;
    segments.forEach((segment, position) => {
      const own = toRuns(segment, line.rtl);
      if (!own.length) return;
      if (position > 0) {
        own[0].text = `\t${own[0].text.trimStart()}`;
        tabs.push(segment.x - left);
      } else if (runs.length && !/\s$/.test(runs.at(-1)!.text) && !/[-\u00ad]$/.test(runs.at(-1)!.text)) {
        own[0].text = ` ${own[0].text.trimStart()}`;
      }
      own.forEach((run) => pushRun(runs, run));
    });
  }

  const startX = Math.min(...lines.map((line) => line.x));
  const spaceLeft = startX - left;
  const spaceRight = right - Math.max(...lines.map((line) => line.right));
  const single = lines.length === 1;
  let align: Alignment = "left";
  const isCentred = lines.every((line) => Math.abs(line.x - left - (right - line.right)) < width * 0.03);
  if (isCentred && (spaceLeft > width * 0.04 || (!single && Math.max(...lines.map((line) => line.x)) - startX > width * 0.03))) align = "center";
  else if (spaceLeft > width * 0.35 && spaceRight < width * 0.02) align = "right";
  else if (lines.length > 2 && lines.slice(0, -1).every((line) => right - line.right < 2)) align = "justify";

  const text = plainText(runs);
  const bullet = align !== "center" && BULLET.test(text);
  if (bullet) runs = stripStart(runs, BULLET.exec(text)![0].length);

  const leading = single ? first.size * 1.2 : (lines.at(-1)!.baseline - first.baseline) / (lines.length - 1);
  const isShort = lines.length <= 3 && text.length < 200;
  const level = headingSizes.findIndex((size) => Math.abs(size - first.size) < 0.6);
  const bodyX = lines.length > 1 ? Math.min(...lines.slice(1).map((line) => line.x)) : first.x;
  const flows = align === "left" || align === "justify";
  return {
    kind: "paragraph",
    runs,
    align,
    heading: isShort && !bullet && level >= 0 && first.size > bodySize * 1.12 ? level + 1 : null,
    bullet,
    indent: flows ? Math.max(0, bodyX - left) : 0,
    firstLine: flows && !bullet ? first.x - bodyX : 0,
    tabs,
    before: 0,
    lineHeight: leading,
    lineCount: lines.length,
    rtl: first.rtl,
    top: first.baseline - first.size,
  };
}

function stripStart(runs: Run[], count: number): Run[] {
  const result: Run[] = [];
  for (const run of runs) {
    const cut = Math.min(count, run.text.length);
    count -= cut;
    if (cut < run.text.length) result.push({ ...run, text: run.text.slice(cut) });
  }
  return result;
}

// --- Document ------------------------------------------------------------------------------

/** Body text is the most common size; headings are the clearly larger ones. */
function measureSizes(pages: PageContent[]): Context {
  const weights = new Map<number, number>();
  for (const { fragments } of pages) {
    for (const { size, text } of fragments) {
      const rounded = Math.round(size * 2) / 2;
      weights.set(rounded, (weights.get(rounded) ?? 0) + text.length);
    }
  }
  const bodySize = [...weights].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 11;
  const headingSizes = [...weights.keys()].filter((size) => size > bodySize * 1.12).sort((a, b) => b - a).slice(0, 3);
  return { bodySize, headingSizes };
}

const bottomOf = (block: Block): number => {
  if (block.kind === "image") return block.top + block.image.height;
  if (block.kind === "table") return block.top + block.rows.length * block.rowHeight;
  return block.top + block.lineHeight * block.lineCount;
};

const clampGap = (value: number, max: number) => Math.min(Math.max(value, 0), max);

export function structurePages(pages: PageContent[]): PageStructure[] {
  const context = measureSizes(pages);
  return pages.map((page) => {
    // A page-sized picture behind real text is a scan or a backdrop, not content.
    const images = page.fragments.length ? page.images.filter((image) => image.width * image.height < page.width * page.height * 0.85) : page.images;
    const xs = [...page.fragments.map((item) => item.x), ...images.map((image) => image.x)];
    const rights = [...page.fragments.map((item) => item.right), ...images.map((image) => image.x + image.width)];
    const tops = [...page.fragments.map((item) => item.baseline - item.size), ...images.map((image) => image.y)];
    const bottoms = [...page.fragments.map((item) => item.baseline), ...images.map((image) => image.y + image.height)];
    const clamp = (value: number, max: number) => Math.min(Math.max(value, 18), max);
    const left = xs.length ? Math.min(...xs) : 72;
    const right = rights.length ? Math.max(...rights) : page.width - 72;
    const top = tops.length ? Math.min(...tops) : 72;
    const bottom = bottoms.length ? Math.max(...bottoms) : page.height - 72;

    const bands = page.fragments.length ? splitColumns(page.fragments, left, right) : [{ lines: [[]], gap: 0 }];
    const remaining = new Set(images);
    const regions = bands.map((band, bandIndex): Region => {
      const bandBottom = Math.max(...band.lines.flat().map((item) => item.baseline), 0);
      const isLast = bandIndex === bands.length - 1;
      const columns = band.lines.map((column, columnIndex) => {
        const columnRight = Math.max(...column.map((item) => item.right));
        // Alignment is judged against the page, or against the column when there are two.
        const bounds = band.lines.length > 1 ? { left: Math.min(...column.map((item) => item.x)), right: columnRight } : { left, right };
        const own = [...remaining].filter((image) => (isLast || image.y < bandBottom) && (columnIndex === band.lines.length - 1 || image.x < columnRight));
        own.forEach((image) => remaining.delete(image));
        return column.length || own.length ? buildBlocks(column, own, context, bounds) : [];
      });
      return { columns, gap: band.gap, before: 0 };
    });

    // Vertical gaps on the page become space before each paragraph.
    let regionBottom: number | null = null;
    for (const region of regions) {
      const firstTop = Math.min(...region.columns.flatMap((blocks) => blocks.slice(0, 1).map((block) => block.top)));
      region.before = regionBottom === null || !Number.isFinite(firstTop) ? 0 : clampGap(firstTop - regionBottom, 120);
      for (const blocks of region.columns) {
        for (let i = 1; i < blocks.length; i++) blocks[i].before = clampGap(blocks[i].top - bottomOf(blocks[i - 1]), 60);
        if (blocks.length) regionBottom = Math.max(regionBottom ?? 0, bottomOf(blocks.at(-1)!));
      }
    }
    return {
      width: page.width,
      height: page.height,
      margins: {
        left: clamp(left, page.width / 3),
        right: clamp(page.width - right, page.width / 3),
        top: clamp(top, page.height / 2),
        // Leave slack: Word's line metrics differ slightly from the PDF's.
        bottom: clamp((page.height - bottom) * 0.6, 54),
      },
      regions,
    };
  });
}

