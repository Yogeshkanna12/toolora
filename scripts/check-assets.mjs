// Checks that a host has every large file, with the right size, type and cross-origin header.
//   npm run assets:check                 quick: asks for the headers only
//   npm run assets:check -- --full       downloads everything and compares the checksums
// Uses NEXT_PUBLIC_ASSET_BASE_URL, or an address given as an argument.
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { base, hostedFiles, root, TYPES } from "./asset-files.mjs";

const digest = (data) => createHash("sha256").update(data).digest("hex");

async function problemWith(address, file, full) {
  // Compressed answers do not say how large the file is.
  const response = await fetch(`${address}/${file.path}`, { method: full ? "GET" : "HEAD", redirect: "error", headers: { origin: "https://example.com", "accept-encoding": "identity" }, signal: AbortSignal.timeout(120_000) });
  if (!response.ok) return `answers ${response.status}`;
  if (response.headers.get("access-control-allow-origin") !== "*") return "does not allow other sites to read it";
  const type = response.headers.get("content-type")?.split(";")[0];
  if (type !== TYPES[file.path.split(".").pop()]) return `has the type ${type}`;
  if (full) return digest(Buffer.from(await response.arrayBuffer())) === digest(await readFile(join(root, file.source))) ? null : "has other contents";
  const length = response.headers.get("content-length");
  return length && Number(length) !== file.bytes ? `has ${length} bytes instead of ${file.bytes}` : null;
}

export async function checkHost(address, full = false) {
  const url = new URL(address);
  if (url.pathname !== "/" || (url.protocol !== "https:" && url.hostname !== "localhost")) throw new Error(`NEXT_PUBLIC_ASSET_BASE_URL must be an https address without a path, not ${address}`);
  const waiting = await hostedFiles();
  const count = waiting.length;
  const problems = [];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let file = waiting.shift(); file; file = waiting.shift()) {
        const check = () => problemWith(url.origin, file, full);
        const problem = await check().catch(check).catch((error) => `could not be reached (${error.message})`);
        if (problem) problems.push(`  ${file.path} ${problem}`);
      }
    }),
  );
  if (problems.length) throw new Error(`${url.origin} is not ready:\n${problems.join("\n")}`);
  console.log(`${url.origin} has all ${count} files${full ? ", with the right contents" : ""}.`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const address = process.argv.slice(2).find((argument) => !argument.startsWith("--")) ?? base;
  try {
    if (!address) throw new Error("Give the address of the host, or set NEXT_PUBLIC_ASSET_BASE_URL.");
    await checkHost(address, process.argv.includes("--full"));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
