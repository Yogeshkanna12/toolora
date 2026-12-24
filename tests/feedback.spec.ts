import { devices, expect, test, type BrowserContext, type Page } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FEATURES, RATINGS, TYPES, checkFeedback, isEmail } from "../src/features/feedback/feedback";
import { MAX_ADDRESS, draftOf } from "../src/features/feedback/gmail";

const RECIPIENT = "ah4royal@gmail.com";
const SUBJECT = "New Toolsmith Feedback";
const OPENED = "Almost done: press Send in the Gmail tab. Your feedback has not been sent yet.";
const BLOCKED = "Your browser blocked the Gmail window. Use the button below to open it.";
const good = { name: "Asha Rao", email: "asha@example.com", feature: "Mobile Experience", type: "", rating: 4, message: "Merging my PDF files was quick and easy." };
const send = (page: Page) => page.getByRole("button", { name: "Continue in Gmail" });
async function fill(page: Page, message = good.message) {
  await page.getByLabel("Name", { exact: true }).fill(`  ${good.name} `);
  await page.getByLabel("Email", { exact: true }).fill(` ${good.email} `);
  await page.getByLabel("What is it about?").selectOption(good.feature);
  await page.getByRole("radio", { name: /^4 stars/ }).check({ force: true });
  await page.getByLabel("Your feedback").fill(message);
}

