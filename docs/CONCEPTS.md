# Tokenizer Bias: A Beginner's Guide

This guide explains everything the simulator shows, step by step, in plain language. No machine-learning background needed.

## 1. What is a token?

AI language models don't read letters or words. They read **tokens**: pieces of text that might be a whole word ("market"), part of a word ("ing"), or even part of a single letter.

A **tokenizer** is the program that cuts your text into tokens before the model sees it.

## 2. Why tokens matter

Almost everything about using an AI model is measured in tokens:

| What | Measured in | So more tokens means… |
|---|---|---|
| **Price** | dollars per million tokens | you pay more |
| **Context window** | maximum tokens the model can read | less of your text fits |
| **Speed** | the model writes one token at a time | slower replies |

## 3. How a tokenizer is built (BPE)

Most tokenizers use **byte-pair encoding (BPE)**:

1. Start with the smallest pieces: single **bytes** (or letters).
2. Look at a huge amount of training text and find the pair of pieces that appears together most often, for example `t` + `h`.
3. Make that pair a new token (`th`), and repeat thousands of times: `th` + `e` → `the`, and so on.

The result is a **vocabulary**: a fixed list of tokens (GPT-2 has about 50,000; GPT-4o's tokenizer about 200,000).

**Key point:** BPE creates shortcuts for whatever it sees **most often** in its training data.

## 4. Where the bias comes from

### Bytes
Text is stored as UTF-8 bytes. English letters take **1 byte** each. Hindi, Bengali, Tamil and Telugu letters take **3 bytes** each.

| Word | Characters | Bytes |
|---|---:|---:|
| hello | 5 | 5 |
| नमस्ते (Hindi) | 6 | 18 |
| வணக்கம் (Tamil) | 7 | 21 |

### Training data
If a tokenizer's training text is mostly English, almost all of its shortcuts are English. A common English word becomes **one** token. A common Hindi word may stay as many separate bytes, sometimes **half a letter per token**.

### The result: a "token tax"
The same sentence, with the same meaning, needs a very different number of tokens. In this simulator, one sentence needs:

| Language | GPT-2 (2019) | GPT-4 (2023) | GPT-4o (2024) |
|---|---:|---:|---:|
| English | 21 | 21 | 21 |
| Hindi | 137 (6.5×) | 97 (4.6×) | 27 (1.3×) |
| Tamil | 287 (13.7×) | 143 (6.8×) | 33 (1.6×) |
| Telugu | 290 (13.8×) | 185 (8.8×) | 41 (2.0×) |

**Token premium** = tokens in this language ÷ tokens in English, for the same meaning. 1× is fair.

## 5. Try it in the simulator

1. **See the gap:** switch between GPT-2, GPT-4 and GPT-4o at the top.
2. **See the split:** click Tamil, then look at the dashed boxes. Those are bytes of a letter that was cut in half.
3. **Find the cause:** in *Train your own tokenizer*, move the English share from 90% to 50% to 10%. The premium goes from about 2.4× to 1.0× to below 1× (English becomes the expensive one!).
4. **Count the cost:** in *What the token tax costs*, change the price and number of messages.
5. **Test your own models:** if you use Ollama, connect it in *Try it with your own model* and compare Llama, Gemma or Qwen on the same 14 sentences. Each model family has its own tokenizer, so their premiums differ.

## 6. How to make tokenizers fairer

| Approach | Idea | Trade-off |
|---|---|---|
| **Bigger multilingual vocabulary** | More room for tokens from other scripts (GPT-4o: ~200k tokens) | Bigger embedding tables, more memory |
| **Balanced training data** | Train the tokenizer on a fairer mix of languages | Needs good data in every language |
| **Language-specific tokens** | Add common Devanagari/Tamil/Telugu words to the vocabulary | Must re-train or adapt the model |
| **Measure parity** | Compare token counts on the same text across languages | Only shows the problem; doesn't fix it |

## One-line summary

> Tokenizers learn shortcuts from their training data. When that data is mostly English, other languages are cut into more pieces, so their speakers pay more, fit less into the context window and wait longer for the same message.

## Further reading

- Petrov et al. (2023), [Language Model Tokenizers Introduce Unfairness Between Languages](https://arxiv.org/abs/2305.15425), NeurIPS 2023
- Ahia et al. (2023), [Do All Languages Cost the Same? Tokenization in the Era of Commercial Language Models](https://aclanthology.org/2023.emnlp-main.614/), EMNLP 2023
