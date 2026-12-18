// Node 22.15+. Test the same calendar consumed by the tile, widget and Home.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const old = globalThis.location;
globalThis.location = { search: "", protocol: "https:", hostname: "example.org", pathname: "/", hash: "" };
const hooks = registerHooks({
  resolve(name, context, next) {
    return ["maplibre-gl", "@observablehq/plot"].includes(name)
      ? { url: "data:text/javascript,export default {}", shortCircuit: true } : next(name, context);
  },
});
const { upcomingEvents, whenLabel } = await import("../site/js/sections/events.js");
const { pulses } = await import("../site/js/pulse.js");
hooks.deregister();
if (old === undefined) delete globalThis.location;
else globalThis.location = old;

const party = {
  title: "Paint night", time: "19:00", dates: ["2026-12-31"], count: 1,
  start: "2026-12-31T19:00", end: "2027-01-01T01:00", duration_min: 360,
  source: "explore", location: "Studio", canceled: false,
};
const data = { events: [party] };
const home = (iso, events = data) => pulses({ events }, new Date(iso)).events;

test("one overnight occurrence stays listed until its local close, not a second evening", t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T04:59:59Z") });
  const before = upcomingEvents(data);
  assert.equal(before.length, 1);
  assert.equal(whenLabel(before[0]), "Tonight");
  for (const stamp of ["2027-01-01T05:00Z", "2027-01-01T05:59:59Z"]) {
    t.mock.timers.setTime(Date.parse(stamp));
    const rows = upcomingEvents(data);
    assert.equal(rows.length, 1);
    assert.equal(whenLabel(rows[0]), "On now");
    assert.equal(rows[0].count, 1);
    assert.deepEqual(rows[0].dates, ["2026-12-31"]);
    assert.equal(rows[0]._next.getDate(), 31);
    assert.equal(rows[0]._left, 1);
  }
  for (const stamp of ["2027-01-01T06:00Z", "2027-01-01T23:59Z"]) {
    t.mock.timers.setTime(Date.parse(stamp));
    assert.deepEqual(upcomingEvents(data), []);
  }
});

test("Home honors the same local closing minute, including the year boundary", () => {
  assert.equal(home("2027-01-01T04:59:59Z")?.reason, "Tonight: Paint night");
  assert.equal(home("2027-01-01T05:00Z")?.reason, "On now: Paint night");
  assert.equal(home("2027-01-01T05:59:59Z")?.reason, "On now: Paint night");
  assert.equal(home("2027-01-01T06:00Z"), undefined);
});

test("an unknown duration, cancellation or midnight close does not carry a start forward", t => {
  const stamp = "2027-01-01T05:15Z";
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse(stamp) });
  for (const override of [{ duration_min: null }, { canceled: true }, { duration_min: 300 }, { time: null }]) {
    const rows = { events: [{ ...party, ...override }] };
    assert.deepEqual(upcomingEvents(rows), []);
    assert.equal(home(stamp, rows), undefined);
  }
});

test("closure days are not starts and a later real series date stays available", t => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2027-01-01T05:10Z") });
  const rows = upcomingEvents({ events: [{
    ...party, count: 2, dates: ["2026-12-30", "2027-01-01"],
    weather_closed: [{ date: "2026-12-31", why: "rain" }],
  }] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0]._left, 1);
  assert.equal(whenLabel(rows[0]), "Tonight");
});

test("venue ownership stays intact and a non-text listing cannot suppress Home", () => {
  const at = "2026-12-31T22:30Z";
  const covered = { ...party, location: "Village Park" };
  assert.equal(home(at, { events: [covered] }), undefined);
  const unknown = { ...party, location: { name: "Studio" } };
  assert.equal(home(at, { events: [covered, unknown] })?.reason, "Tonight: Paint night");
});
