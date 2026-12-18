// Service alerts carry full feed publication windows, independent of the
// date when a closure takes effect. Encode ordinary GTFS-RT fixture messages.
import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { decodeFeed } from "../site/js/gtfsrt.js";

function uint(n) {
  const bytes = [];
  while (n >= 128) { bytes.push((n % 128) + 128); n = Math.floor(n / 128); }
  return [...bytes, n];
}
function field(tag, value) {
  if (typeof value === "number") return [...uint(tag * 8), ...uint(value)];
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  return [...uint(tag * 8 + 2), ...uint(bytes.length), ...bytes];
}
const translation = value => field(1, field(1, value));
const clock = 1800000000;
const range = (tag, start, end) => field(tag, [
  ...(start == null ? [] : field(1, clock + start)),
  ...(end == null ? [] : field(2, clock + end)),
]);
function alerts(...rows) {
  const header = field(1, [...field(1, "2.0"), ...field(3, clock)]);
  const entities = rows.flatMap(([name, ...ranges], i) => field(2, [
    ...field(1, String(i)), ...field(5, [...ranges.flat(), ...field(5, field(2, "red")),
      ...field(7, 4), ...field(10, translation(name)), ...field(11, translation("Temporary route"))]),
  ]));
  return decodeFeed(new Uint8Array([...header, ...entities])).alerts;
}

function temporary(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
}

async function dashboard(t, ...rows) {
  temporary(t, "location", { search: "", protocol: "https:", hostname: "example.org" });
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === "maplibre-gl") return { url: "data:text/javascript,export default {}", shortCircuit: true };
      return next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const { alertList, liveState } = await import("../site/js/sections/transit.js");
  const original = liveState().alerts;
  liveState().alerts = alerts(...rows);
  t.after(() => { liveState().alerts = original; });
  class Element {
    text = "";
    setAttribute() {}
    append(value) { this.text += value instanceof Element ? value.text : value; }
  }
  temporary(t, "Node", Element);
  temporary(t, "document", { createElement: () => new Element(), createTextNode: String });
  let now;
  t.mock.method(Date, "now", () => now);
  return (delta, compact = false) => {
    now = (clock + delta) * 1000;
    return alertList({ routes: [{ id: "red", name: "Red Line" }] }, { compact })?.text ?? "";
  };
}

test("filter before applying the compact and detail limits", async t => {
  const dead = Array.from({ length: 6 }, (_, i) => ["Expired " + i, range(1, -50, 0)]);
  const show = await dashboard(t, ...dead, ["Detour", range(1, 0, 60)], ["Recent", range(1, 60)]);
  assert.match(show(0), /Detour.*Red Line/);
  assert.doesNotMatch(show(0), /Expired|Recent/);
  assert.equal(show(0, true), "⚠️ Detour");
  assert.equal(show(60, true), "⚠️ Recent");
});

test("each legacy interval is separate, with optional bounds and an exclusive end", async t => {
  const show = await dashboard(t, ["Weekend", range(1, null, -30), range(1, 20, 40), range(1, 80)]);
  for (const seconds of [-31, 20, 39, 80]) assert.match(show(seconds), /Weekend/);
  for (const seconds of [-30, 0, 40, 79]) assert.equal(show(seconds), "");
});

test("communication periods take precedence; a future disruption may be announced now", async t => {
  const show = await dashboard(t, ["Repair", range(1, -10, 10), range(2, 20, 80), range(3, 70, 80)],
    ["Detour", range(3, 90, 100)], ["Standing"]);
  assert.doesNotMatch(show(0), /Repair/);
  assert.match(show(20), /Repair.*Detour.*Standing/);
  assert.doesNotMatch(show(80), /Repair/);
  assert.match(show(80), /Detour.*Standing/);
});
