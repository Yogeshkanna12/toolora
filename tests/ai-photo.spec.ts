import { expect, test, type Page } from "@playwright/test";
import { addFiles, download, openTool } from "./helpers";

// The models run for real, so give slow machines time.
test.setTimeout(240_000);
const SLOW = { timeout: 200_000 };

/** Reads a downloaded picture back as pixels. */
async function pixels(page: Page, bytes: Uint8Array) {
  const base64 = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
    const canvas = Object.assign(document.createElement("canvas"), { width: bitmap.width, height: bitmap.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data: raw } = context.getImageData(0, 0, canvas.width, canvas.height);
    let text = "";
    for (let i = 0; i < raw.length; i += 32768) text += String.fromCharCode(...raw.subarray(i, i + 32768));
    return { width: canvas.width, height: canvas.height, raw: btoa(text) };
  }, Buffer.from(bytes).toString("base64"));
  const data = Buffer.from(base64.raw, "base64");
  const { width, height } = base64;
  return { width, height, data, at: (x: number, y: number) => [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4)] };
}

type Pixels = Awaited<ReturnType<typeof pixels>>;

/** Average difference to a clean picture, 0 to 255, inside a box or everywhere. */
function distance(a: Pixels, b: Pixels, box = { x: 0, y: 0, w: a.width, h: a.height }) {
  let sum = 0;
  for (let y = box.y; y < box.y + box.h; y++) for (let x = box.x; x < box.x + box.w; x++) for (let c = 0; c < 3; c++) sum += Math.abs(a.data[(y * a.width + x) * 4 + c] - b.data[(y * b.width + x) * 4 + c]);
  return sum / (box.w * box.h * 3);
}

/** Draws on a fixture in the page and returns the result as a PNG, so that the clean version is known exactly. */
async function damaged(page: Page, kind: "noise" | "scratch" | "dark" | "small") {
  const { readFile } = await import("node:fs/promises");
  const { fixture } = await import("./helpers");
  const source = (await readFile(fixture("ball.jpg"))).toString("base64");
  const make = (how: string) =>
    page.evaluate(async ([data, change]) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
      const small = change === "small";
      const canvas = Object.assign(document.createElement("canvas"), { width: small ? 160 : 640, height: small ? 120 : 480 });
      const context = canvas.getContext("2d")!;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      if (change === "scratch") {
        context.strokeStyle = "#fbfaf5";
        context.lineWidth = 2;
        context.beginPath();
        for (const x of [90, 200, 520]) {
          context.moveTo(x, 0);
          context.lineTo(x + 12, 480);
        }
        context.stroke();
      } else if (change === "noise" || change === "dark") {
        const image = context.getImageData(0, 0, 640, 480);
        let seed = 7;
        const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < image.data.length; i++) if (i % 4 < 3) image.data[i] = change === "dark" ? image.data[i] * 0.35 : image.data[i] + (random() + random() + random() - 1.5) * 50;
        context.putImageData(image, 0, 0);
      }
      return canvas.toDataURL("image/png").split(",")[1];
    }, [source, how]);
  return { clean: await pixels(page, Buffer.from(await make("none"), "base64")), bytes: Buffer.from(await make(kind), "base64") };
}

const upload = (page: Page, name: string, buffer: Buffer) => page.locator('input[type="file"]').setInputFiles({ name, mimeType: "image/png", buffer });

/** The part of the page that shows and corrects the cut-out. */
const opacity = (page: Page, label: RegExp, x: number, y: number) =>
  page.getByLabel(label).evaluate((view: HTMLCanvasElement, [px, py]) => view.getContext("2d")!.getImageData(px, py, 1, 1).data[3], [x, y]);

