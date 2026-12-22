# Toolora

Free everyday tools that run in the browser. No accounts, ads or uploads.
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
The AI tests run real models, so run those one at a time: `npx playwright test ai- --workers=1`.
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
src/features/assistant/  AI text tools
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

Openly available models run in the visitor's browser. Photos and video use ONNX Runtime Web. There is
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

| Tool | Models | First download |
| --- | --- | --- |
| Text Summarizer, Writing, Explain | Gemma 3 1B (writes), Firefox Translations for other languages | 569 MB, once for all of them |
| Proofreading | Harper (rules), plus Gemma for the thorough check | 8 MB quick, 569 MB thorough |
| Translator | Firefox Translations | 15 to 38 MB per direction, two of them between two foreign languages |

- `src/lib/ai/text/writer.ts` holds the one language model all tools share. It uses WebGPU where
  there is one, otherwise the processor, and leaves memory 30 seconds after the last tool closes.
- One new visitor of these tools downloads about 0.6 GB. **Check your host's bandwidth and total size limits before launch.**
- Gemma has its own terms, see `public/models/LICENSES.md`. Its prohibited uses also apply to visitors, so keep the link in the interface.
- To add a language, pack it with `scripts/models/build_text.py pairs` and add it to `src/lib/ai/text/languages.ts`. Have a speaker check it first.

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
- **Text Summarizer, Writing, Proofreading and Explain** use a small language model. It writes well but knows little, and can be wrong. Names and numbers that are not in the visitor's text are pointed out where a text was given.
- **Explain** asks the model the same thing five times and holds back when the answers differ. That catches most invented subjects, not every wrong detail. It works in English only.
- **Proofreading** is for English. It misses some mistakes (it repaired 19 of our 25 test sentences) and keeps a sentence as it was when a correction would change its meaning.
- **Long texts** are summarised from their most informative sentences, so a side remark can be left out.
- **Translator** has twelve languages. Between two that are not English it goes through English, which loses some nuance.
- **WebGPU** for the text tools could not be tested on the build machine. If it fails, the processor takes over.
- Password-protected PDFs and old `.doc` files are not supported.
- Very large files are limited by the memory of the visitor's device.

Bundled fonts and their licences are in `public/fonts`.
