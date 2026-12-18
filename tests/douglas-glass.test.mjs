// Node 22+: the wine glasses drawn on the Douglas Vineyards tile are valid SVG (no "NaN" in a path). No browser: a
// stand-in document whose elements keep their children and innerHTML.
import test from "node:test";
import assert from "node:assert/strict";

class Node {}
class El extends Node {
  constructor() { super(); Object.assign(this, { kids: [], innerHTML: "", style: {} }); }
  setAttribute() {} addEventListener() {}
  append(...c) { this.kids.push(...c); }
}
const svg = (el) => [el.innerHTML, ...(el.kids || []).flatMap(svg)].filter(Boolean);

test("every glass's paths are numbers, and the shine starts below the bowl's rim", async (t) => {
  const names = ["Node", "document", "location"], before = Object.fromEntries(names.map((k) => [k, globalThis[k]]));
  t.after(() => names.forEach((k) => { globalThis[k] = before[k]; }));
  Object.assign(globalThis, { Node, location: { search: "" },
    document: { createElement: () => new El(), createTextNode: () => new Node() } });
  const { douglasTile } = await import("../site/js/sections/douglas.js");
  const wines = ["bordeaux", "burgundy", "white", "rose", "port", "mug"].flatMap((glass) => [1, 2, 3].map(() => ({ name: glass, glass, price: "$20" }))); // the tile shows every third
  const d = { online: true, hours: [], wines, seasonal: { months: [], wines }, logo: "", kind: "Winery", address_short: "", phone: "704", map: "", store: "" };
  const html = svg(douglasTile(d, "xl", () => new El())).join("");
  const paths = [...html.matchAll(/ d="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(paths.length > 20);
  assert.deepEqual(paths.filter((p) => /NaN|undefined/.test(p)), []);
  assert.ok(html.includes('<path d="M11 8" class="g-shine"/>')); // bordeaux: its bowl starts at M11 5
});