test("background remover keeps the subject and clears the rest", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/remove-background");
  const models: string[] = [];
  page.on("request", (request) => request.url().includes("/models/") && models.push(request.url()));
  await addFiles(page, "ball.jpg");
  await page.getByRole("button", { name: "Remove background" }).click();
  await expect(page.getByRole("heading", { name: "Background removed" })).toBeVisible(SLOW);
  // Both pictures are shown next to each other.
  // Read at the same moment, because the page may still be scrolling to the result.
  const [before, after] = await page.locator("figure canvas").evaluateAll((views) => views.map((view) => view.getBoundingClientRect().toJSON() as DOMRect));
  expect(after.x).toBeGreaterThan(before.x + before.width - 1);
  expect(after.y).toBeCloseTo(before.y, 0);

  const { name, bytes } = await download(page, "Download PNG");
  expect(name).toBe("ball-no-background.png");
  const result = await pixels(page, bytes);
  expect([result.width, result.height]).toEqual([640, 480]);
  for (const [x, y] of [[20, 20], [620, 20], [20, 460], [620, 460], [150, 250]]) expect(result.at(x, y)[3], `${x},${y}`).toBe(0);
  // Inside the subject nothing is changed.
  const { readFile } = await import("node:fs/promises");
  const { fixture } = await import("./helpers");
  const original = await pixels(page, await readFile(fixture("ball.jpg")));
  for (const [x, y] of [[330, 260], [280, 200], [380, 320]]) expect(result.at(x, y)).toEqual(original.at(x, y));
  // There is no person here, so the model for people is not downloaded.
  expect(models.some((url) => url.includes("/people-"))).toBe(true);
  expect(models.some((url) => url.includes("/body-"))).toBe(false);

  // The comparison works from the keyboard.
  await page.getByText("Slider", { exact: true }).click();
  const slider = page.getByRole("slider", { name: "Compare before and after" });
  await slider.focus();
  await page.keyboard.press("End");
  await expect(slider).toHaveValue("100");
  check();

  // The models are kept, so a second photo needs no network.
  await page.context().setOffline(true);
  await page.getByRole("button", { name: "Start over" }).click();
  await addFiles(page, "ball.jpg");
  await page.getByText("White", { exact: true }).click();
  await page.getByRole("button", { name: "Remove background" }).click();
  await expect(page.getByRole("heading", { name: "Background removed" })).toBeVisible(SLOW);
  const white = await pixels(page, (await download(page, "Download PNG")).bytes);
  expect(white.at(20, 20)).toEqual([255, 255, 255, 255]);
});

test("background remover keeps a whole person, and leaves out what stands behind", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/remove-background");
  await addFiles(page, "astronaut.jpg");
  await page.getByRole("button", { name: "Remove background" }).click();
  await expect(page.getByRole("heading", { name: "Background removed" })).toBeVisible(SLOW);
  const result = await pixels(page, (await download(page, "Download PNG")).bytes);
  expect([result.width, result.height]).toEqual([512, 512]);
  for (const [x, y, part] of [[225, 110, "face"], [225, 30, "hair"], [200, 300, "suit"], [90, 420, "sleeve"], [330, 420, "arm"]] as const) expect(result.at(x, y)[3], part).toBeGreaterThan(250);
  for (const [x, y, part] of [[40, 60, "flag"], [430, 60, "shuttle"], [15, 200, "wall"]] as const) expect(result.at(x, y)[3], part).toBeLessThan(5);
  check();
});

