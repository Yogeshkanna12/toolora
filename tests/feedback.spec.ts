import { devices, expect, test, type Page } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { FEATURES, RATINGS, TYPES, checkFeedback, isEmail } from "../src/features/feedback/feedback";
import { compose, deliver } from "../src/server/feedback/email";
import { waitForFeedback } from "../src/server/feedback/limit";

const OWNER = "owner-for-tests@example.com";
const SUCCESS = "Thank you for your feedback! Your response has been received successfully. We appreciate your help in improving Toolsmith.";
const FAILURE = "Your feedback could not be submitted right now. Please try again later.";
const good = { name: "Asha Rao", email: "asha@example.com", feature: "Mobile Experience", type: "", rating: 4, message: "Merging my PDF files was quick and easy." };
const mails = async (mark: string) => ((await (await fetch(`http://localhost:${process.env.FAKE_PROVIDER_PORT ?? 3199}/emails`)).json()) as Record<"to" | "name" | "replyTo" | "subject" | "body" | "htmlBody", string>[]).filter((mail) => mail.body.includes(mark));
const address = () => `10.${200 + Math.floor(Math.random() * 50)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const unique = () => `mark-${Math.random().toString(36).slice(2)}`;

test.beforeEach(({ page }) => page.setExtraHTTPHeaders({ "x-forwarded-for": address() }));

const send = (page: Page) => page.getByRole("button", { name: "Send feedback" });
async function fill(page: Page, message = good.message) {
  // What is typed before the page has started is lost. Only a started page counts the characters.
  await expect(async () => {
    await page.getByLabel("Your feedback").fill("started");
    await expect(page.getByText("7 / 3,000 characters")).toBeVisible({ timeout: 250 });
    await page.getByLabel("Your feedback").fill("");
    await expect(page.getByText("0 / 3,000 characters", { exact: false })).toBeVisible({ timeout: 250 });
  }).toPass();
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

  test("the email holds everything, as text", () => {
    const mail = compose({ ...good, name: "<b>Asha</b>", type: "General review", message: '<script>alert("x")</script> & more' }, new Date("2026-12-24T09:05:00Z"));
    expect(mail.subject).toBe("New Toolsmith Customer Feedback — 4/5");
    for (const part of ["<b>Asha</b>", good.email, good.feature, "General review", "★★★★☆ 4/5, Very Good", "24 December 2026", "09:05 UTC", "Toolsmith", "<script>"]) expect(mail.text).toContain(part);
    expect(mail.html).not.toMatch(/<script|<b>/);
    expect(mail.html).toContain("&#60;script&#62;alert(&#34;x&#34;)&#60;/script&#62; &#38; more");
  });

  test("a few messages are fine, a flood is not", () => {
    const now = Date.now();
    for (let i = 0; i < 5; i++) expect(waitForFeedback("unit", now + i)).toBe(0);
    expect(waitForFeedback("unit", now + 5)).toBe(600);
    expect(waitForFeedback("someone else", now)).toBe(0);
    expect(waitForFeedback("unit", now + 600_005)).toBe(0);
  });
});

test("nothing counts as delivered without a confirmation, and the log says why without private details", async () => {
  const lines: string[] = [];
  const log = console.error;
  const configure = (url: string, secret: string) => Object.assign(process.env, { FEEDBACK_SCRIPT_URL: url, FEEDBACK_SCRIPT_SECRET: secret });
  const provider = `http://localhost:${process.env.FAKE_PROVIDER_PORT ?? 3199}`;
  console.error = (...args) => void lines.push(args.join(" "));
  try {
    for (const [url, secret, message, expected] of [
      ["", "code-for-tests", good.message, "email delivery is not set up"],
      [`${provider}/exec`, "", good.message, "email delivery is not set up"],
      ["https://script.google.com/macros/s/abc/dev", "code-for-tests", good.message, "the address of the script is not a web app address ending in /exec"],
      ["https://example.com/exec", "code-for-tests", good.message, "the address of the script is not a web app address ending in /exec"],
      [`${provider}/exec`, "another-code", good.message, "the script does not accept the secret code"],
      [`${provider}/exec`, "code-for-tests", "TEST-DOWN in a longer text", "Google did not send the email"],
      [`${provider}/sign-in`, "code-for-tests", good.message, "the script showed a page instead of an answer: check that access is set to Anyone"],
      ["http://localhost:9/exec", "code-for-tests", good.message, "the script could not be reached or did not answer in time"],
    ]) {
      configure(url, secret);
      expect(await deliver({ ...good, message }), expected).toBe(false);
      expect(lines.at(-1)).toBe(`feedback: email was not sent (${expected})`);
    }
    configure(`${provider}/exec`, "code-for-tests");
    expect(await deliver(good)).toBe(true);
    expect(lines.join()).not.toMatch(/for-tests|another-code|example\.com|localhost|asha/i);
  } finally {
    console.error = log;
    delete process.env.FEEDBACK_SCRIPT_URL;
    delete process.env.FEEDBACK_SCRIPT_SECRET;
  }
});

