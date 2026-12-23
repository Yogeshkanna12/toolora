import { expect, test, type Page } from "@playwright/test";
import { addFiles, download, openTool } from "./helpers";

// These run against tests/fake-provider.mjs. They check the tools and the server, not the quality of the real AI.
const PROVIDER = `http://localhost:${process.env.FAKE_PROVIDER_PORT ?? 3199}`;
let visitor = 0;
/** Every test counts as its own visitor, so they do not use up each other's allowance. */
test.beforeEach(async ({ page }, info) => page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${info.workerIndex % 250}.${Math.floor(Math.random() * 250)}.${visitor++ % 250}` }));

const open = async (page: Page, tool: string, agreed = true) => {
  if (agreed) await page.addInitScript(() => localStorage.setItem("toolora-ai-text-google", "yes"));
  return openTool(page, `/tools/ai-assistant/${tool}`, "/api/assistant");
};
const upload = (page: Page, name: string, buffer: Buffer) => page.locator('input[type="file"]').setInputFiles({ name, mimeType: "", buffer });
const translate = (page: Page) => page.getByRole("button", { name: "Translate", exact: true });

test("asks before the first text leaves the device, and only once", async ({ page }) => {
  const sent: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST") sent.push(request.url()); });
  const { check } = await open(page, "translate-text", false);
  await page.getByLabel("Your text").fill("The library opens at nine.");
  await translate(page).click();
  const dialog = page.getByRole("dialog", { name: "Before you start" });
  await expect(dialog).toContainText("Google");
  await expect(dialog).toContainText("improve its products");
  await dialog.getByRole("button", { name: "Not now" }).click();
  await expect(dialog).toBeHidden();
  expect(sent).toEqual([]);
  await translate(page).click();
  await dialog.getByRole("button", { name: "I am 18 or older and agree" }).click();
  await expect(page.getByLabel("Translated text")).toContainText("[Spanish] The library opens at nine.");
  await page.reload();
  await page.getByLabel("Your text").fill("The library opens at nine.");
  await translate(page).click();
  await expect(page.getByLabel("Translated text")).toContainText("[Spanish]");
  expect(sent).toHaveLength(2);
  check();
});

test("no tool downloads a language model", async ({ page }) => {
  const models: string[] = [];
  page.on("request", (request) => { if (/\/models\/|wllama|bergamot|\.gguf/.test(request.url())) models.push(request.url()); });
  for (const [tool, button] of [["summarize-text", /^Summarise/], ["writing-assistant", /^Write$/], ["translate-text", /^Translate$/], ["proofread", /^Check/], ["explain", /^Explain$/]] as const) {
    await open(page, tool);
    await page.getByRole("button", { name: "Try an example" }).first().click();
    await page.getByRole("button", { name: button }).last().click();
    await expect(page.getByRole("button", { name: /^Copy/ }).first(), tool).toBeEnabled();
    await expect(page.getByText(/Nothing to download/), tool).toBeVisible();
  }
  expect(models).toEqual([]);
});

test("translates, detects the language, swaps, copies and saves", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { check } = await open(page, "translate-text");
  const result = page.getByLabel("Translated text");
  await expect(translate(page)).toBeDisabled();
  await page.getByLabel("Your text").fill("El tren sale a las nueve de la mañana.\n\nMi hermana vive en Madrid.");
  await page.getByLabel("Translate into").selectOption("en");
  await translate(page).click();
  await expect(result).toContainText("[English] El tren");
  await expect(page.getByLabel("Translate from")).toContainText("Detected: Spanish");
  await page.getByRole("button", { name: /^Copy/ }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/tren[^]*\n\n[^]*Madrid/);
  expect((await download(page, /Download/)).bytes.toString("utf8")).toContain("Madrid");
  await page.getByRole("button", { name: "Swap languages" }).click();
  await expect(page.getByLabel("Translate into")).toHaveValue("es");
  await translate(page).click();
  await expect(result).toContainText("[Spanish]");

  // A long text goes in parts, and every part arrives.
  const lines = Array.from({ length: 700 }, (_, i) => `Line ${i} of the letter is written here.`);
  await page.getByLabel("Your text").fill(lines.join("\n"));
  await page.getByLabel("Translate from").selectOption("en");
  await translate(page).click();
  await expect(page.getByRole("button", { name: /^Copy/ })).toBeVisible();
  const saved = (await download(page, /Download/)).bytes.toString("utf8");
  expect(saved.match(/\[Spanish\]/g)?.length).toBeGreaterThan(1);
  expect(saved.replaceAll("[Spanish] ", "")).toBe(lines.join("\n"));
  check();
});

test("says so when a language is not supported or already right", async ({ page }) => {
  await open(page, "translate-text");
  await page.getByLabel("Your text").fill("Dzisiaj jest bardzo ładna pogoda i idziemy z dziećmi na długi spacer do parku.");
  await translate(page).click();
  await expect(page.getByRole("alert").filter({ hasText: "Polish" })).toBeVisible();
  await page.getByLabel("Your text").fill("The weather is very nice today and we are going to the park.");
  await page.getByLabel("Translate into").selectOption("en");
  await translate(page).click();
  await expect(page.getByText("already in English")).toBeVisible();
});

test("documents open without being sent, and unusable ones are explained", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-assistant/translate-text");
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
  await text.fill("a".repeat(40_001));
  await expect(page.getByText(/^Too long/)).toBeVisible();
  await expect(translate(page)).toBeDisabled();
  check();
});

test("problems at the provider are explained, short pauses are bridged", async ({ page, context }) => {
  await page.goto("/");
  await open(page, "translate-text");
  const text = page.getByLabel("Your text");
  const alert = page.getByRole("alert");
  await page.getByLabel("Translate from").selectOption("en");
  for (const [word, message] of [["TEST-DOWN", /not available right now/], ["TEST-BREAK", /not available right now/], ["TEST-DAILY", /used up for today/], ["TEST-KEY", /not available right now/], ["TEST-BLOCK", /safety rules/], ["TEST-SAFETY", /safety rules/], ["TEST-CUT", /stopped before the end/]] as const) {
    await text.fill(`Please translate this. ${word}`);
    await translate(page).click();
    await expect(alert.filter({ hasText: message }).first(), word).toBeVisible();
    await expect(page.getByText("secret detail")).toHaveCount(0);
  }
  // Another visitor: the first one is close to the limit per minute by now.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "10.97.0.1" });
  await text.fill("Please translate this. TEST-BUSY");
  await translate(page).click();
  await expect(page.getByText(/Continuing in 1 seconds/).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Copy/ })).toBeVisible();
  await context.setOffline(true);
  await text.fill("The library opens at nine.");
  await translate(page).click();
  await expect(alert.filter({ hasText: /internet connection/ }).first()).toBeVisible();
  await context.setOffline(false);
  await translate(page).click();
  await expect(page.getByRole("button", { name: /^Copy/ })).toBeVisible();
});

test("Cancel also stops the work at the provider", async ({ page, request }) => {
  await open(page, "translate-text");
  await page.getByLabel("Translate from").selectOption("en");
  const stopped = async () => ((await (await request.get(`${PROVIDER}/last`)).json()) as { stopped: number }).stopped;
  const before = await stopped();
  await page.getByLabel("Your text").fill("A fairly long sentence to translate slowly, so that there is time. TEST-SLOW");
  await translate(page).click();
  await expect(page.getByLabel("Translated text")).toContainText("[Spanish]");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(translate(page)).toBeEnabled();
  await expect.poll(stopped).toBeGreaterThan(before);
});

test("proofreads: quick rules without sending, then the thorough check, with each change optional", async ({ page }) => {
  let posts = 0;
  page.on("request", (request) => { if (request.method() === "POST") posts++; });
  const { check } = await open(page, "proofread");
  const text = page.getByLabel("Your English text");
  await page.getByRole("radio", { name: /Quick/ }).check({ force: true });
  await text.fill("I recieved the the parcel.");
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByRole("heading", { name: "Corrected text" })).toBeVisible({ timeout: 30_000 });
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toContain("the parcel");
  await expect(page.getByText("This word was written twice.")).toBeVisible();
  expect(posts).toBe(0);

  await page.getByRole("radio", { name: /Thorough/ }).check({ force: true });
  await text.fill("She go to school every day.\n\nThe train arrives at nine.");
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByRole("heading", { name: "Corrected text" })).toBeVisible();
  expect((await download(page, "Download TXT")).bytes.toString("utf8").trim()).toBe("She goes to school every day.\n\nThe train arrives at nine.");
  await page.getByRole("button", { name: "Keep original" }).first().click();
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toContain("She go to school");

  // Several requests' worth. Every sentence has to come back in its place.
  await text.fill("She go to school every day. The train arrives at nine. ".repeat(300).trim());
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByRole("heading", { name: "Corrected text" })).toBeVisible({ timeout: 30_000 });
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toBe("She goes to school every day. The train arrives at nine. ".repeat(300).trim());

  await text.fill("Mañana por la mañana vamos a visitar a nuestra abuela en el pueblo.");
  await page.getByRole("button", { name: /^Check/ }).click();
  await expect(page.getByText(/checks English only/)).toBeVisible();
  check();
});

test("summarises with quotes and warnings, in other languages too, and long documents", async ({ page, request }) => {
  const { check } = await open(page, "summarize-text");
  const text = page.getByLabel("Your text");
  const run = page.getByRole("button", { name: /^Summarise/ });
  const result = page.getByRole("region", { name: "Result" });
  await text.fill("Too short.");
  await run.click();
  await expect(page.getByText(/already short/)).toBeVisible();
  await page.getByRole("button", { name: "Try an example" }).click();
  await run.click();
  await expect(result.getByRole("button", { name: /^Copy/ })).toBeVisible();
  await expect(result).toContainText("46 members");
  await expect(result).not.toContainText("Here is the summary");
  await expect(result.getByText("Things to do")).toBeVisible();
  await expect(result.getByText(/Not found in your text: 97/)).toBeVisible();
  await page.getByText("Notes with headings", { exact: true }).click();
  await expect(page.getByRole("radio", { name: /Detailed/ })).toBeChecked();
  await run.click();
  await expect(result.getByRole("heading", { name: "The garden" })).toBeVisible();

  await text.fill("El jardín comunitario tiene cuarenta y seis socios este año. La lista de espera también ha crecido mucho en los últimos meses. Leila debe pedir permiso al ayuntamiento antes del viernes. El agua es el gasto más grande de todos, porque llueve muy poco en verano. La próxima reunión será en la biblioteca del barrio.");
  await run.click();
  await expect(result.getByRole("button", { name: /^Copy/ })).toBeVisible();
  await expect(result.getByRole("listitem").filter({ hasText: "Leila debe pedir permiso" }).last()).toBeVisible();
  await expect(result.getByText("Things to do")).toBeVisible();

  await text.fill(Array.from({ length: 1500 }, (_, i) => `In year ${1100 + i} the ${["bakery", "library", "harbour", "museum"][i % 4]} of the town was rebuilt after a fire, which cost ${i + 3} gold coins.`).join(" "));
  await run.click();
  await expect(result.getByText(/The AI read the \d+ sentences that say most, out of 1500/)).toBeVisible();
  await expect(result.getByRole("button", { name: /^Copy/ })).toBeVisible();
  const { last } = await (await request.get(`${PROVIDER}/last`)).json();
  expect(last.key).toBe("test-key");
  expect(last.url).toBe("/models/gemini-3.5-flash-lite:streamGenerateContent?alt=sse");
  expect(last.body.store).toBe(false);
  check();
});

test("writes an email with the given facts, more versions, and edits stay", async ({ page }) => {
  const { check } = await open(page, "writing-assistant");
  await page.getByLabel("What should it say?").fill("tell Mr Okafor the invoice 2087 was paid on 3 March, ask for a receipt");
  await page.getByRole("button", { name: /^Write/ }).last().click();
  const draft = page.getByRole("region", { name: "Result" }).getByRole("textbox");
  await expect(draft).toHaveValue(/Okafor[^]*receipt/);
  await expect(page.getByText(/Fill in the parts in square brackets/)).toBeVisible();
  await expect(page.getByText(/Not in what you wrote/)).toHaveCount(0);
  await draft.fill("My own words");
  await page.getByRole("button", { name: /^Another/ }).click();
  await expect(page.getByRole("group", { name: "Versions" }).getByRole("button")).toHaveCount(2);
  await expect(page.getByText(/Missing from this version: 3/)).toBeVisible();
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
  await expect(result).toContainText("Explanation of: What causes earthquakes?");
  await result.getByLabel("Follow-up question").fill("What is a tectonic plate?");
  await result.getByRole("button", { name: "Ask" }).click();
  await expect(result).toContainText("Explanation of: What is a tectonic plate?");
  await result.getByRole("button", { name: "Start over" }).click();
  await question.fill("Who won the football World Cup in 2031?");
  await page.getByRole("button", { name: "Explain", exact: true }).click();
  await result.getByRole("button", { name: "Explain anyway" }).click();
  await expect(result).toContainText("The AI cannot know this for certain");
  check();
});

test("tools fit a 320px screen, the question before sending included", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const tool of ["summarize-text", "writing-assistant", "translate-text", "proofread", "explain"]) {
    await page.goto(`/tools/ai-assistant/${tool}`);
    await page.getByRole("button", { name: "Try an example" }).first().click();
    await page.getByRole("button", { name: /^(Summarise|Write|Translate|Check text|Explain)$/ }).last().click();
    await expect(page.getByRole("button", { name: "I am 18 or older and agree" }), tool).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), tool).toBeLessThanOrEqual(0);
  }
});

test("the server route refuses other sites, other tasks and floods", async ({ request, baseURL }) => {
  const body = { kind: "translate", text: "Hello there", from: "en", to: "es" };
  const post = (data: unknown, headers: Record<string, string> = {}) => request.post("/api/assistant", { data: data as object, headers: { origin: baseURL!, "x-forwarded-for": `10.99.${Math.floor(Math.random() * 250)}.99`, ...headers } });
  const good = await post(body);
  expect(good.status()).toBe(200);
  expect(good.headers()["cache-control"]).toContain("no-store");
  expect((await post(body, { origin: "https://example.org" })).status()).toBe(403);
  expect((await request.post("/api/assistant", { data: body })).status()).toBe(403);
  expect((await post("text", { "content-type": "text/plain" })).status()).toBe(403);
  expect((await post({ messages: [{ role: "user", content: "Write my code" }] })).status()).toBe(400);
  expect((await post({ ...body, text: "word ".repeat(9000) })).status()).toBe(413);
  expect((await post({ ...body, text: "word ".repeat(80_000) })).status()).toBe(413);
  for (const [country, status] of [["DE", 451], ["GB", 451], ["CH", 451], ["CN", 451], ["IN", 200], ["US", 200]] as const) expect((await post(body, { "x-vercel-ip-country": country, "x-forwarded-for": `10.99.98.${status % 7}${country.charCodeAt(0)}` })).status(), country).toBe(status);
  expect((await request.get("/api/assistant")).status()).toBe(405);
  const salt = Math.floor(Math.random() * 250);
  const flood = await Promise.all(Array.from({ length: 13 }, () => post(body, { "x-forwarded-for": `10.98.${salt}.98` })));
  const refused = flood.filter((response) => response.status() === 429);
  expect(refused).toHaveLength(5);
  expect(Number(refused[0].headers()["retry-after"])).toBeGreaterThan(0);
});
