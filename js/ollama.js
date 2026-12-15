/**
 * Tokenizer Bias Simulator: tiny Ollama client.
 *
 * Ollama has no public "tokenize" endpoint, so we count tokens with what
 * every Ollama install has: /api/generate reports `prompt_eval_count`,
 * the number of prompt tokens it processed. Two details make that number
 * differ from the plain token count, and we correct for both:
 *
 *  1. Special tokens: models add tokens such as <BOS> to every prompt.
 *  2. Prompt caching: Ollama skips tokens it already processed in the
 *     previous request with the same start, and doesn't count them.
 *
 * Fix: before every measurement we send a short "reset" prompt, so the
 * cache never shares a start with what we measure. Then we measure "."
 * (always exactly 1 real token) once per model to learn the overhead,
 * and subtract it:  tokens(text) = count(text) - (count(".") - 1).
 *
 * `fetch` is injected, so tests can use a fake Ollama.
 * Browser: global `TBOllama`.  Node: require("./js/ollama.js").
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TBOllama = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const DEFAULT_URL = "http://localhost:11434";
  const RESET_PROMPT = "\u0007\u0007"; // control characters: never the start of real text
  const PROBE = ".";                   // exactly one token in every BPE vocabulary

  /** Normalize a user-typed address: trim, add http://, drop trailing slashes. */
  function normalizeUrl(url) {
    let u = String(url || "").trim() || DEFAULT_URL;
    if (!/^https?:\/\//i.test(u)) u = "http://" + u;
    return u.replace(/\/+$/, "");
  }

  /** Shell commands that let a website's origin call Ollama, per OS. */
  function originCommands(origin) {
    const o = origin && origin !== "null" ? origin : "*";
    return {
      linux: `sudo systemctl edit ollama\n# add these two lines, then save:\n[Service]\nEnvironment="OLLAMA_ORIGINS=${o}"\n\nsudo systemctl restart ollama`,
      mac: `launchctl setenv OLLAMA_ORIGINS "${o}"\n# then quit Ollama from the menu bar and open it again`,
      windows: `# PowerShell (permanent):
setx OLLAMA_ORIGINS "${o}"
# then quit Ollama from the system tray and open it again

# Or just this once: quit Ollama from the tray first, then
$env:OLLAMA_ORIGINS="${o}"; ollama serve`,
      once: `# First quit the Ollama app if it is running, then:

# Linux / macOS (Terminal)
OLLAMA_ORIGINS="${o}" ollama serve

# Windows (PowerShell)
$env:OLLAMA_ORIGINS="${o}"; ollama serve`,
    };
  }

  function createClient({ baseUrl = DEFAULT_URL, fetch: fetchFn, timeoutMs = 120000 } = {}) {
    const f = fetchFn || (typeof fetch !== "undefined" ? fetch.bind(globalThis) : null);
    if (!f) throw new Error("No fetch available");
    const base = normalizeUrl(baseUrl);
    const overhead = new Map(); // model -> extra tokens Ollama adds (e.g. <BOS>)

    async function call(path, body) {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const res = await f(base + path, body === undefined ? { signal: ctrl && ctrl.signal } : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: ctrl && ctrl.signal,
        });
        if (!res.ok) {
          let msg = `HTTP ${res.status}`;
          try { const j = await res.json(); if (j && j.error) msg += `: ${j.error}`; } catch (e) { /* not JSON */ }
          const err = new Error(msg);
          err.status = res.status;
          throw err;
        }
        return await res.json();
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    /** Prompt tokens Ollama processed for `prompt` (raw: no chat template). */
    async function evalCount(model, prompt) {
      const r = await call("/api/generate", {
        model, prompt, raw: true, stream: false,
        options: { num_predict: 1, temperature: 0 },
      });
      if (typeof r.prompt_eval_count !== "number") throw new Error("Ollama did not report prompt_eval_count");
      return r.prompt_eval_count;
    }

    /** Count after a reset, so prompt caching can't hide any tokens. */
    async function freshCount(model, prompt) {
      await evalCount(model, RESET_PROMPT);
      return evalCount(model, prompt);
    }

    return {
      baseUrl: base,

      /** Ollama version string (also a cheap "is it reachable?" check). */
      async version() {
        const r = await call("/api/version");
        return r.version || "unknown";
      },

      /** Installed model names, smallest first. */
      async listModels() {
        const r = await call("/api/tags");
        return (r.models || [])
          .slice()
          .sort((a, b) => (a.size || 0) - (b.size || 0))
          .map((m) => ({ name: m.name || m.model, size: m.size || 0, family: (m.details && m.details.family) || "" }));
      },

      /** Real token count of `text` for `model` (special tokens removed). */
      async countTokens(model, text) {
        if (!String(text).length) return 0;
        if (!overhead.has(model)) overhead.set(model, (await freshCount(model, PROBE)) - 1);
        return Math.max(0, (await freshCount(model, text)) - overhead.get(model));
      },

      /** Count several texts, reporting progress after each. */
      async countMany(model, texts, onProgress) {
        const out = [];
        for (let i = 0; i < texts.length; i++) {
          out.push(await this.countTokens(model, texts[i]));
          if (onProgress) onProgress(i + 1, texts.length);
        }
        return out;
      },
    };
  }

  return Object.freeze({ DEFAULT_URL, RESET_PROMPT, PROBE, normalizeUrl, originCommands, createClient });
});
