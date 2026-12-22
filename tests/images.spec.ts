import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { readFileSync, statSync } from "node:fs";
import { planResize } from "../src/features/image/resize";
import { readImageInfo } from "../src/lib/image-info";
import { uniqueNames } from "../src/lib/zip";
import { addFiles, download, fixture, goOfflineOnceZipIsReady, openTool } from "./helpers";

const open = (page: Page, tool: string) => openTool(page, `/tools/image/${tool}`);
const size = (name: string) => statSync(fixture(name)).size;
const info = (bytes: Uint8Array) => readImageInfo(new Uint8Array(bytes))!;

/** Decodes both images in the browser and returns the signal-to-noise ratio in decibels. Above 30 looks the same. */
async function similarity(page: Page, a: Uint8Array, b: Uint8Array): Promise<number> {
  return page.evaluate(async (files) => {
    const pixels = await Promise.all(files.map(async (base64) => {
      const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))]));
      const context = new OffscreenCanvas(400, 300).getContext("2d")!;
      context.fillStyle = "#808080";
      context.fillRect(0, 0, 400, 300);
      context.drawImage(bitmap, 0, 0, 400, 300);
      return context.getImageData(0, 0, 400, 300).data;
    }));
    let error = 0;
    pixels[0].forEach((value, i) => (error += (value - pixels[1][i]) ** 2));
    return 10 * Math.log10(255 ** 2 / Math.max(1e-9, error / pixels[0].length));
  }, [a, b].map((bytes) => Buffer.from(bytes).toString("base64")));
}

/** Average colour of a small area, as [r, g, b, a]. */
async function colourAt(page: Page, bytes: Uint8Array, x: number, y: number): Promise<number[]> {
  return page.evaluate(async ([base64, left, top]) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(atob(base64 as string), (c) => c.charCodeAt(0))]));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return [...context.getImageData(left as number, top as number, 1, 1).data];
  }, [Buffer.from(bytes).toString("base64"), x, y]);
}

test.describe("Image Compressor", () => {
  test("shrinks every format in one batch and keeps them looking right", async ({ page }) => {
    const { check } = await open(page, "compress-image");
    const names = ["geotagged.jpg", "photo.png", "logo.png", "photo.webp"];
    await addFiles(page, ...names);
    await expect(page.getByText("900 × 1200")).toBeVisible();
    await page.getByRole("button", { name: "Compress 4 images" }).click();
    const { name, bytes } = await download(page, "Download ZIP");
    expect(name).toBe("compressed-images.zip");
    const zip = await JSZip.loadAsync(bytes);
    expect(Object.keys(zip.files)).toEqual(["geotagged-compressed.jpg", "photo-compressed.png", "logo-compressed.png", "photo-compressed.webp"]);
    for (const [index, file] of Object.values(zip.files).entries()) {
      const result = await file.async("uint8array");
      const original = readFileSync(fixture(names[index]));
      expect(result.length, file.name).toBeLessThan(original.length * 0.75);
      expect(info(result).format).toBe(info(original).format);
      expect([info(result).width, info(result).height]).toEqual([info(original).width, info(original).height]);
      expect(await similarity(page, original, result), file.name).toBeGreaterThan(32);
    }
    const logo = await zip.file("logo-compressed.png")!.async("uint8array");
    expect((await colourAt(page, logo, 2, 2))[3]).toBe(0);
    // Flat brand colours must survive, and so must partial transparency.
    expect(await colourAt(page, logo, 100, 200)).toEqual([123, 57, 252, 255]);
    await check();
  });

  test("removes location and camera details", async ({ page }) => {
    expect(readFileSync(fixture("geotagged.jpg")).includes("SecretCam")).toBe(true);
    await open(page, "compress-image");
    await addFiles(page, "geotagged.jpg");
    await page.getByRole("button", { name: "Compress image" }).click();
    await expect(page.getByRole("heading", { name: /% smaller$/ })).toBeFocused();
    const { name, bytes } = await download(page, "Download image");
    expect(name).toBe("geotagged-compressed.jpg");
    for (const word of ["SecretCam", "Exif"]) expect(Buffer.from(bytes).includes(word)).toBe(false);
  });

  test("meets an exact size limit for each format", async ({ page }) => {
    await open(page, "compress-image");
    await addFiles(page, "geotagged.jpg", "photo.png", "photo.webp", "grey.png");
    await page.getByText("Set a size limit", { exact: true }).click();
    const box = page.getByLabel("Largest size for each image");
    await box.fill("abc");
    await expect(page.getByText("Enter a whole number from 5")).toBeVisible();
    await expect(page.getByRole("button", { name: "Compress 4 images" })).toBeDisabled();
    for (const limit of [100, 20]) {
      await box.fill(String(limit));
      await page.getByRole("button", { name: "Compress 4 images" }).click();
      const zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
      const files = await Promise.all(Object.values(zip.files).map((file) => file.async("uint8array")));
      expect(files).toHaveLength(4);
      for (const file of files) expect(file.length).toBeLessThanOrEqual(limit * 1000);
      // The limit should be used, not wildly undershot.
      expect(files[0].length).toBeGreaterThan(limit * 1000 * 0.6);
      expect(await similarity(page, readFileSync(fixture("geotagged.jpg")), files[0])).toBeGreaterThan(24);
      await expect(page.getByText("Already under your limit")).toHaveCount(1);
      await page.getByRole("button", { name: "Change settings" }).click();
    }
  });

  test("keeps the original when nothing can be gained", async ({ page }) => {
    await open(page, "compress-image");
    await addFiles(page, "grey.png");
    await page.getByText("Set a size limit", { exact: true }).click();
    await page.getByRole("button", { name: "Compress image" }).click();
    await expect(page.getByRole("heading", { name: "Already under your limit" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Download/ })).toHaveCount(0);
  });
});