test.describe("rules", () => {
  const errors = (change: object) => Object.keys(checkFeedback({ ...good, ...change }).errors);

  test("each field is checked", () => {
    expect(errors({})).toEqual([]);
    for (const name of [undefined, "", "   ", "123", "a".repeat(81), 5]) expect(errors({ name }), String(name)).toEqual(["name"]);
    for (const email of ["", " ", "asha", "asha@", "asha@example", "a b@example.com", "a@b.com, c@d.com", "a@b.com\nBcc: c@d.com", "<a@b.com>", ".a@b.com", `${"a".repeat(250)}@b.com`]) expect(errors({ email }), email).toEqual(["email"]);
    for (const feature of ["", "Something else", null]) expect(errors({ feature })).toEqual(["feature"]);
    for (const rating of [0, 6, 2.5, "5", null, undefined]) expect(errors({ rating }), String(rating)).toEqual(["rating"]);
    for (const message of ["", " \n ", "a".repeat(19), `${"a".repeat(19)}${" ".repeat(30)}`, "a".repeat(3001)]) expect(errors({ message })).toEqual(["message"]);
    for (const message of ["a".repeat(20), "a".repeat(3000)]) expect(errors({ message })).toEqual([]);
    for (const type of ["", ...TYPES]) expect(errors({ type })).toEqual([]);
    expect(errors({ type: "Spam" })).toEqual(["type"]);
    for (const rating of [1, 2, 3, 4, 5]) expect(errors({ rating })).toEqual([]);
    expect(isEmail("first.last+tag@mail.example.co.uk")).toBe(true);
    expect(FEATURES).toHaveLength(11);
  });

  test("text is cleaned", () => {
    const { feedback } = checkFeedback({ ...good, name: "  Asha\r\nRao\u202e ", message: "  Line one of it\r\nLine two\u0000 of it  " });
    expect(feedback.name).toBe("Asha Rao");
    expect(feedback.message).toBe("Line one of it\nLine two of it");
  });

  const read = (address: string) => {
    const url = new URL(address);
    return { place: url.origin + url.pathname, ...Object.fromEntries(url.searchParams) } as Record<string, string>;
  };

  test("the Gmail address holds the recipient, the subject and every field", () => {
    const message = 'Line one & more = 100% + "quotes" #1?\n\nनमस्ते, ça va? 你好 👋🏽 <script>&to=thief@example.com&bcc=x';
    const { gmail, mailto, text, complete } = draftOf({ ...good, name: "Zoë & Asha", type: "General review", message });
    expect(gmail.startsWith("https://mail.google.com/mail/?view=cm&fs=1&")).toBe(true);
    const body = `New Feedback – Toolsmith\n\nName: Zoë & Asha\nEmail: ${good.email}\nSelected Feature: Mobile Experience\nFeedback Type: General review\nRating: 4/5 – Very Good\n\nFeedback:\n${message}`;
    expect(read(gmail)).toEqual({ place: "https://mail.google.com/mail/", view: "cm", fs: "1", to: RECIPIENT, su: SUBJECT, body });
    expect(gmail).not.toMatch(/[\s+<>"]/);
    expect(read(mailto)).toEqual({ place: `null${RECIPIENT}`, subject: SUBJECT, body: body.replaceAll("\n", "\r\n") });
    expect({ text, complete }).toEqual({ text: body, complete: true });
    expect(draftOf(good).text).toContain("Feedback Type: Not chosen\n");
  });

  test("long feedback fits, or is left for copying and never cut", () => {
    const plain = "This is a normal English sentence, as people write them. ".repeat(52).trim();
    expect(plain.length).toBeGreaterThan(2900);
    expect(draftOf({ ...good, message: plain }).complete).toBe(true);
    for (const message of ["नमस्ते ".repeat(420).trim(), "👋".repeat(1500), `\ud800${"a".repeat(30)}`]) {
      const draft = draftOf({ ...good, message });
      expect(draft.gmail.length).toBeLessThanOrEqual(MAX_ADDRESS);
      expect(draft.text.endsWith(message)).toBe(true);
      const { body, to } = read(draft.gmail);
      expect(to).toBe(RECIPIENT);
      expect(body).toContain(`Name: ${good.name}\n`);
      if (!draft.complete) expect(body).toContain("Copy feedback");
    }
    expect(draftOf({ ...good, message: "👋".repeat(1500) }).complete).toBe(false);
  });
});

/** Stands in for Gmail, so that no test contacts it. */
async function fakeGmail(context: BrowserContext) {
  const opened: string[] = [];
  await context.route("https://mail.google.com/**", (route) => {
    if (route.request().isNavigationRequest()) opened.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<title>Gmail stand-in</title>" });
  });
  return opened;
}

test("the page replaces the contact page", async ({ page }) => {
  await page.goto("/contact");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your Feedback Matters");
  await expect(page.getByText("Help us make Toolsmith better. Share your experience, report an issue, or suggest an improvement.")).toBeVisible();
  await expect(page.getByText("Your details will not be displayed publicly.")).toBeVisible();
  await expect(page.locator("form")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Contact", exact: true })).toHaveCount(0);
  await expect(page.getByRole("radio")).toHaveCount(5);
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  expect(await page.getByLabel("What is it about?").locator("option:not([disabled])").allTextContents()).toEqual([...FEATURES]);
});

test("mistakes are shown next to the fields, and Gmail does not open", async ({ page, context }) => {
  const opened = await fakeGmail(context);
  await page.goto("/contact");
  await send(page).click();
  for (const text of ["Enter your name.", "Enter your email address.", "Choose what your feedback is about.", "Choose a rating from 1 to 5 stars.", "Write your feedback."]) await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toBeFocused();
  await fill(page, "Too short");
  await page.getByLabel("Email", { exact: true }).fill("asha@example");
  await send(page).click();
  await expect(page.getByText("Enter a valid email address, such as name@example.com.")).toBeVisible();
  await expect(page.getByText("Write at least 20 characters.")).toBeVisible();
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
  await page.getByLabel("Your feedback").fill("a".repeat(3001));
  await expect(page.getByText("3,001 / 3,000 characters")).toBeVisible();
  await send(page).click();
  await expect(page.getByText("Use at most 3,000 characters.")).toBeVisible();
  expect(context.pages()).toHaveLength(1);
  expect(opened).toEqual([]);
});

test("every rating works by mouse and by keyboard", async ({ page }) => {
  await page.goto("/contact");
  const stars = page.getByRole("radio");
  for (const [i, label] of RATINGS.entries()) {
    await page.locator("fieldset label").nth(i).click();
    await page.mouse.move(0, 0);
    await expect(stars.nth(i)).toBeChecked();
    await expect(page.getByText(`${i + 1} — ${label}`, { exact: true })).toBeVisible();
    await expect(page.locator("fieldset svg.fill-sun")).toHaveCount(i + 1);
  }
  await page.reload();
  await page.getByLabel("Type of feedback").focus();
  await page.keyboard.press("Tab");
  await expect(stars.first()).toBeFocused();
  await page.keyboard.press("Space");
  await expect(stars.first()).toBeChecked();
  for (let i = 1; i < 5; i++) {
    await page.keyboard.press("ArrowRight");
    await expect(stars.nth(i)).toBeChecked();
  }
});

test("on a phone, stars can be tapped and the page fits", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  await page.goto("/contact");
  await page.locator("fieldset label").nth(2).tap();
  await expect(page.getByText("3 — Good", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await context.close();
});

test("Gmail opens once with everything filled in, and the site sends nothing itself", async ({ page, context }) => {
  const opened = await fakeGmail(context);
  const message = 'Merging "PDF" files & photos: 100% + more\nSecond line, नमस्ते 👋';
  await page.goto("/contact");
  await fill(page, message);
  await page.getByLabel("Type of feedback").selectOption("Feature request");
  const posts: string[] = [];
  page.on("request", (request) => { if (request.method() !== "GET" || request.url().includes("feedback")) posts.push(request.url()); });
  const [tab] = await Promise.all([context.waitForEvent("page"), send(page).dblclick()]);
  await tab.waitForLoadState();
  await expect(page.getByText(OPENED)).toBeVisible();
  await expect(send(page)).toBeDisabled();
  await page.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  const url = new URL(opened[0]);
  expect(url.searchParams.get("to")).toBe(RECIPIENT);
  expect(url.searchParams.get("su")).toBe(SUBJECT);
  expect(url.searchParams.get("body")).toBe(draftOf({ ...good, type: "Feature request", message }).text);
  expect(await tab.evaluate(() => window.opener)).toBeNull();
  // The entries stay, because the site cannot know whether the visitor pressed Send.
  await expect(page.getByLabel("Your feedback")).toHaveValue(message);
  await expect(page.getByText(/received/)).toHaveCount(0);
  expect(opened).toHaveLength(1);
  expect(context.pages()).toHaveLength(2);
  expect(posts).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]))).not.toMatch(/asha|Merging/i);

  await page.getByLabel("Your feedback").fill("Another text that is long enough.");
  await expect(page.getByText(OPENED)).toHaveCount(0);
  await expect(send(page)).toBeEnabled();
});

