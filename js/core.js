/**
 * Tokenizer Bias Simulator: core logic.
 *
 * Pure functions only (no DOM), tested with `npm test`.
 *  - A tiny BPE (byte-pair encoding) trainer + tokenizer for the
 *    "train your own tokenizer" lab
 *  - Bias metrics: token premium, fertility, cost and context-window math
 *  - Helpers to describe real tokenizer output (incl. partial characters)
 *
 * Browser: global `TBCore`.  Node: require("./js/core.js").
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TBCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ---------------------------------------------------------------- */
  /* Text helpers                                                      */
  /* ---------------------------------------------------------------- */

  /** Split text into words and punctuation marks (whitespace dropped). */
  function preTokenize(text) {
    return String(text).match(/[\p{L}\p{M}\p{N}]+|[^\s\p{L}\p{M}\p{N}]/gu) || [];
  }

  /** Number of words (letters/digits groups), ignoring punctuation. */
  function countWords(text) {
    return (String(text).match(/[\p{L}\p{M}\p{N}]+/gu) || []).length;
  }

  /** Characters as the user sees them (Unicode code points). */
  const chars = (s) => Array.from(s);

  /** UTF-8 byte length: what byte-level tokenizers actually start from. */
  function utf8Bytes(text) {
    return new TextEncoder().encode(String(text)).length;
  }

  /** Rough script of a piece of text, by its first letter. */
  function scriptOf(text) {
    const s = String(text);
    if (/\p{Script=Devanagari}/u.test(s)) return "Devanagari";
    if (/\p{Script=Latin}/u.test(s)) return "Latin";
    return "Other";
  }

  /* ---------------------------------------------------------------- */
  /* Tiny BPE tokenizer                                                */
  /* ---------------------------------------------------------------- */

  const SEP = "\u0000";

  /**
   * Train a character-level BPE tokenizer.
   * Starts from single characters and repeatedly merges the most frequent
   * neighbouring pair into a new token, `numMerges` times.
   *
   * @param {Map<string, number>} wordCounts  word -> (weighted) count
   * @param {number} numMerges                how many new tokens to learn
   * @returns {{merges: string[][], ranks: Map<string, number>}}
   */
  function trainBPE(wordCounts, numMerges) {
    const words = [...wordCounts].map(([w, c]) => ({ syms: chars(w), c }));
    const merges = [];
    for (let m = 0; m < numMerges; m++) {
      const counts = new Map();
      for (const { syms, c } of words) {
        for (let i = 0; i < syms.length - 1; i++) {
          const k = syms[i] + SEP + syms[i + 1];
          counts.set(k, (counts.get(k) || 0) + c);
        }
      }
      let best = null, bestCount = 0;
      for (const [k, c] of counts) {
        // highest count wins; ties broken alphabetically so results are repeatable
        if (c > bestCount || (c === bestCount && best !== null && k < best)) { best = k; bestCount = c; }
      }
      if (best === null || bestCount < 2) break; // nothing worth merging
      const [a, b] = best.split(SEP);
      const ab = a + b;
      for (const w of words) {
        const out = [];
        for (let i = 0; i < w.syms.length; i++) {
          if (i < w.syms.length - 1 && w.syms[i] === a && w.syms[i + 1] === b) { out.push(ab); i++; }
          else out.push(w.syms[i]);
        }
        w.syms = out;
      }
      merges.push([a, b]);
    }
    const ranks = new Map(merges.map(([a, b], i) => [a + SEP + b, i]));
    return { merges, ranks };
  }

  /** Tokenize one word with learned merges (lowest-rank pair first, like GPT tokenizers). */
  function encodeWord(word, ranks) {
    let syms = chars(word);
    for (;;) {
      let bestI = -1, bestR = Infinity;
      for (let i = 0; i < syms.length - 1; i++) {
        const r = ranks.get(syms[i] + SEP + syms[i + 1]);
        if (r !== undefined && r < bestR) { bestR = r; bestI = i; }
      }
      if (bestI < 0) return syms;
      syms = syms.slice(0, bestI).concat(syms[bestI] + syms[bestI + 1], syms.slice(bestI + 2));
    }
  }

  /** Tokenize text: returns the list of tokens (strings). */
  function encodeText(text, ranks) {
    return preTokenize(text).flatMap((w) => encodeWord(w, ranks));
  }

  /**
   * Word counts for training, mixing two languages.
   * @param {string[][]} pairs        [english, hindi] sentence pairs
   * @param {number} englishShare     0..1, share of training data that is English
   */
  function mixedWordCounts(pairs, englishShare) {
    const share = Math.min(1, Math.max(0, englishShare));
    const wEn = Math.round(share * 100), wHi = 100 - wEn;
    const counts = new Map();
    const add = (text, w) => {
      if (!w) return;
      for (const t of preTokenize(text)) counts.set(t, (counts.get(t) || 0) + w);
    };
    for (const [en, hi] of pairs) { add(en, wEn); add(hi, wHi); }
    return counts;
  }

  /**
   * Train on a mix and measure both languages on held-out test sentences.
   * The "premium" is how many times more tokens Hindi needs than English
   * for the same meaning.
   */
  function runLab({ train, test, englishShare, numMerges }) {
    const { merges, ranks } = trainBPE(mixedWordCounts(train, englishShare), numMerges);
    const measure = (texts) => {
      const tokens = texts.map((t) => encodeText(t, ranks));
      const n = tokens.reduce((a, t) => a + t.length, 0);
      const words = texts.reduce((a, t) => a + countWords(t), 0);
      return { tokens, count: n, words, fertility: n / words };
    };
    const en = measure(test.map((p) => p[0]));
    const hi = measure(test.map((p) => p[1]));
    const byScript = { Latin: 0, Devanagari: 0, Other: 0 };
    for (const [a, b] of merges) byScript[scriptOf(a + b)]++;
    return { merges, en, hi, premium: hi.count / en.count, byScript };
  }

  /* ---------------------------------------------------------------- */
  /* Bias metrics                                                      */
  /* ---------------------------------------------------------------- */

  /** tokens(lang) / tokens(reference): 1 = fair, 3 = three times the cost. */
  function premium(tokens, referenceTokens) {
    if (!(referenceTokens > 0)) throw new Error("referenceTokens must be > 0");
    return tokens / referenceTokens;
  }

  /** Money to send `messages` copies of a text of `tokens` tokens. */
  function costFor(tokens, messages, pricePerMillion) {
    return (tokens * messages * pricePerMillion) / 1e6;
  }

  /**
   * How many English words' worth of meaning fits in a context window,
   * if this language needs `tokens` tokens for what English says in
   * `englishWords` words.
   */
  function contextWords(contextTokens, tokens, englishWords) {
    return Math.floor((contextTokens / tokens) * englishWords);
  }

  /* ---------------------------------------------------------------- */
  /* Describing real tokenizer output                                  */
  /* ---------------------------------------------------------------- */

  const fatalDecoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8", { fatal: true }) : null;

  /**
   * Turn token ids into displayable pieces.
   * Byte-level tokenizers can cut a character in the middle (Hindi, Tamil,
   * emoji...). Such tokens are not valid text on their own, so they are
   * shown as their raw bytes, e.g. "E0 A4".
   *
   * @param {number[]} ids
   * @param {(id:number)=>Uint8Array} bytesOf  raw bytes of one token
   */
  function describeTokens(ids, bytesOf) {
    return ids.map((id) => {
      const bytes = bytesOf(id);
      let text = null;
      try { text = fatalDecoder.decode(bytes); } catch (e) { text = null; }
      const hex = Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
      return { id, bytes: bytes.length, partial: text === null, text: text === null ? hex : text };
    });
  }

  /** Simple summary of a tokenization. */
  function summarize(text, tokenCount) {
    const words = countWords(text);
    return {
      characters: chars(text).length,
      bytes: utf8Bytes(text),
      words,
      tokens: tokenCount,
      tokensPerWord: words ? tokenCount / words : 0,
    };
  }

  return Object.freeze({
    preTokenize, countWords, utf8Bytes, scriptOf,
    trainBPE, encodeWord, encodeText, mixedWordCounts, runLab,
    premium, costFor, contextWords, describeTokens, summarize,
  });
});
