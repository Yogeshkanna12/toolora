// Stands in for the AI provider during tests, so they need no key, cost nothing and give the same result every time.
// It says nothing about how good the real answers are. For that, see "Check the real AI" in the README.
import { createServer } from "node:http";
import { createServer as createMailServer } from "node:net";
import { details, plan } from "./python-slides.mjs";

const port = Number(process.env.FAKE_PROVIDER_PORT ?? 3199);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let busy = 0;
/** The last request, for tests to look at. */
let last = null;
let stopped = 0;
/** Every email the feedback form tried to send. */
const emails = [];

/** Just enough of a mail server for nodemailer: one login, one message, and the refusals that Gmail gives. */
const plain = (part) => {
  const [head, ...rest] = part.split("\r\n\r\n");
  const body = rest.join("\r\n\r\n");
  const bytes = /encoding: base64/i.test(head) ? Buffer.from(body, "base64") : Buffer.from(body.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), "latin1");
  return bytes.toString("utf8").replace(/\r\n/g, "\n");
};
createMailServer((socket) => {
  const say = (line) => socket.write(`${line}\r\n`);
  let buffer = "", reading = false, mail = { to: [] };
  socket.on("error", () => {});
  socket.on("data", async (chunk) => {
    buffer += chunk.toString("latin1");
    for (let end; (end = buffer.indexOf(reading ? "\r\n.\r\n" : "\r\n")) >= 0;) {
      const line = buffer.slice(0, end);
      buffer = buffer.slice(end + (reading ? 5 : 2));
      if (reading) {
        reading = false;
        const [head, ...rest] = line.replace(/\r\n\.\./g, "\r\n.").split("\r\n\r\n");
        const mark = head.match(/boundary="?([^";\r]+)/)[1];
        mail.head = head.replace(/\r\n\s+/g, " ");
        mail.text = plain(rest.join("\r\n\r\n").split(`--${mark}`)[1].trimStart());
        emails.push(mail);
        if (mail.text.includes("TEST-SLOW")) await wait(1500);
        say(mail.text.includes("TEST-DOWN") ? `554 5.0.0 secret detail about ${mail.to}` : mail.text.includes("TEST-LIMIT") ? `550 5.4.5 Daily user sending limit exceeded ${mail.to}` : "250 2.0.0 OK");
        mail = { login: mail.login, to: [] };
      } else if (/^EHLO/i.test(line)) say("250-localhost\r\n250 AUTH PLAIN");
      else if (/^AUTH PLAIN /i.test(line)) {
        mail.login = Buffer.from(line.slice(11), "base64").toString().split("\0").slice(1);
        say(mail.login[1] === "wrong" ? `535 5.7.8 Username and Password not accepted ${mail.login[0]}` : mail.login[1] === "normal" ? "534 5.7.9 Application-specific password required" : "235 2.7.0 Accepted");
      } else if (/^RCPT TO:/i.test(line)) {
        mail.to.push(line.match(/<(.*?)>/)[1]);
        say(line.includes("refused@") ? "550 5.1.1 no such user" : "250 OK");
      } else if (/^MAIL FROM:/i.test(line)) {
        mail.from = line.match(/<(.*?)>/)[1];
        say("250 OK");
      } else if (/^DATA/i.test(line)) {
        reading = true;
        say("354 Go ahead");
      } else if (/^QUIT/i.test(line)) socket.end("221 Bye\r\n");
      else say("250 OK");
    }
  });
  say("220 localhost ESMTP");
}).listen(Number(process.env.FAKE_MAIL_PORT ?? 3198));
/** How often a request came, for answers that are only wrong at first. */
const seen = new Map();
const times = (key) => seen.set(key, (seen.get(key) ?? 0) + 1).get(key);

