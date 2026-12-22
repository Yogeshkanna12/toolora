import { expect, test, type Page } from "@playwright/test";
import { join } from "node:path";
import { addFiles, download, openTool } from "./helpers";

// The models run for real, so give slow machines time.
test.setTimeout(200_000);
const SLOW = { timeout: 90_000 };
// Reading a long document takes most of a minute, and much longer when another test shares the processor.
const LONG = { timeout: 240_000 };
const open = (page: Page, tool: string) => openTool(page, `/tools/ai-assistant/${tool}`);
const upload = (page: Page, name: string, buffer: Buffer) => page.locator('input[type="file"]').setInputFiles({ name, mimeType: "", buffer });

test("translates, detects the language, swaps, copies and saves", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { check } = await open(page, "translate-text");
  const run = page.getByRole("button", { name: "Translate", exact: true });
  const result = page.getByLabel("Translated text");
  await expect(run).toBeDisabled();
  await page.getByLabel("Your text").fill("El tren sale a las nueve de la mañana.\n\nMi hermana vive en Madrid.");
  await page.getByLabel("Translate into").selectOption("en");
  await run.click();
  await expect(result).toContainText(/train leaves at nine/i, SLOW);
  await expect(result).toContainText("My sister lives in Madrid");
  await expect(page.getByLabel("Translate from")).toContainText("Detected: Spanish");
  await page.getByRole("button", { name: /^Copy/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/train[^]*\n\n[^]*Madrid/);
  expect((await download(page, /Download/)).bytes.toString("utf8")).toContain("Madrid");

  await page.getByRole("button", { name: "Swap languages" }).click();
  await expect(page.getByLabel("Translate into")).toHaveValue("es");
  await run.click();
  await expect(result).toContainText("hermana", SLOW);

  // Two foreign languages, by way of English.
  await page.getByLabel("Your text").fill("Ich habe morgen einen Termin beim Zahnarzt und kann nicht kommen.");
  await page.getByLabel("Translate from").selectOption("de");
  await page.getByLabel("Translate into").selectOption("fr");
  await run.click();
  await expect(result).toContainText("dentiste", SLOW);

  // What has been used once needs no connection.
  await context.setOffline(true);
  await page.getByLabel("Your text").fill("Meine Schwester wohnt in Berlin.");
  await run.click();
  await expect(result).toContainText("Berlin", SLOW);
  await context.setOffline(false);
  check();
});

test("says so when a language is not supported or already right", async ({ page }) => {
  await open(page, "translate-text");
  const run = page.getByRole("button", { name: "Translate", exact: true });
  await page.getByLabel("Your text").fill("Dzisiaj jest bardzo ładna pogoda i idziemy z dziećmi na długi spacer do parku.");
  await run.click();
  await expect(page.getByRole("alert").filter({ hasText: "Polish" })).toBeVisible(SLOW);
  await page.getByLabel("Your text").fill("The weather is very nice today and we are going to the park.");
  await page.getByLabel("Translate into").selectOption("en");
  await run.click();
  await expect(page.getByText("already in English")).toBeVisible(SLOW);
});

