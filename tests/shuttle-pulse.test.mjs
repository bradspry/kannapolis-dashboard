// Node 22.15+. Home should agree with the West Avenue Express schedule from any time zone.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const shuttle = { hours: ["17:00", "22:00"], season: ["2026-04-03", "2026-12-19"], days: [5, 6], every_minutes: 15 };
const tonight = { score: 30, reason: "West Avenue Express tonight, 5–10 PM" };
const running = { score: 50, reason: "West Avenue Express running until 10 PM" };

test("Home uses the shuttle's service date, opening and closing in North Carolina", async t => {
  const old = globalThis.location;
  t.after(() => { globalThis.location = old; });
  globalThis.location = { search: "", protocol: "https:", hostname: "example.org", pathname: "/", hash: "" };
  // The dashboard imports these chart libraries even when exercising only Home.
  const hooks = registerHooks({
    resolve(name, context, next) {
      return ["maplibre-gl", "@observablehq/plot"].includes(name)
        ? { url: "data:text/javascript,export default {}", shortCircuit: true } : next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const { pulses } = await import("../site/js/pulse.js");
  const home = iso => pulses({ transit: { shuttle } }, new Date(iso)).shuttle;
  for (const [iso, expected] of [
    ["2026-03-27T22:00Z", undefined], // Friday before the season
    ["2026-04-03T03:59Z", undefined], ["2026-04-03T04:00Z", tonight],
    ["2026-04-03T20:59Z", tonight], ["2026-04-03T21:00Z", running],
    ["2026-04-04T02:00Z", undefined], ["2026-04-05T20:00Z", undefined],
    ["2026-12-19T21:59Z", tonight], ["2026-12-19T22:00Z", running],
    ["2026-12-20T02:59:59Z", running], ["2026-12-20T03:00Z", undefined],
    ["2026-12-26T23:00Z", undefined], // Saturday after the season
  ]) assert.deepEqual(home(iso), expected, iso);
});
