/**
 * A fake Ollama for tests. It behaves like the real one where it matters:
 *  - /api/tags, /api/version, /api/generate (raw, stream:false)
 *  - adds a <BOS> token to every prompt
 *  - PROMPT CACHING: tokens shared with the start of the previous prompt
 *    are not counted in prompt_eval_count (like Ollama does)
 *  - CORS: only answers browsers from origins in `allowedOrigins`
 * Token counts come from a real tokenizer (cl100k via js-tiktoken), so the
 * tests can check the client recovers the exact numbers.
 */
const http = require("http");
const { Tiktoken } = require("js-tiktoken/lite");

function makeEngine() {
  const r = require("js-tiktoken/ranks/cl100k_base");
  const enc = new Tiktoken(r.default || r);
  let last = [];
  return {
    generate(prompt) {
      const toks = [-1 /* <BOS> */, ...enc.encode(prompt)];
      let shared = 0;
      while (shared < toks.length && shared < last.length && toks[shared] === last[shared]) shared++;
      last = toks;
      return { prompt_eval_count: toks.length - shared, eval_count: 1, response: "x", done: true };
    },
    trueCount: (text) => enc.encode(text).length,
  };
}

/** fetch() replacement for unit tests (no network). */
function fakeFetch(engine = makeEngine(), models = [{ name: "fake-llama:1b", size: 1e9, details: { family: "llama" } }]) {
  const json = (obj, status = 200) => ({ ok: status < 400, status, json: async () => obj });
  const fn = async (url, opts = {}) => {
    const path = new URL(url).pathname;
    if (path === "/api/version") return json({ version: "0.0.0-fake" });
    if (path === "/api/tags") return json({ models });
    if (path === "/api/generate") {
      const body = JSON.parse(opts.body);
      if (!models.some((m) => m.name === body.model)) return json({ error: `model "${body.model}" not found` }, 404);
      return json(engine.generate(body.prompt));
    }
    return json({ error: "not found" }, 404);
  };
  fn.engine = engine;
  return fn;
}

/** Real HTTP server (for browser tests), with Ollama-like CORS rules. */
function startServer({ port = 11434, allowedOrigins = [] } = {}) {
  const engine = makeEngine();
  const isAllowed = (o) => !o || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o) || allowedOrigins.includes(o);
  const server = http.createServer((req, res) => {
    const origin = req.headers.origin;
    if (origin && !isAllowed(origin)) { res.writeHead(403); res.end(); return; }
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    }
    if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      const send = (obj, code = 200) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
      if (req.url === "/api/version") return send({ version: "0.0.0-fake" });
      if (req.url === "/api/tags") return send({ models: [{ name: "fake-llama:1b", size: 1e9, details: { family: "llama" } }] });
      if (req.url === "/api/generate") return send(engine.generate(JSON.parse(data).prompt));
      send({ error: "not found" }, 404);
    });
  });
  return new Promise((resolve) => server.listen(port, "127.0.0.1", () => resolve(server)));
}

module.exports = { makeEngine, fakeFetch, startServer };

if (require.main === module) {
  const port = +(process.argv[2] || 11434);
  startServer({ port }).then(() => console.log(`fake Ollama on http://127.0.0.1:${port}`));
}
