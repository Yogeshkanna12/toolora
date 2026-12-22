# Toolora

Free everyday tools that run in the browser. No accounts, ads or uploads.
The name is set once, in `src/config/site.ts`.

## Run it

Node 20.9 or newer.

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
tests/           Browser and unit tests, sample files
```

There is no server or database. Pages are static and the document code
(pdf-lib, PDF.js, docx) is only downloaded when someone uses a tool. Three.js is
only downloaded for the homepage introduction.

## Privacy, and what not to loosen

`next.config.ts` sends a Content Security Policy with
`connect-src 'self' blob: data:`. It is what stops a document from being sent
elsewhere, even by a compromised dependency. Adding analytics or an API there
changes the promise made on the site, so update the wording too.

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
- Password-protected PDFs and old `.doc` files are not supported.
- Very large files are limited by the memory of the visitor's device.

Bundled fonts and their licences are in `public/fonts`.