test.describe("Image Resizer", () => {
  test("follows proportions, and turns phone photos upright", async ({ page }) => {
    const { check } = await open(page, "resize-image");
    await addFiles(page, "geotagged.jpg", "logo.png");
    await expect(page.getByRole("button", { name: "Resize 2 images" })).toBeDisabled();
    await page.getByLabel("Width").fill("300");
    await expect(page.getByText("→ 300 × 400")).toBeVisible();
    await expect(page.getByText("→ 300 × 150")).toBeVisible();
    await page.getByRole("button", { name: "Resize 2 images" }).click();
    const zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
    expect(Object.keys(zip.files)).toEqual(["geotagged-300x400.jpg", "logo-300x150.png"]);
    const photo = await zip.file("geotagged-300x400.jpg")!.async("uint8array");
    expect(info(photo)).toMatchObject({ format: "jpg", width: 300, height: 400 });
    expect(await similarity(page, readFileSync(fixture("geotagged.jpg")), photo)).toBeGreaterThan(24);
    // The red block marks the top left corner of the upright photo.
    const [red, green] = await colourAt(page, photo, 10, 10);
    expect(red).toBeGreaterThan(200);
    expect(green).toBeLessThan(60);
    expect((await colourAt(page, await zip.file("logo-300x150.png")!.async("uint8array"), 1, 1))[3]).toBe(0);
    await check();
  });

  test("crops to a common size, scales by percentage and warns when enlarging", async ({ page }) => {
    await open(page, "resize-image");
    await addFiles(page, "landscape.jpg");
    await page.getByLabel("Common sizes").selectOption({ label: "Square post (1080 × 1080)" });
    await page.getByRole("button", { name: "Resize image" }).click();
    await expect(page.getByText("may look soft")).toBeVisible();
    expect(info((await download(page, "Download image")).bytes)).toMatchObject({ width: 1080, height: 1080 });
    await page.getByRole("button", { name: "Change settings" }).click();
    await page.getByText("Percentage", { exact: true }).click();
    await page.getByRole("button", { name: "Resize image" }).click();
    const half = await download(page, "Download image");
    expect(half.name).toBe("landscape-450x300.jpg");
    expect(info(half.bytes)).toMatchObject({ width: 450, height: 300 });
    await page.getByRole("button", { name: "Change settings" }).click();
    await page.getByLabel("Percentage of the original").fill("100");
    await page.getByRole("button", { name: "Resize image" }).click();
    await expect(page.getByRole("heading", { name: "Already that size" })).toBeVisible();
  });
});

