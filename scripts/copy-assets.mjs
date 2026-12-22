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

// Runtimes of the text tools: the language model, the translator and the English proofreader.
for (const [folder, files] of Object.entries({
  wllama: { "@wllama/wllama/esm/wasm/wllama.wasm": "wllama.wasm", "@wllama/wllama-compat/wasm/wllama.wasm": "wllama-compat.wasm" },
  bergamot: Object.fromEntries(
    ["translator-worker.js", "bergamot-translator-worker.js", "bergamot-translator-worker.wasm"].map((file) => [`@browsermt/bergamot-translator/worker/${file}`, file]),
  ),
  harper: { "harper.js/dist/harper_wasm_slim_bg.wasm": "harper.wasm" },
})) {
  const destination = join(root, "public", folder);
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  for (const [from, to] of Object.entries(files)) await cp(join(root, "node_modules", from), join(destination, to));
}
