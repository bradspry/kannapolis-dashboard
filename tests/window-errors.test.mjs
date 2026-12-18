// Node 22+: os.js renderWindow's "Part of this widget couldn't be displayed." note, over a few redraws of one window.
// No browser: a small stand-in DOM. The window's section is a real tree; every other element accepts anything.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// Plot and MapLibre come from the web in the page (build_site.py); here they are empty modules.
register("data:text/javascript," + encodeURIComponent('export async function resolve(s, c, next) { return s === "maplibre-gl" || s === "@observablehq/plot" ? { url: "data:text/javascript,export {};", shortCircuit: true } : next(s, c); }'));

class Node {}
class El extends Node {
  constructor(tag) { super(); Object.assign(this, { tagName: tag.toUpperCase(), className: "", kids: [], parent: null, style: anything(), classList: anything(), dataset: {} }); }
  setAttribute() {} addEventListener() {}
  append(...c) { for (const k of c) { k.parent = this; this.kids.push(k); } }
  prepend(...c) { for (const k of c) k.parent = this; this.kids.unshift(...c); }
  replaceChildren(...c) { this.kids = []; this.append(...c); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  querySelectorAll(sel) { // only ":scope > p.error" and ":scope > .sources-foot" are asked of a section
    const [, tag, cls] = /^:scope > (\w*)\.([\w-]+)$/.exec(sel) || [];
    return this.kids.filter((k) => k instanceof El && (!tag || k.tagName === tag.toUpperCase()) && k.className.split(" ").includes(cls));
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}
const anything = () => new Proxy(function () {}, {
  get: (t, k) => k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : (t[k] ??= anything()),
  apply: () => anything(),
});

test("a window that fails to draw shows one note, and none once it draws", async (t) => {
  const names = ["Node", "window", "document", "location", "history", "localStorage", "requestAnimationFrame"], before = Object.fromEntries(names.map((k) => [k, globalThis[k]]));
  const err = console.error;
  t.after(() => { names.forEach((k) => { globalThis[k] = before[k]; }); console.error = err; });
  console.error = () => {};
  const section = new El("section"), other = anything();
  Object.assign(globalThis, {
    Node, requestAnimationFrame: () => 0,
    window: { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) },
    location: { hash: "", search: "", pathname: "/", protocol: "https:", hostname: "kannapolistalk.com", origin: "https://kannapolistalk.com" },
    history: { replaceState() {}, pushState() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: new Proxy({ getElementById: (id) => id === "baseball" ? section : id === "folder-tabs" ? null : other, querySelectorAll: () => [],
      createElement: (tag) => new El(tag), createTextNode: (s) => Object.assign(new Node(), { text: s }), fonts: undefined }, { get: (d, k) => k in d ? d[k] : other[k] }),
  });
  const os = await import(`../site/js/os.js?test=${encodeURIComponent(t.name)}`);
  let broken = true;
  os.defineWindow("baseball", { title: "Baseball", render() { if (broken) throw new Error("no schedule"); } });
  os.initOS();
  const notes = () => section.querySelectorAll(":scope > p.error").length;
  os.openWindow("baseball", null, { push: false });
  assert.equal(notes(), 1);
  os.refreshWindow("baseball"); // a theme change, resize or weather refresh draws it again
  os.refreshWindow("baseball");
  assert.equal(notes(), 1);
  broken = false;
  os.refreshWindow("baseball");
  assert.equal(notes(), 0);
});
