import JSZip from "jszip";

/**
 * Rewrites parts of a DOCX before it is laid out, so that features docx-preview
 * drops or simplifies survive: tab stops, page numbers, simple fields, text
 * boxes, "new page" sections and spacing between same-style paragraphs.
 */

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const MC = "http://schemas.openxmlformats.org/markup-compatibility/2006";

/** Private-use characters that stand for a page number until a page is written. */
export const PAGE_NUMBER = "\uE001";
export const PAGE_COUNT = "\uE002";
export const TAB_CHAR = 0xe010;
/** Tabs travel through the renderer as a symbol whose font name carries an index. */
export const TAB_FONT = "et-tab-";

export interface TabStop {
  /** Distance from the text margin, in points. */
  position: number;
  align: "left" | "center" | "right";
  leader: string | null;
}

export interface PreparedDocx {
  data: Blob;
  /** Same document without "different first page"; supplies headers for later pages. */
  continuation: Blob | null;
  /** Explicit tab stops for each paragraph that uses tabs. */
  tabStops: TabStop[][];
  /** Spacing of the automatic tab stops, in points. */
  defaultTab: number;
  notes: string[];
}

const all = (root: Document | Element, tag: string) => [...root.getElementsByTagNameNS(W, tag)];
const child = (element: Element | null | undefined, tag: string) =>
  [...(element?.children ?? [])].find((node) => node.namespaceURI === W && node.localName === tag) ?? null;
const attr = (element: Element | null | undefined, name: string) => element?.getAttributeNS(W, name) ?? null;
const isOn = (element: Element | null) => Boolean(element) && !["0", "false", "off"].includes(attr(element, "val") ?? "1");

function make(document: Document, tag: string, attributes: Record<string, string> = {}): Element {
  const element = document.createElementNS(W, `w:${tag}`);
  for (const [key, value] of Object.entries(attributes)) element.setAttributeNS(W, `w:${key}`, value);
  return element;
}

/** Property elements have a fixed order; pPr must come first and pStyle first inside it. */
function properties(paragraph: Element): Element {
  let element = child(paragraph, "pPr");
  if (!element) {
    element = make(paragraph.ownerDocument, "pPr");
    paragraph.prepend(element);
  }
  return element;
}

const unwrap = (element: Element) => element.replaceWith(...element.childNodes);

export async function prepareDocx(file: Blob): Promise<PreparedDocx> {
  const zip = await JSZip.loadAsync(file);
  const parse = async (path: string) => {
    const text = await zip.file(path)?.async("string");
    if (!text) return null;
    const document = new DOMParser().parseFromString(text, "application/xml");
    return document.getElementsByTagName("parsererror").length ? null : document;
  };

  const save = (path: string, document: Document) => zip.file(path, new XMLSerializer().serializeToString(document));

  const styleSheet = await parse("word/styles.xml");
  const styles = readStyles(styleSheet);
  if (styleSheet) {
    simplifyLineRules(styleSheet);
    save("word/styles.xml", styleSheet);
  }
  const settings = await parse("word/settings.xml");
  if (settings) {
    all(settings, "evenAndOddHeaders").forEach((element) => element.remove());
    save("word/settings.xml", settings);
  }
  const defaultTab = Number(attr(settings && all(settings, "defaultTabStop")[0], "val") ?? 720) / 20 || 36;
  const tabStops: TabStop[][] = [];
  const notes = new Set<string>();
  let main: Document | null = null;

  const parts = Object.keys(zip.files).filter((path) => /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(path));
  for (const path of parts) {
    const document = await parse(path);
    if (!document) continue;
    collectNotes(document, notes);
    all(document, "lastRenderedPageBreak").forEach((element) => element.remove());
    liftTextBoxes(document);
    all(document, "sdt").reverse().forEach((sdt) => {
      const content = child(sdt, "sdtContent");
      if (content) sdt.replaceWith(...content.childNodes);
    });
    all(document, "noBreakHyphen").forEach((element) => {
      const text = make(document, "t");
      text.textContent = "-";
      element.replaceWith(text);
    });
    nameDefaultStyle(document, styles);
    resolveFields(document);
    markTabs(document, styles, tabStops);
    collapseContextualSpacing(document, styles);
    simplifyLineRules(document);
    if (path === "word/document.xml") {
      inheritHeaders(document);
      breakSections(document);
      main = document;
    }
    save(path, document);
  }
  const data = await zip.generateAsync({ type: "blob" });

  let continuation: Blob | null = null;
  const titlePages = main ? all(main, "titlePg").filter(isOn) : [];
  if (main && titlePages.length) {
    titlePages.forEach((element) => element.remove());
    save("word/document.xml", main);
    continuation = await zip.generateAsync({ type: "blob" });
  }
  return { data, continuation, tabStops, defaultTab, notes: [...notes] };
}

