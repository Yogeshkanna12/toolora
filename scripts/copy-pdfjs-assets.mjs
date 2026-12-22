// Copies the PDF.js worker and its data files into /public so they are served
// from our own origin. Runs before `dev` and `build`; output is git-ignored.
import { cp, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "node_modules/pdfjs-dist");
const target = join(root, "public/pdfjs");

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
await cp(
  join(source, "legacy/build/pdf.worker.min.mjs"),
  join(target, "pdf.worker.min.mjs"),
);
for (const directory of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(join(source, directory), join(target, directory), { recursive: true });
}
