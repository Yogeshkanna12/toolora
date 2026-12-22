# Toolora

Free everyday tools that run in the browser. No accounts, ads or uploads.
The name is set once, in `src/config/site.ts`.

## Run it

Node 22.13 or newer. The download is about 385 MB, because the AI models are part of the repository.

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
`python3 tests/make_fixtures.py tests/fixtures` rebuilds the sample files.

## Settings

Copy `.env.example` to `.env.local`. Both are optional, but set them before launch.

- `NEXT_PUBLIC_SITE_URL`: used for canonical links, the sitemap and share images.
- `NEXT_PUBLIC_CONTACT_EMAIL`: shown on the contact page, which says no address is published until this is set.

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
src/lib/ai/          Runs the models in a background worker
public/models/       The models, with their licences in LICENSES.md
tests/           Browser and unit tests, sample files
```

There is no server or database. Pages are static and the document code
(pdf-lib, PDF.js, docx) and the AI models are only downloaded when someone uses a tool. Three.js is
only downloaded for the homepage introduction.

## Privacy, and what not to loosen

`next.config.ts` sends a Content Security Policy with
`connect-src 'self' blob: data:`. It is what stops a document from being sent
elsewhere, even by a compromised dependency. Adding analytics or an API there
changes the promise made on the site, so update the wording too.

## The AI tools

Open-source models run in the visitor's browser with ONNX Runtime Web. There is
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
- Password-protected PDFs and old `.doc` files are not supported.
- Very large files are limited by the memory of the visitor's device.

Bundled fonts and their licences are in `public/fonts`.
