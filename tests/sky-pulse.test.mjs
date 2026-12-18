// Node 22+; Right now's Tonight's Sky reason around a meteor shower's peak, from a fixed sky.json and clock (Eastern).
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

async function pulses(t) {
  const before = { tz: process.env.TZ, location: globalThis.location };
  t.after(() => {
    if (before.tz === undefined) delete process.env.TZ; else process.env.TZ = before.tz;
    globalThis.location = before.location;
  });
  process.env.TZ = "America/New_York";
  globalThis.location = { search: "", protocol: "https:", hostname: "kannapolistalk.com", pathname: "/", hash: "" }; // os.js reads it at import
  // the map and chart libraries come from a CDN in the page: empty stand-ins here
  const hooks = `export async function resolve(s, c, next) { return ["maplibre-gl", "@observablehq/plot"].includes(s) ? { url: "data:text/javascript,export default {}", shortCircuit: true } : next(s, c); }`;
  register(`data:text/javascript,${encodeURIComponent(hooks)}`);
  return (await import("../site/js/pulse.js")).pulses;
}

const sky = {
  date: "2026-12-21", sunset: "17:12", dark: "17:40", dawn: "06:57", moon: { lit: "89%" }, clouds: { percent: 80, label: "Partly cloudy" },
  passes: [], meteors: [{ name: "Ursids", peak: "2026-12-21", moon: "89%" }],
};

test("a meteor shower peaks tomorrow night only before its peak", async (t) => {
  const run = await pulses(t), reason = (when) => run({ sky }, new Date(when)).sky?.reason || "";
  assert.equal(reason("2026-12-20T20:00"), "Ursids meteor shower peaks tomorrow night");
  assert.equal(reason("2026-12-21T20:00"), "Ursids meteor shower peaks tonight, moon 89% lit");
  for (const when of ["2026-12-22T02:00", "2026-12-22T13:00", "2026-12-23T13:00"]) assert.doesNotMatch(reason(when), /peaks/, when);
});
