import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { download, openTool } from "./helpers";
import { EXAMPLES } from "./python-slides.mjs";

// These run against tests/fake-provider.mjs. They check the tool, not the quality of the real AI.
const PROMPT = "Generate a presentation containing 10 simple Python coding examples.";
let visitor = 0;
test.beforeEach(async ({ page }, info) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${200 + (info.workerIndex % 50)}.${Math.floor(Math.random() * 250)}.${visitor++ % 250}` });
  await page.addInitScript(() => localStorage.setItem("toolora-ai-text-cloudflare", "yes"));
});
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const alert = (page: Page, text: RegExp) => page.getByRole("alert").filter({ hasText: text }).first();
const open = (page: Page) => openTool(page, "/tools/ai-education/presentation-generator", "/api/assistant");
async function request(page: Page, text: string) {
  await page.getByLabel("Content").fill(text);
  await expect(button(page, "Create slides")).toBeEnabled();
  await button(page, "Create slides").click();
}
const kinds = (page: Page) => {
  const sent: { kind: string; count?: number; topic: string; text: string; wanted?: { number: number }[] }[] = [];
  page.on("request", (item) => { if (item.url().endsWith("/api/assistant")) sent.push(item.postDataJSON()); });
  return sent;
};
const paragraphs = (xml: string) => [...xml.matchAll(/<a:p>([^]*?)<\/a:p>/g)].map(([, inner]) => [...inner.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(([, text]) => text).join("").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&"));

test("ten Python examples become twelve slides and a complete PowerPoint file", async ({ page }) => {
  const sent = kinds(page);
  const { check } = await open(page);
  await request(page, PROMPT);
  await expect(page.getByText(/Set from your request: a title, 10 examples and a summary/)).toBeVisible();
  await expect(page.getByText("Slide 1 of 12")).toBeVisible();
  expect(sent.map(({ kind }) => kind)).toEqual(["slides", "slide-details", "slide-details", "slide-details"]);
  expect(sent[0]).toMatchObject({ count: 12, topic: PROMPT, text: "" });
  expect(sent.slice(1).flatMap(({ wanted }) => wanted!.map(({ number }) => number))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  await expect(page.getByText(/were not run/)).toBeVisible();
  for (const [i, { title, code, output }] of EXAMPLES.entries()) {
    await button(page, "Next").click();
    const slide = page.getByRole("img", { name: `Slide ${i + 2}: ${title}` });
    await expect(slide).toBeVisible();
    const lines = await slide.locator("text").allTextContents();
    for (const line of [...code.split("\n"), ...output.split("\n")]) expect(lines, title).toContain(line);
    const outside = await slide.evaluate((svg: Element) => {
      const frame = svg.getBoundingClientRect();
      return [...svg.querySelectorAll("text")].map((text) => text.getBoundingClientRect()).filter((box) => box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom).length;
    });
    expect(outside, title).toBe(0);
  }
  await button(page, "Next").click();
  await expect(page.getByRole("img", { name: "Slide 12: What you learned" })).toBeVisible();

  // Code can be edited, and the file has the edited version.
  await button(page, /^6\. Count with/).click();
  await page.getByLabel("Code (Python)").fill('for number in range(1, 3):\n    if number:\n        print("Round", number)');
  await page.getByLabel("Output").fill("Round 1\nRound 2");
  const file = await download(page, "Download PowerPoint");
  if (process.env.KEEP_PPTX) (await import("node:fs")).writeFileSync(process.env.KEEP_PPTX, file.bytes);
  expect(file.name).toBe("10 Simple Python Examples.pptx");
  const zip = await JSZip.loadAsync(file.bytes);
  expect(Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(12);
  for (const [i, { title, code, output }] of EXAMPLES.entries()) {
    const xml = await zip.file(`ppt/slides/slide${i + 2}.xml`)!.async("string");
    const text = paragraphs(xml).join("\n");
    expect(text).toContain(title);
    expect(text, title).toContain(i === 4 ? 'for number in range(1, 3):\n    if number:\n        print("Round", number)' : code);
    if (i !== 4) expect(text, title).toContain(output);
    expect(xml).toContain('typeface="Courier New"');
    expect(await zip.file(`ppt/notesSlides/notesSlide${i + 2}.xml`)!.async("string")).toContain(`Run example ${i + 1} together.`);
  }
  check();
});

test("mistakes of the AI are repaired with few extra requests", async ({ page }) => {
  test.setTimeout(90_000);
  const sent = kinds(page);
  await open(page);
  // The plan is broken once; slides are left out once; one slide is missing in the plan; answers are cut off.
  for (const [i, [word, most]] of ([["TEST-HICCUP", 5], ["TEST-ONCE", 5], ["TEST-GAP", 5], ["TEST-SHORT", 7]] as const).entries()) {
    await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.199.${i}.${Math.floor(Math.random() * 250)}` });
    sent.length = 0;
    await page.goto("/tools/ai-education/presentation-generator");
    await request(page, `Generate 10 simple Python examples ${word} ${Date.now()}`);
    await expect(page.getByText("Slide 1 of 12"), word).toBeVisible({ timeout: 20_000 });
    expect(sent.length, word).toBeLessThanOrEqual(most);
  }
});