test("documents open, and unusable ones are explained", async ({ page }) => {
  await open(page, "translate-text");
  const text = page.getByLabel("Your text");
  for (const name of ["report.docx", "article.pdf"]) {
    await addFiles(page, name);
    await expect(page.getByText(`From ${name}`)).toBeVisible();
    expect((await text.inputValue()).length, name).toBeGreaterThan(200);
  }
  await upload(page, "notes.txt", Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("Grüße aus Köln", "utf16le")]));
  await expect(text).toHaveValue("Grüße aus Köln");
  for (const [name, reason] of [["scan.pdf", /scan/], ["fake.docx", /./], ["corrupt.pdf", /./], ["protected.pdf", /password/i], ["photo.png", /./]] as const) {
    await addFiles(page, name);
    await expect(page.getByRole("alert").filter({ hasText: reason }).first(), name).toBeVisible();
  }
  await upload(page, "empty.txt", Buffer.from(""));
  await expect(page.getByRole("alert").filter({ hasText: /empty|no text/i }).first()).toBeVisible();
  await upload(page, "program.txt", Buffer.from([0x4d, 0x5a, 0, 0, 3, 0, 0, 0, 0, 0]));
  await expect(page.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible();
  await expect(text).toHaveValue("Grüße aus Köln");
  await text.fill("a".repeat(250_001));
  await expect(page.getByText(/^Too long/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Translate", exact: true })).toBeDisabled();
});

test("a failed download is explained and can be tried again", async ({ page }) => {
  await page.goto("/tools/ai-assistant/translate-text");
  await page.route("**/models/text/*.bin", (route) => route.abort());
  await page.getByLabel("Your text").fill("The library opens at nine.");
  await page.getByLabel("Translate into").selectOption("es");
  const run = page.getByRole("button", { name: "Translate", exact: true });
  await run.click();
  await expect(page.getByText(/could not be downloaded|connection/i).first()).toBeVisible(SLOW);
  await page.unroute("**/models/text/*.bin");
  await run.click();
  await expect(page.getByLabel("Translated text")).toContainText("biblioteca", SLOW);
});

test("proofreads: quick rules, then the thorough check, with each change optional", async ({ page }) => {
  const { check } = await open(page, "proofread");
  const text = page.getByLabel("Your English text");
  await page.getByRole("radio", { name: /Quick/ }).check({ force: true });
  await text.fill("I recieved the the parcel.");
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByRole("heading", { name: "Corrected text" })).toBeVisible(SLOW);
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toContain("the parcel");
  await expect(page.getByText("This word was written twice.")).toBeVisible();

  await page.getByRole("radio", { name: /Thorough/ }).check({ force: true });
  await text.fill("She go to school every day.\n\nThe train arrives at nine.");
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByRole("heading", { name: "Corrected text" })).toBeVisible(SLOW);
  expect((await download(page, "Download TXT")).bytes.toString("utf8").trim()).toBe("She goes to school every day.\n\nThe train arrives at nine.");
  await page.getByRole("button", { name: "Keep original" }).first().click();
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toContain("She go to school");

  await text.fill("Mañana por la mañana vamos a visitar a nuestra abuela en el pueblo.");
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByText(/checks English only/)).toBeVisible();
  check();
});

test("summarises a letter with its tasks, and a long document, and can be cancelled", async ({ page }) => {
  test.setTimeout(600_000);
  const { check } = await open(page, "summarize-text");
  const text = page.getByLabel("Your text");
  const run = page.getByRole("button", { name: /^Summarise/ });
  const result = page.getByRole("region", { name: "Result" });
  await text.fill("Too short.");
  await run.click();
  await expect(page.getByText(/already short/)).toBeVisible(SLOW);

  await page.getByRole("button", { name: "Try an example" }).click();
  await run.click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(run).toBeEnabled();
  await run.click();
  await expect(result.getByRole("button", { name: /^Copy/ })).toBeVisible(SLOW);
  await expect(result).toContainText("46");
  await expect(result.getByText("Things to do")).toBeVisible();
  expect((await download(page, /Download/)).bytes.toString("utf8")).toContain("46");

  // About 9,000 words. The page has to stay usable while it works.
  const topics = ["bakery", "library", "harbour", "museum", "stadium", "market", "theatre", "hospital", "airport", "school"];
  await text.fill(Array.from({ length: 600 }, (_, i) => `In year ${1400 + i} the ${topics[i % 10]} of the town was rebuilt after a fire, which cost ${i + 3} gold coins.${i % 12 === 11 ? "\n\n" : ""}`).join(" "));
  await run.click();
  await expect(result.getByRole("button", { name: /^Copy/ })).toBeVisible(LONG);
  // This text is so repetitive that the model can get stuck. Its stutter must never be shown as a summary.
  const written = (await download(page, /Download/)).bytes.toString("utf8");
  expect(written).not.toMatch(/\b(\w+)\W+\1\W+\1\W+\1\b/i);
  expect(written).toContain("bakery");
  check();
});