test("the script for Google sets itself up, and only writes to its own recipient", () => {
  const source = readFileSync("scripts/feedback-mailer.gs", "utf8");
  const start = (recipient: string, quota = 100) => {
    const stored: Record<string, string> = {};
    const sent: Record<string, string>[] = [];
    const shown: string[] = [];
    const script = runInNewContext(`${source.replace('RECIPIENT = ""', `RECIPIENT = "${recipient}"`)};({ setup, doPost, doGet })`, {
      PropertiesService: { getScriptProperties: () => ({ getProperty: (name: string) => stored[name] ?? null, setProperty: (name: string, value: string) => { stored[name] = value; } }) },
      Utilities: { getUuid: () => crypto.randomUUID() },
      MailApp: { getRemainingDailyQuota: () => quota, sendEmail: (mail: Record<string, string>) => sent.push(mail) },
      ContentService: { MimeType: { JSON: "json" }, createTextOutput: (text: string) => ({ setMimeType: () => text }) },
      console: { log: (text: string) => shown.push(text) },
    }) as { setup: () => void; doPost: (event: unknown) => string; doGet: () => string };
    return { ...script, stored, sent, shown, post: (mail: unknown) => JSON.parse(script.doPost({ postData: { contents: typeof mail === "string" ? mail : JSON.stringify(mail) } })) };
  };
  expect(source).toContain('RECIPIENT = ""');
  expect(() => start("").setup()).toThrow(/between the quotes/);
  const script = start(OWNER);
  expect(script.post({ secret: "" })).toEqual({ ok: false, reason: "setup" });
  expect(script.post({ secret: null })).toEqual({ ok: false, reason: "setup" });
  expect(JSON.parse(script.doGet())).toEqual({ status: "setup" });
  script.setup();
  expect(JSON.parse(script.doGet())).toEqual({ status: "ready" });
  const secret = script.stored.SECRET;
  expect(secret).toMatch(/^[0-9a-f]{64}$/);
  expect(script.shown.join()).toContain(secret);
  script.setup();
  expect(script.stored.SECRET).toBe(secret);
  script.sent.length = 0;
  for (const wrong of [null, {}, { secret: "wrong" }, { secret: null }]) expect(script.post(wrong)).toEqual({ ok: false, reason: "secret" });
  const mail = { secret, replyTo: good.email, subject: "S", text: "T", html: "<p>T</p>" };
  for (const wrong of ["{", ...[{ replyTo: "nobody" }, { replyTo: "a@b.com, c@d.com" }, { subject: "S\nBcc: c@d.com" }, { subject: "" }, { text: 5 }, { text: "a".repeat(10_001) }, { html: undefined }].map((change) => ({ ...mail, ...change }))]) expect(script.post(wrong), JSON.stringify(wrong).slice(0, 200)).toEqual({ ok: false, reason: "request" });
  // The longest feedback that the form accepts, in letters that become long in HTML.
  const longest = compose({ ...good, message: '"'.repeat(3000) });
  expect(script.post({ secret, replyTo: good.email, ...longest })).toEqual({ ok: true });
  expect(script.sent.splice(0)).toHaveLength(1);
  expect(script.sent).toEqual([]);
  expect(script.post({ ...mail, to: "thief@example.com" })).toEqual({ ok: true });
  expect(script.sent).toEqual([{ to: OWNER, name: "Toolsmith", replyTo: good.email, subject: "S", body: "T", htmlBody: "<p>T</p>" }]);
  const empty = start(OWNER, 0);
  empty.setup();
  expect(empty.post({ ...mail, secret: empty.stored.SECRET })).toEqual({ ok: false, reason: "quota" });
});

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

