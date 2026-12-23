// Stands in for the AI provider during tests, so they need no key, cost nothing and give the same result every time.
// It says nothing about how good the real answers are. For that, see "Check the real AI" in the README.
import { createServer } from "node:http";

const port = Number(process.env.FAKE_PROVIDER_PORT ?? 3199);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let busy = 0;
/** The last request, for tests to look at. */
let last = null;
let stopped = 0;

function answer({ systemInstruction, contents }) {
  const system = systemInstruction.parts[0].text;
  const user = contents.at(-1).parts[0].text;
  const text = /<text>\n([^]*?)\n<\/text>/.exec(user)?.[1] ?? "";
  if (/^You summarise/.test(system)) return /clear notes/.test(user) ? "## The garden\n- It has 46 members\n- The next meeting is on 20 February" : "Here is the summary:\n\nThe garden has 46 members and 97 tools.";
  if (/^You find sentences/.test(system)) return JSON.stringify({ numbers: text.split("\n").flatMap((line, i) => (/debe|bitte/i.test(line) ? [i] : [])) });
  if (/^You translate/.test(system)) return `[${/into (\w+)/.exec(system)[1]}] ${text}`;
  if (/^You correct/.test(system)) return JSON.stringify({ corrections: text.split("\n").flatMap((line) => { const [, number, sentence] = /^(\d+): (.*)$/.exec(line); return /She go /.test(sentence) ? [{ number: Number(number), sentence: sentence.replace("She go ", "She goes ") }] : []; }) });
  if (/^You help people write/.test(system)) return /version 2/.test(user) ? "Hello Mr Okafor, invoice 2087 is paid." : "Subject: Invoice 2087\n\nDear Mr Okafor,\n\nThe invoice was paid on 3 March. Could you please send me a receipt?\n\nKind regards,\n[Your name]";
  if (/^You explain/.test(system)) return `Explanation of: ${user.split("\n")[0]}`;
  return "unknown task";
}

createServer(async (request, response) => {
  if (request.url === "/last") return response.end(JSON.stringify({ last, stopped }));
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  last = { url: request.url, key: request.headers["x-goog-api-key"], body };
  const user = body.contents.at(-1).parts[0].text;
  const fail = (code, status, details = []) => response.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify({ error: { code, status, message: `secret detail about ${user}`, details } }));
  const quota = (quotaId) => ({ "@type": "type.googleapis.com/google.rpc.QuotaFailure", violations: [{ quotaId }] });
  if (user.includes("TEST-BUSY") && busy++ % 2 === 0) return fail(429, "RESOURCE_EXHAUSTED", [quota("GenerateRequestsPerMinutePerProjectPerModel-FreeTier"), { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "0.7s" }]);
  if (user.includes("TEST-DAILY")) return fail(429, "RESOURCE_EXHAUSTED", [quota("GenerateRequestsPerDayPerProjectPerModel-FreeTier"), { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "30s" }]);
  if (user.includes("TEST-DOWN")) return fail(500, "INTERNAL");
  if (user.includes("TEST-KEY")) return fail(400, "INVALID_ARGUMENT", [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID" }]);
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.on("close", () => { if (!response.writableFinished) stopped++; });
  const send = (reply) => response.write(`data: ${JSON.stringify(reply)}\r\n\r\n`);
  if (user.includes("TEST-BLOCK")) {
    send({ promptFeedback: { blockReason: "PROHIBITED_CONTENT" } });
    return response.end();
  }
  const part = (part, finishReason) => send({ candidates: [{ content: { role: "model", parts: [part] }, ...(finishReason ? { finishReason } : {}), index: 0 }] });
  part({ text: "private thoughts", thought: true });
  const pieces = answer(body).match(user.length > 2000 ? /[^]{1,400}/gu : /[^]{1,12}/gu);
  for (const [i, text] of pieces.entries()) {
    if (response.destroyed) return;
    part({ text });
    if (user.includes("TEST-BREAK") && i === 1) return response.destroy();
    await wait(user.includes("TEST-SLOW") ? 1500 : 5);
  }
  part({ text: "" }, user.includes("TEST-CUT") ? "MAX_TOKENS" : user.includes("TEST-SAFETY") ? "SAFETY" : "STOP");
  response.end();
}).listen(port, () => console.log(`fake provider on ${port}`));
