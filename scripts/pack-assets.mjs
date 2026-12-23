// Puts every large file into the folder asset-host/, ready to be published by Cloudflare Pages.
import { cp, mkdir, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { hostedFiles, root } from "./asset-files.mjs";

const LIMIT = 25 * 1024 * 1024; // The most that Cloudflare Pages takes for one file.
const target = join(root, "asset-host");
await rm(target, { recursive: true, force: true });

let total = 0;
for (const file of await hostedFiles()) {
  if (file.bytes > LIMIT) throw new Error(`${file.path} is over 25 MiB.`);
  await mkdir(dirname(join(target, file.path)), { recursive: true });
  await cp(join(root, file.source), join(target, file.path));
  total += (await stat(join(target, file.path))).size;
}
await cp(join(root, "assets/models/LICENSES.md"), join(target, "models/LICENSES.md"));

// The files are public and carry no visitor data, so any site may read them. Names or folders change with the contents.
await writeFile(
  join(target, "_headers"),
  `/*
  Access-Control-Allow-Origin: *
  Cross-Origin-Resource-Policy: cross-origin
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex

/models/*.bin
  Content-Type: application/octet-stream
  Cache-Control: public, max-age=31536000, immutable

/harper/*
  Cache-Control: public, max-age=31536000, immutable

/ort/*
  Cache-Control: public, max-age=31536000, immutable
`,
);
// Without this page, Cloudflare Pages answers a missing file with the start page and "200 OK".
await writeFile(join(target, "404.html"), "<!doctype html><title>Not found</title><p>This file does not exist.\n");
await writeFile(join(target, "index.html"), "<!doctype html><title>Files</title><p>This address holds open AI models. Their licences are in <a href=\"/models/LICENSES.md\">LICENSES.md</a>.\n");
console.log(`asset-host/ holds ${Math.round(total / 1e6)} MB.`);
