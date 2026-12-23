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

/** Moves a slider and gives the preview time to follow. */
async function slide(page: Page, label: string, value: number) {
  await page.getByLabel(label, { exact: true }).fill(String(value));
  await page.waitForTimeout(900); // Longer than the pause that starts a new step to undo
}

/** A square of the restored preview, as one number for each colour. */
const shown = (page: Page, x: number, y: number, size = 20) =>
  page.getByRole("img", { name: /, restored$/ }).evaluate((view: HTMLCanvasElement, [px, py, side]) => {
    const { data } = view.getContext("2d")!.getImageData(px, py, side, side);
    return [0, 1, 2].map((c) => data.reduce((sum, value, i) => (i % 4 === c ? sum + value : sum), 0) / (side * side));
  }, [x, y, size]);

test("restoration finds damage, lets you correct it and repairs only that", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/restore-photo");
  const { clean, bytes } = await damaged(page, "scratch");
  await upload(page, "old.png", bytes);
  await page.getByRole("button", { name: "Check the damage first" }).click();
  const marks = page.getByRole("application");
  const marked = () => marks.evaluate((view: HTMLCanvasElement) => view.getContext("2d")!.getImageData(0, 0, view.width, view.height).data.filter((value, i) => i % 4 === 3 && value > 0).length);
  await expect.poll(marked, SLOW).toBeGreaterThan(3 * 480 * 2);
  expect(await marked()).toBeLessThan(640 * 480 * 0.08);
  // Clearing and undoing are the person's own corrections.
  await page.getByRole("button", { name: "Clear marks" }).click();
  expect(await marked()).toBe(0);
  await page.getByRole("button", { name: "Undo" }).click();
  expect(await marked()).toBeGreaterThan(3 * 480 * 2);

  await page.getByRole("button", { name: "Restore photo" }).click();
  await expect(page.getByRole("heading", { name: "Your restored photo is ready" })).toBeVisible(SLOW);
  await expect(page.getByText(/best guess/)).toBeVisible();
  // With everything else turned down, only the damage changes.
  await slide(page, "Restoration strength", 0);
  const file = await download(page, "Download PNG");
  expect(file.name).toBe("old-restored.png");
  const result = await pixels(page, file.bytes);
  const old = await pixels(page, bytes);
  expect([result.width, result.height]).toEqual([640, 480]);
  expect(distance(result, clean)).toBeLessThan(distance(old, clean) * 0.35);
  expect(distance(result, old, { x: 400, y: 20, w: 90, h: 100 })).toBe(0);
  // Without the repair as well, it is the original again, to the last bit.
  await slide(page, "Scratch and damage removal", 0);
  const same = await pixels(page, (await download(page, "Download PNG")).bytes);
  expect(distance(same, old)).toBe(0);
  check();
});

test("restoration removes grain, and every setting can be undone, redone and reset", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/restore-photo");
  const { clean, bytes } = await damaged(page, "noise");
  await upload(page, "grainy.png", bytes);
  await page.getByLabel("Damage detection").fill("0");
  await page.getByRole("button", { name: "Restore photo" }).click();
  await expect(page.getByRole("heading", { name: "Your restored photo is ready" })).toBeVisible(SLOW);
  const noise = page.getByLabel("Noise reduction", { exact: true });
  const suggested = Number(await noise.inputValue());
  expect(suggested).toBeGreaterThan(60); // A lot of grain, so a lot of reduction
  await slide(page, "Contrast and fading", 0);
  await slide(page, "Colour correction", 0);
  await slide(page, "Sharpness", 0);
  await slide(page, "Noise reduction", 100);
  const before = distance(await pixels(page, bytes), clean);
  expect(distance(await pixels(page, (await download(page, "Download PNG")).bytes), clean)).toBeLessThan(before * 0.35);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(noise).toHaveValue(String(suggested));
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(noise).toHaveValue("100");
  await page.getByRole("button", { name: "Reset settings" }).click();
  await expect(noise).toHaveValue(String(suggested));
  await expect(page.getByLabel("Contrast and fading")).not.toHaveValue("0");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(noise).toHaveValue("100");

  // The other format, at high quality.
  await page.getByText("JPG", { exact: true }).click();
  const file = await download(page, "Download JPG");
  expect(file.name).toBe("grainy-restored.jpg");
  expect([...file.bytes.slice(0, 3)]).toEqual([0xff, 0xd8, 0xff]);

  // The comparison works from the keyboard.
  const wipe = page.getByRole("slider", { name: "Compare before and after" });
  await wipe.focus();
  await page.keyboard.press("End");
  await expect(wipe).toHaveValue("100");
  check();
});

