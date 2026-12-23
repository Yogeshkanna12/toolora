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

test("the hero shows its pictures, and the person never covers the words", async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const page = await context.newPage();
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [844, 390], [1024, 768], [1280, 720], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto("/", { referer: new URL("/tools", test.info().project.use.baseURL).href });
    const images = page.locator(".hero-scenery img, .hero-person img");
    await expect(images).toHaveCount(2);
    await expect.poll(() => images.evaluateAll((all) => all.every((image) => (image as HTMLImageElement).naturalWidth > 0))).toBe(true);
    const person = (await page.locator(".hero-person").boundingBox())!;
    for (const part of await page.locator(".hero-copy :is(h1 span, p, a)").all()) {
      // The words themselves, not the full width of their line.
      const text = await part.evaluate((element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const box = range.getBoundingClientRect();
        return { right: box.right, bottom: box.bottom };
      });
      expect(text.right <= person.x || text.bottom <= person.y, `${width}x${height}: ${await part.textContent()}`).toBe(true);
    }
  }
  await context.close();
});

const head = (page: Page) => page.locator(".hero-person canvas");
const headFrame = async (page: Page) => Number(await head(page).getAttribute("data-frame"));
const skipIntro = () => ({ referer: new URL("/tools", test.info().project.use.baseURL).href });

test("the person's head follows the pointer, and holds still when it stops", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
  page.on("pageerror", (error) => problems.push(error.message));
  await page.goto("/", skipIntro());
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  const { width } = page.viewportSize()!;
  const picture = () => head(page).evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const forward = await picture();

  // Every frame on the way is shown, in order: it turns, it does not jump.
  await head(page).evaluate((canvas) => {
    const seen: number[] = ((window as unknown as { seen: number[] }).seen = []);
    new MutationObserver(() => seen.push(Number(canvas.dataset.frame))).observe(canvas, { attributeFilter: ["data-frame"] });
  });
  await page.mouse.move(width * 0.5, 300);
  await page.mouse.move(2, 300, { steps: 60 });
  await expect(head(page)).toHaveAttribute("data-frame", "0");
  const seen = await page.evaluate(() => (window as unknown as { seen: number[] }).seen);
  expect(seen).toEqual([...seen].sort((a, b) => b - a));
  expect(seen.length).toBeGreaterThan(8);
  expect(await picture()).not.toBe(forward);

  await page.waitForTimeout(400);
  expect(await headFrame(page)).toBe(0);

  await page.mouse.move(width * 0.25, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "10");
  await page.mouse.move(width * 0.5, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  expect(await picture()).toBe(forward);

  // The same on the other side, and all the way across.
  await page.mouse.move(width - 2, 300, { steps: 60 });
  await expect(head(page)).toHaveAttribute("data-frame", "39");
  const right = await picture();
  expect(right).not.toBe(forward);
  await page.mouse.move(2, 300, { steps: 60 });
  await expect(head(page)).toHaveAttribute("data-frame", "0");
  expect(await picture()).not.toBe(right);
  expect(problems).toEqual([]);
});

test("a finger turns the head, and the page still scrolls", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await page.goto("/", skipIntro());
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  const client = await context.newCDPSession(page);
  const touch = (type: string, x?: number, y = 300) =>
    client.send("Input.dispatchTouchEvent", { type: type as "touchStart", touchPoints: x === undefined ? [] : [{ x, y }] });
  await touch("touchStart", 300);
  for (let x = 290; x >= 20; x -= 15) await touch("touchMove", x);
  await expect(head(page)).toHaveAttribute("data-frame", "0");
  for (let x = 30; x <= 400; x += 15) await touch("touchMove", x);
  await expect(head(page)).toHaveAttribute("data-frame", "39");
  await touch("touchEnd");
  await expect(head(page)).toHaveAttribute("data-frame", "20");

  await touch("touchStart", 200, 600);
  for (let y = 580; y >= 200; y -= 20) await touch("touchMove", 200, y);
  await touch("touchEnd");
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(150);
  await context.close();
});

