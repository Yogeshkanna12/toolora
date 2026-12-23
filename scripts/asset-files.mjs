// The large files that can live on another host. Used by the build and by the scripts that fill and check that host.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const base = (process.env.NEXT_PUBLIC_ASSET_BASE_URL ?? "").trim().replace(/\/+$/, "");

const json = async (path) => JSON.parse(await readFile(join(root, path), "utf8"));
const packageOf = async (name) => (await json(`node_modules/${name}/package.json`)).version;

/** Everything except the models, which have their own manifest. The version is in the path, so an old deployment never gets a new file. */
export async function runtimeFiles() {
  const harper = await packageOf("harper.js");
  const ort = await packageOf("onnxruntime-web");
  const files = {
    proofreader: [`harper/${harper}/harper.wasm`, "node_modules/harper.js/dist/harper_wasm_slim_bg.wasm"],
    runtime: [`ort/${ort}/ort-wasm-simd-threaded.wasm`, "node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm"],
    words: ["models/words.txt", "assets/models/words.txt"],
    speech: ["models/speech.json", "assets/models/speech.json"],
  };
  return Promise.all(
    Object.entries(files).map(async ([name, [path, source]]) => {
      const data = await readFile(join(root, source));
      return { name, path, source, bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") };
    }),
  );
}

/** Every file with its size, as it should be on the host. */
export async function hostedFiles() {
  const models = [];
  for (const { bytes, parts } of Object.values(await json("assets/models/manifest.json"))) {
    for (const [index, part] of parts.entries()) {
      const { length } = await readFile(join(root, "assets/models", part));
      models.push({ path: `models/${part}`, source: `assets/models/${part}`, bytes: length, last: index === parts.length - 1, total: bytes });
    }
  }
  return [...models, ...(await runtimeFiles())];
}

export const TYPES = { bin: "application/octet-stream", wasm: "application/wasm", txt: "text/plain", json: "application/json" };
