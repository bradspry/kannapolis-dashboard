// Node 22+: os.js streamingOnHome, the check every Home redraw (refreshNow, live weather, train departures) makes so a
// live council meeting playing on Home isn't restarted. No browser: just the globals it reads.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

// Plot and MapLibre come from the web in the page (build_site.py); here they are empty modules.
register("data:text/javascript," + encodeURIComponent('export async function resolve(s, c, next) { return s === "maplibre-gl" || s === "@observablehq/plot" ? { url: "data:text/javascript,export {};", shortCircuit: true } : next(s, c); }'));

const player = (where, end) => ({ isConnected: true, closest: (sel) => sel === where ? {} : null, dataset: { end: String(end) } });

async function streaming(t, players) {
  const names = ["window", "document", "location", "localStorage"], before = Object.fromEntries(names.map((k) => [k, globalThis[k]]));
  t.after(() => names.forEach((k) => { globalThis[k] = before[k]; }));
  globalThis.window = { addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
  globalThis.location = { hash: "", search: "", pathname: "/", protocol: "https:", hostname: "kannapolistalk.com", origin: "https://kannapolistalk.com" };
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.document = { getElementById: () => null, querySelectorAll: (sel) => sel === ".cm-live-player" ? players : [] };
  const os = await import(`../site/js/os.js?test=${encodeURIComponent(t.name)}`);
  return os.streamingOnHome();
}

test("a meeting playing live on Home holds Home redraws", async (t) => {
  assert.equal(await streaming(t, [player("#home", Date.now() + 3600e3)]), true);
});

test("Home redraws once the meeting has ended, or when it plays only in its window", async (t) => {
  assert.equal(await streaming(t, [player("#home", Date.now() - 1000)]), false);
  assert.equal(await streaming(t, [player("#window", Date.now() + 3600e3)]), false);
  assert.equal(await streaming(t, []), false);
});
