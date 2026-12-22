import { expect, test } from "@playwright/test";
import { tools } from "../src/config/tools";
import { addFiles } from "./helpers";

const routes = ["/", "/tools", "/tools/pdf", "/tools/image", "/tools/ai-photo", "/tools/ai-video", "/tools/ai-assistant", ...tools.map((tool) => tool.href), "/about", "/contact"];

test("no page overflows sideways at any supported width", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("intro-seen", "1"));
  for (const width of [320, 375, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const route of routes) {
      await page.goto(route);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${route} at ${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("tool workspaces fit a 320px screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  for (const [path, files] of [["pdf/jpg-to-pdf", ["landscape.jpg", "portrait.jpg"]], ["pdf/merge-split-pdf", ["ten-pages.pdf", "letter-3.pdf"]], ["pdf/pdf-to-jpg", ["ten-pages.pdf"]], ["pdf/compress-pdf", ["article.pdf"]], ["image/resize-image", ["landscape.jpg", "logo.png"]], ["image/compress-image", ["photo.png"]], ["ai-photo/remove-object", ["ball.jpg"]], ["ai-photo/restore-photo", ["ball.jpg"]], ["ai-video/video-subtitles", ["talk.webm"]]] as const) {
    await page.goto(`/tools/${path}`);
    await addFiles(page, ...files);
    await page.getByRole("complementary", { name: "Settings" }).waitFor();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("each page has its own title, description, canonical URL, share image and one h1", async ({ page }) => {
  const titles = new Set<string>();
  const descriptions = new Set<string>();
  await page.addInitScript(() => localStorage.setItem("intro-seen", "1"));
  for (const route of routes) {
    await page.goto(route);
    titles.add(await page.title());
    descriptions.add((await page.locator('meta[name="description"]').getAttribute("content"))!);
    const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute("href"))!);
    expect(canonical.pathname).toBe(route);
    await expect(page.locator('meta[property="og:image"]'), route).toHaveCount(1);
    await expect(page.locator("h1"), route).toHaveCount(1);
  }
  expect(titles.size).toBe(routes.length);
  expect(descriptions.size).toBe(routes.length);
});

test("sitemap and robots are served", async ({ request }) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const tool of tools) expect(sitemap).toContain(tool.href);
  expect(await (await request.get("/robots.txt")).text()).toContain("sitemap.xml");
});

test("the introduction has no skip button, plays once and hands over by itself", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".intro")).toBeVisible();
  await expect(page.getByRole("button", { name: /skip/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 14_000 });
  await expect(page.locator(".intro")).toBeHidden();
  await page.reload();
  await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 2_000 });
  await expect(page.locator(".intro")).toBeHidden();
});

test("removed sections are gone from every page", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("intro-seen", "1"));
  for (const route of routes) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: /good to know|^questions/i }), route).toHaveCount(0);
  }
});

test("the introduction ends by itself", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 14_000 });
  expect(await page.evaluate(() => localStorage.getItem("intro-seen"))).toBe("1");
});

test("reduced motion gets a still title and no 3D", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator(".intro-title-static")).toBeVisible();
  await expect(page.locator("canvas")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 8_000 });
  await context.close();
});

test("the site is usable without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible();
  await expect(page.locator(".intro")).toBeHidden();
  await context.close();
});

test("tool pages do not load Three.js or the PDF engines up front", async ({ page }) => {
  let bytes = 0;
  page.on("response", async (response) => {
    if (response.url().endsWith(".js")) bytes += (await response.body().catch(() => Buffer.alloc(0))).length;
  });
  await page.goto("/tools/pdf/word-to-pdf", { waitUntil: "networkidle" });
  expect(bytes).toBeGreaterThan(0);
  expect(bytes).toBeLessThan(900_000);
});

test("search works from the keyboard", async ({ page }) => {
  await page.goto("/tools");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search tools" });
  await expect(box).toBeFocused();
  await box.fill("compress my pdf");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/compress-pdf$/);
  await page.keyboard.press("Control+k");
  await box.fill("resume builder");
  await expect(page.getByRole("option").first()).toContainText("Coming soon");
  await page.keyboard.press("Enter");
  await expect(box).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
});

test("dashboard search filters, clears and explains an empty result", async ({ page }) => {
  await page.goto("/tools");
  const search = page.getByRole("textbox", { name: "Search tools" });
  await search.fill("zzzz");
  await expect(page.getByText("No tool matches “zzzz”")).toBeVisible();
  await page.getByRole("main").getByRole("button", { name: "Clear search" }).first().click();
  await expect(search).toHaveValue("");
  await page.getByRole("button", { name: "Video & Audio" }).click();
  await expect(page.getByText("Audio Extractor")).toBeVisible();
  await expect(page.getByRole("link", { name: /Audio Extractor/ })).toHaveCount(0);
});

test("mobile menu opens, traps the page behind it and closes", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 });
  await page.goto("/tools");
  await page.getByRole("button", { name: "Open menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu).toBeVisible();
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflow)).toBe("hidden");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(page.getByRole("button", { name: "Open menu" })).toBeFocused();
  await page.getByRole("button", { name: "Open menu" }).click();
  await menu.getByRole("link", { name: "About" }).click();
  await expect(page).toHaveURL(/about$/);
  await expect(menu).toBeHidden();
});

test("the security policy blocks documents from leaving", async ({ page }) => {
  await page.goto("/tools/pdf/compress-pdf");
  const blocked = await page.evaluate(() => fetch("https://example.com/", { method: "POST", body: "x" }).then(() => false, () => true));
  expect(blocked).toBe(true);
  const policy = (await page.request.get("/")).headers()["content-security-policy"];
  expect(policy).toContain("connect-src 'self' blob: data:;");
});
