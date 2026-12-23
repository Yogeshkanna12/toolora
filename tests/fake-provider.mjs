// Stands in for the AI provider during tests, so they need no key, cost nothing and give the same result every time.
// It says nothing about how good the real answers are. For that, see "Check the real AI" in the README.
import { createServer } from "node:http";

const port = Number(process.env.FAKE_PROVIDER_PORT ?? 3199);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let busy = 0;
/** The last request, for tests to look at. */
let last = null;
let stopped = 0;

function answer({ messages }) {
  const system = messages[0].content;
  const user = messages.at(-1).content;
  const text = /<text>\n([^]*?)\n<\/text>/.exec(user)?.[1] ?? "";
  if (/^You summarise/.test(system)) return /clear notes/.test(user) ? "## The garden\n- It has 46 members\n- The next meeting is on 20 February" : "Here is the summary:\n\nThe garden has 46 members and 97 tools.";
  if (/^You find sentences/.test(system)) return "Here it is:\n```json\n" + JSON.stringify({ numbers: text.split("\n").flatMap((line, i) => (/debe|bitte/i.test(line) ? [i] : [])) }) + "\n```";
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
  last = { url: request.url, authorization: request.headers.authorization, body };
  const user = body.messages.at(-1).content;
  const fail = (status, code) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ errors: [{ message: `secret detail about ${user}`, code }], success: false, result: {}, messages: [] }));
  if (user.includes("TEST-BUSY") && busy++ % 2 === 0) return fail(429, 3040);
  if (user.includes("TEST-DAILY")) return fail(429, 3036);
  if (user.includes("TEST-DOWN")) return fail(500, 5000);
  if (user.includes("TEST-KEY")) return fail(401, 10000);
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.on("close", () => { if (!response.writableFinished) stopped++; });
  const send = (delta, finish_reason = null) => response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  send({ role: "assistant", content: "" });
  send({ reasoning_content: "private thoughts", reasoning: "private thoughts" });
  if (user.includes("TEST-NOLIST")) {
    send({ content: "I would rather not." }, "stop");
    return response.end("data: [DONE]\n\n");
  }
  const pieces = answer(body).match(user.length > 2000 ? /[^]{1,400}/gu : /[^]{1,12}/gu);
  for (const [i, content] of pieces.entries()) {
    if (response.destroyed) return;
    send({ content });
    if (user.includes("TEST-BREAK") && i === 1) return response.destroy();
    await wait(user.includes("TEST-SLOW") ? 1500 : 5);
  }
  send({}, user.includes("TEST-CUT") ? "length" : "stop");
  response.end("data: [DONE]\n\n");
}).listen(port, () => console.log(`fake provider on ${port}`));