test("the head follows the pointer over the whole hero, and only there", async ({ page }) => {
  await page.goto("/", skipIntro());
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  await page.waitForLoadState("networkidle");
  const { width, height } = page.viewportSize()!;
  // The menu lies over the hero.
  await page.mouse.move(2, 20);
  await expect(head(page)).toHaveAttribute("data-frame", "0");
  await page.mouse.move(width - 2, 20);
  await expect(head(page)).toHaveAttribute("data-frame", "39");
  // At the far right the picture still reaches the edge of the screen.
  await page.waitForTimeout(700);
  const person = (await page.locator(".hero-person canvas").boundingBox())!;
  expect(person.x + person.width).toBeGreaterThanOrEqual(width);

  // A narrower window measures again.
  await page.setViewportSize({ width: 1100, height });
  await page.mouse.move(275, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "10");

  // The next section does not turn him, and out of sight nothing is drawn.
  await page.evaluate(() => scrollTo({ top: innerHeight / 2, behavior: "instant" }));
  await page.mouse.move(2, height - 10);
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  await page.evaluate(() => scrollTo({ top: innerHeight * 1.5, behavior: "instant" }));
  await page.waitForTimeout(300);
  await page.mouse.move(2, 300, { steps: 5 });
  await page.waitForTimeout(300);
  expect(await headFrame(page)).toBe(20);
});

test("on the way back his eyes go first, and small moves leave them alone", async ({ page }) => {
  const eyesLoaded = page.waitForResponse("**/hero/head-eyes.webp");
  await page.goto("/", skipIntro());
  await eyesLoaded;
  const { width } = page.viewportSize()!;
  await page.mouse.move(2, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "0");
  await page.waitForTimeout(500);
  type Seen = { frame: number; eyes?: string };
  await head(page).evaluate((canvas) => {
    const seen: Seen[] = ((window as unknown as { seen: Seen[] }).seen = []);
    new MutationObserver(() => seen.push({ frame: Number(canvas.dataset.frame), eyes: canvas.dataset.eyes })).observe(canvas, { attributeFilter: ["data-frame", "data-eyes"] });
  });
  const seen = () => page.evaluate(() => (window as unknown as { seen: Seen[] }).seen.splice(0));

  await page.mouse.move(width * 0.05, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "2");
  await page.waitForTimeout(300);
  expect((await seen()).filter(({ eyes }) => eyes === "ahead")).toEqual([]);

  await page.mouse.move(width * 0.5, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  await expect(head(page)).toHaveAttribute("data-eyes", "with-head");
  // They are there before the head has made a quarter of its way.
  const first = (await seen()).find(({ eyes }) => eyes === "ahead");
  expect(first?.frame).toBeLessThan(7);
});

test("turning on reduced motion brings the portrait back", async ({ page }) => {
  await page.goto("/", skipIntro());
  await expect(head(page)).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(head(page)).toHaveCount(0);
  await expect(page.locator(".hero-person img")).toHaveCSS("opacity", "1");
});

test("the portrait stays when the head frames cannot be used", async ({ browser }) => {
  for (const reducedMotion of ["reduce", "no-preference"] as const) {
    const context = await browser.newContext({ reducedMotion });
    const page = await context.newPage();
    let asked = 0;
    await page.route("**/hero/head-*.webp", (route) => (asked++, route.fulfill({ status: 503 })));
    await page.goto("/", skipIntro());
    await page.waitForLoadState("networkidle");
    await page.mouse.move(100, 300);
    await expect.poll(() => asked).toBe(reducedMotion === "reduce" ? 0 : 2);
    await expect(head(page)).toHaveCount(0);
    await expect(page.locator(".hero-person img")).toHaveCSS("opacity", "1");
    await context.close();
  }
});

test("one missing side does not stop the other", async ({ page }) => {
  await page.route("**/hero/head-left.webp", (route) => route.fulfill({ status: 503 }));
  await page.goto("/", skipIntro());
  await expect(head(page)).toHaveAttribute("data-frame", "20");
  const { width } = page.viewportSize()!;
  await page.mouse.move(width - 2, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "39");
  await page.mouse.move(2, 300);
  await expect(head(page)).toHaveAttribute("data-frame", "20");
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
  // At most one other address: the host of the AI models, when the build has one.
  const host = process.env.NEXT_PUBLIC_ASSET_BASE_URL ? ` ${new URL(process.env.NEXT_PUBLIC_ASSET_BASE_URL).origin}` : "";
  expect(policy).toContain(`connect-src 'self'${host} blob: data:;`);
  expect(policy).toMatch(/script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval';/);
});
