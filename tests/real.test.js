// Checks js/precomputed.js against the real tokenizers (js-tiktoken), and
// that the bias shows up the way the simulator says. Run with:  npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const { compute } = require("../scripts/precompute.js");
const PRE = require("../js/precomputed.js");

const live = compute();

test("precomputed.js matches the live tokenizers (run `npm run precompute` if this fails)", () => {
  assert.deepEqual(PRE.counts, live.counts);
  assert.deepEqual(PRE.stats, live.stats);
});

test("every tokenizer charges Indian languages more than English", () => {
  for (const t of live.TOKENIZERS) {
    const c = live.counts[t.key];
    for (const code of ["hi", "bn", "ta", "te"]) assert.ok(c[code] > c.en, `${t.key} ${code}`);
  }
});

test("newer, bigger vocabularies shrink the gap", () => {
  const ratio = (k, code) => live.counts[k][code] / live.counts[k].en;
  for (const code of ["hi", "ta", "te", "ru", "ar"]) {
    assert.ok(ratio("gpt2", code) > ratio("cl100k_base", code), code);
    assert.ok(ratio("cl100k_base", code) > ratio("o200k_base", code), code);
  }
});

test("browser bundle gives the same counts as the npm package", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const ctx = { TextEncoder, TextDecoder };
  ctx.self = ctx;
  vm.createContext(ctx);
  const read = (p) => fs.readFileSync(path.join(__dirname, "..", p), "utf8");
  vm.runInContext(read("vendor/tiktoken-lite.js"), ctx);
  vm.runInContext(read("vendor/ranks/cl100k_base.js"), ctx);
  const enc = new ctx.JsTiktoken.Tiktoken(ctx.TK_RANKS.cl100k_base);
  const D = require("../js/data.js");
  for (const l of D.PARALLEL) assert.equal(enc.encode(l.text).length, PRE.counts.cl100k_base[l.code], l.name);
});