function answer({ messages }) {
  const system = messages[0].content;
  const user = messages.at(-1).content;
  if (user.includes("TEST-BROKEN")) return '{"title": "Half" "nodes": ';
  // Few facts, a real line break inside a text, and a comma too many: all of this happens with real answers.
  if (user.includes("TEST-FEW")) return '{"short": "A mug.", "standard": "A blue mug.", "detailed": "First paragraph.\n\nSecond paragraph.", "highlights": ["Blue",], "sellingPoints": []}';
  const text = /<text>\n([^]*?)\n<\/text>/.exec(user)?.[1] ?? "";
  if (/^You summarise/.test(system)) return /clear notes/.test(user) ? "## The garden\n- It has 46 members\n- The next meeting is on 20 February" : "Here is the summary:\n\nThe garden has 46 members and 97 tools.";
  if (/^You find sentences/.test(system)) return "Here it is:\n```json\n" + JSON.stringify({ numbers: text.split("\n").flatMap((line, i) => (/debe|bitte/i.test(line) ? [i] : [])) }) + "\n```";
  if (/^You translate/.test(system)) return `[${/into (\w+)/.exec(system)[1]}] ${text}`;
  if (/^You correct/.test(system)) return JSON.stringify({ corrections: text.split("\n").flatMap((line) => { const [, number, sentence] = /^(\d+): (.*)$/.exec(line); return /She go /.test(sentence) ? [{ number: Number(number), sentence: sentence.replace("She go ", "She goes ") }] : []; }) });
  if (/^You help people write/.test(system)) return /version 2/.test(user) ? "Hello Mr Okafor, invoice 2087 is paid." : "Subject: Invoice 2087\n\nDear Mr Okafor,\n\nThe invoice was paid on 3 March. Could you please send me a receipt?\n\nKind regards,\n[Your name]";
  if (/^You explain/.test(system)) return `Explanation of: ${user.split("\n")[0]}`;
  if (/^You turn lectures/.test(system)) return "## Lecture overview\nThe lecture explains photosynthesis.\n\n## Main topics\n- Two stages\n\n## Detailed notes\n### Stages\n- Light-dependent reactions\n- Calvin cycle\n\n## Important definitions\n- **Chlorophyll**: the green pigment that absorbs light\n\n## Key takeaways\n- It was found in 1779\n\n## Revision points\n- Light, carbon dioxide, temperature\n\n## Practice questions\n1. What absorbs light?\nAnswer: Chlorophyll";
  if (/^You design clear/.test(system)) return JSON.stringify(diagram(user, text));
  if (/^You are a friendly examiner/.test(system)) {
    const count = Number(/Write (\d+) viva/.exec(user)[1]);
    const from = /Already asked/.test(text) ? 100 : 0;
    return "Sure!\n" + JSON.stringify({ questions: Array.from({ length: count }, (_, i) => ({ question: `Practice question ${from + i + 1}?`, expects: ["point one", "point two"] })) });
  }
  if (/honest examiner who helps/.test(system)) {
    const given = text.split("The student's answer:\n")[1];
    const rating = /does not know/.test(given) ? "weak" : /both/.test(given) ? "strong" : "partly";
    return JSON.stringify({ rating, good: rating === "weak" ? [] : ["You named the main idea"], missing: rating === "strong" ? [] : ["The second point"], explanation: "A sensor measures something and gives a number.", suggested: "The device measures moisture and starts the pump." });
  }
  if (/You close a practice session/.test(system)) return "## Overall\nA good start.\n\n## What to revise\n- The second point";
  if (/^You plan clear presentations/.test(system) && /Python/.test(text)) {
    const count = Number(/exactly (\d+) slides/.exec(user)[1]);
    if (/TEST-HICCUP/.test(text) && times(text) === 1) return '{"title": "Half" "slides": ';
    // One slide too few, which has to be noticed.
    return JSON.stringify(plan(/TEST-GAP/.test(text) ? count - 1 : count));
  }
  if (/^You write single slides/.test(system)) {
    let numbers = /Write only (?:the )?slides? ([\d, ]+) of/.exec(user)[1].split(", ").map(Number);
    if (/TEST-SKIP/.test(text) || (/TEST-ONCE/.test(text) && times(/TEST-ONCE \d+/.exec(text)[0]) === 1)) numbers = numbers.filter((number) => number !== 3);
    // A needless backslash before a quote is not allowed in JSON, and usual in answers with code.
    return "```json\n" + JSON.stringify(details(numbers)).replace("one idea", "\\'one\\' idea") + "\n```";
  }
  if (/^You plan clear presentations/.test(system)) return JSON.stringify(deck(Number(/exactly (\d+) slides/.exec(user)[1]), text));
  if (/^You write product/.test(system)) return JSON.stringify({ short: /version 2/.test(user) ? "A second short text." : "A canvas backpack for every day.", standard: "The Harbor backpack holds 18 litres.", detailed: "First paragraph.\n\nSecond paragraph, with a lifetime warranty and 99 pockets.", highlights: ["18 litres", "Cotton canvas"], sellingPoints: ["The padded sleeve protects a laptop."] });
  return "unknown task";
}

function diagram(user, text) {
  if (/current diagram/.test(user)) {
    const known = JSON.parse(text);
    return { ...known, nodes: [...known.nodes, { id: "new", label: "Pay the fee", kind: "step" }], edges: [...known.edges, { from: known.nodes[0].id, to: "new" }] };
  }
  if (/Type: mindmap/.test(user)) {
    const branches = ["Light", "Water", "Soil", "Air", "Animals"];
    return { title: "Garden", type: "mindmap", nodes: [{ id: "r", label: "Garden" }, ...branches.flatMap((name) => [{ id: name, label: name }, { id: `${name}1`, label: `${name} detail with a longer label` }, { id: `${name}2`, label: `${name} two` }])], edges: branches.flatMap((name) => [{ from: "r", to: name }, { from: name, to: `${name}1` }, { from: name, to: `${name}2` }]) };
  }
  if (/Type: architecture/.test(user)) return { title: "Shop system", type: "architecture", nodes: [{ id: "a", label: "Web page", group: "Browser" }, { id: "b", label: "API server", group: "Server" }, { id: "c", label: "Orders database", kind: "data", group: "Server" }, { id: "d", label: "Payment service", group: "Partners" }], edges: [{ from: "a", to: "b", label: "requests" }, { from: "b", to: "c", label: "reads and writes" }, { from: "b", to: "d", label: "pays" }] };
  return { title: "Borrow a book <b>", type: "flowchart", nodes: [{ id: "1", label: "Search the catalogue", kind: "start" }, { id: "2", label: "Is the book available?", kind: "decision" }, { id: "3", label: "Take it to the desk", kind: "step" }, { id: "4", label: "Reserve it", kind: "step" }, { id: "5", label: "Return date", kind: "end" }], edges: [{ from: "1", to: "2" }, { from: "2", to: "3", label: "Yes" }, { from: "2", to: "4", label: "No" }, { from: "3", to: "5" }, { from: "4", to: "1", label: "Email arrives" }, { from: "4", to: "missing" }] };
}

