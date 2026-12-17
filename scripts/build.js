// Bundles everything into one self-contained file: dist/postcard-tumble.html.
// Deliberately simple: it removes import/export keywords and joins the three source files in order.
// That means every top-level name must be unique across src/*.js, and imports may not be renamed.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const strip = (js) => js.replace(/^import\s[\s\S]*?from\s+"[^"]+";\n/gm, "").replace(/^export\s+/gm, "");
const js = (await Promise.all(["src/art.js", "src/rules.js", "src/main.js"].map(read))).map(strip).join("\n");
const css = await read("src/style.css");
if (/<\/script/i.test(js)) throw new Error("Source contains a closing script tag");

const swap = (html, name, body) => {
  const mark = new RegExp(`<!-- build:${name} -->[\\s\\S]*?<!-- /build:${name} -->`);
  if (!mark.test(html)) throw new Error(`index.html is missing the build:${name} markers`);
  return html.replace(mark, () => body);
};
let html = await read("index.html");
html = swap(html, "css", `<style>\n${css}</style>`);
html = swap(html, "js", `<script type="module">\n${js}</script>`);
await mkdir(new URL("../dist/", import.meta.url), { recursive: true });
await writeFile(new URL("../dist/postcard-tumble.html", import.meta.url), html);
console.log(`dist/postcard-tumble.html  ${(html.length / 1024).toFixed(0)} KB`);