test("restoration repairs a faded sepia portrait without touching its tone or its face", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-photo/restore-photo");
  const { readFile } = await import("node:fs/promises");
  const { fixture } = await import("./helpers");
  const make = (damage: boolean) => page.evaluate(async ([data, cracks]) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(data as string), (c) => c.charCodeAt(0))]));
    const canvas = Object.assign(document.createElement("canvas"), { width: 512, height: 512 });
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const image = context.getImageData(0, 0, 512, 512);
    for (let i = 0; i < image.data.length; i += 4) {
      const grey = image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114;
      const faded = 80 + grey * 0.5;
      image.data.set([faded + 14, faded, faded - 24], i);
    }
    context.putImageData(image, 0, 0);
    if (cracks) {
      context.strokeStyle = "#f4eee0";
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(0, 150);
      for (let x = 0; x <= 512; x += 16) context.lineTo(x, 118 + Math.sin(x / 23) * 5 + (256 - x) * 0.09);
      context.moveTo(400, 0);
      for (let y = 0; y <= 512; y += 16) context.lineTo(400 + Math.sin(y / 31) * 9, y);
      context.stroke();
    }
    return canvas.toDataURL("image/png").split(",")[1];
  }, [data, damage] as const);
  const data = (await readFile(fixture("astronaut.jpg"))).toString("base64");
  const [whole, cracked] = [Buffer.from(await make(false), "base64"), Buffer.from(await make(true), "base64")];
  await upload(page, "portrait.png", cracked);
  await page.getByRole("button", { name: "Restore photo" }).click();
  await expect(page.getByRole("heading", { name: "Your restored photo is ready" })).toBeVisible(SLOW);

  // Contrast is back, and the print is still brown.
  const [red, , blue] = await shown(page, 60, 300);
  expect(red - blue).toBeGreaterThan(20);
  await page.getByRole("switch", { name: /original tone/ }).uncheck();
  await expect.poll(async () => { const [r, , b] = await shown(page, 60, 300); return Math.abs(r - b); }).toBeLessThan(2);
  await page.getByRole("switch", { name: /original tone/ }).check();

  // Only the repair: the face comes close to the undamaged one.
  await slide(page, "Restoration strength", 0);
  const result = await pixels(page, (await download(page, "Download PNG")).bytes);
  const [good, bad] = [await pixels(page, whole), await pixels(page, cracked)];
  const face = { x: 170, y: 60, w: 110, h: 125 };
  expect(distance(result, good, face)).toBeLessThan(distance(bad, good, face) * 0.4);
  expect(distance(result, good)).toBeLessThan(distance(bad, good) * 0.4);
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

test("an interrupted model download goes on by itself, and is kept for the next visit", async ({ page }) => {
  await openTool(page, "/tools/ai-photo/remove-object");
  let asked = 0;
  await page.route("**/models/eraser*", (route) => (asked++ ? route.continue() : route.abort()));
  const remove = async () => {
    await addFiles(page, "ball.jpg");
    await page.getByRole("application").focus();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: "Remove object" }).click();
    await expect(page.getByRole("heading", { name: "Object removed" })).toBeVisible(SLOW);
  };
  await remove();
  expect(asked).toBe(2);
  await page.reload();
  await remove();
  expect(asked).toBe(2);
});

test("a model file with the wrong contents is refused, and is not kept", async ({ page }) => {
  await openTool(page, "/tools/ai-photo/remove-object");
  await page.route("**/models/eraser*", (route) => route.fulfill({ body: Buffer.alloc(9181164), headers: { "access-control-allow-origin": "*" } }));
  await addFiles(page, "ball.jpg");
  await page.getByRole("application").focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Remove object" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /connection|download/i })).toBeVisible(SLOW);
  await page.unroute("**/models/eraser*");
  await page.getByRole("button", { name: "Remove object" }).click();
  await expect(page.getByRole("heading", { name: "Object removed" })).toBeVisible(SLOW);
});