function deck(count, text) {
  const long = "This sentence is written to be long enough to need more than one line on the slide, with several facts and commas, so that it wraps";
  return {
    title: "The school garden", subtitle: "A report for parents",
    slides: Array.from({ length: count }, (_, i) => i === 1 ? { title: "What it teaches", points: [{ head: "Biology", text: "Students see how plants grow" }, { head: "Teamwork", text: "Watering is shared between the classes" }, { head: "Food", text: "60 kilos went to the school kitchen" }], notes: "Explain each one." }
      : i === 2 && /TEST-LONG/.test(text) ? { title: "A very long title that needs more than one line because it says far too much at once", points: Array.from({ length: 6 }, () => ({ head: "", text: `${long}. ${long.slice(0, 80)}` })), notes: "Long." }
      : { title: `Slide about part ${i + 1}`, points: [{ head: "", text: "The garden has 46 students" }, { head: "", text: long }, { head: "", text: "It started in 2021" }], notes: `Say something about part ${i + 1}.` }),
  };
}

createServer(async (request, response) => {
  if (request.url === "/last") return response.end(JSON.stringify({ last, stopped }));
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (request.method === "GET" && request.url === "/emails") return response.end(JSON.stringify(emails));
  const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  const speech = request.url.includes("/run/");
  const content = speech ? body.audio : body.messages.at(-1).content;
  const picture = Array.isArray(content) ? content.find((part) => part.type === "image_url").image_url.url : null;
  // Tests hide their words inside the bytes of a file.
  const user = speech || picture ? Buffer.from(speech ? content : picture.split(",")[1], "base64").toString("latin1") : content;
  last = { url: request.url, authorization: request.headers.authorization, body: speech ? { ...body, audio: body.audio.length } : picture ? { ...body, messages: body.messages.length } : body };
  const fail = (status, code) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ errors: [{ message: `secret detail about ${user}`, code }], success: false, result: {}, messages: [] }));
  if (user.includes("TEST-BUSY") && busy++ % 2 === 0) return fail(429, 3040);
  if (user.includes("TEST-DAILY")) return fail(429, 3036);
  if (user.includes("TEST-DOWN")) return fail(500, 5000);
  if (user.includes("TEST-LATER") && /Write only .* 5,/.test(user) && times(user) === 1) return fail(500, 5000);
  if (user.includes("TEST-KEY")) return fail(401, 10000);
  if (speech) {
    const words = "Today we look at photosynthesis, the process by which plants make their own food.";
    return response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ success: true, errors: [], messages: [], result: { text: words, segments: [{ text: words, no_speech_prob: 0.01, avg_logprob: -0.2 }, ...(user.includes("TEST-NOISE") ? [{ text: "Thanks for watching!", no_speech_prob: 0.9, avg_logprob: -1.4 }] : [])] } }));
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  response.on("close", () => { if (!response.writableFinished) stopped++; });
  const send = (delta, finish_reason = null) => response.write(`data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  send({ role: "assistant", content: "" });
  send({ reasoning_content: "private thoughts", reasoning: "private thoughts" });
  if (user.includes("TEST-NOLIST")) {
    send({ content: "I would rather not." }, "stop");
    return response.end("data: [DONE]\n\n");
  }
  const pages = "# Biology\n\nThe cell is the smallest [unit?] of life.\n\n- Nucleus\n- [unreadable]";
  let words = picture ? (user.includes("TEST-BLANK") ? "[no text]" : pages) : answer(body);
  // Out of room in the middle of an answer with many slides.
  const short = user.includes("TEST-SHORT") && /Write only the slides (\d+, ){3}/.test(user);
  if (short) words = words.slice(0, words.length * 0.8);
  const pieces = words.match(user.length > 2000 ? /[^]{1,400}/gu : /[^]{1,12}/gu);
  for (const [i, content] of pieces.entries()) {
    if (response.destroyed) return;
    send({ content });
    if (user.includes("TEST-BREAK") && i === 1) return response.destroy();
    await wait(user.includes("TEST-SLOW") ? 1500 : 5);
  }
  send({}, user.includes("TEST-CUT") || short ? "length" : "stop");
  response.end("data: [DONE]\n\n");
}).listen(port, () => console.log(`fake provider on ${port}`));