// --- Styles -----------------------------------------------------------------

interface StyleInfo {
  basedOn: string | null;
  tabs: Element | null;
  contextual: Element | null;
}

interface Styles {
  byId: Map<string, StyleInfo>;
  defaultId: string | null;
}

function readStyles(document: Document | null): Styles {
  const byId = new Map<string, StyleInfo>();
  let defaultId: string | null = null;
  for (const style of document ? all(document, "style") : []) {
    const id = attr(style, "styleId");
    if (!id || attr(style, "type") !== "paragraph") continue;
    if (attr(style, "default") === "1") defaultId = id;
    const pPr = child(style, "pPr");
    byId.set(id, {
      basedOn: attr(child(style, "basedOn"), "val"),
      tabs: child(pPr, "tabs"),
      contextual: child(pPr, "contextualSpacing"),
    });
  }
  return { byId, defaultId };
}

/** docx-preview only applies the default style's text formatting to paragraphs that name it. */
function nameDefaultStyle(document: Document, { defaultId }: Styles): void {
  if (!defaultId) return;
  for (const paragraph of all(document, "p")) {
    const pPr = properties(paragraph);
    if (!child(pPr, "pStyle")) pPr.prepend(make(document, "pStyle", { val: defaultId }));
  }
}

/** A style and its ancestors, nearest first. */
function chain(styles: Styles, id: string | null): StyleInfo[] {
  const result: StyleInfo[] = [];
  const seen = new Set<string>();
  while (id && !seen.has(id)) {
    seen.add(id);
    const style = styles.byId.get(id);
    if (!style) break;
    result.push(style);
    id = style.basedOn;
  }
  return result;
}

const styleOf = (paragraph: Element, styles: Styles) =>
  attr(child(child(paragraph, "pPr"), "pStyle"), "val") ?? styles.defaultId;

// --- Tabs -------------------------------------------------------------------

function markTabs(document: Document, styles: Styles, tabStops: TabStop[][]): void {
  const indexes = new Map<Element, number>();
  for (const tab of all(document, "tab")) {
    if (tab.parentElement?.localName !== "r") continue; // A definition in w:tabs, not a character.
    const paragraph = tab.closest("p");
    if (!paragraph) continue;
    let index = indexes.get(paragraph);
    if (index === undefined) {
      index = tabStops.push(resolveTabs(paragraph, styles)) - 1;
      indexes.set(paragraph, index);
    }
    tab.replaceWith(make(document, "sym", { font: `${TAB_FONT}${index}`, char: TAB_CHAR.toString(16) }));
  }
}

function resolveTabs(paragraph: Element, styles: Styles): TabStop[] {
  const definitions = [
    child(child(paragraph, "pPr"), "tabs"),
    ...chain(styles, styleOf(paragraph, styles)).map((style) => style.tabs),
  ].filter((element): element is Element => Boolean(element));
  const stops = new Map<number, TabStop | null>();
  // Nearest definition wins, and "clear" hides an inherited stop.
  for (const definition of definitions) {
    for (const element of definition.children) {
      const position = Number(attr(element, "pos")) / 20;
      const kind = attr(element, "val") ?? "left";
      if (!Number.isFinite(position) || stops.has(position)) continue;
      const align = kind === "center" ? "center" : ["right", "end", "decimal"].includes(kind) ? "right" : "left";
      const leader = attr(element, "leader");
      stops.set(position, kind === "clear" ? null : { position, align, leader: leader === "none" ? null : leader });
    }
  }
  return [...stops.values()].filter((stop): stop is TabStop => stop !== null).sort((a, b) => a.position - b.position);
}

