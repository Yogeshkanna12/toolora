import type { ISectionOptions, Paragraph as DocxParagraph, Table as DocxTable } from "docx";
import type { Alignment, Block, PageStructure, Paragraph, Region, Run } from "./structure";

const twips = (points: number) => Math.round(points * 20);

export async function writeDocx(pages: PageStructure[], title: string): Promise<Blob> {
  const docx = await import("docx");
  const { AlignmentType, BorderStyle, ColumnBreak, Document, HeadingLevel, ImageRun, LevelFormat, LineRuleType, Packer, SectionType, Table, TableCell, TableLayoutType, TableRow, TextRun, WidthType } = docx;

  const alignments: Record<Alignment, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
    left: AlignmentType.LEFT,
    center: AlignmentType.CENTER,
    right: AlignmentType.RIGHT,
    justify: AlignmentType.JUSTIFIED,
  };
  const levels = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3];

  const textRun = (run: Run, rtl = false) =>
    new TextRun({
      // XML cannot hold control characters, which some PDFs contain.
      text: run.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, ""),
      font: run.font,
      size: Math.max(2, Math.round(run.size * 2)),
      bold: run.bold,
      italics: run.italic,
      color: "000000",
      rightToLeft: rtl || undefined,
    });

  const paragraph = (block: Paragraph, breakColumn: boolean): DocxParagraph =>
    new docx.Paragraph({
      children: [...(breakColumn ? [new ColumnBreak()] : []), ...block.runs.map((run) => textRun(run, block.rtl))],
      heading: block.heading ? levels[block.heading - 1] : undefined,
      alignment: alignments[block.align],
      bidirectional: block.rtl || undefined,
      numbering: block.bullet ? { reference: "bullets", level: 0 } : undefined,
      indent: block.bullet
        ? { left: twips(Math.max(block.indent, 18)), hanging: twips(18) }
        : { left: twips(block.indent), ...(block.firstLine >= 0 ? { firstLine: twips(block.firstLine) } : { hanging: twips(-block.firstLine) }) },
      tabStops: [...new Set(block.tabs.map(twips))].filter((position) => position > 0).sort((a, b) => a - b).map((position) => ({ type: docx.TabStopType.LEFT, position })),
      // "At least" follows the original spacing but still grows when text is edited.
      spacing: { before: twips(block.before), after: 0, line: twips(block.lineHeight), lineRule: LineRuleType.AT_LEAST },
    });

  const spacer = (points: number, breakColumn = false) =>
    new docx.Paragraph({ children: breakColumn ? [new ColumnBreak()] : [], spacing: { before: 0, after: 0, line: Math.max(twips(points), 20), lineRule: LineRuleType.EXACT } });

  const convert = (block: Block, breakColumn: boolean, maxWidth: number): (DocxParagraph | DocxTable)[] => {
    if (block.kind === "paragraph") return [paragraph(block, breakColumn)];
    if (block.kind === "image") {
      const { image } = block;
      const scale = Math.min(1, maxWidth / image.width);
      return [
        new docx.Paragraph({
          children: [
            ...(breakColumn ? [new ColumnBreak()] : []),
            new ImageRun({ type: image.type, data: image.data, transformation: { width: (image.width * scale * 96) / 72, height: (image.height * scale * 96) / 72 } }),
          ],
          alignment: alignments[block.align],
          spacing: { before: twips(block.before), after: 0 },
        }),
      ];
    }
    const border = { style: BorderStyle.SINGLE, size: 4, color: "BFBFBF" };
    const widths = block.columns.map(twips);
    return [
      spacer(block.before, breakColumn),
      new Table({
        width: { size: widths.reduce((sum, value) => sum + value, 0), type: WidthType.DXA },
        columnWidths: widths,
        layout: TableLayoutType.FIXED,
        // Cell padding would otherwise push the text right of its original place.
        indent: { size: twips(block.indent) - 80, type: WidthType.DXA },
        borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
        rows: block.rows.map((row) => new TableRow({
          height: { value: twips(block.rowHeight), rule: docx.HeightRule.ATLEAST },
          children: row.map((cell, index) => new TableCell({
            width: { size: widths[index], type: WidthType.DXA },
            margins: { left: 80, right: 80, top: 20, bottom: 20 },
            children: [new docx.Paragraph({ children: cell.map((run) => textRun(run)) })],
          })),
        })),
      }),
      spacer(1),
    ];
  };

  const section = (page: PageStructure, region: Region, index: number): ISectionOptions => {
    const { margins } = page;
    const count = region.columns.length;
    const columnWidth = (page.width - margins.left - margins.right - region.gap * (count - 1)) / count;
    const children = region.columns.flatMap((blocks, column) => blocks.flatMap((block, index) => convert(block, column > 0 && index === 0, columnWidth)));
    // The gap goes at the end of the region above: Word ignores it at the top of columns.
    const following = page.regions[index + 1];
    // LibreOffice drops an empty paragraph that closes a section, so a second one takes that role.
    if (following?.before) children.push(spacer(following.before), spacer(1));
    return {
      properties: {
        type: index === 0 ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
        page: {
          size: { width: twips(page.width), height: twips(page.height) },
          margin: { top: twips(margins.top), right: twips(margins.right), bottom: twips(margins.bottom), left: twips(margins.left), header: 0, footer: 0 },
        },
        column: count > 1 ? { count, space: twips(region.gap) } : undefined,
      },
      children: children.length ? children : [new docx.Paragraph({})],
    };
  };

  const heading = { run: { color: "000000" }, paragraph: { spacing: { before: 0, after: 0 } } };
  const document = new Document({
    title,
    creator: "",
    styles: { default: { heading1: heading, heading2: heading, heading3: heading } },
    numbering: {
      config: [{
        reference: "bullets",
        levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 360 } } } }],
      }],
    },
    sections: pages.flatMap((page) => page.regions.map((region, index) => section(page, region, index))),
  });
  return Packer.toBlob(document);
}