test("a blocked window is explained, and the link opens the same message", async ({ page, context }) => {
  const opened = await fakeGmail(context);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript(() => { window.open = () => null; });
  await page.goto("/contact");
  await fill(page);
  await send(page).click();
  await expect(page.getByText(BLOCKED)).toBeInViewport();
  expect(opened).toEqual([]);
  const [tab] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Open Gmail" }).click()]);
  await tab.waitForLoadState();
  expect(opened).toEqual([draftOf(good).gmail]);
  await expect(page.getByRole("link", { name: "Open your email app" })).toHaveAttribute("href", draftOf(good).mailto);
  await page.bringToFront();
  await page.getByRole("button", { name: "Copy message" }).click();
  await expect(page.getByText("Copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(draftOf(good).text);
});

test("feedback that is too long for an address is offered for copying", async ({ page, context }) => {
  const opened = await fakeGmail(context);
  await page.goto("/contact");
  await fill(page, "नमस्ते ".repeat(420).trim());
  await send(page).click();
  await expect(page.getByText("Your feedback is too long to be filled in automatically.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Copy feedback" })).toBeVisible();
  await expect.poll(() => opened.length).toBe(1);
  expect(opened[0].length).toBeLessThanOrEqual(MAX_ADDRESS);
});

test("on a phone, Gmail opens and the answer fits", async ({ browser }) => {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const opened = await fakeGmail(context);
  const page = await context.newPage();
  await page.goto("/contact");
  await fill(page);
  await send(page).tap();
  await expect(page.getByText(OPENED)).toBeInViewport();
  await expect.poll(() => opened.length).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  await context.close();
});

test("the old email service is gone", async ({ request }) => {
  expect((await request.post("/api/feedback", { data: good })).status()).toBe(404);
  const files = readdirSync(".next/static", { recursive: true, withFileTypes: true }).filter((file) => file.isFile() && /\.(js|css|json|html)$/.test(file.name));
  expect(files.length).toBeGreaterThan(10);
  for (const file of files) expect(readFileSync(join(file.parentPath, file.name), "utf8"), file.name).not.toMatch(/FEEDBACK_|RESEND|api\.resend\.com|onboarding@resend/);
});
