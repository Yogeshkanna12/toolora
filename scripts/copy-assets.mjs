// Copies the PDF.js worker, its data files and the AI runtime into /public so
// they are served from our own origin. Runs before `dev` and `build`; output is git-ignored.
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

const ort = join(root, "public/ort");
await rm(ort, { recursive: true, force: true });
await mkdir(ort, { recursive: true });
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  await cp(join(root, "node_modules/onnxruntime-web/dist", file), join(ort, file));
}

// Harper checks English spelling and grammar in the browser.
const harper = join(root, "public/harper");
await rm(harper, { recursive: true, force: true });
await mkdir(harper, { recursive: true });
await cp(join(root, "node_modules/harper.js/dist/harper_wasm_slim_bg.wasm"), join(harper, "harper.wasm"));