test("cut-outs can be corrected with brushes, refined and undone", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/remove-background");
  await addFiles(page, "ball.jpg");
  await page.getByRole("button", { name: "Remove background" }).click();
  await expect(page.getByRole("heading", { name: "Background removed" })).toBeVisible(SLOW);
  await page.getByText("Touch up", { exact: true }).click();
  const surface = page.getByRole("application");
  const paint = async (x: number, y: number) => {
    await surface.scrollIntoViewIfNeeded();
    const box = (await surface.boundingBox())!;
    await page.mouse.move(box.x + ((x - 15) / 640) * box.width, box.y + (y / 480) * box.height);
    await page.mouse.down();
    await page.mouse.move(box.x + ((x + 15) / 640) * box.width, box.y + (y / 480) * box.height, { steps: 5 });
    await page.mouse.up();
  };
  const seen = (x: number, y: number) => opacity(page, /^Correct the cut-out/, x, y);
  await expect.poll(() => seen(330, 260)).toBe(255);
  expect(await seen(100, 100)).toBe(0);

  await paint(100, 100); // Restore is chosen to begin with.
  await expect.poll(() => seen(100, 100)).toBe(255);
  await page.getByRole("button", { name: "Remove background brush" }).click();
  await paint(330, 260);
  await expect.poll(() => seen(330, 260)).toBe(0);

  const corrected = await pixels(page, (await download(page, "Download PNG")).bytes);
  expect(corrected.at(100, 100)[3]).toBe(255);
  expect(corrected.at(330, 260)[3]).toBe(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => seen(330, 260)).toBe(255);
  expect(await seen(100, 100)).toBe(255);
  await page.getByRole("button", { name: "Clear corrections" }).click();
  await expect.poll(() => seen(100, 100)).toBe(0);

  // From the keyboard, in the middle of the picture.
  await surface.focus();
  await page.mouse.move(0, 0);
  await page.keyboard.press("Space");
  await expect.poll(() => seen(320, 240)).toBe(0);
  await page.getByRole("button", { name: "Undo" }).click();

  // Feathering widens the outline, and edge refinement narrows it.
  const soft = async () => {
    const image = await pixels(page, (await download(page, "Download PNG")).bytes);
    let count = 0;
    for (let i = 3; i < image.data.length; i += 4) if (image.data[i] > 5 && image.data[i] < 250) count++;
    return count;
  };
  const normal = await soft();
  await page.getByLabel("Feathering").fill("16");
  expect(await soft()).toBeGreaterThan(normal * 2.5);
  await page.getByLabel("Feathering").fill("0");
  await page.getByLabel("Edge refinement").fill("0");
  const plain = await soft();
  await page.getByLabel("Edge refinement").fill("100");
  expect(await soft()).toBeLessThan(plain);
  check();
});

test("enhancer removes noise without changing the picture", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/enhance-photo");
  const { clean, bytes } = await damaged(page, "noise");
  await upload(page, "noisy.png", bytes);
  await page.getByRole("switch", { name: /Balance light/ }).uncheck();
  await page.getByRole("button", { name: "Enhance photo" }).click();
  await expect(page.getByRole("heading", { name: "Your photo is enhanced" })).toBeVisible(SLOW);
  const file = await download(page, "Download PNG");
  expect(file.name).toBe("noisy-enhanced.png");
  const result = await pixels(page, file.bytes);
  expect([result.width, result.height]).toEqual([640, 480]);
  const before = distance(await pixels(page, bytes), clean);
  expect(before).toBeGreaterThan(9);
  expect(distance(result, clean)).toBeLessThan(before * 0.55);
  check();
});

test("enhancer lifts a dark photo", async ({ page }) => {
  await openTool(page, "/tools/ai-photo/enhance-photo");
  const { clean, bytes } = await damaged(page, "dark");
  await upload(page, "dark.png", bytes);
  await page.getByRole("switch", { name: /Clean and sharpen/ }).uncheck();
  await page.getByRole("button", { name: "Enhance photo" }).click();
  await expect(page.getByRole("heading", { name: "Your photo is enhanced" })).toBeVisible(SLOW);
  const result = await pixels(page, (await download(page, "Download PNG")).bytes);
  expect(distance(result, clean)).toBeLessThan(distance(await pixels(page, bytes), clean) * 0.6);
});

test("restoration finds scratches, lets you correct them and repairs them", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/restore-photo");
  const { clean, bytes } = await damaged(page, "scratch");
  await upload(page, "old.png", bytes);
  await page.getByRole("switch", { name: /grain/ }).uncheck();
  await page.getByRole("switch", { name: /fading/ }).uncheck();
  const marks = page.getByRole("application");
  const marked = () => marks.evaluate((view: HTMLCanvasElement) => view.getContext("2d")!.getImageData(0, 0, view.width, view.height).data.filter((value, i) => i % 4 === 3 && value > 0).length);
  await expect.poll(marked).toBeGreaterThan(3 * 480 * 2);
  // Clearing and undoing are the person's own corrections.
  await page.getByRole("button", { name: "Clear marks" }).click();
  expect(await marked()).toBe(0);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await marked()).toBeGreaterThan(3 * 480 * 2);
  await page.getByRole("button", { name: "Restore photo" }).click();
  await expect(page.getByRole("heading", { name: "Your restored photo is ready" })).toBeVisible(SLOW);
  await expect(page.getByText(/best guess/)).toBeVisible();
  const result = await pixels(page, (await download(page, "Download PNG")).bytes);
  const old = await pixels(page, bytes);
  expect(distance(result, clean)).toBeLessThan(distance(old, clean) * 0.35);
  expect(distance(result, old, { x: 400, y: 20, w: 90, h: 100 })).toBeLessThan(0.5); // Undamaged areas stay as they were
  check();
});

