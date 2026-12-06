// Writes the native catalogue (products.json) for the iOS app from the same catalogue*.js files the guide uses, so the
// two can never disagree. Run by `IOS=1 ./build.sh`; usage: node tools/export-catalogue.mjs <out.json>.
// `--relay <out.json>` writes the Pro relay's copy instead: each step's English title, text and parts, so the app
// sends only a product id and a step index and the relay grounds the model in our own data (plan §11 M2).
// The catalogue files are plain data plus TOOLS assignments; copy.js reads `window` and `document` once at load, so
// they get inert stubs. Nothing here touches the network or the file system beyond reading src/ and writing <out>.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const relay = process.argv[2] === "--relay";
const out = process.argv[relay ? 3 : 2];
if (!out) { console.error("usage: node tools/export-catalogue.mjs [--relay] <out.json>"); process.exit(2); }
const src = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
// the catalogue files, in build.sh order, are read from build.sh itself so a new batch is picked up automatically
const catLine = readFileSync(join(src, "..", "build.sh"), "utf8").split("\n").find((l) => /^\s*cat src\/catalogue\.js /.test(l));
if (!catLine) throw new Error("build.sh: the `cat src/catalogue.js …` line was not found");
const order = ["copy.js", ...catLine.match(/src\/(catalogue\d*|en)\.js/g).map((f) => f.slice(4))];
const code = order.map((f) => readFileSync(join(src, f), "utf8")).join("\n");
const sandbox = {
  window: { matchMedia: () => ({ matches: false }) },
  document: { getElementById: () => null },
};
vm.createContext(sandbox);
vm.runInContext(`(() => { ${code}\n; globalThis.__out = { PRODUCTS, ORDER, rooms: UI.en.rooms }; })();`, sandbox, { filename: "catalogue" });
const { PRODUCTS, ORDER, rooms } = sandbox.__out;

const need = (id, v, field) => { if (v === undefined || v === null || v === "") throw new Error(`${id}: missing ${field}`); return v; };
const check = (id, ok, field) => { if (!ok) throw new Error(`${id}: bad ${field}`); };
if (relay) {
  // part ids are the manual's article numbers where there is one, else the catalogue key ("side", "top")
  const steps = (id) => PRODUCTS[id].steps.map((s, i) => {
    const en = need(`${id} step ${i + 1}`, s.en, "en");
    return {
      title: need(`${id} step ${i + 1}`, en.title, "title"),
      body: en.body || "",
      parts: (s.parts || []).map(([q, k, ref]) => {
        const names = PRODUCTS[id].partNames[k];
        const count = parseInt(q, 10);
        check(`${id} step ${i + 1}`, names && Number.isInteger(count) && count >= 0 && count <= 200, `part ${k}`);
        return { id: String(ref || k), name: need(`${id} part ${k}`, names.en || names.fr, "part name"), count };
      }),
    };
  });
  // the relay's limits (relay/src/schemas.ts, catalogue.ts): failing here names the product and step, instead of the
  // worker refusing to start. Parts-check counts at most the first 8 part kinds of a step.
  const limits = (id) => steps(id).forEach((s, i) => {
    const at = `${id} step ${i + 1}`;
    check(at, s.title.length <= 160 && s.body.length <= 2000 && s.parts.length <= 24, "length (title 160, body 2000, 24 parts)");
    check(at, s.parts.every((p) => p.id.length <= 32 && p.name.length <= 80), "part id (32) or name (80) length");
    check(at, new Set(s.parts.map((p) => p.id)).size === s.parts.length, "duplicate part id");
  });
  ORDER.forEach(limits);
  const data = { version: 1, products: Object.fromEntries(ORDER.map((id) => [id, { name: PRODUCTS[id].name, steps: steps(id) }])) };
  writeFileSync(out, JSON.stringify(data) + "\n");
  console.log(`exported ${ORDER.length} products (relay) to ${out}`);
  process.exit(0);
}
const products = ORDER.map((id) => {
  const p = PRODUCTS[id];
  return {
    id,
    name: need(id, p.name, "name"),
    article: need(id, p.article, "article"),
    room: need(id, p.room, "room"),
    price: need(id, p.price, "price"),
    minutes: need(id, p.minutes, "minutes"),
    kind: need(id, p.en && p.en.kind, "en.kind"),
    dims: need(id, p.en && p.en.dims, "en.dims"),
    level: need(id, p.en && p.en.level, "en.level"),
    steps: need(id, p.steps.length, "steps"),
    // the Pro screen's step card; the step text itself stays in the guide and the relay
    stepTitles: p.steps.map((s, i) => need(`${id} step ${i + 1}`, s.en && s.en.title, "en.title")),
    url: p.url || null,
    pdf: p.pdf || null,
  };
}).map((p) => {
  check(p.id, typeof p.price === "number" && p.price > 0, "price");
  check(p.id, Number.isInteger(p.minutes) && p.minutes > 0, "minutes");
  check(p.id, Number.isInteger(p.steps) && p.steps > 0, "steps");
  for (const k of ["url", "pdf"]) check(p.id, p[k] === null || /^https:\/\//.test(p[k]), k);
  return p;
});
if (new Set(products.map((p) => p.id)).size !== products.length) throw new Error("duplicate product id");
writeFileSync(out, JSON.stringify({ version: 1, rooms, products }, null, 1) + "\n");
console.log(`exported ${products.length} products to ${out}`);
