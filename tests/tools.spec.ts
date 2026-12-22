import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { readFileSync, statSync } from "node:fs";
import { addFiles, download, fixture, goOfflineOnceZipIsReady, openTool, pdfText } from "./helpers";

const items = (page: Page) => page.locator("li[draggable]");
const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

test.describe("JPG to PDF", () => {
  test("reorders, removes and converts images", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/jpg-to-pdf");
    await addFiles(page, "landscape.jpg", "portrait.jpg", "phone-rotated.jpg");
    await expect(items(page).locator("img")).toHaveCount(3);
    await page.getByRole("button", { name: "Move portrait.jpg earlier" }).click();
    await expect(items(page).first()).toContainText("portrait.jpg");
    await page.getByRole("button", { name: "Create PDF" }).click();
    const { name, bytes } = await download(page, "Download PDF");
    expect(name).toBe("images.pdf");
    const sizes = (await PDFDocument.load(bytes)).getPages().map((item) => [Math.round(item.getWidth()), Math.round(item.getHeight())]);
    // Auto orientation follows each image, and the phone photo counts as upright.
    expect(sizes).toEqual([[595, 842], [842, 595], [595, 842]]);

    await page.getByRole("button", { name: "Change settings" }).click();
    await page.getByRole("button", { name: "Remove portrait.jpg" }).click();
    await page.getByText("Fit to image", { exact: true }).click();
    await page.getByLabel("Margin").fill("0");
    await page.getByRole("button", { name: "Create PDF" }).click();
    const fitted = await PDFDocument.load((await download(page, "Download PDF")).bytes);
    expect(fitted.getPages().map((item) => [item.getWidth(), item.getHeight()])).toEqual([[675, 450], [450, 675]]);
    await check();
  });

  test("rejects files that are not images", async ({ page }) => {
    await openTool(page, "/tools/pdf/jpg-to-pdf");
    await addFiles(page, "not-really.jpg", "ten-pages.pdf");
    await expect(page.getByText("its contents are not a JPG image")).toBeVisible();
    await expect(page.getByText("This is not a JPG file.")).toBeVisible();
    await addFiles(page, "truncated.jpg");
    await expect(page.getByText("This image is damaged")).toBeVisible();
    await expect(page.getByRole("button", { name: "Create PDF" })).toBeDisabled();
  });
});

test.describe("PDF to JPG", () => {
  test("exports selected pages as a ZIP and single files", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/pdf-to-jpg");
    await addFiles(page, "ten-pages.pdf");
    await expect(page.getByText("10 of 10 selected")).toBeVisible();
    await page.getByRole("textbox", { name: "Pages" }).fill("2, 4-5");
    await expect(page.getByText("3 of 10 selected")).toBeVisible();
    await page.getByRole("button", { name: "Convert 3 pages" }).click();
    const { name, bytes } = await download(page, "Download ZIP");
    expect(name).toBe("ten-pages-images.zip");
    const zip = await JSZip.loadAsync(bytes);
    expect(Object.keys(zip.files)).toEqual(["ten-pages-page-02.jpg", "ten-pages-page-04.jpg", "ten-pages-page-05.jpg"]);
    for (const file of Object.values(zip.files)) expect(isJpeg(await file.async("uint8array"))).toBe(true);
    const single = await download(page, "Download page 4");
    expect(single.name).toBe("ten-pages-page-04.jpg");
    expect(isJpeg(single.bytes)).toBe(true);
    // 200 DPI on A4.
    await expect(page.getByText("1654 × 2339").first()).toBeVisible();
    await check();
  });

  for (const [file, message] of [
    ["protected.pdf", "protected with a password"],
    ["corrupt.pdf", "damaged or incomplete"],
    ["fake.pdf", "its contents are not a PDF"],
    ["empty.pdf", "This file is empty"],
  ]) {
    test(`explains ${file}`, async ({ page }) => {
      await openTool(page, "/tools/pdf/pdf-to-jpg");
      await addFiles(page, file);
      await expect(page.getByText(message)).toBeVisible();
    });
  }
});

