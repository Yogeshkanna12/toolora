// Copies the PDF.js worker, fonts and character maps, and the AI runtime, into /public so
// they are served from our own origin. Runs before `dev` and `build`; output is git-ignored.
//
// The large files (AI models, the AI runtime, the proofreader) are copied too, unless
// NEXT_PUBLIC_ASSET_BASE_URL says that another host has them. Then they are left out of the
// deployment, after checking that the host really has every one of them.
import { cp, mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { checkHost } from "./check-assets.mjs";
import { base, hostedFiles, root, runtimeFiles } from "./asset-files.mjs";

const publicPath = (...path) => join(root, "public", ...path);
const source = join(root, "node_modules/pdfjs-dist");

for (const directory of ["pdfjs", "ort", "harper", "models"]) await rm(publicPath(directory), { recursive: true, force: true });

await mkdir(publicPath("pdfjs"), { recursive: true });
await cp(join(source, "legacy/build/pdf.worker.min.mjs"), publicPath("pdfjs/pdf.worker.min.mjs"));
for (const directory of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(join(source, directory), publicPath("pdfjs", directory), { recursive: true });
}

// The runtime's scripts always come from this site: the security policy allows no scripts from elsewhere.
await mkdir(publicPath("ort"), { recursive: true });
for (const file of ["ort.wasm.min.mjs", "ort-wasm-simd-threaded.mjs"]) {
  await cp(join(root, "node_modules/onnxruntime-web/dist", file), publicPath("ort", file));
}

// What the pages need to know to fetch and verify the files, wherever they are.
const known = Object.fromEntries((await runtimeFiles()).map(({ name, path, bytes, sha256 }) => [name, { path, bytes, sha256 }]));
await writeFile(join(root, "src/config/asset-files.json"), `${JSON.stringify(known, null, 2)}\n`);

if (base) {
  await checkHost(base);
} else {
  for (const file of await hostedFiles()) {
    await mkdir(dirname(publicPath(file.path)), { recursive: true });
    await cp(join(root, file.source), publicPath(file.path));
  }
}