// --- Fields -----------------------------------------------------------------

function placeholderFor(instruction: string): string | null {
  const name = instruction.trim().split(/\s+/)[0]?.toUpperCase();
  if (name === "PAGE") return PAGE_NUMBER;
  if (name === "NUMPAGES" || name === "SECTIONPAGES") return PAGE_COUNT;
  return null;
}

function resolveFields(document: Document): void {
  for (const field of all(document, "fldSimple")) {
    const placeholder = placeholderFor(attr(field, "instr") ?? "");
    if (placeholder) setText([...field.children], placeholder);
    unwrap(field);
  }

  // Complex fields: begin … instruction … separate … result … end, across runs.
  const open: { instruction: string; inResult: boolean; result: Element[] }[] = [];
  for (const run of all(document, "r")) {
    for (const node of [...run.children]) {
      const current = open.at(-1);
      if (node.localName === "fldChar") {
        const type = attr(node, "fldCharType");
        if (type === "begin") open.push({ instruction: "", inResult: false, result: [] });
        else if (type === "separate" && current) current.inResult = true;
        else if (type === "end" && current) {
          open.pop();
          const placeholder = placeholderFor(current.instruction);
          if (placeholder) {
            if (current.result.length) setText(current.result, placeholder);
            else {
              const extra = make(document, "r");
              const format = child(run, "rPr");
              if (format) extra.append(format.cloneNode(true));
              const text = make(document, "t");
              text.textContent = placeholder;
              extra.append(text);
              run.after(extra);
            }
          }
        }
      } else if (node.localName === "instrText" && current) current.instruction += node.textContent ?? "";
      else if (node.localName === "t" && current?.inResult) current.result.push(run);
    }
  }
}

/** Puts `value` in the first text element of the runs and empties the others. */
function setText(runs: Element[], value: string): void {
  const texts = [...new Set(runs)].flatMap((run) => all(run, "t"));
  texts.forEach((text, index) => {
    text.textContent = index === 0 ? value : "";
  });
}

// --- Content the layout engine would lose ------------------------------------

function collectNotes(document: Document, notes: Set<string>): void {
  const markup = (pattern: string) => document.getElementsByTagNameNS("*", pattern).length > 0;
  if (markup("txbxContent")) notes.add("Text boxes were moved into the normal flow of text.");
  if (markup("chart") || markup("relIds")) notes.add("Charts and SmartArt could not be converted and were left out.");
  if (markup("oMath")) notes.add("Equations were simplified. Check them before you share the file.");
  const shapes = [...document.getElementsByTagNameNS("*", "wsp"), ...document.getElementsByTagNameNS("*", "wgp")];
  if (shapes.some((shape) => !shape.getElementsByTagNameNS(W, "txbxContent").length)) {
    notes.add("Drawn shapes could not be converted and were left out.");
  }
  if (all(document, "cols").some((columns) => Number(attr(columns, "num") ?? 1) > 1)) {
    notes.add("This document uses columns. On pages with columns, text may be split across pages differently from Word.");
  }
  if (all(document, "ins").length || all(document, "del").length) {
    notes.add("Tracked changes were applied: insertions are included and deletions are left out.");
  }
}

