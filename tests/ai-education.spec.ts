import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { addFiles, download, openTool } from "./helpers";

// These run against tests/fake-provider.mjs. They check the tools and the server, not the quality of the real AI.
const PROVIDER = `http://localhost:${process.env.FAKE_PROVIDER_PORT ?? 3199}`;
const TOOLS = ["lecture-notes", "diagram-generator", "viva-practice", "handwriting-to-text", "presentation-generator", "product-description"];
let visitor = 0;
test.beforeEach(async ({ page }, info) => page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${100 + (info.workerIndex % 90)}.${Math.floor(Math.random() * 250)}.${visitor++ % 250}` }));

const agree = (page: Page, ...what: ("text" | "image" | "audio")[]) => page.addInitScript((kinds) => kinds.forEach((kind) => localStorage.setItem(`toolora-ai-${kind}-cloudflare`, "yes")), what);
const path = (tool: string) => `/tools/ai-education/${tool}`;
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const alert = (page: Page, text: RegExp) => page.getByRole("alert").filter({ hasText: text }).first();
const wordText = async (bytes: Buffer) => (await (await JSZip.loadAsync(bytes)).file("word/document.xml")!.async("string")).replace(/<[^>]+>/g, " ");

/** What the page uploads. Playwright cannot see the bytes of a Blob, so the page itself takes them down. */
async function watchUploads(page: Page) {
  await page.addInitScript(() => {
    const list: { type: string; size: number; start: string; exif: boolean }[] = [];
    Object.assign(window, { uploads: list });
    const real = window.fetch;
    window.fetch = async (url, init) => {
      if (init?.body instanceof Blob) {
        const text = new TextDecoder("latin1").decode(await init.body.arrayBuffer());
        list.push({ type: (init.headers as Record<string, string>)["Content-Type"], size: init.body.size, start: text.slice(0, 4), exif: text.includes("Exif") });
      }
      return real(url, init);
    };
  });
  return () => page.evaluate(() => (window as unknown as { uploads: { type: string; size: number; start: string; exif: boolean }[] }).uploads);
}

/** Starts each tool with its own example, up to the point where something is sent. */
async function begin(page: Page, tool: string) {
  if (tool === "handwriting-to-text") await addFiles(page, "landscape.jpg");
  else await button(page, "Try an example").first().click();
  await button(page, { "lecture-notes": "Create notes", "diagram-generator": "Draw diagram", "viva-practice": "Start practising", "handwriting-to-text": "Read page", "presentation-generator": "Create slides", "product-description": "Write descriptions" }[tool]!).click();
}

/** A WAV file with a hum, and a pause every 50 seconds. */
function hum(seconds: number, rate = 8000, loud = 0.4): Buffer {
  const bytes = Buffer.alloc(44 + seconds * rate * 2);
  bytes.write("RIFF", 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(seconds * rate * 2, 40);
  for (let i = 0; i < seconds * rate; i++) bytes.writeInt16LE(Math.floor(i / rate) % 50 > 47 ? 0 : Math.round(Math.sin(i / 4) * 32000 * loud), 44 + i * 2);
  return bytes;
}
const upload = (page: Page, name: string, buffer: Buffer) => page.locator('input[type="file"]').setInputFiles({ name, mimeType: "", buffer });

test("lecture text becomes structured notes to copy and save", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await agree(page, "text");
  const { check } = await openTool(page, path("lecture-notes"), "/api/assistant");
  await expect(button(page, "Create notes")).toBeDisabled();
  await page.getByLabel("Your lecture").fill("Too short.");
  await button(page, "Create notes").click();
  await expect(alert(page, /too short/)).toBeVisible();
  await button(page, "Try an example").click();
  await button(page, "Create notes").click();
  const notes = page.getByRole("region", { name: "Notes" });
  for (const heading of ["Lecture overview", "Main topics", "Detailed notes", "Important definitions", "Key takeaways", "Revision points", "Practice questions"]) await expect(notes.getByRole("heading", { name: heading })).toBeVisible();
  // The stand-in makes up a year, which the lecture does not have.
  await expect(notes.getByText(/Not found in your lecture: 1779/)).toBeVisible();
  await notes.getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^Lecture overview\n[^#*]*$/);
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toContain("Chlorophyll: the green pigment");
  const word = await download(page, "Download Word");
  expect(word.name).toBe("lecture-notes.docx");
  expect(await wordText(word.bytes)).toMatch(/Lecture overview[^]*Calvin cycle/);
  // Documents are read here, and only their text goes on.
  await addFiles(page, "report.docx");
  await expect(page.getByText("From report.docx")).toBeVisible();
  await page.getByText("Short", { exact: true }).click();
  await button(page, "Create notes").click();
  await expect(notes.getByRole("button", { name: "Copy" })).toBeVisible();
  await page.getByLabel("Your lecture").fill("word ".repeat(8001));
  await expect(page.getByText(/^Too long/)).toBeVisible();
  await expect(button(page, "Create notes")).toBeDisabled();
  check();
});

test("recordings need their own agreement, go in short pieces and resume after a problem", async ({ page }) => {
  await agree(page, "text");
  const uploads = await watchUploads(page);
  const sent: string[] = [];
  page.on("request", (one) => { if (one.method() === "POST") sent.push(one.url()); });
  await page.goto(path("lecture-notes"));
  await page.getByText("Recording", { exact: true }).click();
  await expect(page.getByText(/sent to Cloudflare to be written down, after asking you/)).toBeVisible();
  await upload(page, "biology.wav", hum(130));
  await button(page, "Create notes").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Your recording will be sent to an AI service");
  await expect(dialog).toContainText("allowed to record");
  await dialog.getByRole("button", { name: "Not now" }).click();
  expect(sent).toEqual([]);

  let tries = 0;
  await page.route("**/api/assistant/file", (route) => (++tries === 2 ? route.abort() : route.continue()));
  await button(page, "Create notes").click();
  await dialog.getByRole("button", { name: "Agree and continue" }).click();
  await expect(alert(page, /internet connection/)).toBeVisible();
  await expect(page.getByLabel("Transcript")).toHaveValue(/photosynthesis/);
  await button(page, "Create notes").click();
  // Three pieces of the same sentence are 42 words, enough for notes.
  await expect(page.getByRole("region", { name: "Notes" }).getByRole("heading", { name: "Lecture overview" })).toBeVisible();
  expect(tries, "the first piece is not sent twice").toBe(4);
  const files = await uploads();
  expect(files).toHaveLength(4);
  for (const file of files) {
    expect(file).toMatchObject({ type: "audio/wav", start: "RIFF" });
    expect(file.size).toBeGreaterThan(200_000);
    expect(file.size).toBeLessThanOrEqual(60 * 32_000 + 44);
  }
  expect((await page.getByLabel("Transcript").inputValue()).match(/photosynthesis/g)).toHaveLength(3);
  // A corrected transcript is used without sending the sound again.
  await page.getByLabel("Transcript").fill("The lecturer talks about plants and how they grow. ".repeat(8));
  await button(page, "Create notes").click();
  await expect(page.getByRole("region", { name: "Notes" }).getByRole("button", { name: "Copy" })).toBeVisible();
  expect(tries).toBe(4);
});

test("other sound formats open, unusable recordings are explained", async ({ page }) => {
  await agree(page, "audio");
  await page.goto(path("lecture-notes"));
  await page.getByText("Recording", { exact: true }).click();
  for (const [name, file, reason] of [["fake.mp3", Buffer.from("not a sound at all, only words"), /contents are not a sound file/], ["empty.mp3", Buffer.alloc(0), /empty/], ["notes.pdf", Buffer.from("%PDF-1.7"), /not a audio file|not an? audio/]] as const) {
    await upload(page, name, file);
    await expect(alert(page, reason), name).toBeVisible();
    await expect(button(page, "Create notes")).toBeDisabled();
  }
  for (const [name, file, reason] of [["long.wav", hum(41 * 60, 3000), /41 minutes long. The limit is 40/], ["silent.wav", hum(20, 8000, 0), /silent/], ["broken.wav", hum(3).subarray(0, 60), /damaged|silent|No sound/]] as const) {
    await upload(page, name, file);
    await button(page, "Create notes").click();
    await expect(alert(page, reason), name).toBeVisible();
    await button(page, "Remove").click();
  }
  await addFiles(page, "talk.webm");
  await button(page, "Create notes").click();
  await expect(page.getByLabel("Transcript")).toHaveValue(/photosynthesis/, { timeout: 20_000 });
});

test("a description becomes a drawn diagram that zooms, changes and saves", async ({ page }) => {
  await agree(page, "text");
  const { check } = await openTool(page, path("diagram-generator"), "/api/assistant");
  await begin(page, "diagram-generator");
  const drawing = page.getByRole("img", { name: /Borrow a book/ });
  await expect(drawing).toBeVisible();
  // Real shapes: boxes, a rhombus, arrows. The link to a missing box is dropped.
  expect(await drawing.locator("path[marker-end]").count()).toBe(5);
  await expect(drawing.getByText("Search the catalogue")).toBeVisible();
  await expect(drawing.locator("b")).toHaveCount(0);
  const wide = async () => (await drawing.boundingBox())!.width;
  const before = await wide();
  await button(page, "Zoom in").click();
  await expect.poll(wide).toBeGreaterThan(before * 1.2);
  await button(page, "Fit").click();
  await expect.poll(wide).toBeCloseTo(before, 0);

  await page.getByLabel("Ask for a change").fill("Add a fee");
  await button(page, "Change it").click();
  await expect(drawing.getByText("Pay the fee")).toBeVisible();
  await page.getByText("Edit the words yourself").click();
  await page.getByLabel("Box 1", { exact: true }).fill("Look for a book");
  await expect(drawing.getByText("Look for a book")).toBeVisible();
  await button(page, "Remove box 6").click();
  await expect(drawing.getByText("Pay the fee")).toHaveCount(0);

  await page.getByText("For printing").click();
  const svg = (await download(page, "SVG")).bytes.toString("utf8");
  expect(svg).toContain("Look for a book");
  expect(svg).toContain('fill="#ffffff"');
  const size = await page.evaluate(async (text) => {
    const image = new Image();
    image.src = `data:image/svg+xml,${encodeURIComponent(text)}`;
    await image.decode();
    return image.naturalWidth;
  }, svg);
  const png = await download(page, "PNG");
  expect(png.name).toBe("borrow-a-book-b.png");
  expect(png.bytes.readUInt32BE(16)).toBe(size * 2);

  for (const [type, name, count] of [["mindmap", /Garden/, 16], ["architecture", /Shop system/, 4]] as const) {
    await page.getByLabel("Type of diagram").selectOption(type);
    await button(page, "Draw it again").click();
    await expect(page.getByRole("img", { name })).toHaveAccessibleName(new RegExp(`${count} boxes`));
  }
  await expect(page.getByRole("img", { name: /Shop system/ }).getByText("Partners")).toBeVisible();
  check();
});

test("viva practice asks one question at a time, gives feedback and sums up", async ({ page }) => {
  await agree(page, "text");
  const { check } = await openTool(page, path("viva-practice"), "/api/assistant");
  await expect(button(page, "Start practising")).toBeDisabled();
  await button(page, "Try an example").first().click();
  await page.getByRole("complementary", { name: "Settings" }).getByText("3", { exact: true }).click();
  await page.getByText("Advanced", { exact: true }).click();
  await button(page, "Start practising").click();
  await expect(page.getByRole("heading", { name: "Practice question 1?" })).toBeVisible();
  await expect(page.getByText("Practice question 2?")).toHaveCount(0);
  await expect(page.getByText("Suggested answer", { exact: true })).toHaveCount(0);
  await expect(button(page, "Check my answer")).toBeDisabled();
  await page.getByLabel("Your answer").fill("It measures the soil.");
  await button(page, "Check my answer").click();
  const feedback = page.getByRole("region", { name: "Feedback" });
  for (const text of ["Partly there", "The second point", "A sensor measures something and gives a number.", "The device measures moisture and starts the pump."]) await expect(feedback.getByText(text)).toBeVisible();
  await button(page, "Next question").click();
  await page.getByLabel("Your answer").fill("It does both.");
  await button(page, "Check my answer").click();
  await expect(feedback.getByText("Strong answer")).toBeVisible();
  await button(page, "Next question").click();
  await expect(page.getByText("Question 3 of 3")).toBeVisible();
  await button(page, "I don't know").click();
  await expect(feedback.getByText("Needs work")).toBeVisible();
  await button(page, "See my summary").click();
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary.getByText("A good start.")).toBeVisible();
  await expect(summary.locator("dd")).toHaveText(["1", "1", "1"]);
  const saved = (await download(page, "Download TXT")).bytes.toString("utf8");
  expect(saved).toMatch(/Practice question 1\?[^]*It measures the soil[^]*Practice question 3\?/);
  await button(page, "Practise 3 more questions").click();
  await expect(page.getByRole("heading", { name: "Practice question 101?" })).toBeVisible();
  await expect(page.getByText("Question 4 of 6")).toBeVisible();
  await expect(page.getByText(/Your examiner may ask something else/)).toBeVisible();
  check();
});

test("handwritten pages are read after asking, uncertain words are marked and can be corrected", async ({ page, request }) => {
  await agree(page, "text");
  const uploads = await watchUploads(page);
  const { check } = await openTool(page, path("handwriting-to-text"), "/api/assistant/file");
  await addFiles(page, "geotagged.jpg", "scan.pdf");
  const pages = page.getByRole("list", { name: "Pages" }).getByRole("listitem");
  await expect(pages.first()).toBeVisible();
  const count = await pages.count();
  expect(count).toBeGreaterThan(1);
  await button(page, `Read ${count} pages`).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Your pages will be sent to an AI service");
  expect(await uploads()).toEqual([]);
  await dialog.getByRole("button", { name: "Agree and continue" }).click();
  const text = page.getByLabel(/Compare with the page/);
  await expect(text).toHaveValue(/# Biology\n\nThe cell is the smallest \[unit\?\] of life/);
  await expect(button(page, `Page ${count}`)).toBeVisible();
  const sent = await uploads();
  expect(sent).toHaveLength(count);
  for (const file of sent) {
    expect(file.size).toBeLessThan(3_000_000);
    expect(file, "place and camera details are left out").toMatchObject({ type: "image/jpeg", exif: false });
  }
  const { last } = (await (await request.get(`${PROVIDER}/last`)).json()) as { last: { authorization: string } };
  expect(last.authorization).toContain("test-key");

  await expect(page.getByText(`${count * 2} uncertain places`)).toBeVisible();
  await button(page, "unit").click();
  expect(await text.evaluate((area: HTMLTextAreaElement) => area.value.slice(area.selectionStart, area.selectionEnd))).toBe("[unit?]");
  await button(page, "Accept unit").click();
  await expect(text).toHaveValue(/smallest unit of life/);
  await text.fill("Corrected by hand");
  const saved = (await download(page, "Download TXT")).bytes.toString("utf8");
  expect(saved).toContain("Corrected by hand");
  expect(saved.match(/Nucleus/g)).toHaveLength(count - 1);
  expect(await wordText((await download(page, "Download Word")).bytes)).toContain("Corrected by hand");
  // A page that is turned has to be read again.
  await button(page, "Turn page 1").click();
  await expect(button(page, "Read page")).toBeEnabled();
  await button(page, "Read page").click();
  await expect(text).toHaveValue(/smallest/);
  check();
});

test("poor and wrong pages are explained", async ({ page }) => {
  await agree(page, "image");
  await page.goto(path("handwriting-to-text"));
  await expect(button(page, "Read page")).toBeDisabled();
  for (const [name, reason] of [["iphone.heic", /HEIC/], ["fake.pdf", /not a PDF/], ["not-really.jpg", /not a JPG/], ["report.docx", /not a JPG, PNG, WebP or PDF/], ["protected.pdf", /password/i], ["corrupt.pdf", /damaged/]] as const) {
    await addFiles(page, name);
    await expect(alert(page, reason), name).toBeVisible();
  }
  const picture = (style: string) => page.evaluate(async (how) => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = how === "small" ? [300, 400] : [900, 1200];
    const context = canvas.getContext("2d")!;
    context.fillStyle = how === "dark" ? "#0a0a0a" : how === "pale" ? "#fafafa" : "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.filter = how === "blurred" ? "blur(22px)" : "none";
    context.fillStyle = how === "dark" ? "#222" : how === "pale" ? "#f2f2f2" : "#111";
    context.font = "60px serif";
    for (let y = 80; y < canvas.height; y += 90) context.fillText("Some written words here", 40, y);
    return canvas.toDataURL("image/png").split(",")[1];
  }, style);
  for (const [style, reason] of [["small", /small/], ["dark", /very dark/], ["pale", /hardly stands out/], ["blurred", /out of focus/], ["good", null]] as const) {
    await upload(page, `${style}.png`, Buffer.from(await picture(style), "base64"));
    await expect(page.getByRole("list", { name: "Pages" }).getByRole("img", { name: `${style}.png` })).toBeVisible();
    if (reason) await expect(page.getByText(new RegExp(`${style}.png: .*${reason.source}`))).toBeVisible();
    else await expect(page.getByText(/words may be misread/)).toHaveCount(0);
    await button(page, "Remove page 1").click();
  }
  await addFiles(page, "ten-pages.pdf");
  await expect(button(page, "Read 10 pages")).toBeVisible({ timeout: 20_000 });
  await addFiles(page, "ten-pages.pdf");
  await expect(button(page, "Read 20 pages")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('input[type="file"]')).toBeDisabled();
});

test("slides are previewed, edited and saved as a real PowerPoint file", async ({ page }) => {
  await agree(page, "text");
  const { check } = await openTool(page, path("presentation-generator"), "/api/assistant");
  await expect(button(page, "Create slides")).toBeDisabled();
  await page.getByLabel("Content").fill("The garden has 46 students. TEST-LONG");
  // On a busy computer the first input can come before the page is ready for it.
  await expect(async () => {
    await page.getByRole("slider").fill("7");
    await page.getByRole("slider").fill("6");
    await expect(page.getByText(/^6( slides)?$/).first()).toBeVisible({ timeout: 500 });
  }).toPass();
  await button(page, "Create slides").click();
  await expect(page.getByRole("img", { name: "Slide 1: The school garden" })).toBeVisible();
  await expect(page.getByText("Slide 1 of 6")).toBeVisible();
  // One slide gets far too much text by hand. It goes on over more slides.
  await button(page, /^6\. Slide about part 5/).click();
  await page.getByLabel("Points, one on each line").fill(Array.from({ length: 12 }, () => "A long point with many words. ".repeat(6)).join("\n"));
  await expect(page.getByText(/^Slide 6 of [7-9]/)).toBeVisible();
  const total = Number(/of (\d+)/.exec(await page.getByText(/^Slide 6 of/).innerText())![1]);
  await button(page, /^1\. The school garden/).click();
  await expect(page.getByText(/continue on a second slide/)).toBeVisible();
  for (let i = 1; i <= total; i++) {
    const slide = page.getByRole("img", { name: new RegExp(`^Slide ${i}: `) });
    await expect(slide).toBeVisible();
    const outside = await slide.evaluate((svg: Element) => {
      const frame = svg.getBoundingClientRect();
      return [...svg.querySelectorAll("text")].map((text) => ({ text: text.textContent, box: text.getBoundingClientRect() })).filter(({ box }) => box.left < frame.left || box.right > frame.right || box.top < frame.top || box.bottom > frame.bottom).map(({ text }) => text);
    });
    expect(outside, `slide ${i}`).toEqual([]);
    if (i < total) await button(page, "Next").click();
  }
  await button(page, /^2\. Slide about part 1/).click();
  await page.getByLabel("Slide title").fill("Our first year");
  await page.getByLabel("Points, one on each line").fill("Twelve students began\nNow there are 46");
  await page.getByLabel("Speaker notes").fill("Thank the parents.");
  await expect(page.getByRole("img", { name: "Slide 2: Our first year" }).getByText("Twelve students began")).toBeVisible();
  await button(page, "Move Our first year down").click();
  await expect(page.getByRole("img", { name: "Slide 3: Our first year" })).toBeVisible();
  await button(page, "Remove Slide about part 4").click();
  await button(page, "Add a slide").click();
  await expect(page.getByRole("img", { name: /New slide/ })).toBeVisible();
  await page.getByText("Warm", { exact: true }).click();

  const file = await download(page, "Download PowerPoint");
  expect(file.name).toBe("The school garden.pptx");
  const zip = await JSZip.loadAsync(file.bytes);
  const names = Object.keys(zip.files);
  expect(names.filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))).toHaveLength(total);
  const third = await zip.file("ppt/slides/slide3.xml")!.async("string");
  expect(third).toContain("Our first year");
  expect(third).toContain("FBF6EC");
  expect(await zip.file("ppt/notesSlides/notesSlide3.xml")!.async("string")).toContain("Thank the parents.");
  // From a topic alone, the visitor is told where the facts come from.
  await page.getByLabel("Content").fill("");
  await page.getByLabel("Topic").fill("Bees");
  await button(page, "Create again").click();
  await expect(page.getByText(/AI's general knowledge/)).toBeVisible();
  check();
});

test("product texts come in every length, and invented claims are pointed out", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await agree(page, "text");
  const { check } = await openTool(page, path("product-description"), "/api/assistant");
  await page.getByLabel("Product name").fill("Harbor backpack");
  await expect(button(page, "Write descriptions")).toBeDisabled();
  await button(page, "Try an example").click();
  await page.getByLabel("Tone").selectOption("playful");
  await button(page, "Write descriptions").click();
  for (const name of ["Short description", "Standard description", "Detailed description", "Product highlights", "Key selling points"]) await expect(page.getByRole("region", { name })).toBeVisible();
  const warning = page.getByText(/You did not mention:/);
  await expect(warning).toContainText("lifetime");
  await expect(warning).toContainText("99");
  await expect(warning).not.toContainText("18");
  await page.getByRole("region", { name: "Product highlights" }).getByRole("button", { name: "Copy" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("- 18 litres\n- Cotton canvas");
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).toContain("Key selling points");
  await button(page, "Another version").click();
  await expect(page.getByText("A second short text.")).toBeVisible();
  await button(page, "Version 1").click();
  await expect(page.getByText("A canvas backpack for every day.")).toBeVisible();
  check();
});

test("every tool asks once, loads no model, and never asks for a parent", async ({ page }) => {
  test.setTimeout(90_000);
  const models: string[] = [];
  page.on("request", (request) => { if (/\/models\/|wllama|bergamot|\.gguf|\.onnx/.test(request.url())) models.push(request.url()); });
  for (const tool of TOOLS) {
    await page.goto(path(tool));
    await page.evaluate(() => localStorage.clear());
    await begin(page, tool);
    const dialog = page.getByRole("dialog");
    await expect(dialog, tool).toContainText("Cloudflare");
    await expect(dialog).not.toContainText(/parent|guardian|adult/i);
    await dialog.getByRole("button", { name: "Agree and continue" }).click();
    await expect(page.getByText("AI can", { exact: false }).or(page.getByRole("region", { name: /Question|Descriptions|Text/ })).first(), tool).toBeVisible();
    await expect(page.getByText(/Nothing to download|Leave out anything private/), tool).toHaveCount(0);
    await expect(page.locator("main")).not.toContainText(/guardian|ask a parent|download(ing)? (the )?model/i);
    expect(await page.evaluate(() => Object.keys(localStorage).length), tool).toBe(1);
  }
  expect(models).toEqual([]);
});

test("problems at the provider are explained in every tool, and work can be cancelled", async ({ page, context }) => {
  test.setTimeout(90_000);
  await agree(page, "text", "image", "audio");
  for (const tool of TOOLS) {
    await page.goto(path(tool));
    const url = `**/api/assistant${tool === "handwriting-to-text" ? "/file" : ""}`;
    await page.route(url, (route) => route.fulfill({ status: 503, json: { error: "The AI service has not been set up on this site yet." } }));
    await begin(page, tool);
    await expect(alert(page, /not been set up/), tool).toBeVisible();
    await page.unroute(url);
    await page.route(url, (route) => route.fulfill({ status: 200, contentType: "application/x-ndjson", body: '{"error":"The free AI allowance of this site is used up for today. Please try again tomorrow.","retryAfter":40000}\n' }));
    const again = page.getByRole("complementary", { name: "Settings" }).getByRole("button").last();
    await again.click();
    await expect(alert(page, /used up for today/), tool).toBeVisible();
    await page.unroute(url);
    await page.route(url, () => {}); // Never answers.
    await again.click();
    await button(page, "Cancel").click();
    await expect(button(page, "Cancel"), tool).toHaveCount(0);
    await page.unroute(url);
    await context.setOffline(true);
    await again.click();
    await expect(alert(page, /internet connection/), tool).toBeVisible();
    await context.setOffline(false);
    await again.click();
    await expect(page.getByRole("alert").filter({ hasText: "That didn't work" }), tool).toHaveCount(0);
  }
});

test("a list that the AI left empty is not shown", async ({ page }) => {
  await agree(page, "text");
  await page.goto(path("product-description"));
  await page.getByLabel("Product name").fill("Mug");
  await page.getByLabel("Features").fill("Blue TEST-FEW");
  await button(page, "Write descriptions").click();
  await expect(page.getByRole("region", { name: "Product highlights" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Key selling points" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Detailed description" })).toContainText("Second paragraph");
  expect((await download(page, "Download TXT")).bytes.toString("utf8")).not.toContain("Key selling points");
});

test("an unusable answer and real provider errors reach the visitor in plain words", async ({ page }) => {
  await agree(page, "text");
  await page.goto(path("diagram-generator"));
  for (const [word, message] of [["TEST-NOLIST", /Describe it differently/], ["TEST-BROKEN", /unusable answer/], ["TEST-DOWN", /not available right now/], ["TEST-DAILY", /used up for today/], ["TEST-BREAK", /not available right now/]] as const) {
    await page.getByLabel("What should the diagram show?").fill(`A process ${word}`);
    await button(page, "Draw diagram").click();
    await expect(alert(page, message), word).toBeVisible();
    await expect(page.getByText("secret detail")).toHaveCount(0);
  }
});

test("all six tools fit phones, tablets and computers", async ({ page }) => {
  test.setTimeout(120_000);
  await agree(page, "text", "image");
  for (const tool of TOOLS) {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto(path(tool));
    await begin(page, tool);
    await expect(page.getByRole("region", { name: /^(Notes|Diagram|Question|Text|Presentation|Descriptions)$/ }), tool).toBeVisible();
    await expect(button(page, "Cancel")).toHaveCount(0);
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `${tool} at ${width}`).toBeLessThanOrEqual(0);
    }
  }
});

test("the file route refuses other sites, other files and floods", async ({ request, baseURL }) => {
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(1000)]);
  const post = (data: Buffer, type = "image/jpeg", headers: Record<string, string> = {}) => request.post("/api/assistant/file", { data, headers: { origin: baseURL!, "content-type": type, "x-forwarded-for": `10.97.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`, ...headers } });
  const good = await post(jpeg);
  expect(good.status()).toBe(200);
  expect(good.headers()["cache-control"]).toContain("no-store");
  expect(await good.text()).toContain("smallest");
  expect((await post(jpeg, "image/jpeg", { origin: "https://example.org" })).status()).toBe(403);
  expect((await post(jpeg, "application/pdf")).status()).toBe(415);
  expect((await post(Buffer.from("%PDF-1.7 ".repeat(200)))).status()).toBe(400);
  expect((await post(Buffer.concat([jpeg, Buffer.alloc(3_000_000)]))).status()).toBe(413);
  expect((await post(jpeg, "audio/wav")).status()).toBe(400);
  expect(await (await post(Buffer.concat([hum(2, 16_000), Buffer.from("TEST-NOISE")]), "audio/wav")).text()).not.toContain("Thanks for watching");
  expect(await (await post(Buffer.concat([jpeg, Buffer.from("TEST-DAILY")]))).text()).toContain("used up for today");
  expect(await (await post(Buffer.concat([hum(2, 16_000), Buffer.from("TEST-DOWN")]), "audio/wav")).text()).toContain("not available right now");
  const salt = Math.floor(Math.random() * 250);
  const flood = await Promise.all(Array.from({ length: 23 }, () => post(jpeg, "image/jpeg", { "x-forwarded-for": `10.96.${salt}.96` })));
  expect(flood.filter((response) => response.status() === 429)).toHaveLength(3);
});
