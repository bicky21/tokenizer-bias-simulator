// Unit tests for js/core.js. Run with:  npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../js/core.js");
const D = require("../js/data.js");

test("preTokenize splits words and punctuation in any script", () => {
  assert.deepEqual(C.preTokenize("Hi, there!"), ["Hi", ",", "there", "!"]);
  // Devanagari vowel signs (marks) stay inside the word
  assert.deepEqual(C.preTokenize("नमस्ते दुनिया।"), ["नमस्ते", "दुनिया", "।"]);
  assert.equal(C.countWords("नमस्ते, दुनिया!"), 2);
});

test("utf8Bytes: English letters are 1 byte, Devanagari 3", () => {
  assert.equal(C.utf8Bytes("abc"), 3);
  assert.equal(C.utf8Bytes("क"), 3);
  assert.equal(C.utf8Bytes("👍"), 4);
});

test("trainBPE merges the most frequent pair first", () => {
  const { merges } = C.trainBPE(new Map([["aaab", 5], ["ab", 3]]), 2);
  // "a a" appears 2*5 = 10 times; "a b" appears 5 + 3 = 8 times
  assert.deepEqual(merges[0], ["a", "a"]);
});

test("trainBPE is deterministic and stops when nothing repeats", () => {
  const counts = C.mixedWordCounts(D.LAB_TRAIN, 0.5);
  const a = C.trainBPE(counts, 50), b = C.trainBPE(counts, 50);
  assert.deepEqual(a.merges, b.merges);
  assert.equal(C.trainBPE(new Map([["xyz", 1]]), 10).merges.length, 0);
});

test("encodeWord applies merges and never loses characters", () => {
  const { ranks } = C.trainBPE(new Map([["lower", 10], ["lowest", 10], ["low", 10]]), 3);
  const tokens = C.encodeWord("lowest", ranks);
  assert.equal(tokens.join(""), "lowest");
  assert.ok(tokens.length < 6, tokens.join("|"));
  // unseen characters fall back to single characters
  assert.deepEqual(C.encodeWord("zq", ranks), ["z", "q"]);
});

test("encodeText round-trips (minus spaces)", () => {
  const { ranks } = C.trainBPE(C.mixedWordCounts(D.LAB_TRAIN, 0.5), 200);
  for (const [en, hi] of D.LAB_TEST) {
    assert.equal(C.encodeText(en, ranks).join(""), en.replace(/\s/g, ""));
    assert.equal(C.encodeText(hi, ranks).join(""), hi.replace(/\s/g, ""));
  }
});

test("mixedWordCounts weights the two languages", () => {
  const onlyEn = C.mixedWordCounts([["cat", "बिल्ली"]], 1);
  assert.equal(onlyEn.get("cat"), 100);
  assert.equal(onlyEn.has("बिल्ली"), false);
  const even = C.mixedWordCounts([["cat", "बिल्ली"]], 0.5);
  assert.equal(even.get("cat"), even.get("बिल्ली"));
});

test("lab: English-heavy data makes Hindi expensive, and more Hindi data fixes it", () => {
  const run = (s) => C.runLab({ train: D.LAB_TRAIN, test: D.LAB_TEST, englishShare: s, numMerges: 300 });
  const en90 = run(0.9), even = run(0.5), hi90 = run(0.1);
  assert.ok(en90.premium > 2, `90% English: x${en90.premium}`);
  assert.ok(Math.abs(even.premium - 1) < 0.25, `50/50: x${even.premium}`);
  assert.ok(hi90.premium < 1, `90% Hindi: x${hi90.premium}`);
  assert.ok(en90.byScript.Latin > en90.byScript.Devanagari * 10);
});

test("lab: a bigger vocabulary lowers tokens per word", () => {
  const small = C.runLab({ train: D.LAB_TRAIN, test: D.LAB_TEST, englishShare: 0.7, numMerges: 50 });
  const big = C.runLab({ train: D.LAB_TRAIN, test: D.LAB_TEST, englishShare: 0.7, numMerges: 400 });
  assert.ok(big.en.fertility < small.en.fertility);
  assert.ok(big.hi.fertility < small.hi.fertility);
});

test("premium, cost and context math", () => {
  assert.equal(C.premium(63, 21), 3);
  assert.throws(() => C.premium(5, 0));
  assert.equal(C.costFor(100, 10000, 2.5), 2.5);       // 1M tokens at $2.50 per million
  assert.equal(C.contextWords(1000, 50, 20), 400);     // 1000 tokens = 20 batches of 50 = 400 English words
});

test("describeTokens shows split characters as bytes", () => {
  const fake = { 1: [0x48, 0x69], 2: [0xe0, 0xa4], 3: [0x95] }; // "Hi", then "क" cut in two
  const pieces = C.describeTokens([1, 2, 3], (id) => Uint8Array.from(fake[id]));
  assert.deepEqual(pieces.map((p) => p.text), ["Hi", "E0 A4", "95"]);
  assert.deepEqual(pieces.map((p) => p.partial), [false, true, true]);
});

test("parallel data: 14 languages, English first, all unique codes", () => {
  assert.equal(D.PARALLEL.length, 14);
  assert.equal(D.PARALLEL[0].code, "en");
  assert.equal(new Set(D.PARALLEL.map((l) => l.code)).size, 14);
  assert.ok(D.LAB_TRAIN.length >= 30 && D.LAB_TEST.length >= 3);
});
