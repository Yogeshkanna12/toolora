import { expect, test, type Page } from "@playwright/test";
import JSZip from "jszip";
import { addFiles, download, openTool } from "./helpers";

// The models run for real, so give slow machines time.
test.setTimeout(300_000);
const SLOW = { timeout: 240_000 };

/*
 * talk.webm is 26 seconds long. What is said, and when:
 *  0.0 to  7.6  Welcome to the community garden. Today I will explain how to grow tomatoes at home, even if ...
 *  8.0 to 16.7  First, choose a container that is at least thirty centimetres deep. Tomato roots need space, ...
 * 16.7 to 19.7  (silence)
 * 19.7 to 26.0  Next, let us talk about soil. Mix two parts of compost with one part of sand. Good drainage ...
 */

/** Opens a saved video in the page and measures it. */
async function inspect(page: Page, bytes: Uint8Array) {
  return page.evaluate(async (data) => {
    const video = document.createElement("video");
    const blob = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]);
    video.src = URL.createObjectURL(blob);
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error("The saved video does not play"));
    });
    // The sound, in tenths of a second, as loud or quiet.
    const sound = await new AudioContext().decodeAudioData(await blob.arrayBuffer()).catch(() => null);
    const loud: boolean[] = [];
    if (sound) {
      const samples = sound.getChannelData(0);
      const step = sound.sampleRate / 10;
      for (let i = 0; i + step <= samples.length; i += step) loud.push(samples.subarray(i, i + step).some((value) => Math.abs(value) > 0.02));
    }
    return { duration: video.duration, width: video.videoWidth, height: video.videoHeight, sound: sound?.duration ?? 0, loud };
  }, Buffer.from(bytes).toString("base64"));
}

const longestQuiet = (loud: boolean[]) => Math.max(...loud.map(String).join(" ").split("true").map((run) => (run.match(/false/g) ?? []).length)) / 10;
const seconds = (stamp: string) => stamp.split(":").reduce((sum, part) => sum * 60 + Number(part.replace(",", ".")), 0);

test("subtitles match the speech, can be edited and export as SRT and VTT", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-video/video-subtitles");
  await addFiles(page, "talk.webm");
  await page.getByRole("button", { name: "Create subtitles" }).click();
  await expect(page.getByRole("heading", { name: /^\d+ subtitles$/ })).toBeVisible(SLOW);
  await expect(page.getByText(/English speech/)).toBeVisible();

  const srt = (await download(page, "Download SRT")).bytes.toString("utf8");
  const cues = srt.trim().split("\n\n").map((cue) => cue.split("\n"));
  const spoken = cues.map((cue) => cue.slice(2).join(" ")).join(" ").toLowerCase();
  const expected = "welcome to the community garden today i will explain how to grow tomatoes at home even if you only have a small balcony first choose a container that is at least deep tomato roots need space and a small pot dries out very quickly next let us talk about soil mix two parts of compost with one part of sand";
  const heard = new Set(spoken.replace(/[^a-z ]/g, "").split(" "));
  const missing = expected.split(" ").filter((word) => !heard.has(word));
  expect(missing.length, `not heard: ${missing}`).toBeLessThanOrEqual(3);

  let before = 0;
  for (const [index, [number, times, ...lines]] of cues.entries()) {
    expect(number).toBe(String(index + 1));
    expect(times).toMatch(/^\d\d:\d\d:\d\d,\d{3} --> \d\d:\d\d:\d\d,\d{3}$/);
    const [start, end] = times.split(" --> ").map(seconds);
    expect(start).toBeGreaterThanOrEqual(before);
    expect(end).toBeGreaterThan(start);
    expect(end - start).toBeLessThan(8);
    before = end;
    expect(lines.length).toBeLessThanOrEqual(2);
  }
  // Nothing is shown during the long pause, and speech picks up right after it.
  const spans = cues.map(([, times]) => times.split(" --> ").map(seconds));
  expect(spans.some(([start, end]) => start < 18.9 && end > 17.3)).toBe(false);
  const soil = cues.find((cue) => /soil/i.test(cue.join(" ")))!;
  expect(Math.abs(seconds(soil[1].split(" --> ")[0]) - 19.7)).toBeLessThan(0.5);

  // Edit the text and a time.
  await page.getByLabel("Text of subtitle 1", { exact: true }).fill("Hello <gardeners> & friends");
  await page.getByLabel("Start of subtitle 1", { exact: true }).fill("0:00.5");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Delete subtitle 2" }).click();
  const vtt = (await download(page, "Download VTT")).bytes.toString("utf8");
  expect(vtt.startsWith("WEBVTT\n\n00:00:00.500 --> ")).toBe(true);
  expect(vtt).toContain("Hello &lt;gardeners&gt; &amp; friends");
  expect(vtt.match(/-->/g)).toHaveLength(cues.length - 1);
  // The player accepts them.
  await expect.poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.textTracks[0]?.cues?.length)).toBe(cues.length - 1);
  check();
});

