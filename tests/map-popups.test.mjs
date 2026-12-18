// Node 22+; reads the section sources only. No browser, no network.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("map popups fed by data put names in as text, not HTML", () => {
  for (const f of ["transit.js", "parks.js", "fire.js"]) {
    const src = readFileSync(new URL(`../site/js/sections/${f}`, import.meta.url), "utf8");
    assert.doesNotMatch(src, /\.setHTML\(/, f);
  }
  const transit = readFileSync(new URL("../site/js/sections/transit.js", import.meta.url), "utf8");
  assert.match(transit, /map\.on\("click", "buses",[^\n]*setDOMContent\(h\(/);
});
