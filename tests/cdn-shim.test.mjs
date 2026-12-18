// Node 22+: the Plot and MapLibre shims build_site.py writes (cdn_shims) start even when the library can't be loaded.
// Node can't import an https: URL, which stands in for jsDelivr being down; no request is made.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

const shims = JSON.parse(execFileSync("python3", ["-B", "-c", `
import json, sys; sys.path.insert(0, "etl"); import build_site as b
from pathlib import Path
js = Path("site/js")
print(json.dumps(b.cdn_shims({p.as_posix(): b.rewrite_imports(p.read_text(), p.relative_to(js).as_posix()) for p in js.rglob("*.js")})))`],
  { cwd: new URL("..", import.meta.url), encoding: "utf8" }));
const load = (code) => import(`data:text/javascript,${encodeURIComponent(code)}`);

test("with jsDelivr unreachable, each shim still loads (the page starts), its names empty", async (t) => {
  const warn = console.warn;
  t.after(() => { console.warn = warn; });
  console.warn = () => {};
  const plot = await load(shims["@observablehq/plot"]), maplibre = await load(shims["maplibre-gl"]);
  assert.ok("plot" in plot && plot.plot === undefined);
  assert.ok("Map" in maplibre && maplibre.Map === undefined);
});

test("with jsDelivr up, each shim passes the library through", async () => {
  const lib = `data:text/javascript,${encodeURIComponent("export const plot = () => 'chart', tip = 1;")}`;
  const plot = await load(shims["@observablehq/plot"].replace(/import\("[^"]+"\)/, `import(${JSON.stringify(lib)})`));
  assert.equal(plot.plot(), "chart");
  assert.equal(plot.tip, 1);
});