test("silence remover finds the pause, waits for approval and keeps sound and picture", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-video/remove-silence");
  await addFiles(page, "talk.webm");
  await page.getByRole("button", { name: "Find silences" }).click();
  await expect(page.getByRole("heading", { name: "1 section can go" })).toBeVisible(SLOW);
  await expect(page.getByText(/^Remove 2\.\d seconds/)).toBeVisible();

  // Keeping the only section leaves nothing to do.
  await page.getByRole("checkbox").uncheck();
  await expect(page.getByRole("button", { name: "Remove 0 sections" })).toBeDisabled();
  await page.getByRole("checkbox").check();

  await page.getByRole("button", { name: "Remove 1 section" }).click();
  await expect(page.getByRole("heading", { name: "Your shorter video is ready" })).toBeVisible(SLOW);
  const { name, bytes } = await download(page, /^Download (MP4|WEBM)/);
  expect(name).toMatch(/^talk-no-silence\.(mp4|webm)$/);
  const result = await inspect(page, bytes);
  expect(result.duration).toBeGreaterThan(22.6);
  expect(result.duration).toBeLessThan(23.8);
  expect(Math.abs(result.sound - result.duration)).toBeLessThan(0.15);
  expect([result.width, result.height]).toEqual([320, 180]);
  expect(longestQuiet(result.loud)).toBeLessThan(1);
  check();
});

test("summary quotes the speaker with times, and saves as text", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-video/summarize-video");
  await addFiles(page, "talk.webm");
  await page.getByText("Short", { exact: true }).click();
  await page.getByRole("button", { name: "Summarise video" }).click();
  await expect(page.getByRole("heading", { name: "Summary", exact: true })).toBeVisible(SLOW);
  await expect(page.getByRole("heading", { name: "Topics" })).toBeVisible();
  const text = (await download(page, "Download TXT")).bytes.toString("utf8");
  const [summary, transcript] = text.split("Transcript");
  const lines = summary.split("Topics:")[0].match(/^\[\d+:\d\d\] .+$/gm)!;
  expect(lines).toHaveLength(3);
  // Every line was really said: it is in the transcript.
  const said = transcript.replace(/\[\d+:\d\d\] /g, "").replace(/\s+/g, " ");
  for (const line of lines) expect(said).toContain(line.replace(/^\[.+?\] /, ""));
  expect(summary).toMatch(/Topics: .*(tomato|soil|compost)/i);
  // Pressing a time moves the player there.
  await page.getByRole("region", { name: "Result" }).getByRole("button", { name: /^Play from 0:(0[2-9]|1|2)/ }).first().click();
  await expect.poll(() => page.locator("video").evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(1.5);
  check();
});

test("highlights can be trimmed and exported as separate clips", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-video/video-highlights");
  await addFiles(page, "talk.webm");
  await page.getByRole("button", { name: "Find highlights" }).click();
  await expect(page.getByRole("heading", { name: /possible highlights?$/ })).toBeVisible(SLOW);
  const clips = page.getByRole("checkbox", { name: /^Include clip/ });
  const count = await clips.count();
  expect(count).toBeGreaterThanOrEqual(2);
  await page.getByLabel("Start of clip 1", { exact: true }).fill("1");
  await page.keyboard.press("Enter");
  await page.getByLabel("End of clip 1", { exact: true }).fill("4");
  await page.keyboard.press("Enter");
  for (let i = 2; i < count; i++) await clips.nth(i).uncheck();
  await page.getByText("Clips", { exact: true }).click();
  await page.getByRole("button", { name: "Export 2 clips" }).click();
  await expect(page.getByRole("heading", { name: "Your highlights are ready" })).toBeVisible(SLOW);
  const { name, bytes } = await download(page, "Download ZIP");
  expect(name).toBe("talk-highlights.zip");
  const files = Object.values((await JSZip.loadAsync(bytes)).files);
  expect(files).toHaveLength(2);
  const first = await inspect(page, await files[0].async("uint8array"));
  expect(Math.abs(first.duration - 3)).toBeLessThan(0.15);
  expect(first.loud.filter(Boolean).length).toBeGreaterThan(10);
  check();
});