test("object remover erases what was painted and nothing else", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/remove-object");
  await addFiles(page, "ball.jpg");
  const start = page.getByRole("button", { name: "Remove object" });
  await expect(start).toBeDisabled();
  await page.getByLabel("Brush size").fill("30");
  const canvas = page.getByRole("application");
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const at = (x: number, y: number) => [box.x + (x / 640) * box.width, box.y + (y / 480) * box.height] as const;
  await page.mouse.move(...at(250, 180));
  await page.mouse.down();
  for (const [x, y] of [[410, 180], [440, 230], [220, 230], [220, 290], [440, 290], [420, 345], [250, 345]]) await page.mouse.move(...at(x, y), { steps: 6 });
  await page.mouse.up();
  await start.click();
  await expect(page.getByRole("heading", { name: "Object removed" })).toBeVisible(SLOW);
  const result = await pixels(page, (await download(page, "Download JPG")).bytes);
  // Red is gone from where the ball was.
  let red = 0;
  for (let y = 145; y < 375; y += 5) for (let x = 215; x < 445; x += 5) if (result.at(x, y)[0] > result.at(x, y)[1] + 60) red++;
  expect(red).toBeLessThan(25); // Of about 2100
  expect(result.at(50, 50)[2]).toBeGreaterThan(180);
  check();
});

test("the brush works from the keyboard", async ({ page }) => {
  await openTool(page, "/tools/ai-photo/remove-object");
  await addFiles(page, "ball.jpg");
  await page.getByRole("application").focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("button", { name: "Remove object" })).toBeDisabled();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Remove object" })).toBeEnabled();
});

test("upscaler gives the exact size, crisper than plain resizing", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/upscale-photo");
  const { clean, bytes } = await damaged(page, "small");
  await upload(page, "small.png", bytes);
  await expect(page.getByText("320 × 240", { exact: true })).toBeVisible();
  await page.getByText("4× larger").click();
  await page.getByRole("button", { name: "Upscale photo" }).click();
  await expect(page.getByRole("heading", { name: "Your larger photo is ready" })).toBeVisible(SLOW);
  const result = await pixels(page, (await download(page, "Download PNG")).bytes);
  expect([result.width, result.height]).toEqual([640, 480]);
  // Steepest step across the edge of the ball. Plain resizing spreads it out.
  const steepest = (image: Pixels) => Math.max(...Array.from({ length: 40 }, (_, i) => Math.abs(image.at(431 + i, 260)[0] - image.at(430 + i, 260)[0])));
  const plain = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
    const canvas = Object.assign(document.createElement("canvas"), { width: 640, height: 480 });
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, 640, 480);
    return canvas.toDataURL("image/png").split(",")[1];
  }, bytes.toString("base64"));
  expect(steepest(result)).toBeGreaterThan(steepest(await pixels(page, Buffer.from(plain, "base64"))) * 1.2);
  expect(distance(result, clean)).toBeLessThan(6);
  check();
});

test("photo tools refuse bad files and can be cancelled", async ({ page }) => {
  await openTool(page, "/tools/ai-photo/enhance-photo");
  await addFiles(page, "not-really.jpg");
  await expect(page.getByRole("alert").filter({ hasText: "not-really.jpg" })).toBeVisible();
  await addFiles(page, "truncated.jpg");
  await expect(page.getByRole("alert").filter({ hasText: /damaged|could not/i })).toBeVisible();
  await addFiles(page, "photo.png");
  await page.getByRole("button", { name: "Enhance photo" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Enhance photo" })).toBeEnabled();
});

test("a failed model download is explained and can be retried", async ({ page }) => {
  await openTool(page, "/tools/ai-photo/remove-object");
  await page.route("**/models/eraser*", (route) => route.abort());
  await addFiles(page, "ball.jpg");
  await page.getByRole("application").focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Remove object" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /connection|download/i })).toBeVisible();
  await page.unroute("**/models/eraser*");
  await page.getByRole("button", { name: "Remove object" }).click();
  await expect(page.getByRole("heading", { name: "Object removed" })).toBeVisible(SLOW);
});
