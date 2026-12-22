import { throwIfAborted, ToolError, yieldToBrowser } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { loadPdfLib, savePdf } from "../utils/pdf-lib";
import { extract, type Extracted } from "./extract";
import type { Face } from "./fonts";
import { createLayoutFrame } from "./frame";
import { normalise } from "./normalise";
import { paginate, type Slice } from "./paginate";
import { PAGE_COUNT, PAGE_NUMBER, prepareDocx } from "./prepare";
import { PageWriter } from "./write";

export interface WordToPdfResult {
  blob: Blob;
  pages: number;
  notes: string[];
}

const POINTS = 72 / 96;

/** The parts of one rendered section, measured before anything is drawn. */
interface SectionLayout {
  section: HTMLElement;
  header: Element | null;
  footer: Element | null;
  width: number;
  height: number;
  /** Distance from the page top to the body text, and from its end to the page top. */
  bodyTop: number;
  bodyBottom: number;
}

function measure(section: HTMLElement): SectionLayout {
  const box = section.getBoundingClientRect();
  const style = getComputedStyle(section);
  const header = section.querySelector(":scope > header");
  const footer = section.querySelector(":scope > footer");
  const height = parseFloat(style.minHeight) || 1056;
  const bodyTop = Math.max(parseFloat(style.paddingTop), header ? header.getBoundingClientRect().bottom - box.top : 0);
  const footerSpace = footer ? box.bottom - footer.getBoundingClientRect().top : 0;
  const bodyBottom = height - Math.max(parseFloat(style.paddingBottom), footerSpace);
  // A header and footer that fill the page would leave nothing for the text.
  const usable = bodyBottom - bodyTop > 72;
  return { section, header, footer, width: box.width, height, bodyTop: usable ? bodyTop : 72, bodyBottom: usable ? bodyBottom : height - 72 };
}

/** Text nodes that hold a page number placeholder, with their original text. */
function placeholders(root: Element | null): { node: Text; text: string }[] {
  if (!root) return [];
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const found: { node: Text; text: string }[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.data.includes(PAGE_NUMBER) || node.data.includes(PAGE_COUNT)) found.push({ node, text: node.data });
  }
  return found;
}

