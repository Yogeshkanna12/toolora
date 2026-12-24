import { chromium, devices, expect, test, type Page } from "@playwright/test";
import { tools } from "../src/config/tools";
import { addFiles } from "./helpers";

const routes = ["/", "/tools", "/tools/pdf", "/tools/image", "/tools/ai-photo", "/tools/ai-video", "/tools/ai-assistant", "/tools/ai-education", ...tools.map((tool) => tool.href), "/about", "/contact"];

test("no page overflows sideways at any supported width", async ({ page }) => {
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

test("the introduction starts every fresh visit, and never plays inside the site", async ({ browser }) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({ reducedMotion: "reduce" });
  // A mark left by an earlier version of the site must not matter.
  await context.addInitScript(() => { localStorage.setItem("intro-seen", "1"); sessionStorage.setItem("intro-seen", "1"); });
  const problems: string[] = [];
  const watch = (page: Page) => page.on("pageerror", (error) => problems.push(error.message)).on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  const plays = async (page: Page) => {
    await expect(page.locator(".intro")).toBeVisible();
    await expect(page.getByRole("button", { name: /skip/i })).toHaveCount(0);
    await expect(page.locator(".intro")).toBeHidden({ timeout: 14_000 });
    await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible();
  };
  const first = await context.newPage();
  watch(first);
  await first.goto("/");
  await plays(first);
  await first.reload();
  await plays(first);

  // Through the site and back home, by link and by the Back button.
  await first.getByRole("link", { name: "Explore All Tools" }).click();
  await expect(first).toHaveURL(/\/tools$/);
  await first.goBack();
  await expect(first.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 2000 });
  await expect(first.locator(".intro")).toBeHidden();
  await first.goto("/tools");
  await first.getByRole("banner").getByRole("link", { name: "Home", exact: true }).click();
  await expect(first.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 2000 });
  await expect(first.locator(".intro")).toBeHidden();
  // An inside link that does load a new page.
  await first.goto("/", { referer: new URL("/tools", first.url()).href });
  await expect(first.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 2000 });
  await expect(first.locator(".intro")).toBeHidden();
  await first.close();

  const later = await context.newPage();
  watch(later);
  await later.goto("/");
  await plays(later);
  expect(problems).toEqual([]);
  await context.close();
});

test("a closed and reopened browser shows the introduction again", async ({}, info) => {
  const profile = info.outputPath("profile");
  for (let visit = 0; visit < 2; visit++) {
    const context = await chromium.launchPersistentContext(profile, { reducedMotion: "reduce", baseURL: info.project.use.baseURL });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.locator(".intro"), `visit ${visit + 1}`).toBeVisible();
    await expect(page.locator(".intro")).toBeHidden({ timeout: 14_000 });
    await context.close();
  }
});

test("a direct link to a tool or a section opens it at once", async ({ page }) => {
  for (const path of ["/tools", "/tools/pdf/merge-split-pdf", "/#privacy"]) {
    await page.goto(path);
    await expect(page.locator("html")).not.toHaveAttribute("data-intro");
    await expect(page.locator("h1").first()).toBeVisible({ timeout: 2000 });
  }
});

test("removed sections are gone from every page", async ({ page }) => {
  for (const route of routes) {
    await page.goto(route);
    await expect(page.getByRole("heading", { name: /good to know|^questions/i }), route).toHaveCount(0);
  }
});