test("assistant answers from the video, shows the moment and admits what it does not know", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-video/video-assistant");
  await addFiles(page, "talk.webm");
  await page.getByRole("button", { name: "Listen to the video" }).click();
  await expect(page.getByRole("heading", { name: "Ask about this video" })).toBeVisible(SLOW);
  const log = page.getByRole("log");
  const ask = async (question: string) => {
    await page.getByLabel("Your question, in English").fill(question);
    await page.keyboard.press("Enter");
    const turn = log.locator("> div").filter({ hasText: question });
    await expect(log.getByText("…")).toHaveCount(0, SLOW);
    return turn;
  };
  const deep = await ask("How deep should the container be?");
  await expect(deep).toContainText(/30|thirty/i, SLOW);
  await expect(deep.getByRole("button", { name: /^Play from 0:0[789]/ })).toBeVisible();
  const mix = await ask("What do I mix with the compost?");
  await expect(mix).toContainText(/sand/i, SLOW);
  await expect(mix.getByRole("button", { name: /^Play from 0:(19|2\d)/ })).toBeVisible();
  const unknown = await ask("Who won the football world cup?");
  await expect(unknown).toContainText("could not find anything about that", SLOW);
  await expect(unknown.getByRole("button")).toHaveCount(0);
  const about = await ask("What is this video about?");
  await expect(about).toContainText(/tomatoes/i, SLOW);
  check();
});

test("videos without sound are explained, and still have highlights", async ({ page }) => {
  const { check } = await openTool(page, "/tools/ai-video/video-subtitles");
  await addFiles(page, "mute.mp4");
  await expect(page.getByText(/no sound, so there is nothing to write down/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Create subtitles" })).toBeDisabled();
  await page.goto("/tools/ai-video/video-highlights");
  await addFiles(page, "mute.mp4");
  await page.getByRole("button", { name: "Find highlights" }).click();
  await expect(page.getByText(/Little or no speech was found/)).toBeVisible(SLOW);
  await page.getByRole("button", { name: /^Export 1 clip$/ }).click();
  await expect(page.getByRole("heading", { name: "Your highlights are ready" })).toBeVisible(SLOW);
  const result = await inspect(page, (await download(page, "Download MP4")).bytes);
  expect(result.duration).toBeGreaterThan(2);
  check();
});

test("a phone video stays upright after a cut", async ({ page }) => {
  await openTool(page, "/tools/ai-video/remove-silence");
  await addFiles(page, "phone-video.mp4");
  await expect(page.getByText(/180 × 320/)).toBeVisible();
  await page.getByRole("button", { name: "Find silences" }).click();
  await expect(page.getByRole("heading", { name: /can go|No silences/ })).toBeVisible(SLOW);
  // Someone is talking all the time, so go by volume and be strict.
  await page.getByText("Quiet parts", { exact: true }).click();
  await page.getByLabel("Quieter than").fill("-20");
  await page.getByLabel("Shortest pause to remove").fill("0.3");
  await page.getByLabel("Breathing room").fill("0");
  await page.getByRole("button", { name: /^Remove \d+ sections?$/ }).click();
  await expect(page.getByRole("heading", { name: "Your shorter video is ready" })).toBeVisible(SLOW);
  const result = await inspect(page, (await download(page, /^Download (MP4|WEBM)/)).bytes);
  expect([result.width, result.height]).toEqual([180, 320]);
  expect(result.duration).toBeLessThan(5);
});

test("video tools refuse bad files and can be cancelled", async ({ page }) => {
  await openTool(page, "/tools/ai-video/video-subtitles");
  await addFiles(page, "fake.mp4");
  await expect(page.getByRole("alert").filter({ hasText: "not an MP4" })).toBeVisible();
  await addFiles(page, "broken.mp4");
  await expect(page.getByRole("alert").filter({ hasText: /damaged/ })).toBeVisible();
  await addFiles(page, "landscape.jpg");
  await expect(page.getByRole("alert").filter({ hasText: "landscape.jpg" })).toBeVisible();
  await addFiles(page, "talk.webm");
  await page.getByRole("button", { name: "Create subtitles" }).click();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: "Create subtitles" })).toBeEnabled();
});
