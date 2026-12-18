// Node 22+; Right now's Winter break reason when the districts' last days differ (Eastern).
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

// Kannapolis City's last day is Friday, Dec. 18; Rowan-Salisbury's is Thursday, Dec. 17; both back Monday, Jan. 4
const district = (name, off) => ({ name, first_day: "2026-08-12", last_day: "2027-05-26", events: [{ date: off, end: "2027-01-01", title: "Winter Break", kind: "break" }] });
const D = { kcs: district("Kannapolis City Schools", "2026-12-21"), rss: district("Rowan-Salisbury Schools", "2026-12-18") };

test("winter break lists only the last days still to come", async (t) => {
  const run = await pulses(t), reason = (when) => run(D, new Date(when)).winterbreak?.reason;
  assert.equal(reason("2026-12-16T08:00"), "Winter break: last day Rowan-Salisbury Thursday, Kannapolis City Friday");
  assert.equal(reason("2026-12-18T08:00"), "Winter break: last day Kannapolis City today");
});