test("the introduction ends by itself", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Explore All Tools" })).toBeVisible({ timeout: 14_000 });
  expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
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

test("the hero shows the valley and its words, and nobody stands in it", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [844, 390], [1024, 768], [1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/", { referer: new URL("/tools", test.info().project.use.baseURL).href });
    const images = page.locator(".hero img");
    await expect(images).toHaveCount(1);
    await expect.poll(() => images.evaluate((image) => (image as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    const hero = (await page.locator(".hero").boundingBox())!;
    expect(hero.height).toBeGreaterThanOrEqual(height);
    for (const part of await page.locator(".hero-copy :is(h1 span, p, a)").all()) {
      const box = (await part.boundingBox())!;
      expect(box.x + box.width <= width && box.y + box.height <= hero.y + hero.height, `${width}x${height}: ${await part.textContent()}`).toBe(true);
    }
  }
  await context.close();
});

test("light follows the cursor over the hero, stays behind the buttons and comes to rest", async ({ page }) => {
  test.setTimeout(90_000);
  // Test machines have no graphics chip, so time passes evenly here. The count is of what the light draws.
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    let time = 1000;
    let seen = 0;
    window.requestAnimationFrame = (run) => request((now) => { if (now !== seen) { seen = now; time += 1000 / 60; } run(time); });
    const draw = WebGL2RenderingContext.prototype.drawArrays;
    WebGL2RenderingContext.prototype.drawArrays = function (...args) {
      if ((this.canvas as HTMLCanvasElement).className === "glow-cursor__canvas") document.documentElement.dataset.drawn = String(Number(document.documentElement.dataset.drawn ?? 0) + 1);
      draw.apply(this, args);
    };
  });
  // Without the moving water, only the light can change this part of the picture.
  await page.route("**/hero/valley*.webp", (route) => route.abort());
  await page.setViewportSize({ width: 1024, height: 700 });
  await page.goto("/", { referer: new URL("/tools", test.info().project.use.baseURL).href });
  await expect(page.locator(".glow-cursor__canvas")).toHaveCount(1);
  const drawn = () => page.evaluate(() => Number(document.documentElement.dataset.drawn ?? 0));
  const lime = async () => {
    const shot = (await page.screenshot({ clip: { x: 650, y: 250, width: 200, height: 100 } })).toString("base64");
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const context = Object.assign(document.createElement("canvas"), { width: 200, height: 100 }).getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data: pixels } = context.getImageData(0, 0, 200, 100);
      let bright = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 1] > 150 && pixels[i + 1] > pixels[i + 2] + 50) bright++;
      return bright;
    }, shot);
  };
  await page.mouse.move(640, 300);
  await page.waitForTimeout(1200);
  expect(await lime()).toBe(0);
  await page.mouse.move(840, 300, { steps: 12 });
  await expect.poll(lime).toBeGreaterThan(100);

  // It leaves quickly, and drawing must still end.
  await page.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent("pointerleave")));
  await expect.poll(async () => { const before = await drawn(); await page.waitForTimeout(400); return (await drawn()) - before; }, { timeout: 30_000 }).toBe(0);
  expect(await lime()).toBe(0);

  await page.getByRole("link", { name: "Explore All Tools" }).click();
  await expect(page).toHaveURL(/\/tools$/);
});

test("there is no cursor light on phones, with reduced motion or during the introduction", async ({ browser }) => {
  const referer = new URL("/tools", test.info().project.use.baseURL).href;
  for (const options of [{ ...devices["Pixel 7"] }, { reducedMotion: "reduce" as const }]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    await page.goto("/", { referer });
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".hero-glow")).toHaveCount(0);
    await context.close();
  }
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-intro", "play");
  await expect(page.locator(".hero-glow")).toHaveCount(0);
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
  await box.fill("zzzz");
  await expect(page.getByRole("option")).toHaveCount(0);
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
  await page.getByRole("button", { name: "AI Video Tools" }).click();
  const cards = page.getByRole("main").locator("section li");
  await expect(cards).toHaveCount(tools.filter((tool) => tool.category === "ai-video").length);
  await expect(cards.first().getByRole("link")).toBeVisible();
});

test("only tools that work are listed", async ({ page }) => {
  for (const route of ["/", "/tools", "/about"]) {
    await page.goto(route);
    await expect(page.locator("body"), route).not.toContainText(/coming soon|Text & Writing|Mathematics & Calculations|Video & Audio|Job Seekers/i);
  }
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
  // At most one other address: the host of the AI models, when the build has one.
  const host = process.env.NEXT_PUBLIC_ASSET_BASE_URL ? ` ${new URL(process.env.NEXT_PUBLIC_ASSET_BASE_URL).origin}` : "";
  expect(policy).toContain(`connect-src 'self'${host} blob: data:;`);
  expect(policy).toMatch(/script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';/);
});
