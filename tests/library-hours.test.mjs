import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

const hours = {
  mon: ["09:00", "20:00"], tue: ["09:00", "20:00"], wed: ["09:00", "20:00"], thu: ["09:00", "20:00"],
  fri: ["10:00", "18:00"], sat: ["10:00", "18:00"], sun: null,
};
const library = (...events) => ({
  kannapolis_branches: ["KAN", "AFT"], branches: { KAN: {hours}, AFT: {hours} }, events,
});
const holiday = {title: "ALL LIBRARIES CLOSED", closure: true, branch: null,
  start: "2026-12-24T08:00", end: "2026-12-28T17:00"};
const early = {title: "All branches close at 5pm", closure: true, branch: null,
  start: "2026-12-31T17:00", end: "2026-12-31T17:00"};

async function load(t) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "location");
  Object.defineProperty(globalThis, "location", {value: {search: "", protocol: "https:", hostname: "example.org"}, configurable: true});
  t.after(() => descriptor ? Object.defineProperty(globalThis, "location", descriptor) : delete globalThis.location);
  const hooks = registerHooks({
    resolve(name, context, next) {
      return ["maplibre-gl", "@observablehq/plot"].includes(name)
        ? { url: "data:text/javascript,export default {}", shortCircuit: true } : next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const lib = await import("../site/js/sections/library.js");
  const { pulses } = await import("../site/js/pulse.js");
  t.mock.timers.enable({apis: ["Date"]});
  return {...lib, pulse: data => pulses({library: data}).library, at: iso => t.mock.timers.setTime(Date.parse(iso))};
}

test("county-wide closure covers every branch on every affected date and the next opening", async t => {
  const { openStatus, pulse, closures, at } = await load(t);
  const lib = library(holiday);
  at("2026-12-24T02:00Z"); // late Wednesday in Kannapolis
  assert.equal(openStatus(lib, "KAN").text, "Closed · opens Tue 9 AM");
  assert.equal(pulse(lib), undefined);
  for (const date of [24, 25, 26, 27, 28]) {
    at(`2026-12-${date}T17:00Z`);
    for (const code of ["KAN", "AFT"]) assert.equal(openStatus(lib, code).open, false);
    assert.equal(pulse(lib)?.score, 55);
    assert.equal(closures(lib).length, 1);
  }
  at("2026-12-29T14:00Z");
  assert.equal(openStatus(lib, "KAN").open, true);
  assert.equal(closures(lib).length, 0);
});

test("the 5 pm early closing does not reopen the branch at 5 pm", async t => {
  const {openStatus, pulse, closures, at} = await load(t);
  const lib = library(early);
  at("2026-12-31T21:59Z");
  assert.deepEqual(openStatus(lib, "KAN"), {open: true, text: "Open until 5 PM"});
  for (const iso of ["2026-12-31T22:00Z", "2026-12-31T22:01Z", "2027-01-01T04:59Z"]) {
    at(iso);
    assert.equal(openStatus(lib, "KAN").open, false);
    assert.equal(closures(lib).length, 1);
    assert.match(pulse(lib).reason, /5 ?pm/i);
  }
  at("2027-01-01T05:00Z");
  assert.equal(closures(lib).length, 0);
});

test("a branch notice ending at midnight leaves the next date alone; closing late cannot extend hours", async t => {
  const {openStatus, at} = await load(t);
  const one = {...holiday, branch: "AFT", end: "2026-12-25T00:00"};
  const lib = library(one, {...early, title: "All branches close at 9pm"});
  at("2026-12-24T18:00Z");
  assert.equal(openStatus(lib, "AFT").open, false);
  assert.equal(openStatus(lib, "KAN").open, true);
  at("2026-12-25T18:00Z");
  assert.equal(openStatus(lib, "AFT").open, true);
  at("2027-01-01T01:30Z");
  assert.equal(openStatus(lib, "KAN").open, false);
});

test("program times, branch filters and day labels use the same NC date", async t => {
  const {upcoming, dayLabel, fmtTime, at} = await load(t);
  const event = {title: "Book club", branch: "KAN", start: "2026-07-02T18:00", end: "2026-07-02T19:00"};
  const data = library(event, {...event, branch: "CON"});
  at("2026-07-02T01:10Z");
  const [next] = upcoming(data, {local:true});
  assert.equal(dayLabel(next._s), "Tomorrow");
  assert.equal(fmtTime(next._s), "6 PM");
  at("2026-07-02T22:59Z");
  assert.equal(upcoming(data, {local:true}).length, 1);
  at("2026-07-02T23:00Z");
  assert.equal(upcoming(data).length, 0);
});

test("a local early close shortens only its branch and the earliest posted limit wins", async t => {
  const {openStatus, at} = await load(t);
  const aft = {...early, branch: "AFT", title: "Afton Ridge CLOSING AT 4:30 P.M."};
  for (const notices of [[early, aft], [aft, early]]) {
    const lib = library(...notices);
    at("2026-12-31T21:29Z");
    assert.deepEqual(openStatus(lib, "AFT"), {open:true, text:"Open until 4:30 PM"});
    at("2026-12-31T21:30Z");
    assert.equal(openStatus(lib, "AFT").open, false);
    assert.equal(openStatus(lib, "KAN").open, true);
  }
});

test("overlapping notices use the most restrictive local closure in either order", async t => {
  const {openStatus, pulse, at} = await load(t);
  at("2026-12-31T16:00Z");
  const closed = {...early, title: "All libraries closed", start: "2026-12-31T00:00", end: "2027-01-01T00:00"};
  const earlier = {...early, title: "All branches close at 3 PM"};
  for (const notices of [[early, closed], [closed, early], [earlier, early, closed]]) {
    const lib = library(...notices);
    assert.equal(openStatus(lib, "KAN").open, false);
    assert.equal(pulse(lib).reason, "Library closed today");
  }
  for (const notices of [[early, earlier], [earlier, early]]) {
    const lib = library({...closed, branch: "CON"}, ...notices);
    assert.equal(openStatus(lib, "KAN").text, "Open until 3 PM");
    assert.equal(pulse(lib).reason, earlier.title);
  }
});

test("closes early at is a cutoff for the named branch, not an all-day shutdown", async t => {
  const { openStatus, pulse, at } = await load(t);
  for (const title of ["KAN closes early at 5 PM", "Kannapolis closing EARLY AT 5 p.m.", "All libraries close early at 5PM"]) {
    const branch = title.startsWith("All") ? null : "KAN";
    const lib = library({ ...early, branch, title });
    at("2026-12-31T21:59Z");
    assert.deepEqual(openStatus(lib, "KAN"), {open: true, text: "Open until 5 PM"}, title);
    assert.equal(pulse(lib).reason, title);
    at("2026-12-31T22:00Z");
    assert.equal(openStatus(lib, "KAN").open, false);
    assert.equal(openStatus(lib, "AFT").open, !!branch);
  }
});

test("the Home program count includes a running session but retires it at its NC end minute", async t => {
  const { pulse, upcoming, at } = await load(t);
  const club = {title: "Book club", branch: "KAN", start: "2026-07-02T17:00", end: "2026-07-02T18:00"};
  const lib = library(club, { ...club, branch: "CON" }, { ...club, branch: "AFT", start: "2026-07-02T18:30", end: "2026-07-02T20:00" });
  for (const [when, n] of [["2026-07-02T21:59Z", 2], ["2026-07-02T22:00Z", 1], ["2026-07-03T00:00Z", 0]]) {
    at(when);
    assert.equal(upcoming(lib, { local: true }).length, n);
    if (n) assert.equal(pulse(lib)?.reason, n + (n === 1 ? " event" : " events") + " at the Kannapolis library today");
    else assert.equal(pulse(lib), undefined);
  }
});
