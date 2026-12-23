// Stands in for Cloudflare Pages: serves asset-host/ with the rules from its _headers file.
// Run `npm run assets:pack` first. Used to try a build that has its large files on another address.
import { createReadStream } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const folder = fileURLToPath(new URL("../asset-host/", import.meta.url));
const port = Number(process.env.ASSET_HOST_PORT ?? 3200);
const types = { bin: "application/octet-stream", wasm: "application/wasm", txt: "text/plain", json: "application/json", html: "text/html" };

const rules = [];
for (const line of (await readFile(join(folder, "_headers"), "utf8")).split("\n")) {
  if (line.startsWith("/")) rules.push({ match: new RegExp(`^${line.trim().replace(/[.]/g, "\\.").replace(/\*/g, ".*")}$`), headers: [] });
  else if (line.trim()) rules.at(-1).headers.push(line.trim().split(/:\s*(.*)/s).slice(0, 2));
}

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  response.setHeader("Content-Type", types[path.split(".").pop()] ?? "text/html");
  for (const { match, headers } of rules) if (match.test(path)) for (const [name, value] of headers) response.setHeader(name, value);
  // The tests of the AI text tools add this header to every request, so the browser asks first. Visitors' browsers send none.
  if (request.method === "OPTIONS" && request.headers["access-control-request-headers"] === "x-forwarded-for") return response.writeHead(204, { "Access-Control-Allow-Headers": "x-forwarded-for" }).end();
  const file = join(folder, normalize(path));
  const found = await stat(file).catch(() => null);
  if (!found?.isFile() || path === "/_headers") return response.writeHead(404, { "Content-Type": "text/html" }).end("Not found");
  response.setHeader("Content-Length", found.size);
  if (request.method === "HEAD") return response.end();
  createReadStream(file).pipe(response);
}).listen(port);
