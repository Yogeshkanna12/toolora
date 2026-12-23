import { expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const fixture = (name: string) => join(__dirname, "fixtures", name);

/** Opens a tool and fails the test if the page logs an error, contacts another host or sends anything it should not. */
export async function openTool(page: Page, path: string, mayPost?: string) {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(`console: ${message.text()}`);
  });
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.hostname !== "localhost") problems.push(`external request: ${url.host}`);
    if (request.method() !== "GET" && url.pathname !== mayPost) problems.push(`${request.method()} request: ${url.pathname}`);
  });
  await page.goto(path);
  return { check: () => expect(problems).toEqual([]) };
}

export const addFiles = (page: Page, ...names: string[]) =>
  page.locator('input[type="file"]').setInputFiles(names.map(fixture));

/** Clicks a download button and returns the real bytes that were saved. */
export async function download(page: Page, label: string | RegExp) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: label }).first().click(),
  ]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

/** Runs `choose`, waits until the ZIP code it triggers has arrived, then cuts the network. */
export async function goOfflineOnceZipIsReady(page: Page, choose: () => Promise<unknown>) {
  const arrived = page.waitForResponse(async (response) => response.url().endsWith(".js") && (await response.text()).includes("JSZip"));
  await choose();
  await arrived;
  await page.waitForTimeout(500);
  await page.context().setOffline(true);
}

export async function pdfText(bytes: Uint8Array): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const document = await pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages: string[] = [];
  for (let i = 1; i <= document.numPages; i++) {
    const content = await (await document.getPage(i)).getTextContent();
    pages.push(content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? " " : "") : "")).join(""));
  }
  await document.loadingTask.destroy();
  return pages;
}