test("an incomplete presentation is never shown as finished, and finished slides are kept", async ({ page }) => {
  const sent = kinds(page);
  await open(page);
  await request(page, `Generate 10 simple Python examples TEST-SKIP ${Date.now()}`);
  await expect(alert(page, /left out 1 of 12 slides/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("region", { name: "Presentation" })).toHaveCount(0);
  expect(sent.map(({ kind }) => kind)).toEqual(["slides", ...Array(4).fill("slide-details")]);
  // Trying again asks only for the missing slide.
  sent.length = 0;
  await button(page, "Create slides").click();
  await expect(alert(page, /left out 1 of 12 slides/)).toBeVisible({ timeout: 20_000 });
  expect(sent.map(({ wanted }) => wanted?.map(({ number }) => number))).toEqual([[3], [3]]);

  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.198.1.${Math.floor(Math.random() * 250)}` });
  await page.reload();
  sent.length = 0;
  await request(page, `Generate 10 simple Python examples TEST-LATER ${Date.now()}`);
  await expect(alert(page, /not available right now/)).toBeVisible();
  await button(page, "Create slides").click();
  await expect(page.getByText("Slide 1 of 12")).toBeVisible({ timeout: 20_000 });
  expect(sent.filter(({ kind }) => kind === "slides")).toHaveLength(1);
});

test("failures of the service and wrong input are explained", async ({ page }) => {
  await open(page);
  for (const [word, message] of [["TEST-BROKEN", /unusable answer/], ["TEST-DOWN", /not available right now/], ["TEST-DAILY", /used up for today/], ["TEST-KEY", /not available|not set up/], ["TEST-NOLIST", /did not make anything/]] as const) {
    await request(page, `Generate slides about bees ${word}`);
    await expect(alert(page, message), word).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("secret detail")).toHaveCount(0);
  }
  await page.getByLabel("Content").fill("   ");
  await expect(button(page, "Create slides")).toBeDisabled();
});

test("ordinary topics, other sizes and the slider still work", async ({ page }) => {
  const sent = kinds(page);
  await open(page);
  await request(page, "Create a 5-slide presentation about the school garden");
  await expect(page.getByText("Slide 1 of 5")).toBeVisible();
  expect(sent).toHaveLength(1);
  await expect(page.getByText(/were not run/)).toHaveCount(0);
  await page.getByRole("slider").fill("4");
  await expect(page.getByText(/needs 5 slides. With 4, some of it will be left out/)).toBeVisible();
  await button(page, "Create again").click();
  await expect(page.getByText("Slide 1 of 4")).toBeVisible();
  await page.getByLabel("Content").fill("40 examples of verbs");
  await expect(page.getByText(/At most 20 slides are possible/)).toBeVisible();
});
