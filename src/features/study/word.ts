import { siteConfig } from "@/config/site";
import type { Paragraph as WordParagraph } from "docx";

/** A Word document from the simple Markdown that the tools write: headings, bullets, numbers and bold. */
export async function toWord(text: string, title: string): Promise<Blob> {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await import("docx");
  const runs = (line: string) => line.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map((part) => (part.startsWith("**") && part.length > 4 ? new TextRun({ text: part.slice(2, -2), bold: true }) : new TextRun(part)));
  const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];
  const children: WordParagraph[] = text.split("\n").filter((line) => line.trim()).map((line) => {
    const heading = /^(#{1,6}) +(.*)$/.exec(line);
    if (heading) return new Paragraph({ heading: levels[Math.min(3, heading[1].length)], children: runs(heading[2]), spacing: { before: 240, after: 80 } });
    const bullet = /^\s*[-*•] +(.*)$/.exec(line);
    if (bullet) return new Paragraph({ bullet: { level: /^\s{2,}/.test(line) ? 1 : 0 }, children: runs(bullet[1]) });
    return new Paragraph({ children: runs(line), spacing: { after: 120 } });
  });
  return Packer.toBlob(new Document({ title, creator: siteConfig.name, styles: { default: { document: { run: { font: "Calibri", size: 22 } } } }, sections: [{ children }] }));
}