function liftTextBoxes(document: Document): void {
  // Word stores a modern and a legacy copy of each shape. Keep one.
  for (const alternate of [...document.getElementsByTagNameNS(MC, "AlternateContent")]) {
    if (!alternate.isConnected) continue;
    const choice = [...alternate.children].find((element) => element.localName === "Choice");
    if (choice?.getElementsByTagNameNS(W, "txbxContent").length) {
      [...alternate.children].filter((element) => element !== choice).forEach((element) => element.remove());
    }
  }
  for (const box of all(document, "txbxContent").reverse()) {
    const host = box.closest("p");
    const holder = box.closest("drawing, pict");
    if (!host) continue;
    host.after(...box.children);
    // Pictures grouped with the text box stay; an emptied shape goes.
    if (holder && !holder.getElementsByTagNameNS("*", "blip").length && !holder.getElementsByTagNameNS(W, "txbxContent").length) {
      (holder.closest("AlternateContent") ?? holder).remove();
    }
  }
}

/** "At least" spacing has no CSS equivalent: small values mean single spacing, large ones are a fixed height. */
function simplifyLineRules(document: Document): void {
  for (const spacing of all(document, "spacing")) {
    if (attr(spacing, "lineRule") !== "atLeast") continue;
    const single = Number(attr(spacing, "line") ?? 0) <= 280;
    if (single) spacing.setAttributeNS(W, "w:line", "240");
    spacing.setAttributeNS(W, "w:lineRule", single ? "auto" : "exact");
  }
}

// --- Layout -----------------------------------------------------------------

function collapseContextualSpacing(document: Document, styles: Styles): void {
  const isContextual = (paragraph: Element) => {
    const direct = child(child(paragraph, "pPr"), "contextualSpacing");
    return isOn(direct ?? chain(styles, styleOf(paragraph, styles)).find((style) => style.contextual)?.contextual ?? null);
  };
  const trim = (paragraph: Element, side: "before" | "after") => {
    const pPr = properties(paragraph);
    let spacing = child(pPr, "spacing");
    if (!spacing) {
      spacing = make(document, "spacing");
      pPr.append(spacing);
    }
    spacing.setAttributeNS(W, `w:${side}`, "0");
    spacing.removeAttributeNS(W, `${side}Autospacing`);
  };
  for (const paragraph of all(document, "p")) {
    const next = paragraph.nextElementSibling;
    if (next?.namespaceURI !== W || next.localName !== "p" || styleOf(paragraph, styles) !== styleOf(next, styles)) continue;
    if (isContextual(paragraph)) trim(paragraph, "after");
    if (isContextual(next)) trim(next, "before");
  }
}

/** A section without its own header or footer keeps the one from the section before. */
function inheritHeaders(document: Document): void {
  const inherited = new Map<string, Element>();
  for (const section of all(document, "sectPr")) {
    if (section.parentElement?.localName === "sectPrChange") continue;
    const own = [...section.children].filter((element) => /^(header|footer)Reference$/.test(element.localName));
    const keyOf = (element: Element) => `${element.localName}:${attr(element, "type") ?? "default"}`;
    const present = new Set(own.map(keyOf));
    for (const [key, element] of inherited) if (!present.has(key)) section.prepend(element.cloneNode(true));
    own.forEach((element) => inherited.set(keyOf(element), element));
  }
}

/** Sections start on a new page unless they say "continuous"; make that explicit. */
function breakSections(document: Document): void {
  const body = all(document, "body")[0];
  if (!body) return;
  const breaks = [...body.children].filter((element) => child(child(element, "pPr"), "sectPr"));
  const last = child(body, "sectPr");
  breaks.forEach((paragraph, index) => {
    const following = child(child(breaks[index + 1], "pPr"), "sectPr") ?? last;
    if (attr(child(following, "type"), "val") === "continuous") return;
    let next = paragraph.nextElementSibling;
    if (!next || next.localName === "sectPr") return;
    if (next.localName !== "p") {
      const spacer = make(document, "p");
      properties(spacer).append(make(document, "spacing", { before: "0", after: "0", line: "20", lineRule: "exact" }));
      next.before(spacer);
      next = spacer;
    }
    const pPr = properties(next);
    if (!child(pPr, "pageBreakBefore")) {
      const style = child(pPr, "pStyle");
      const element = make(document, "pageBreakBefore");
      if (style) style.after(element);
      else pPr.prepend(element);
    }
  });
}
