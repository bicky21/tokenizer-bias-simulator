/**
 * Builds the browser copies of the real tokenizers into vendor/.
 *   vendor/tiktoken-lite.js    -> global `JsTiktoken` (the BPE engine, ~10 KB)
 *   vendor/ranks/<name>.js     -> sets window.TK_RANKS[<name>] (vocabulary data)
 * Plain <script> files (not fetch/JSON) so the page also works from file://.
 * Run with:  npm run vendor
 */
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const root = path.join(__dirname, "..");
const out = (p) => path.join(root, "vendor", p);

esbuild.buildSync({
  stdin: { contents: 'export { Tiktoken } from "js-tiktoken/lite";', resolveDir: root },
  bundle: true, minify: true, format: "iife", globalName: "JsTiktoken",
  target: ["es2019"], outfile: out("tiktoken-lite.js"), legalComments: "inline",
  banner: { js: "/* js-tiktoken 1.0.21 (MIT, https://github.com/dqbd/tiktoken) + base64-js (MIT). Bundled for the browser. */" },
});

for (const name of ["gpt2", "cl100k_base", "o200k_base"]) {
  const data = require(`js-tiktoken/ranks/${name}`);
  const json = JSON.stringify(data.default || data);
  fs.writeFileSync(out(`ranks/${name}.js`),
    `/* ${name} vocabulary from js-tiktoken 1.0.21 (MIT) */\n` +
    `(self.TK_RANKS = self.TK_RANKS || {})[${JSON.stringify(name)}] = ${json};\n`);
}
console.log("vendor/ built");