test.describe("Image Converter", () => {
  test("converts between formats without colliding names", async ({ page }) => {
    const { check } = await open(page, "convert-image");
    await addFiles(page, "logo.png", "logo.webp", "photo.webp", "landscape.jpg");
    await page.getByRole("button", { name: "Convert 4 images" }).click();
    const zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
    expect(Object.keys(zip.files)).toEqual(["logo.jpg", "logo-2.jpg", "photo.jpg", "landscape.jpg"]);
    for (const file of Object.values(zip.files)) expect(info(await file.async("uint8array")).format).toBe("jpg");
    const logo = await colourAt(page, await zip.file("logo.jpg")!.async("uint8array"), 2, 2);
    expect(Math.min(...logo)).toBeGreaterThan(250);
    await expect(page.getByText("Transparent areas are now white")).toHaveCount(2);
    // Untouched: the very same bytes.
    expect((await zip.file("landscape.jpg")!.async("uint8array")).length).toBe(size("landscape.jpg"));
    await check();
  });

  test("keeps transparency in PNG and WebP", async ({ page }) => {
    await open(page, "convert-image");
    await addFiles(page, "logo.webp");
    await page.getByText("PNG", { exact: true }).click();
    await page.getByRole("button", { name: "Convert image" }).click();
    const png = await download(page, "Download image");
    expect(png.name).toBe("logo.png");
    expect(info(png.bytes)).toMatchObject({ format: "png", width: 800, height: 400 });
    expect((await colourAt(page, png.bytes, 2, 2))[3]).toBe(0);
    expect(await similarity(page, readFileSync(fixture("logo.webp")), png.bytes)).toBeGreaterThan(45);
    await page.getByRole("button", { name: "Start over" }).click();
    await addFiles(page, "logo.png");
    await page.getByText("WebP", { exact: true }).click();
    await page.getByRole("button", { name: "Convert image" }).click();
    const webp = await download(page, "Download image");
    expect(info(webp.bytes).format).toBe("webp");
    expect((await colourAt(page, webp.bytes, 2, 2))[3]).toBe(0);
  });

  test("says so when the browser cannot write WebP, as in Safari", async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
        original.call(this, callback, type === "image/webp" ? "image/png" : type, quality);
      };
    });
    await open(page, "convert-image");
    await addFiles(page, "landscape.jpg");
    await page.getByText("WebP", { exact: true }).click();
    await page.getByRole("button", { name: "Convert image" }).click();
    await expect(page.getByText("This browser cannot create WebP images")).toBeVisible();
  });
});

test("unsuitable images are explained, and never stop the good ones", async ({ page }) => {
  await open(page, "compress-image");
  await addFiles(page, "iphone.heic", "not-really.jpg", "ten-pages.pdf");
  await expect(page.getByText("HEIC photos are not supported yet")).toBeVisible();
  await expect(page.getByText("This file has an image name")).toBeVisible();
  await expect(page.getByText("This is not a JPG, PNG or WebP file.")).toBeVisible();
  await addFiles(page, "animated.webp", "animated.png", "huge.png", "truncated.jpg", "geotagged.jpg");
  await expect(page.getByText("Animated images are not supported, because")).toHaveCount(2);
  await expect(page.getByText("too large to open safely")).toBeVisible();
  await expect(page.getByText("This image is damaged.")).toBeVisible();
  await expect(page.getByText("4 images will be skipped.")).toBeVisible();
  await page.getByRole("button", { name: "Compress image" }).click();
  await download(page, "Download image");
});

test("a batch still finishes and downloads if the connection drops", async ({ page }) => {
  await open(page, "compress-image");
  await goOfflineOnceZipIsReady(page, () => addFiles(page, "geotagged.jpg", "photo.png"));
  await page.getByRole("button", { name: "Compress 2 images" }).click();
  const zip = await JSZip.loadAsync((await download(page, "Download ZIP")).bytes);
  expect(Object.keys(zip.files)).toHaveLength(2);
});

test("without the ZIP code a batch stops before any work, and one image still works", async ({ page }) => {
  await open(page, "compress-image");
  await page.waitForLoadState("networkidle");
  await page.context().setOffline(true);
  await addFiles(page, "geotagged.jpg", "photo.png");
  await page.getByRole("button", { name: "Compress 2 images" }).click();
  await expect(page.getByText("Check your connection")).toBeVisible();
  await page.getByRole("button", { name: "Remove photo.png" }).click();
  await page.getByRole("button", { name: "Compress image" }).click();
  await download(page, "Download image");
});

test("resize plans keep proportions and use exact sizes", () => {
  const photo = { width: 4000, height: 3000 };
  const plan = (width: number | null, height: number | null, fit: "inside" | "crop") => planResize(photo, { mode: "pixels", width, height, fit });
  expect(plan(1000, null, "inside")).toMatchObject({ width: 1000, height: 750 });
  expect(plan(null, 300, "crop")).toMatchObject({ width: 400, height: 300 });
  expect(plan(1000, 1000, "inside")).toMatchObject({ width: 1000, height: 750 });
  expect(plan(1080, 1080, "crop")).toEqual({ width: 1080, height: 1080, crop: { x: 500, y: 0, width: 3000, height: 3000 } });
  expect(planResize({ width: 5000, height: 2 }, { mode: "percent", percent: 1 })).toMatchObject({ width: 50, height: 1 });
});

test("names in a ZIP never collide", () => {
  const files = ["a.jpg", "A.jpg", "a-2.jpg", "b"].map((name) => ({ name, blob: new Blob() }));
  expect(uniqueNames(files).map((file) => file.name)).toEqual(["a.jpg", "A-2.jpg", "a-2-2.jpg", "b"]);
});
