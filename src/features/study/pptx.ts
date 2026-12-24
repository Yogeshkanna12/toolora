import { siteConfig } from "@/config/site";
import { HEIGHT, SPACING, THEMES, WIDTH, type LaidOut, type ThemeId } from "./deck-layout";

const inch = (points: number) => points / 72;

/** A PowerPoint file with real, editable text boxes, made on this device from the same layout as the preview. */
export async function toPptx(slides: LaidOut[], themeId: ThemeId, title: string): Promise<Blob> {
  const { default: Pptx } = await import("pptxgenjs");
  const theme = THEMES[themeId];
  const file = new Pptx();
  file.defineLayout({ name: "WIDE", width: inch(WIDTH), height: inch(HEIGHT) });
  file.layout = "WIDE";
  file.title = title;
  file.author = siteConfig.name;
  file.company = "";
  file.theme = { headFontFace: "Georgia", bodyFontFace: "Arial" };
  for (const { parts, notes } of slides) {
    const slide = file.addSlide();
    slide.background = { color: theme.back };
    for (const part of parts) {
      const place = { x: inch(part.x), y: inch(part.y), w: inch(part.width) };
      if (part.kind === "shape") {
        slide.addShape("rect", { ...place, h: inch(part.height), fill: { color: theme[part.fill] }, line: { color: theme[part.fill], width: 0 } });
        continue;
      }
      if (part.kind === "code") {
        // Real spaces, so that code copied out of the presentation still runs.
        const runs = part.lines.flatMap((line, i) => (line.length ? line : [{ text: "", colour: "codeText" as const }]).map((run, j, all) => ({
          text: run.text, options: { color: theme[run.colour], breakLine: j === all.length - 1 && i < part.lines.length - 1 },
        })));
        slide.addText(runs, { ...place, h: inch(part.height + 4), margin: 0, valign: "top", align: "left", fontFace: "Courier New", bold: true, fontSize: part.size, lineSpacingMultiple: SPACING / 1.2, wrap: false });
        continue;
      }
      const runs = part.paragraphs.flatMap(({ runs }, i) => runs.map((run, j) => ({
        text: run.text,
        options: {
          bold: Boolean(run.bold), breakLine: j === runs.length - 1 && i < part.paragraphs.length - 1,
          // Only on the first run: the library starts a new paragraph at every run with a bullet.
          ...(part.bullets && !j ? { bullet: { indent: 20 }, paraSpaceAfter: part.gap } : {}),
        },
      })));
      slide.addText(runs, { ...place, h: inch(part.height + 6), margin: 0, valign: "top", align: part.align, fontFace: part.serif ? "Georgia" : "Arial", fontSize: part.size, color: theme[part.colour], lineSpacingMultiple: SPACING / 1.2 });
    }
    if (notes.trim()) slide.addNotes(notes);
  }
  return (await file.write({ outputType: "blob" })) as Blob;
}
