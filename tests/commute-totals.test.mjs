// Node 22.15+. Read the rendered worker counts in both directions, with no map, chart or browser.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

test("listed workers + the NC remainder + other states equals the full count", async t => {
  const modules = {
    "../ui.js": `export const h = (tag, attrs, ...children) => ({ tag, ...attrs, children: children.flat() });
      export const fill = (box, ...children) => { box.children = children.flat(); };
      export const legend = () => null, segmentedBars = () => null;`,
    "../theme.js": "export const tokens = () => ({ series: [] });",
    "../maps.js": "export const makeMap = () => ({ then() {} }), maplibregl = null;",
    "../minimap.js": "export const miniMap = () => null;",
    "../os.js": "export const openWindow = () => null;",
  };
  const hooks = registerHooks({
    resolve(name, context, next) {
      return context.parentURL?.endsWith("/sections/commute.js?counts") && Object.hasOwn(modules, name)
        ? { url: "data:text/javascript," + encodeURIComponent(modules[name]), shortCircuit: true } : next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const old = globalThis.document, root = {};
  globalThis.document = { getElementById: () => root };
  t.after(() => { if (old === undefined) delete globalThis.document; else globalThis.document = old; });
  const { renderCommute } = await import("../site/js/sections/commute.js?counts");
  const ranges = { age: [], earnings: [], industry: [] };
  const number = text => Number(text.replaceAll(",", ""));
  for (const n of [0, 7, 15, 16, 25]) {
    const places = Array.from({ length: n }, (_, i) => ({ name: "Place " + i, workers: 100 - i, lat: 0, lon: 0 }));
    const total = places.reduce((sum, p) => sum + p.workers, 0);
    const data = {
      home: { lat: 0, lon: 0 }, in: places, out: places, in_other: 2100, out_other: 1200,
      out_to_sc: 9, in_from_states: [{ name: "Other state", workers: 7 }],
      totals: { live_and_work: 0, commute_in: total + 2107, commute_out: total + 1209 },
      bands: { commute_in: ranges, commute_out: ranges, live_and_work: ranges },
    };
    renderCommute(data, {});
    const [buttons, split] = root.children[1].children;
    for (const [index, dir] of ["out", "in"].entries()) {
      buttons.children[index].onclick();
      const [bars, rest] = split.children[1].children;
      const listed = bars.children.reduce((sum, row) => sum + number(row.children.at(-1).children[0]), 0);
      const [, nc, interstate] = rest.children[0].match(/^([0-9,]+) more .*Plus ([0-9,]+)/);
      assert.equal(listed + number(nc) + number(interstate), data.totals["commute_" + dir], `${n} places ${dir}`);
    }
  }
});
