# Tokenizer Bias Simulator

**See the "token tax": the same sentence needs up to 14× more tokens in some languages than in English.**

AI models charge by the token, read a limited number of tokens, and write one token at a time. Their tokenizers learned mostly from English, so speakers of Hindi, Tamil, Telugu and many other languages pay more, fit less into the context window and wait longer for the same message. This simulator lets you see it, measure it, and find out why.

### ▶ [Open the live simulator](https://bicky21.github.io/tokenizer-bias-simulator/)

[![CI](https://github.com/bicky21/tokenizer-bias-simulator/actions/workflows/ci.yml/badge.svg)](https://github.com/bicky21/tokenizer-bias-simulator/actions/workflows/ci.yml)
[![Deploy](https://github.com/bicky21/tokenizer-bias-simulator/actions/workflows/pages.yml/badge.svg)](https://bicky21.github.io/tokenizer-bias-simulator/)
![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)
![No build step](https://img.shields.io/badge/build-none%20needed-brightgreen.svg)

[![Tokenizer bias simulator](docs/screenshots/hero.png)](https://bicky21.github.io/tokenizer-bias-simulator/)

---

## Contents

- [Key findings](#key-findings)
- [Screenshots](#screenshots)
- [What you can do](#what-you-can-do)
- [Run it locally](#run-it-locally)
- [Project structure](#project-structure)
- [Tests](#tests)
- [Further reading](#further-reading)

## Key findings

The same sentence ("The weather is nice today, so I am going to the market with my friends to buy fresh vegetables."), counted with OpenAI's real tokenizers:

| Language | GPT-2 (2019) | GPT-4 / cl100k (2023) | GPT-4o / o200k (2024) |
|---|---:|---:|---:|
| English | 21 | 21 | 21 |
| Spanish | 31 (1.5×) | 21 (1.0×) | 19 (0.9×) |
| Russian | 95 (4.5×) | 45 (2.1×) | 23 (1.1×) |
| Arabic | 77 (3.7×) | 51 (2.4×) | 25 (1.2×) |
| Hindi | 137 (6.5×) | 97 (4.6×) | 27 (1.3×) |
| Bengali | 145 (6.9×) | 90 (4.3×) | 26 (1.2×) |
| Tamil | 287 (13.7×) | 143 (6.8×) | 33 (1.6×) |
| Telugu | 290 (13.8×) | 185 (8.8×) | 41 (2.0×) |

All 14 languages are in the simulator.

- **The gap is real in every tokenizer.** Indian languages always need more tokens than English.
- **Newer tokenizers shrink it a lot.** GPT-4o's 200k vocabulary cuts Telugu from 8.8× to 2.0×, but not to 1×.
- **The cause is the training data.** In the lab, a tokenizer trained on 90% English data makes Hindi cost **2.4×**; on a 50/50 mix, **1.0×**; on 90% Hindi, English becomes the expensive one.

## Screenshots

### The token tax, per language
Switch between GPT-2, GPT-4 and GPT-4o and watch the bars change. Click any language to see how it's split.

![Same sentence, GPT-2](docs/screenshots/hero-gpt2.png)

### See exactly how text gets split
Type or paste anything. Each block is one token. Dashed blocks are **broken characters**: the tokenizer cut a letter in half, so they're shown as raw bytes. Here, GPT-2 needs 287 tokens for one Tamil sentence, 22 per word.

![Tamil split by GPT-2](docs/screenshots/playground-tamil-gpt2.png)

### Why it happens: bytes
English letters are 1 byte in UTF-8; Hindi and Tamil letters are 3. Tokenizers start from these bytes.

![Bytes explained](docs/screenshots/why.png)

### Train your own tokenizer
A real (tiny) BPE tokenizer trained in your browser on 30 English–Hindi sentence pairs. Move the slider for how much of the training data is English and watch the bias appear, disappear, or flip.

| 90% English training data | 50 / 50 |
|---|---|
| ![Lab, mostly English](docs/screenshots/lab.png) | ![Lab, balanced](docs/screenshots/lab-balanced.png) |

### What the token tax costs
Per-language cost for your own price and traffic, and how much text fits in the context window.

![Cost table](docs/screenshots/cost.png)

### Works on phones, in light and dark mode

<img src="docs/screenshots/mobile-dark.png" alt="Mobile, dark mode" width="320">

## What you can do

| Feature | What it teaches |
|---|---|
| **14-language comparison** with GPT-2, GPT-4 and GPT-4o tokenizers | How big the token tax is, and how newer tokenizers reduce it |
| **Live tokenizer playground** with examples (Hindi, Tamil, numbers, emoji, code) | What tokens actually look like, including broken characters |
| **Bytes explainer** | Why non-Latin scripts start at a disadvantage (3 bytes per letter) |
| **Train-your-own BPE lab** with data-mix and vocabulary sliders | That the bias comes from training data, and how balancing it fixes it |
| **Cost and context calculator** | What the bias means in money and context-window space |
| **Quiz + glossary** | Check your understanding |

New to the topic? Read **[docs/CONCEPTS.md](docs/CONCEPTS.md)**, a beginner's guide in plain language.

## Run it locally

No build step is needed to run it. It's plain HTML, CSS and JavaScript.

```bash
git clone https://github.com/bicky21/tokenizer-bias-simulator.git
cd tokenizer-bias-simulator
# Option 1: just open index.html in your browser (double-click works)
# Option 2: serve it
python3 -m http.server 8000   # then open http://localhost:8000
```

To run the tests or rebuild the bundled tokenizers, install the dev dependencies first: `npm install`.

## Project structure

```
tokenizer-bias-simulator/
├── index.html               # page layout
├── css/style.css            # styles (light + dark mode)
├── js/
│   ├── core.js              # pure logic: BPE trainer/tokenizer, bias metrics (tested)
│   ├── data.js              # 14-language sentence + English–Hindi lab sentences
│   ├── precomputed.js       # real token counts (generated, checked by tests)
│   └── app.js               # UI
├── vendor/
│   ├── tiktoken-lite.js     # js-tiktoken engine bundled for the browser (~5 KB)
│   └── ranks/*.js           # GPT-2, cl100k and o200k vocabularies, loaded on demand
├── scripts/
│   ├── build-vendor.js      # npm run vendor
│   └── precompute.js        # npm run precompute
├── tests/
│   ├── core.test.js         # BPE, metrics, lab behaviour
│   └── real.test.js         # real tokenizers: counts, bias, browser bundle
├── docs/
│   ├── CONCEPTS.md          # beginner's guide
│   └── screenshots/
└── .github/workflows/       # CI tests + GitHub Pages deploy
```

**Design choices**
- **Real tokenizers, no server.** The official open tokenizers run in the browser through js-tiktoken. Vocabularies (0.5–2.3 MB) load only when you pick that tokenizer.
- **Instant first screen.** The 14-language counts are pre-computed, and a test fails if they ever drift from the live tokenizers.
- **Logic separate from UI.** `core.js` is pure functions, so the BPE trainer and metrics are easy to test.
- **Honest about what's simplified.** The lab tokenizer is a tiny character-level BPE for teaching; real ones are byte-level and trained on billions of words. Prices in the cost calculator are examples.
- **No stale files after an update.** The deploy stamps CSS, JS and vocabulary links with the commit id.

## Tests

```bash
npm install
npm test        # 16 tests
```

The tests check, among other things:
- BPE merges the most frequent pair first, is deterministic, and never loses characters
- the lab makes Hindi expensive with English-heavy data, fair at 50/50, and flips at Hindi-heavy data
- `precomputed.js` matches the live tokenizers exactly
- every tokenizer charges Indian languages more than English, and each newer tokenizer shrinks the gap
- the browser bundle counts tokens exactly like the npm package

CI also checks that `vendor/` is exactly what `npm run vendor` produces.

## Contributing

Native speakers: corrections to the translations in `js/data.js` are very welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

Ideas: more languages, more tokenizers (Llama, Gemma, Indic models), a "same meaning, different length" mode with longer texts, and a byte-level version of the lab.

## Further reading

- Petrov et al., [Language Model Tokenizers Introduce Unfairness Between Languages](https://arxiv.org/abs/2305.15425) (NeurIPS 2023)
- Ahia et al., [Do All Languages Cost the Same? Tokenization in the Era of Commercial Language Models](https://aclanthology.org/2023.emnlp-main.614/) (EMNLP 2023)
- Sennrich et al., [Neural Machine Translation of Rare Words with Subword Units](https://arxiv.org/abs/1508.07909) (2016): BPE for NLP
- [tiktoken](https://github.com/openai/tiktoken) and [js-tiktoken](https://github.com/dqbd/tiktoken)

Also by me: [KV Cache Simulator](https://bicky21.github.io/_kv-cache-simulator__1995/).

## License

[MIT](LICENSE) © 2026 Bicky Prasad Yadav. Bundled third-party code in `vendor/` is also MIT; see [LICENSE](LICENSE).
