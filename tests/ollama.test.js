// Tests for js/ollama.js against a fake Ollama that copies its caching. Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../js/ollama.js");
const D = require("../js/data.js");
const { fakeFetch, makeEngine } = require("./fake-ollama.js");

test("normalizeUrl adds http:// and removes trailing slashes", () => {
  assert.equal(O.normalizeUrl(""), "http://localhost:11434");
  assert.equal(O.normalizeUrl("localhost:11434/"), "http://localhost:11434");
  assert.equal(O.normalizeUrl(" https://my-box:11434// "), "https://my-box:11434");
});

test("originCommands include a PowerShell command for Windows", () => {
  const c = O.originCommands("https://bicky21.github.io");
  assert.match(c.windows, /\$env:OLLAMA_ORIGINS="https:\/\/bicky21\.github\.io"; ollama serve/);
  assert.match(c.once, /\$env:OLLAMA_ORIGINS=/);
  assert.match(c.once, /OLLAMA_ORIGINS="https:\/\/bicky21\.github\.io" ollama serve/);
});

test("originCommands use the page's exact origin (or * for file pages)", () => {
  const c = O.originCommands("https://bicky21.github.io");
  for (const k of ["linux", "mac", "windows", "once"]) assert.match(c[k], /https:\/\/bicky21\.github\.io/);
  assert.match(O.originCommands("null").once, /OLLAMA_ORIGINS="\*"/);
});

test("lists models smallest first", async () => {
  const fetch = fakeFetch(makeEngine(), [
    { name: "big:70b", size: 40e9 }, { name: "small:1b", size: 1e9 },
  ]);
  const c = O.createClient({ fetch });
  assert.deepEqual((await c.listModels()).map((m) => m.name), ["small:1b", "big:70b"]);
  assert.equal(await c.version(), "0.0.0-fake");
});

test("counts match the real tokenizer despite <BOS> and prompt caching", async () => {
  const fetch = fakeFetch();
  const c = O.createClient({ fetch });
  for (const l of D.PARALLEL) {
    assert.equal(await c.countTokens("fake-llama:1b", l.text), fetch.engine.trueCount(l.text), l.name);
  }
});

test("the same text twice in a row still counts correctly (cache can't hide tokens)", async () => {
  const fetch = fakeFetch();
  const c = O.createClient({ fetch });
  const t = "आज मौसम अच्छा है";
  const a = await c.countTokens("fake-llama:1b", t);
  const b = await c.countTokens("fake-llama:1b", t);
  assert.equal(a, b);
  assert.equal(a, fetch.engine.trueCount(t));
});

test("countMany reports progress", async () => {
  const c = O.createClient({ fetch: fakeFetch() });
  const seen = [];
  const out = await c.countMany("fake-llama:1b", ["one", "two words", "three more words"], (i, n) => seen.push(`${i}/${n}`));
  assert.equal(out.length, 3);
  assert.deepEqual(seen, ["1/3", "2/3", "3/3"]);
});

test("errors from Ollama are readable", async () => {
  const c = O.createClient({ fetch: fakeFetch() });
  await assert.rejects(c.countTokens("missing:7b", "hi"), /HTTP 404: model "missing:7b" not found/);
});
