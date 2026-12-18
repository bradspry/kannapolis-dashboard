// Node 22+; Right now's Swanee reason on a show day, before and after the show ends (Eastern).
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

const swanee = { events: [
  { title: "A Christmas Carol – Sunday Matinee", start: "2026-12-20T15:00", end: "2026-12-20T17:00" },
  { title: "Too Much Sylvia", start: "2026-12-22T20:00", end: "2026-12-22T22:00" },
] };

test("tonight at the Swanee only until the show ends", async (t) => {
  const run = await pulses(t), reason = (when) => run({ swanee }, new Date(when)).swanee?.reason;
  assert.equal(reason("2026-12-20T12:00"), "Tonight at the Swanee: A Christmas Carol – Sunday Matinee");
  assert.equal(reason("2026-12-20T16:00"), "Tonight at the Swanee: A Christmas Carol – Sunday Matinee");
  assert.equal(reason("2026-12-20T18:30"), "Coming up: Too Much Sylvia");
});
