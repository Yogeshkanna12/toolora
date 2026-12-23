# Toolora

Free everyday tools. No accounts or ads. Files are processed in the browser; only the AI text tools send text to a server.
The name is set once, in `src/config/site.ts`.

## Run it

Node 22.13 or newer. The download is about 1.4 GB, because the AI models are part of the repository.

```bash
npm install
npm run dev        # http://localhost:3000
npm run build && npm start
```

| Check | Command |
| --- | --- |
| Types | `npm run typecheck` |
| Lint | `npm run lint` |
| Tests (builds must exist first) | `npm test` |

The tests open the real site in Chromium, convert real files and inspect the
downloads. On a new machine run `npx playwright install chromium` once.
The photo and video tests run real models, so run those one at a time: `npx playwright test ai-photo ai-video --workers=1`.
`python3 tests/make_fixtures.py tests/fixtures` rebuilds the sample files.

## Settings

Copy `.env.example` to `.env.local`. On a host such as Vercel, add the same names as environment variables.

- `NEXT_PUBLIC_SITE_URL`: used for canonical links, the sitemap and share images.
- `NEXT_PUBLIC_CONTACT_EMAIL`: shown on the contact page, which says no address is published until this is set.
- `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`: from the Cloudflare dashboard, under Workers AI, "Use REST API". Without them the AI text tools say they are not set up yet. Keep them out of git and never give them a `NEXT_PUBLIC_` name.
- `CLOUDFLARE_AI_MODEL`: optional, `@cf/openai/gpt-oss-120b` by default.

## Where things are

```
src/config/      Brand, categories, the tool list and each tool's help text
src/app/         Routes, metadata, sitemap, share image
src/components/  Shared interface: layout, hero and intro, tool building blocks
src/lib/         File validation, downloads, search, task state
src/features/pdf/    One folder per converter, plus the tool interfaces
src/features/image/  Compress, resize and convert, on one shared workspace
src/features/photo/  AI photo tools
src/features/video/  AI video tools
src/features/assistant/  AI text tools
src/app/api/assistant/   The one server route: checks a request and streams the answer
src/server/assistant/    Prompts, limits and the AI provider. Never reaches the browser
src/lib/ai/          Runs the models in a background worker
public/models/       The models, with their licences in LICENSES.md
tests/           Browser and unit tests, sample files
```

There is no database, and one server route, for the AI text tools. Pages are static and the document code
(pdf-lib, PDF.js, docx) and the AI models are only downloaded when someone uses a tool. Three.js is
only downloaded for the homepage introduction.

## Privacy, and what not to loosen

`next.config.ts` sends a Content Security Policy with
`connect-src 'self' blob: data:`. It is what stops a document from being sent
elsewhere, even by a compromised dependency. The AI text tools do not change it: the browser talks to
`/api/assistant` on this site, and the server talks to Cloudflare. Adding analytics or an API there
changes the promise made on the site, so update the wording too.

## The AI tools

For photos and videos, openly available models run in the visitor's browser. They and video use ONNX Runtime Web. There is
no API, key or usage fee, and no photo or video is sent anywhere.

| Tool | Models | First download |
| --- | --- | --- |
| Background Remover | YOLOX-nano, IS-Net, and U-2-Net for people | 48 MB, 92 MB with people |
| Enhancer, Upscaler | Real-ESRGAN | 5 MB each |
| Object Remover | MI-GAN | 9 MB |
| Restoration | Microsoft's scratch detector, LaMa, SCUNet, YuNet, Real-ESRGAN | 69 MB, 122 MB with damage |
| Subtitles | Whisper base, Silero VAD | 78 MB |
| Summarizer, Highlights | the above, MiniLM | 101 MB |
| Assistant | the above, DistilBERT | 168 MB |
| Silence Remover | Silero VAD | 1 MB |

The runtime itself adds about 13 MB. Everything is kept in the browser's cache
after the first use, and checked against the hashes in `public/models/manifest.json`.

- Threads need `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy`,
  set in `next.config.ts`. Without them the tools still work, but slower.
- Models are split into 20 MB parts because some hosts refuse larger files. Check
  your host's limits on total size and bandwidth before launch.
- `scripts/models/build.py` shows how each file was made from the original.

### Text tools

Nothing is downloaded. The browser sends one task to `/api/assistant`, which adds the prompt, calls Cloudflare Workers AI and streams the answer back.