test.describe("Merge and split", () => {
  test("merges in the chosen order", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/merge-split-pdf");
    await addFiles(page, "ten-pages.pdf");
    await expect(page.getByRole("button", { name: "Merge PDFs" })).toBeDisabled();
    await addFiles(page, "letter-3.pdf");
    await page.getByRole("button", { name: "Move letter-3.pdf up" }).click();
    await page.getByRole("button", { name: "Merge 2 PDFs" }).click();
    const text = await pdfText((await download(page, "Download PDF")).bytes);
    expect(text).toHaveLength(13);
    expect(text[0]).toContain("Letter page 1");
    expect(text[3]).toContain("Page number 1");
    expect(text[12]).toContain("Page number 10");
    await check();
  });

  test("reorders by dragging", async ({ page }) => {
    await openTool(page, "/tools/pdf/merge-split-pdf");
    await addFiles(page, "ten-pages.pdf", "letter-3.pdf");
    await items(page).nth(1).dragTo(items(page).first());
    await expect(items(page).first()).toContainText("letter-3.pdf");
  });

  test("names the file that cannot be merged", async ({ page }) => {
    await openTool(page, "/tools/pdf/merge-split-pdf");
    await addFiles(page, "ten-pages.pdf", "protected.pdf");
    await page.getByRole("button", { name: "Merge 2 PDFs" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "“protected.pdf”" })).toContainText("protected with a password");
  });

  test("extracts, separates and splits by range", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/merge-split-pdf#split");
    await expect(page.getByRole("radio", { name: "Split a PDF" })).toBeChecked();
    await addFiles(page, "ten-pages.pdf");
    await page.getByRole("checkbox", { name: "Page 2", exact: true }).check({ force: true });
    await page.getByRole("checkbox", { name: "Page 9", exact: true }).check({ force: true });
    await expect(page.getByRole("textbox", { name: "Pages" })).toHaveValue("2, 9");
    await page.getByRole("button", { name: "Extract 2 pages" }).click();
    const extracted = await download(page, "Download PDF");
    expect(extracted.name).toBe("ten-pages-pages-2_9.pdf");
    expect((await pdfText(extracted.bytes)).map((text) => text.trim())).toEqual(["Page number 2", "Page number 9"]);

    await page.getByRole("button", { name: "Change settings" }).click();
    await page.getByText("Separate pages", { exact: true }).click();
    await page.getByRole("button", { name: "Create 2 PDFs" }).click();
    let zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
    expect(Object.keys(zip.files)).toEqual(["ten-pages-page-2.pdf", "ten-pages-page-9.pdf"]);

    await page.getByRole("button", { name: "Change settings" }).click();
    await page.getByText("Separate ranges", { exact: true }).click();
    await page.getByRole("textbox", { name: "Ranges" }).fill("1-3, 20");
    await expect(page.getByText("outside this document")).toBeVisible();
    await page.getByRole("textbox", { name: "Ranges" }).fill("1-3, 4-10");
    await page.getByRole("button", { name: "Create 2 PDFs" }).click();
    zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
    const counts = await Promise.all(Object.values(zip.files).map(async (file) => (await PDFDocument.load(await file.async("uint8array"))).getPageCount()));
    expect(counts).toEqual([3, 7]);
    await check();
  });
});

