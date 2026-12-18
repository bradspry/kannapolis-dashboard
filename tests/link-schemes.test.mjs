// Node 22+; a tiny stand-in for document and location, just enough for ui.js h(). No browser, no network.
import test from "node:test";
import assert from "node:assert/strict";

class FakeNode {}
class FakeEl extends FakeNode {
  constructor(tag) { super(); this.tag = tag; this.attrs = {}; this.children = []; this.style = {}; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  addEventListener() {}
  append(...c) { this.children.push(...c); }
}

async function ui(t) {
  const names = ["document", "Node", "location"], before = names.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  t.after(() => { for (const [k, d] of before) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } });
  globalThis.Node = FakeNode;
  globalThis.location = { search: "" };
  globalThis.document = { createElement: (tag) => new FakeEl(tag), createTextNode: (text) => Object.assign(new FakeNode(), { text }) };
  return import("../site/js/ui.js");
}

test("javascript: and other script links from a feed are dropped, but the link text stays", async (t) => {
  const { h } = await ui(t);
  for (const href of ["javascript:alert(1)", "JavaScript:alert(1)", " javascript:alert(1)", "\u0001javascript:alert(1)", "java\tscript:alert(1)", "java\nscript:alert(1)", "vbscript:msgbox(1)", "data:text/html,<script>alert(1)</script>"]) {
    const a = h("a", { href, target: "_blank", rel: "noopener" }, "Event website ↗");
    assert.equal(a.attrs.href, undefined, JSON.stringify(href));
    assert.equal(a.attrs.target, "_blank");
    assert.equal(a.children[0].text, "Event website ↗");
  }
  const form = h("form", { action: "javascript:alert(1)", method: "get" });
  assert.equal(form.attrs.action, undefined);
  assert.equal(form.attrs.method, "get");
});

test("web, email, phone and on-site links are kept as given", async (t) => {
  const { h } = await ui(t);
  for (const href of ["https://www.kannapolisnc.gov/", "http://example.org/a?b=c", "mailto:someone@example.org", "tel:7049201300", "#rider", "/", "?q=1", "data/generated/news.json", "HTTPS://EXAMPLE.ORG"]) {
    assert.equal(h("a", { href }, "x").attrs.href, href);
  }
  assert.equal(h("form", { action: "https://catalog.example.org/search" }).attrs.action, "https://catalog.example.org/search");
});