- **The key and the prompts stay on the server.** The route only knows six tasks, so it cannot be used as a free general-purpose AI.
- **Nothing is stored or logged.** Only the kind of failure is written to the log. Visitors agree once before their first text is sent (`useConsent` in `parts.tsx`).
- **Free of charge, not unlimited.** The free plan includes [10,000 "neurons" a day](https://developers.cloudflare.com/workers-ai/platform/pricing/) for the whole site, by our estimate about 100 ordinary requests with this model. It starts again at midnight UTC. When it is used up, the tools say so. On the Workers Paid plan, the same requests go on and cost money.
- **Limits:** 10 requests a minute and a quarter of the free amount a day per address (`limit.ts`). Each server instance counts for itself, and people in one school or office often share an address. Request sizes are in `protocol.ts`.
- **Privacy:** Cloudflare [says](https://developers.cloudflare.com/workers-ai/platform/data-usage/) it does not keep texts after answering, with security and legal exceptions, and does not train AI with them. Do not switch on AI Gateway logging.
- **Young visitors:** the prompts for writing and explaining ask for answers suitable for under-18s (`YOUNG` in `prompts.ts`). That is an instruction to the AI, not a guarantee. The site does not ask for parental consent. Privacy laws for children require it in some countries, so get legal advice before launch.
- **Lists as JSON:** Cloudflare does not guarantee JSON for this model, so the server checks it (`findJson`).
- **Another provider:** write a file like `src/server/assistant/providers/cloudflare.ts` and choose it in `provider.ts`. Then change the consent text and its storage name in `parts.tsx`, because visitors agreed to Cloudflare only.
- `providers/groq.ts` is the former provider. It is not in use, and can be deleted once Cloudflare has been confirmed.
- Quick proofreading (Harper), quotes, warnings, language detection and reading documents still happen in the browser.

**Check the real AI.** The tests use a stand-in (`tests/fake-provider.mjs`), so they say nothing about the quality of answers. After changing a prompt or model, try each tool with a real key.

The former in-browser models are still in `public/models/text` and `src/lib/ai/text/{writer,translator,files}.ts`. No page uses them.
They stay until the quality of the new answers has been checked, and can then be deleted, about 1.1 GB.

## Add a tool

1. Add an entry to `src/config/tools.ts` and its help text to `src/config/tool-content.ts`.
   Search, cards, the footer and the sitemap follow.
2. Write the conversion as a plain function that takes a `File` and a task context.
   Throw `ToolError` for anything the visitor should read.
3. Build the interface from `FileDropzone`, `ToolWorkspace`, `ProcessingStatus` and `DownloadResult`.
4. Add the route, using an existing one as a pattern, and a test that checks the downloaded file.

Remove the matching `planned` entry in `src/config/categories.ts`.

## Known limits

- **Word to PDF** uses its own layout, not Word's. Page breaks can differ. Charts, SmartArt and shapes are left out, and the tool says so.
- **PDF to Word** infers paragraphs, tables and columns from text positions. Scans are refused because there is no OCR.
- **Compress PDF** re-encodes ordinary RGB and grey images only. CMYK, JPEG 2000 and masks are left alone.
- **Image tools** do not open HEIC or animated images. Safari cannot write WebP, so the tools say so there.
- **PNG compression** uses our own palette reducer and PNG writer (`quantize.ts`, `indexed-png.ts`), because canvas only writes full-colour PNGs.
- **Background Remover** can still miss parts that hardly differ from what is behind them, and furniture that someone sits on may need "People only". Touch up is there to correct both.
- **Enhancer, Restoration and Upscaler** draw likely detail. They cannot recover what was never captured.
- **Restoration** finds faces only to treat them with care: it never redraws one, and leaves an eye or mouth alone when most of it is gone. It repairs what surrounds suggest, so large missing parts stay guesses. It can mistake twigs or lace for scratches, and leaves blurred faces blurred. Faint crack lines can stay on faces, because marks there are kept as thin as possible. It does not add colour.
- **Object Remover** imagines what was hidden. Large objects on busy backgrounds leave visible traces.
- **Speech tools** use the "base" size of Whisper. Names, numbers, strong accents and loud music cause mistakes. Languages other than English are less accurate.
- **Summarizer and Assistant** quote what was said instead of writing new text. They do not see the picture. Questions must be in English.
- **Highlights** are ranked by speech, loudness and movement. The tool does not know what is funny or important to you.
- **Video export** writes MP4 where the browser can encode H.264 and AAC, otherwise WebM. Videos can be up to 1 GB and 60 minutes.
- **AI text tools** need a connection and stop working when Cloudflare is down or the free daily amount is reached. They can be wrong. Names and numbers that are not in the visitor's text are pointed out where a text was given.
- **Explain** cannot look things up, and says so for recent events. It works in English only.
- **Proofreading** is for English. It can miss mistakes, and keeps a sentence as it was when a correction would change its meaning.
- **Long texts** are summarised from their most informative sentences, so a side remark can be left out.
- **Translator** has twelve languages. Between two that are not English it goes through English, which loses some nuance.
- **WebGPU** for the text tools could not be tested on the build machine. If it fails, the processor takes over.
- Password-protected PDFs and old `.doc` files are not supported.
- Very large files are limited by the memory of the visitor's device.

Bundled fonts and their licences are in `public/fonts`.