test.describe("Compress", () => {
  const compress = async (page: Page, file: string, level: string) => {
    await addFiles(page, file);
    await expect(page.getByRole("button", { name: "Compress PDF" })).toBeEnabled({ timeout: 30_000 });
    await page.getByText(level, { exact: true }).click();
  };

  test("shrinks photos, keeps text and is honest about the estimate", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/compress-pdf");
    await compress(page, "photos.pdf", "Balanced");
    const label = await page.locator("label", { hasText: "Balanced" }).innerText();
    const estimate = Number(/([\d.]+) KB/.exec(label)![1]) * 1024;
    await page.getByRole("button", { name: "Compress PDF" }).click();
    const { name, bytes } = await download(page, "Download PDF");
    expect(name).toBe("photos-compressed.pdf");
    const original = statSync(fixture("photos.pdf")).size;
    expect(bytes.length).toBeLessThan(original * 0.3);
    expect(Math.abs(bytes.length - estimate) / bytes.length).toBeLessThan(0.15);
    const text = await pdfText(bytes);
    expect(text[0]).toContain("Holiday album");
    expect(text).toHaveLength(2);
    const document = await PDFDocument.load(bytes);
    expect(document.getTitle()).toBe("Holiday album");
    // The transparent picture must keep its mask.
    const masks = document.context.enumerateIndirectObjects().filter(([, object]) => object instanceof PDFRawStream && object.dict.has(PDFName.of("SMask")));
    expect(masks).toHaveLength(1);
    await expect(page.getByText("% smaller")).toBeVisible();
    await check();
  });

  test("handles ordinary JPEG images as well as text-encoded ones", async ({ page }) => {
    const source = await PDFDocument.create();
    const image = await source.embedJpg(readFileSync(fixture("landscape.jpg")));
    source.addPage([300, 200]).drawImage(image, { width: 300, height: 200 });
    await openTool(page, "/tools/pdf/compress-pdf");
    await page.locator('input[type="file"]').setInputFiles({ name: "plain.pdf", mimeType: "application/pdf", buffer: Buffer.from(await source.save()) });
    await expect(page.getByText(/Images make up about 9\d%/)).toBeVisible();
    await page.getByText("Strong", { exact: true }).click();
    await page.getByRole("button", { name: "Compress PDF" }).click();
    await expect(page.getByText("1 of 1", { exact: true })).toBeVisible();
  });

  test("stronger levels make smaller files", async ({ page }) => {
    const sizes: number[] = [];
    for (const level of ["Light", "Balanced", "Strong"]) {
      await openTool(page, "/tools/pdf/compress-pdf");
      await compress(page, "photos.pdf", level);
      await page.getByRole("button", { name: "Compress PDF" }).click();
      sizes.push((await download(page, "Download PDF")).bytes.length);
    }
    expect(sizes[0]).toBeGreaterThan(sizes[1]);
    expect(sizes[1]).toBeGreaterThan(sizes[2]);
  });

  test("says so when there is nothing to gain", async ({ page }) => {
    await openTool(page, "/tools/pdf/compress-pdf");
    await compress(page, "article.pdf", "Strong");
    await expect(page.getByText("This PDF has no images")).toBeVisible();
    await page.getByRole("button", { name: "Compress PDF" }).click();
    await expect(page.getByText(/already compact|smaller/).first()).toBeVisible();
  });
});

test.describe("Word to PDF", () => {
  test("keeps text, structure, headers and page setup", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/word-to-pdf");
    await addFiles(page, "report.docx");
    await page.getByRole("button", { name: "Convert to PDF" }).click();
    const { name, bytes } = await download(page, "Download PDF");
    expect(name).toBe("report.pdf");
    const pages = await pdfText(bytes);
    expect(pages).toHaveLength(3);
    for (const phrase of ["FIRST PAGE HEADER", "Quarterly Report", "bold", "café naïve", "First bullet", "2.", "Step three", "1,250.00", "Revenue", "5,210", "Page 1 of 3"]) expect(pages[0]).toContain(phrase);
    expect(pages[0]).not.toContain("Running header");
    expect(pages[1]).toContain("Running header");
    expect(pages[1]).toContain("Page 2 of 3");
    expect(pages[1]).toContain("End of portrait part.");
    // The last section inherits its header and turns the page.
    expect(pages[2]).toContain("Running header");
    expect(pages[2]).toContain("Greek αβγ and Cyrillic Привет.");
    const sizes = (await PDFDocument.load(bytes)).getPages().map((item) => item.getWidth() > item.getHeight());
    expect(sizes).toEqual([false, false, true]);
    // Hindi is drawn as an image, and the tool has to say so.
    await expect(page.getByRole("region", { name: "Result" }).getByText("cannot be selected")).toBeVisible();
    await check();
  });

  test("rejects files that only look like Word documents", async ({ page }) => {
    await openTool(page, "/tools/pdf/word-to-pdf");
    await addFiles(page, "fake.docx");
    await expect(page.getByText("its contents are not a Word document")).toBeVisible();
  });
});

