// Node 22+: os.js openFromHash with a garbled shared link (#crossword/50%). No browser: just the globals it reads.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// Plot and MapLibre come from the web in the page (build_site.py); here they are empty modules.
register("data:text/javascript," + encodeURIComponent('export async function resolve(s, c, next) { return s === "maplibre-gl" || s === "@observablehq/plot" ? { url: "data:text/javascript,export {};", shortCircuit: true } : next(s, c); }'));

async function open(t, hash) {
  const names = ["window", "document", "location", "history", "localStorage"], before = Object.fromEntries(names.map((k) => [k, globalThis[k]]));
  t.after(() => names.forEach((k) => { globalThis[k] = before[k]; }));
  globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  globalThis.location = { hash, search: "", pathname: "/", protocol: "https:", hostname: "kannapolistalk.com", origin: "https://kannapolistalk.com" };
  globalThis.history = { replaceState() {} };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  // no window section: openWindow stops there; no kdash-open meta (a widget's own page, build_site.py WIDGET_PAGES)
  globalThis.document = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] };
  const os = await import(`../site/js/os.js?test=${encodeURIComponent(t.name)}`);
  const parts = [];
  os.defineWindow("crossword", { title: "Crossword", render() {}, part: (p) => parts.push(p) });
  os.openFromHash();
  return parts;
}

test("a shared puzzle link passes its decoded part to the window", async (t) => {
  assert.deepEqual(await open(t, "#crossword/car%20town"), ["car town"]);
});

test("a malformed escape opens the window without a part instead of stopping the page", async (t) => {
  assert.deepEqual(await open(t, "#crossword/50%"), []);
  assert.deepEqual(await open(t, "#crossword/%E0"), []);
});