test("reads real long documents, not only short notes", async ({ page }) => {
  test.setTimeout(600_000);
  // Over 512 tokens the model needs its attention window set right. Without it, it writes nonsense.
  const { check } = await open(page, "summarize-text");
  await page.locator('input[type="file"]').setInputFiles(join(__dirname, "../README.md"));
  await expect(page.getByText("From README.md")).toBeVisible();
  await page.getByRole("button", { name: /^Summarise/ }).click();
  const result = page.getByRole("region", { name: "Result" });
  await expect(result.getByRole("button", { name: /^Copy/ })).toBeVisible(LONG);
  const summary = (await download(page, /Download/)).bytes.toString("utf8").split(/key points/i)[0];
  expect(summary).toMatch(/browser|tools|model/i);
  expect(summary.split(/\s+/).length).toBeGreaterThan(30);
  expect(summary).not.toMatch(/\b(\w+)\W+\1\W+\1\b/i);

  // The same for a long text to rewrite.
  const text = "The library opened in 1962 and has been the heart of the neighbourhood since. ".repeat(1) + Array.from({ length: 28 }, (_, i) => `On shelf ${i + 1} visitors find books about ${["gardening", "history", "cooking", "travel", "music", "science", "art"][i % 7]}, which the librarians check every month and replace when they are worn or out of date.`).join(" ");
  await page.goto("/tools/ai-assistant/writing-assistant");
  await page.getByRole("radio", { name: /Shorten/ }).check({ force: true });
  await page.getByLabel("Your text", { exact: true }).fill(text);
  await page.getByRole("button", { name: /^(Write|Shorten|Rewrite)/ }).last().click();
  const draft = page.getByRole("region", { name: "Result" }).getByRole("textbox");
  await expect(draft).toBeVisible(LONG);
  await expect(draft).toHaveValue(/librar/i);
  expect((await draft.inputValue()).length).toBeLessThan(text.length);
  check();
});

test("writes an email with the given facts, more versions, and edits stay", async ({ page }) => {
  const { check } = await open(page, "writing-assistant");
  await page.getByLabel("What should it say?").fill("tell Mr Okafor the invoice 2087 was paid on 3 March, ask for a receipt");
  await page.getByRole("button", { name: /^Write/ }).last().click();
  const draft = page.getByRole("region", { name: "Result" }).getByRole("textbox");
  await expect(draft).toBeVisible(SLOW);
  await expect(draft).toHaveValue(/Okafor/);
  await expect(draft).toHaveValue(/2087/);
  await expect(draft).toHaveValue(/receipt/i);
  await draft.fill("My own words");
  await page.getByRole("button", { name: /^Another/ }).click();
  await expect(page.getByRole("group", { name: "Versions" }).getByRole("button")).toHaveCount(2, SLOW);
  await page.getByRole("group", { name: "Versions" }).getByRole("button").first().click();
  await expect(draft).toHaveValue("My own words");
  expect((await download(page, /Download/)).bytes.toString("utf8")).toBe("My own words");
  check();
});

test("explains a topic, answers a follow-up, and holds back on what it cannot know", async ({ page }) => {
  const { check } = await open(page, "explain");
  const question = page.getByLabel("What do you want to understand?");
  const result = page.getByRole("region", { name: "Explanation" });
  await question.fill("What causes earthquakes?");
  await page.getByRole("button", { name: "Explain", exact: true }).click();
  await expect(result.getByLabel("Follow-up question")).toBeVisible(SLOW);
  await expect(result).toContainText(/plates/i);
  await result.getByLabel("Follow-up question").fill("What is a tectonic plate?");
  await result.getByRole("button", { name: "Ask" }).click();
  await expect(result.getByText("What is a tectonic plate?")).toBeVisible(SLOW);
  await expect(result.getByLabel("Follow-up question")).toBeVisible(SLOW);

  await result.getByRole("button", { name: "Start over" }).click();
  await question.fill("Who won the football World Cup in 2031?");
  await page.getByRole("button", { name: "Explain", exact: true }).click();
  await expect(result.getByRole("button", { name: "Explain anyway" })).toBeVisible(SLOW);
  check();
});

test("tools fit a 320px screen and say what they download", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const tool of ["summarize-text", "writing-assistant", "translate-text", "proofread", "explain"]) {
    await page.goto(`/tools/ai-assistant/${tool}`);
    await page.getByRole("button", { name: "Try an example" }).first().click();
    if (tool === "translate-text") await page.getByLabel("Translate into").selectOption("es");
    await expect(page.getByText(/The first use downloads \d+ MB/), tool).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), tool).toBeLessThanOrEqual(0);
  }
});

test("a browser that cannot run the model gets a clear message", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "WebAssembly", { value: undefined }));
  await page.goto("/tools/ai-assistant/explain");
  await page.getByLabel("What do you want to understand?").fill("How do plants make food?");
  await page.getByRole("button", { name: "Explain", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: /too old|memory|browser/i }).first()).toBeVisible(SLOW);
});
