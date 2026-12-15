/**
 * Tokenizer Bias Simulator: browser UI.
 * Logic lives in js/core.js (TBCore), data in js/data.js (TBData), real
 * token counts in js/precomputed.js (TBPre). Real tokenizers (JsTiktoken)
 * are loaded on demand from vendor/ranks/.
 */
(function () {
  "use strict";
  const C = window.TBCore, D = window.TBData, P = window.TBPre;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (n, d = 0) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
  const x = (r) => r.toFixed(1) + "×";
  const TOKS = P.TOKENIZERS;
  const EN = D.PARALLEL[0];
  const state = { tok: "cl100k_base" };

  /* ------------------------------------------------------------------ */
  /* Real tokenizers, loaded on demand                                   */
  /* ------------------------------------------------------------------ */
  // Reuse the page's own cache-busting version (?v=...) for the vocab files.
  const appSrc = (document.querySelector('script[src*="js/app.js"]') || {}).src || "";
  const VER = (appSrc.match(/\?v=[\w.-]+/) || [""])[0];
  const encoders = {}, pending = {};
  function loadEncoder(key) {
    if (encoders[key]) return Promise.resolve(encoders[key]);
    if (pending[key]) return pending[key];
    pending[key] = new Promise((resolve, reject) => {
      const make = () => {
        try { encoders[key] = new window.JsTiktoken.Tiktoken(self.TK_RANKS[key]); resolve(encoders[key]); }
        catch (e) { reject(e); }
      };
      if (self.TK_RANKS && self.TK_RANKS[key]) { make(); return; }
      const s = document.createElement("script");
      s.src = `vendor/ranks/${key}.js${VER}`;
      s.onload = make;
      s.onerror = () => { delete pending[key]; reject(new Error(`Could not load the ${key} vocabulary.`)); };
      document.head.appendChild(s);
    });
    return pending[key];
  }
  const tokLabel = (key) => TOKS.find((t) => t.key === key).label;
  const tokOptions = (sel) => TOKS.map((t) =>
    `<option value="${t.key}"${t.key === sel ? " selected" : ""}>${esc(t.label)}, ${t.year}</option>`).join("");

  /* ------------------------------------------------------------------ */
  /* Hero: same sentence, 14 languages                                   */
  /* ------------------------------------------------------------------ */
  $("heroSentence").innerHTML = `The sentence: “${esc(EN.text)}”`;

  function renderHero() {
    const counts = P.counts[state.tok];
    const en = counts.en;
    const langs = D.PARALLEL.slice().sort((a, b) => counts[b.code] - counts[a.code]);
    const max = counts[langs[0].code];
    const worst = langs[0];
    $("heroTitle").textContent = `Same sentence. Up to ${x(max / en)} the tokens.`;
    $("heroSeg").innerHTML = TOKS.map((t) =>
      `<button type="button" data-tok="${t.key}" class="${t.key === state.tok ? "on" : ""}" aria-pressed="${t.key === state.tok}">${esc(t.label)}</button>`).join("");
    $("heroBars").innerHTML = langs.map((l) => {
      const c = counts[l.code];
      const ref = l.code === "en";
      return `<button type="button" class="br${ref ? " ref" : ""}" data-code="${l.code}" title="Show how ${esc(l.name)} is split">` +
        `<span class="nm">${esc(l.name)}<small>${esc(l.script)}</small></span>` +
        `<span class="tr"><span class="fill" style="--w:${(c / max).toFixed(4)}"></span>` +
        `<span class="val"><b>${c}</b> tokens${ref ? " · reference" : ` · ${x(c / en)}`}</span></span></button>`;
    }).join("");
    $("heroBars").setAttribute("aria-label", `${tokLabel(state.tok)}: ${worst.name} needs ${x(max / en)} the tokens of English for the same sentence.`);
  }
  $("heroSeg").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-tok]");
    if (b) setTok(b.dataset.tok);
  });
  $("heroBars").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-code]");
    if (!b) return;
    const l = D.PARALLEL.find((p) => p.code === b.dataset.code);
    $("pgText").value = l.text;
    $("pgTok").value = state.tok;
    runPlayground();
    $("playground").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  function setTok(key) {
    state.tok = key;
    $("costTok").value = key;
    renderHero();
    renderCost();
  }

  /* ------------------------------------------------------------------ */
  /* Playground                                                          */
  /* ------------------------------------------------------------------ */
  $("pgTok").innerHTML = tokOptions(state.tok);
  $("examples").innerHTML = D.EXAMPLES.map((ex, i) => `<button type="button" data-ex="${i}">${esc(ex.label)}</button>`).join("");
  $("pgText").value = D.PARALLEL.find((l) => l.code === "hi").text;
  const MAX_CHIPS = 3000;
  let pgRun = 0;

  function showToken(p) {
    if (p.partial) return `<span class="tok part" title="Token ${p.id}: part of a character (${p.bytes} byte${p.bytes > 1 ? "s" : ""})">${p.text}</span>`;
    const shown = esc(p.text).replace(/ /g, '<span class="sp">·</span>').replace(/\n/g, '<span class="sp">↵</span>').replace(/\t/g, '<span class="sp">→</span>');
    return `<span class="tok" title="Token ${p.id}">${shown}</span>`;
  }

  function runPlayground() {
    const key = $("pgTok").value;
    const text = $("pgText").value;
    const run = ++pgRun;
    if (!encoders[key]) {
      const size = { gpt2: "0.5", cl100k_base: "1.1", o200k_base: "2.3" }[key];
      $("pgChips").innerHTML = `<span class="loading">Loading the ${esc(tokLabel(key))} vocabulary (${size} MB)…</span>`;
    }
    loadEncoder(key).then((enc) => {
      if (run !== pgRun) return; // a newer request replaced this one
      const ids = enc.encode(text);
      const pieces = C.describeTokens(ids.slice(0, MAX_CHIPS), (id) => enc.textMap.get(id));
      const s = C.summarize(text, ids.length);
      const broken = pieces.filter((p) => p.partial).length;
      $("pgStats").innerHTML = [
        ["Characters", fmt(s.characters)], ["UTF-8 bytes", fmt(s.bytes)], ["Words", fmt(s.words)],
        ["Tokens", fmt(s.tokens), true], ["Tokens per word", s.words ? fmt(s.tokensPerWord, 2) : "–", true],
        ["Broken-character tokens", fmt(broken)],
      ].map(([k, v, hot]) => `<div class="${hot ? "hot" : ""}"><b>${v}</b>${k}</div>`).join("");
      $("pgChips").innerHTML = pieces.map(showToken).join("") +
        (ids.length > MAX_CHIPS ? `<span class="loading"> … and ${fmt(ids.length - MAX_CHIPS)} more</span>` : "") ||
        '<span class="loading">Type something above.</span>';
      renderBytes(enc, key);
    }).catch((err) => {
      $("pgChips").innerHTML = `<span class="loading">${esc(err.message)} If you opened the file directly, try again, or run <code>python3 -m http.server</code>.</span>`;
    });
  }
  let pgTimer = null;
  $("pgText").addEventListener("input", () => { clearTimeout(pgTimer); pgTimer = setTimeout(runPlayground, 150); });
  $("pgTok").addEventListener("change", runPlayground);
  $("examples").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-ex]");
    if (b) { $("pgText").value = D.EXAMPLES[+b.dataset.ex].text; runPlayground(); }
  });

  /* "Why" section: the same word as bytes, plus its tokens */
  const BYTE_WORDS = [["English", "hello"], ["Hindi", "नमस्ते"], ["Tamil", "வணக்கம்"]];
  function renderBytes(enc, key) {
    $("bytesDemo").innerHTML = BYTE_WORDS.map(([lang, w]) => {
      const bytes = Array.from(new TextEncoder().encode(w), (b) => b.toString(16).toUpperCase().padStart(2, "0"));
      const n = enc.encode(w).length;
      return `<div class="bx"><div class="small mute">${lang}: "hello"</div><div class="w">${w}</div>` +
        `<div class="small">${Array.from(w).length} characters → <b>${bytes.length} bytes</b> → <b>${n} token${n > 1 ? "s" : ""}</b> in ${esc(tokLabel(key))}</div>` +
        `<div class="row">${bytes.map((b, i) => `<span class="${lang === "English" ? "" : i % 3 === 0 ? "hi" : ""}">${b}</span>`).join("")}</div></div>`;
    }).join("");
  }

  /* ------------------------------------------------------------------ */
  /* Lab: train your own tokenizer                                       */
  /* ------------------------------------------------------------------ */
  const sweepCache = new Map();
  function sweep(merges) {
    if (!sweepCache.has(merges)) {
      const pts = [];
      for (let s = 0; s <= 100; s += 10) {
        pts.push({ s, p: C.runLab({ train: D.LAB_TRAIN, test: D.LAB_TEST, englishShare: s / 100, numMerges: merges }).premium });
      }
      sweepCache.set(merges, pts);
    }
    return sweepCache.get(merges);
  }

  function chips(tokens) {
    return tokens.map((t) => `<span class="tok">${esc(t)}</span>`).join("");
  }

  function renderLab() {
    const share = +$("labShare").value, merges = +$("labMerges").value;
    $("labShareO").textContent = share + "%";
    $("labMergesO").textContent = merges;
    const r = C.runLab({ train: D.LAB_TRAIN, test: D.LAB_TEST, englishShare: share / 100, numMerges: merges });

    const p = r.premium;
    $("labVerdict").innerHTML = p > 1.1
      ? `Hindi needs ${x(p)} the tokens of English.`
      : p < 1 / 1.1 ? `Now English needs ${x(1 / p)} the tokens of Hindi.` : `Fair: both need about the same number of tokens (${x(p)}).`;
    $("labVerdict").innerHTML += `<small>On the test sentences: English uses ${fmt(r.en.fertility, 2)} tokens per word, Hindi ${fmt(r.hi.fertility, 2)}. ` +
      `Training data: ${share}% English, ${100 - share}% Hindi.</small>`;

    const lat = r.byScript.Latin, dev = r.byScript.Devanagari, tot = Math.max(1, lat + dev);
    $("labMix").innerHTML = `<div class="small"><b>What its vocabulary is made of</b> (${fmt(r.merges.length)} learned tokens)</div>` +
      `<div class="mixbar"><span class="lat" style="width:${(lat / tot) * 100}%"></span><span class="dev" style="width:${(dev / tot) * 100}%"></span></div>` +
      `<div class="mixleg"><span><i style="background:var(--ink)"></i>English pieces: ${lat}</span><span><i style="background:var(--v)"></i>Hindi pieces: ${dev}</span></div>`;

    $("labTest").innerHTML = D.LAB_TEST.map((_, i) => {
      const en = r.en.tokens[i], hi = r.hi.tokens[i];
      return `<div class="tcase"><div class="hd"><b>English</b><span class="n">${en.length} tokens</span></div><div class="chips">${chips(en)}</div></div>` +
        `<div class="tcase"><div class="hd"><b>Hindi</b><span class="n">${hi.length} tokens (${x(hi.length / en.length)})</span></div><div class="chips">${chips(hi)}</div></div>`;
    }).join("");

    const learned = (script) => r.merges.map(([a, b]) => a + b).filter((t) => C.scriptOf(t) === script && Array.from(t).length > 2).slice(0, 14);
    const le = learned("Latin"), lh = learned("Devanagari");
    $("labLearned").innerHTML =
      `<div>English: ${le.length ? "" : "<span class='mute'>none yet</span>"}</div><div class="learned">${chips(le)}</div>` +
      `<div>Hindi: ${lh.length ? "" : "<span class='mute'>none yet: Hindi words stay split into letters</span>"}</div><div class="learned">${chips(lh)}</div>`;

    drawLabChart(merges, share, p);
  }

  function drawLabChart(merges, share, current) {
    const svg = $("labChart");
    const W = svg.clientWidth || 500, H = 220, L = 40, R = 16, T = 14, B = 34;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const pts = sweep(merges);
    const ymax = Math.max(2, Math.ceil(Math.max(...pts.map((q) => q.p), current)));
    const sx = (s) => L + (s / 100) * (W - L - R);
    const sy = (v) => T + (1 - v / ymax) * (H - T - B);
    let g = "";
    for (let v = 0; v <= ymax; v++) {
      g += `<line class="gl" x1="${L}" x2="${W - R}" y1="${sy(v)}" y2="${sy(v)}"/><text class="tx" x="${L - 8}" y="${sy(v) + 4}" text-anchor="end">${v}×</text>`;
    }
    for (let s = 0; s <= 100; s += 25) g += `<text class="tx" x="${sx(s)}" y="${H - 14}" text-anchor="middle">${s}%</text>`;
    g += `<text class="tx" x="${(L + W - R) / 2}" y="${H - 1}" text-anchor="middle">English share of training data</text>`;
    g += `<line class="par" x1="${L}" x2="${W - R}" y1="${sy(1)}" y2="${sy(1)}"/><text class="tx" x="${W - R}" y="${sy(1) - 6}" text-anchor="end">fair (1×)</text>`;
    g += `<path class="ln" d="${pts.map((q, i) => `${i ? "L" : "M"}${sx(q.s).toFixed(1)},${sy(q.p).toFixed(1)}`).join("")}"/>`;
    const cx = sx(share), cy = sy(current);
    g += `<circle class="pt" cx="${cx}" cy="${cy}" r="7"/><text class="pv" x="${cx + (share > 80 ? -12 : 12)}" y="${cy - 10}" text-anchor="${share > 80 ? "end" : "start"}">${x(current)}</text>`;
    svg.innerHTML = g;
  }

  let labTimer = null;
  const labSoon = () => { clearTimeout(labTimer); labTimer = setTimeout(renderLab, 60); };
  $("labShare").addEventListener("input", labSoon);
  $("labMerges").addEventListener("input", labSoon);
  document.querySelector("#lab .presets").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-share]");
    if (b) { $("labShare").value = b.dataset.share; renderLab(); }
  });
  const labResize = new ResizeObserver(() => renderLab());
  labResize.observe($("labChart"));

  /* ------------------------------------------------------------------ */
  /* Cost & context                                                      */
  /* ------------------------------------------------------------------ */
  $("costTok").innerHTML = tokOptions(state.tok);
  function renderCost() {
    const counts = P.counts[state.tok];
    const price = Math.max(0, +$("costPrice").value || 0);
    const msgs = Math.max(1, Math.round(+$("costMsgs").value || 1));
    const ctx = Math.max(1000, Math.round(+$("costCtx").value || 1000));
    const enWords = P.stats.en.words;
    const rows = D.PARALLEL.map((l) => {
      const t = counts[l.code];
      return { l, t, pr: C.premium(t, counts.en), cost: C.costFor(t, msgs, price), fits: C.contextWords(ctx, t, enWords) };
    }).sort((a, b) => a.t - b.t);
    const maxCost = rows.reduce((m, r) => Math.max(m, r.cost), 1e-9);
    const money = (v) => "$" + (v >= 100 ? fmt(v) : fmt(v, 2));
    $("costTable").innerHTML =
      `<thead><tr><th>Language</th><th>Tokens</th><th>vs English</th><th>Cost per month</th><th>Fits in the context window</th></tr></thead><tbody>` +
      rows.map((r) => `<tr class="${r.l.code === "en" ? "ref" : ""}"><td>${esc(r.l.name)}</td><td>${r.t}</td>` +
        `<td><span class="pm${r.pr >= 2 ? " hot" : ""}">${r.l.code === "en" ? "–" : x(r.pr)}</span></td>` +
        `<td><span class="mbar" style="width:${Math.max(2, (r.cost / maxCost) * 90)}px"></span>${money(r.cost)}</td>` +
        `<td>≈ ${fmt(r.fits)} English words' worth</td></tr>`).join("") + "</tbody>";
    const worst = rows[rows.length - 1];
    $("costNote").textContent = `With ${tokLabel(state.tok)}, the same ${fmt(msgs)} messages cost ${money(rows[0].cost)} in ${rows[0].l.name} but ${money(worst.cost)} in ${worst.l.name}. ` +
      `A ${fmt(ctx)}-token context window holds about ${fmt(C.contextWords(ctx, counts.en, enWords))} English words, but only ${fmt(worst.fits)} words' worth of ${worst.l.name}.`;
  }
  $("costTok").addEventListener("change", (e) => setTok(e.target.value));
  for (const id of ["costPrice", "costMsgs", "costCtx"]) $(id).addEventListener("input", renderCost);

  /* ------------------------------------------------------------------ */
  /* Ollama: measure your own local models                               */
  /* ------------------------------------------------------------------ */
  const OL = window.TBOllama;
  const LIVE_SITE = "https://bicky21.github.io/tokenizer-bias-simulator/#ollama";
  const origin = location.origin;
  const isLocalPage = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  const isFilePage = location.protocol === "file:";
  const inClaude = /claude/i.test(location.hostname);
  let olClient = null;

  if (inClaude) {
    $("olInClaude").hidden = false;
    $("olInClaude").innerHTML = `Pages inside Claude can't reach your computer, so connecting won't work here. ` +
      `Open the <a href="${LIVE_SITE}">live simulator</a> to use this section.`;
  }

  // Step 3: what to run depends on where this page is opened from
  const OS_TABS = [["linux", "Linux"], ["mac", "macOS"], ["windows", "Windows"], ["once", "Just this once"]];
  const guessOs = /Win/i.test(navigator.platform) ? "windows" : /Mac/i.test(navigator.platform) ? "mac" : "linux";
  let olOs = guessOs;
  const cmds = OL.originCommands(isFilePage ? "*" : origin);
  if (isLocalPage) {
    $("olOriginNote").innerHTML = `You opened this page from <b>${esc(origin)}</b>, which Ollama allows by default. <b>Skip this step.</b>`;
    $("olCmdBox").hidden = true;
  } else if (isFilePage) {
    $("olOriginNote").innerHTML = `Easiest: serve this folder with <code>python3 -m http.server 8000</code> and open <code>http://localhost:8000</code>, which Ollama allows by default. ` +
      `Or allow all pages (less safe):`;
  } else {
    $("olOriginNote").innerHTML = `Tell Ollama to accept requests from <b>${esc(origin)}</b> (only this site, not every website):`;
  }
  function renderOsTabs() {
    $("olTabs").innerHTML = OS_TABS.map(([k, label]) =>
      `<button type="button" role="tab" data-os="${k}" class="${k === olOs ? "on" : ""}" aria-selected="${k === olOs}">${label}</button>`).join("");
    $("olCmd").textContent = cmds[olOs];
  }
  renderOsTabs();
  $("olTabs").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-os]");
    if (b) { olOs = b.dataset.os; renderOsTabs(); }
  });
  $("olCopy").addEventListener("click", () => {
    const done = (ok) => { $("olCopy").textContent = ok ? "Copied" : "Select and copy it"; setTimeout(() => ($("olCopy").textContent = "Copy"), 1600); };
    try { navigator.clipboard.writeText($("olCmd").textContent).then(() => done(true), () => done(false)); } catch (e) { done(false); }
  });

  function olError(err) {
    const url = esc(OL.normalizeUrl($("olUrl").value));
    if (err && err.status === 403) {
      return `Ollama refused this page (HTTP 403). Do step 3 so it accepts <b>${esc(origin)}</b>, then restart Ollama.`;
    }
    if (err && err.status) return `Ollama answered with an error: ${esc(err.message)}`;
    return `Couldn't reach Ollama at <b>${url}</b>. Check that:<ul>` +
      `<li>Ollama is running: open <a href="${url}" target="_blank" rel="noopener">${url}</a> in a new tab. It should say "Ollama is running".</li>` +
      (isLocalPage ? "" : `<li>this page is allowed (step 3), and you restarted Ollama afterwards.</li>`) +
      (inClaude ? `<li>you're using the <a href="${LIVE_SITE}">live simulator</a>, not the copy inside Claude.</li>` : "") +
      `</ul>`;
  }

  async function olConnect() {
    $("olConnect").disabled = true;
    $("olStatus").textContent = "Connecting…";
    $("olReady").hidden = true;
    try {
      olClient = OL.createClient({ baseUrl: $("olUrl").value });
      const [version, models] = await Promise.all([olClient.version(), olClient.listModels()]);
      if (!models.length) {
        $("olStatus").innerHTML = `Connected to Ollama ${esc(version)}, but no models are installed yet. Run <code>ollama pull llama3.2:1b</code>, then connect again.`;
        return;
      }
      $("olStatus").innerHTML = `<span class="ok">Connected</span> to Ollama ${esc(version)} with ${models.length} model${models.length > 1 ? "s" : ""}.`;
      $("olModel").innerHTML = models.map((m) =>
        `<option value="${esc(m.name)}">${esc(m.name)}${m.size ? ` (${(m.size / 1e9).toFixed(1)} GB)` : ""}</option>`).join("");
      $("olReady").hidden = false;
    } catch (err) {
      $("olStatus").innerHTML = olError(err);
    } finally {
      $("olConnect").disabled = false;
    }
  }

  function olBusy(on) {
    for (const id of ["olRun", "olMine", "olConnect", "olModel"]) $(id).disabled = on;
    $("olProg").hidden = !on;
    if (on) $("olProg").firstElementChild.style.width = "0%";
  }

  async function olCompare() {
    const model = $("olModel").value;
    olBusy(true);
    $("olOut").innerHTML = `<p class="mute">Running ${esc(model)} once per language. The first run also loads the model, which can take a while…</p>`;
    try {
      const counts = await olClient.countMany(model, D.PARALLEL.map((l) => l.text), (i, n) => {
        $("olProg").firstElementChild.style.width = (i / n) * 100 + "%";
      });
      const byCode = Object.fromEntries(D.PARALLEL.map((l, i) => [l.code, counts[i]]));
      const en = byCode.en || 1;
      const langs = D.PARALLEL.slice().sort((a, b) => byCode[b.code] - byCode[a.code]);
      const max = byCode[langs[0].code] || 1;
      const gpt4o = P.counts.o200k_base;
      $("olOut").innerHTML =
        `<p class="olhead">With ${esc(model)}, ${esc(langs[0].name)} needs ${x(max / en)} the tokens of English.</p>` +
        `<div class="bars">${langs.map((l) => {
          const c = byCode[l.code], ref = l.code === "en";
          return `<div class="br${ref ? " ref" : ""}"><span class="nm">${esc(l.name)}<small>GPT-4o: ${ref ? "ref." : x(gpt4o[l.code] / gpt4o.en)}</small></span>` +
            `<span class="tr"><span class="fill" style="--w:${(c / max).toFixed(4)}"></span>` +
            `<span class="val"><b>${c}</b> tokens${ref ? " · reference" : ` · ${x(c / en)}`}</span></span></div>`;
        }).join("")}</div>` +
        `<p class="small mute">Small grey numbers show GPT-4o's premium for the same sentence, for comparison.</p>`;
    } catch (err) {
      $("olOut").innerHTML = `<p>${olError(err)}</p>`;
    } finally {
      olBusy(false);
    }
  }

  async function olMine() {
    const model = $("olModel").value, text = $("pgText").value;
    if (!text.trim()) { $("olOut").innerHTML = `<p class="mute">The playground text box is empty. Type something there first.</p>`; return; }
    olBusy(true);
    try {
      const n = await olClient.countTokens(model, text);
      const words = C.countWords(text);
      $("olOut").innerHTML = `<p class="olhead">${esc(model)}: ${fmt(n)} tokens</p>` +
        `<p>For the text in the playground above: ${fmt(words)} words, so ${words ? fmt(n / words, 2) : "–"} tokens per word.</p>`;
    } catch (err) {
      $("olOut").innerHTML = `<p>${olError(err)}</p>`;
    } finally {
      olBusy(false);
    }
  }

  $("olConnect").addEventListener("click", olConnect);
  $("olUrl").addEventListener("keydown", (e) => { if (e.key === "Enter") olConnect(); });
  $("olRun").addEventListener("click", olCompare);
  $("olMine").addEventListener("click", olMine);

  /* ------------------------------------------------------------------ */
  /* Quiz + glossary                                                     */
  /* ------------------------------------------------------------------ */
  const QUIZ = [
    { q: "Why does Hindi usually need more tokens than English for the same sentence?",
      a: ["The tokenizer learned mostly from English text", "Hindi sentences carry more meaning", "Computers can't read Hindi", "GPUs are slower with Hindi"], c: 0,
      why: "With mostly English training data, most of the tokenizer's shortcuts are English, so Hindi words get split into small pieces." },
    { q: "What happens when a language needs more tokens?",
      a: ["It costs more and less fits in the context window", "The answers become more accurate", "Nothing: tokens are free", "The model switches to English"], c: 0,
      why: "APIs charge per token and context windows are measured in tokens. Generation also takes longer." },
    { q: "How many UTF-8 bytes does the Hindi letter क use?",
      a: ["3", "1", "2", "8"], c: 0,
      why: "Devanagari letters are 3 bytes each in UTF-8 (E0 A4 95), while English letters are 1 byte." },
    { q: "In the lab, what brought the Hindi premium close to ×1?",
      a: ["Training on a balanced English–Hindi mix", "Using fewer tokens", "Removing punctuation", "Writing shorter sentences"], c: 0,
      why: "The tokenizer learns shortcuts for whatever it sees most. Balanced data gives both languages shortcuts." },
    { q: "Which tokenizer showed the smallest gap between languages?",
      a: ["GPT-4o (o200k), with the biggest multilingual vocabulary", "GPT-2", "GPT-4 (cl100k)", "They are all the same"], c: 0,
      why: "o200k has about 200,000 tokens with many more for non-English scripts. The gap is much smaller, but not zero." },
  ];
  const order = (n, seed) => Array.from({ length: n }, (_, i) => i).sort((a, b) => Math.sin(seed * 7 + a * 3) - Math.sin(seed * 7 + b * 3));
  let score = 0, answered = 0;
  $("quiz").innerHTML = QUIZ.map((item, qi) =>
    `<li><p>${item.q}</p><div class="opts">${order(item.a.length, qi + 1).map((ai) =>
      `<button type="button" data-q="${qi}" data-a="${ai}">${item.a[ai]}</button>`).join("")}</div><div class="whyq" id="why${qi}"></div></li>`).join("");
  $("quiz").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const qi = +b.dataset.q, ai = +b.dataset.a, item = QUIZ[qi], group = b.parentElement;
    if (group.dataset.done) return;
    group.dataset.done = "1";
    answered++;
    if (ai === item.c) score++;
    group.querySelectorAll("button").forEach((o) => {
      o.disabled = true;
      if (+o.dataset.a === item.c) o.classList.add("right");
      else if (o === b) o.classList.add("wrong");
    });
    $("why" + qi).textContent = (ai === item.c ? "Correct. " : "Not quite. ") + item.why;
    $("score").textContent = `Score: ${score} / ${answered}` + (answered === QUIZ.length ? (score === QUIZ.length ? ". Perfect!" : ". Reload the page to try again.") : "");
  });

  const GLOSSARY = [
    ["Token", "A piece of text the model reads or writes: a word, part of a word, or even part of a letter."],
    ["Tokenizer", "The program that splits text into tokens before the model sees it, and joins them back afterwards."],
    ["BPE (byte-pair encoding)", "The usual way to build a tokenizer: start from single bytes or letters and keep merging the most frequent neighbouring pair into a new token."],
    ["Vocabulary", "The full list of tokens a tokenizer knows. GPT-2 has about 50,000; GPT-4o's tokenizer about 200,000."],
    ["UTF-8", "The standard way to store text as bytes. English letters take 1 byte; most Indian-script letters take 3."],
    ["Byte-level tokenizer", "A tokenizer that works on bytes, so it can handle any text, but may cut a letter in half when it lacks a token for it."],
    ["Fertility", "Average tokens per word. Lower is better: English is often close to 1."],
    ["Token premium / token tax", "How many times more tokens a language needs than English for the same meaning."],
    ["Context window", "The maximum number of tokens a model can read at once. More tokens per sentence means less text fits."],
    ["Tokenizer parity", "The goal that the same content takes a similar number of tokens in every language."],
  ];
  $("gloss").innerHTML = GLOSSARY.map(([t, d]) => `<details><summary>${t}</summary><p class="small">${d}</p></details>`).join("");

  /* ------------------------------------------------------------------ */
  renderHero();
  renderCost();
  renderLab();
  runPlayground();
})();