test("mistakes are shown next to the fields, and nothing is sent", async ({ page }) => {
  let requests = 0;
  page.on("request", (request) => { if (request.url().includes("/api/feedback")) requests++; });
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
  expect(requests).toBe(0);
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

test("feedback is delivered once, to the owner only, and the owner stays unknown", async ({ page }) => {
  const mark = unique();
  let seen = "";
  page.on("response", async (response) => { if (/feedback|contact/.test(response.url())) seen += JSON.stringify(response.headers()) + (await response.text().catch(() => "")); });
  page.on("request", (request) => { seen += request.postData() ?? ""; });
  await page.goto("/contact");
  await fill(page, `TEST-SLOW ${mark} was a pleasure to use, नमस्ते 👋`);
  await send(page).click();
  await expect(page.getByRole("button", { name: "Sending…" })).toBeDisabled();
  await page.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
  await expect(page.getByText(SUCCESS)).toHaveCount(0);
  await expect(page.getByText(SUCCESS)).toBeVisible();
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Your feedback")).toHaveValue("");
  await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
  const sent = await mails(mark);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ to: OWNER, name: "Toolsmith", replyTo: good.email, subject: "New Toolsmith Customer Feedback — 4/5" });
  expect(sent[0].body).toContain(`Name: ${good.name}\n`);
  for (const part of [sent[0].body, sent[0].htmlBody]) expect(part).toContain("नमस्ते 👋");
  expect(seen).toContain(mark);
  expect(seen).not.toMatch(/for-tests|script\.google|localhost:3199/);
});

test("after a failure the entries stay", async ({ page }) => {
  await page.goto("/contact");
  for (const code of ["TEST-DOWN", "TEST-DOWN again"]) {
    const message = `${code} this will not arrive at all`;
    await fill(page, message);
    await send(page).click();
    await expect(page.getByText(FAILURE)).toBeVisible();
    await expect(page.getByText(SUCCESS)).toHaveCount(0);
    await expect(page.getByLabel("Your feedback")).toHaveValue(message);
    await expect(page.getByRole("radio", { name: /^4 stars/ })).toBeChecked();
  }
  await page.context().setOffline(true);
  await fill(page);
  await send(page).click();
  await expect(page.getByText(FAILURE)).toBeVisible();
});

test("the endpoint protects itself", async ({ request, baseURL }) => {
  const post = (data: unknown, headers: Record<string, string> = {}) => request.post("/api/feedback", { data: typeof data === "string" ? data : JSON.stringify(data), headers: { origin: baseURL!, "content-type": "application/json", "x-forwarded-for": address(), ...headers } });
  expect((await post(good, { origin: "https://example.com" })).status()).toBe(403);
  expect((await request.post("/api/feedback", { data: good })).status()).toBe(403);
  expect((await post(good, { "content-type": "text/plain" })).status()).toBe(403);
  expect((await request.get("/api/feedback")).status()).toBe(405);
  for (const body of ["{", "null", "5", "[]"]) expect((await post(body)).status(), body).toBe(400);
  expect((await post({ ...good, message: "a".repeat(25_000) })).status()).toBe(413);
  const wrong = await post({ ...good, email: "nobody", rating: 9 });
  expect(wrong.status()).toBe(400);
  expect(Object.keys((await wrong.json()).errors)).toEqual(["email", "rating"]);

  const bot = unique();
  expect((await post({ ...good, message: `${bot} buy something here`, website: "https://spam.example" })).status()).toBe(400);
  expect(await mails(bot)).toHaveLength(0);

  const other = unique();
  const accepted = await post({ ...good, message: `${other} please send this elsewhere`, to: "thief@example.com", recipient: "thief@example.com", FEEDBACK_RECIPIENT_EMAIL: "thief@example.com", from: "thief@example.com", bcc: "thief@example.com" });
  expect(await accepted.json()).toEqual({ ok: true });
  const [mail] = await mails(other);
  expect(mail.to).toBe(OWNER);
  expect(JSON.stringify(mail)).not.toContain("thief");

  const down = await post({ ...good, message: "TEST-DOWN with details inside" });
  expect(down.status()).toBe(502);
  expect(await down.json()).toEqual({ error: FAILURE });

  const visitor = address();
  const statuses = [];
  for (let i = 0; i < 6; i++) statuses.push(await post(good, { "x-forwarded-for": visitor }));
  expect(statuses.map((response) => response.status())).toEqual([200, 200, 200, 200, 200, 429]);
  expect(Number(statuses[5].headers()["retry-after"])).toBeGreaterThan(0);
});

test("the browser files know nothing about the delivery", () => {
  const files = readdirSync(".next/static", { recursive: true, withFileTypes: true }).filter((file) => file.isFile() && /\.(js|css|json|html)$/.test(file.name));
  expect(files.length).toBeGreaterThan(10);
  for (const file of files) expect(readFileSync(join(file.parentPath, file.name), "utf8"), file.name).not.toMatch(/FEEDBACK_|script\.google|for-tests|@gmail\.com/);
});