test.describe("PDF to Word", () => {
  test("rebuilds paragraphs, headings, lists, tables and columns", async ({ page }) => {
    const { check } = await openTool(page, "/tools/pdf/pdf-to-word");
    await addFiles(page, "article.pdf");
    await page.getByRole("button", { name: "Convert to Word" }).click();
    const { name, bytes } = await download(page, "Download DOCX");
    expect(name).toBe("article.docx");
    const xml = await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string");
    const paragraphs = [...xml.matchAll(/<w:p>.*?<\/w:p>/g)].map((match) => ({ xml: match[0], text: [...match[0].matchAll(/<w:t[^>]*>([^<]*)/g)].map((part) => part[1]).join("") }));
    // Wrapped lines are joined back into one paragraph.
    expect(paragraphs.filter((item) => item.text.startsWith("The committee reviewed") && item.text.endsWith("in advance.")).length).toBeGreaterThan(8);
    expect(paragraphs.find((item) => item.text === "Results")!.xml).toContain("Heading1");
    expect(paragraphs.find((item) => item.text === "Alpha item")!.xml).toContain("<w:numPr>");
    expect(xml).toMatch(/<w:b\/>(?:(?!<\/w:r>).)*bold words/);
    expect(xml).toMatch(/<w:i\/>(?:(?!<\/w:r>).)*italic words/);
    expect(xml.match(/<w:tbl>/g)).toHaveLength(1);
    expect(xml.match(/<w:tc>/g)).toHaveLength(12);
    expect(xml).toMatch(/<w:cols[^>]*w:num="2"/);
    await check();
  });

  test("refuses a scan instead of returning an empty document", async ({ page }) => {
    await openTool(page, "/tools/pdf/pdf-to-word");
    await addFiles(page, "scan.pdf");
    await page.getByRole("button", { name: "Convert to Word" }).click();
    await expect(page.getByText("no selectable text in this PDF")).toBeVisible();
    await expect(page.getByRole("button", { name: "Download DOCX" })).toHaveCount(0);
  });

  test("keeps pictures", async ({ page }) => {
    await openTool(page, "/tools/pdf/pdf-to-word");
    await addFiles(page, "photos.pdf");
    await page.getByRole("button", { name: "Convert to Word" }).click();
    const zip = await JSZip.loadAsync((await download(page, "Download DOCX")).bytes);
    expect(Object.keys(zip.files).filter((file) => /media\/.+/.test(file))).toHaveLength(3);
  });
});

test.describe("ZIP downloads survive a lost connection", () => {
  test("PDF to JPG", async ({ page }) => {
    await openTool(page, "/tools/pdf/pdf-to-jpg");
    await goOfflineOnceZipIsReady(page, () => addFiles(page, "ten-pages.pdf"));
    await page.getByRole("button", { name: "Convert 10 pages" }).click();
    const zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
    expect(Object.keys(zip.files)).toHaveLength(10);
  });

  test("Split PDF", async ({ page }) => {
    await openTool(page, "/tools/pdf/merge-split-pdf#split");
    await expect(page.getByRole("radio", { name: "Split a PDF" })).toBeChecked();
    await goOfflineOnceZipIsReady(page, () => addFiles(page, "ten-pages.pdf"));
    // The PDF code itself loads when a split starts, before any work: allow that, but nothing for the ZIP.
    await page.context().setOffline(false);
    const late: string[] = [];
    page.on("response", async (response) => {
      if (response.url().endsWith(".js") && (await response.text()).includes("JSZip")) late.push(response.url());
    });
    await page.getByText("Separate ranges", { exact: true }).click();
    await page.getByRole("textbox", { name: "Ranges" }).fill("1-3, 4-10");
    await page.getByRole("button", { name: "Create 2 PDFs" }).click();
    const zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
    expect(Object.keys(zip.files)).toHaveLength(2);
    expect(late).toEqual([]);
  });
});