export async function wordToPdf(file: File, { report, signal }: TaskContext): Promise<WordToPdfResult> {
  report("Reading the document");
  const [{ renderAsync }, { PDFDocument }] = await Promise.all([import("docx-preview"), loadPdfLib()]);
  const prepared = await prepareDocx(file).catch(() => {
    throw new ToolError("This Word document is damaged and could not be read. Try opening it in Word and saving a new copy.");
  });
  throwIfAborted(signal);

  const { frame, dispose } = await createLayoutFrame();
  try {
    report("Laying out pages");
    const render = async (data: Blob) => {
      const body = frame.createElement("div");
      const styles = frame.createElement("div");
      await renderAsync(data, body, styles, {
        className: "docx",
        inWrapper: false,
        breakPages: true,
        ignoreLastRenderedPageBreak: false,
        ignoreFonts: true,
        useBase64URL: true,
        renderAltChunks: false,
        renderComments: false,
        renderChanges: false,
        experimental: false,
      }).catch(() => {
        throw new ToolError("This Word document could not be laid out. It may be damaged, or use features this tool does not support.");
      });
      // Both renders share one stylesheet: they come from the same document.
      if (!frame.head.querySelector("[data-docx]")) {
        for (const style of styles.querySelectorAll("style")) {
          style.dataset.docx = "";
          frame.head.append(style);
        }
      }
      frame.body.append(body);
      return body;
    };

    const main = await render(prepared.data);
    const later = prepared.continuation ? await render(prepared.continuation) : null;
    throwIfAborted(signal);
    await yieldToBrowser();
    const { faces, substituted } = await normalise(frame, prepared);
    await frame.fonts.ready;

    const layouts = [...main.querySelectorAll<HTMLElement>(":scope > section")].map(measure);
    if (!layouts.length) throw new ToolError("This Word document has no content to convert.");
    const continuations = later ? [...later.querySelectorAll<HTMLElement>(":scope > section")].map(measure) : [];

    // First pass: read the body of every section and decide where pages end.
    let unreadableImages = 0;
    const planned: { layout: SectionLayout; next: SectionLayout; body: Extracted; slices: Slice[] }[] = [];
    for (const [index, layout] of layouts.entries()) {
      throwIfAborted(signal);
      const next = continuations.length === layouts.length ? continuations[index] : layout;
      const parts = [...layout.section.children].filter((element) => element !== layout.header && element !== layout.footer);
      if (!parts.length) continue;
      const boxes = parts.map((element) => element.getBoundingClientRect());
      const top = Math.min(...boxes.map((box) => box.top));
      const bottom = Math.max(...boxes.map((box) => box.bottom));
      const firstHeight = layout.bodyBottom - layout.bodyTop;
      const nextHeight = next.bodyBottom - next.bodyTop;
      const body = extract(parts, { x: layout.section.getBoundingClientRect().left, y: top }, faces, Math.min(firstHeight, nextHeight));
      unreadableImages += body.unreadableImages;
      planned.push({ layout, next, body, slices: paginate(body.atoms, bottom - top, firstHeight, nextHeight) });
      await yieldToBrowser();
    }

    // Second pass: the page count is known, so headers and footers can be filled in.
    const total = planned.reduce((sum, plan) => sum + plan.slices.length, 0);
    const pdf = await PDFDocument.create();
    const writer = await PageWriter.create(pdf, faces);
    let number = 0;
    for (const { layout, next, body, slices } of planned) {
      for (const [index, slice] of slices.entries()) {
        throwIfAborted(signal);
        report(`Writing page ${number + 1} of ${total}`, number / total);
        number += 1;
        const current = index ? next : layout;
        const page = pdf.addPage([current.width * POINTS, current.height * POINTS]);
        for (const part of [current.header, current.footer]) {
          if (part) await drawFixedPart(writer, page, part, current, faces, number, total);
        }
        await writer.draw(page, body.items, { offsetX: 0, offsetY: current.bodyTop - slice.start, from: index ? slice.start : -Infinity, to: slice.end });
        await yieldToBrowser();
      }
    }

    report("Embedding fonts");
    const notes = [...prepared.notes];
    if (substituted.length) {
      const names = substituted.slice(0, 4).join(", ") + (substituted.length > 4 ? " and others" : "");
      notes.push(`${names} ${substituted.length === 1 ? "is" : "are"} not available here, so a similar free font was used. Line breaks may differ.`);
    }
    if (writer.rasterised) notes.push("Some characters are not in our fonts, so they were drawn as sharp images. They look right but cannot be selected.");
    if (unreadableImages) notes.push(`${unreadableImages === 1 ? "One picture uses" : `${unreadableImages} pictures use`} a format browsers cannot display, such as EMF or WMF, and ${unreadableImages === 1 ? "was" : "were"} left out.`);
    return { blob: await savePdf(pdf), pages: total, notes };
  } finally {
    dispose();
  }
}

async function drawFixedPart(
  writer: PageWriter,
  page: Parameters<PageWriter["draw"]>[0],
  part: Element,
  layout: SectionLayout,
  faces: Map<string, Face>,
  number: number,
  total: number,
): Promise<void> {
  const fields = placeholders(part);
  for (const { node, text } of fields) {
    node.data = text.replaceAll(PAGE_NUMBER, String(number)).replaceAll(PAGE_COUNT, String(total));
  }
  const box = layout.section.getBoundingClientRect();
  const isFooter = part === layout.footer;
  // The rendered section may be many pages tall; footers hang from its bottom edge.
  const origin = { x: box.left, y: isFooter ? box.bottom - layout.height : box.top };
  const { items } = extract([part], origin, faces, layout.height);
  for (const { node, text } of fields) node.data = text;
  await writer.draw(page, items, { offsetX: 0, offsetY: 0, from: -Infinity, to: Infinity });
}

