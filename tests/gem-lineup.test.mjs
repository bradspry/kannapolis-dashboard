// Only a local stub for the countdown, never a browser or external request.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.location = { search: "" };
const { gemLineup, countdown, whenText, renderGem } = await import("../site/js/sections/gem.js");
delete globalThis.location;

const NativeDate = Date;
function clock(t, iso) {
  let now = NativeDate.parse(iso);
  globalThis.Date = class extends NativeDate {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
  };
  t.after(() => { globalThis.Date = NativeDate; });
  return (stamp) => { now = NativeDate.parse(stamp); };
}

const current = { title: "Feature", start: "2026-12-03", end: "2026-12-16", rating: "PG" };
const opening = { title: "Premiere", start: "2026-12-17", end: "2027-01-06", rating: "G", countdown: true };

test("unknown date text is not evidence a film is already playing", t => {
  clock(t, "2026-12-16T12:00:00");
  const unknown = { ...opening, start: null, end: null, dates: "Coming in January" };
  assert.equal(gemLineup({ films: [unknown, current] }).now, current);
  assert.equal(gemLineup({ films: [unknown] }).now, null);
  assert.deepEqual(gemLineup({ films: [unknown] }).next, [unknown]);
  const fallback = { ...unknown, dates: null }; // explicitly supplied by the Now-Playing page
  assert.equal(gemLineup({ films: [fallback, unknown] }).now, fallback);
});

test("a film with no known end date cannot throw while formatting the listing", t => {
  clock(t, "2026-12-16T12:00:00");
  assert.equal(whenText({ ...current, end: null }), "");
});

function localDOM(t) {
  const old = { Node: globalThis.Node, document: globalThis.document, setInterval, clearInterval };
  t.after(() => {
    for (const [k, v] of Object.entries(old)) {
      if (v === undefined) delete globalThis[k];
      else globalThis[k] = v;
    }
  });
  const timers = new Set();
  globalThis.Node = class {
    isConnected = true;
    dataset = {};
    children = [];
    append(child) { this.children.push(child); }
    replaceChildren(...children) { this.children = children; }
    setAttribute() {}
    remove() { this.isConnected = false; }
    all() { return [this, ...this.children.flatMap(c => c instanceof Node ? c.all() : [])]; }
  };
  const root = new Node();
  globalThis.document = { head: new Node(), createElement: () => new Node(), createTextNode: String, getElementById: () => root };
  globalThis.setInterval = fn => { timers.add(fn); return fn; };
  globalThis.clearInterval = fn => timers.delete(fn);
  return { root, timers, tick() { for (const fn of [...timers]) fn(); } };
}

test("both ordinary and special listings print just the known start when the end is missing", t => {
  clock(t, "2026-12-16T12:00:00");
  const { root } = localDOM(t);
  const movie = { ...opening, countdown: false, end: null };
  const full = { ...opening, countdown: false };
  renderGem({ films: [movie, full, { ...movie, dates: "Coming soon", start: null }, { ...movie, title: "Matinee" }],
    prices: [], online_fee: "", good_to_know: [], phones: {}, support: {} });
  const lines = root.all().filter(el => el.className === "gem-when").map(el => el.children.join(""));
  assert.deepEqual(lines, ["Dec 17", "Dec 17–Jan 6 · Starts Dec 17 (in 1 day)", "Coming soon", "Dec 17"]);
});

test("the timer and its box retire on the first tick at opening, not before", t => {
  const set = clock(t, "2026-12-16T23:59:58");
  const { timers, tick } = localDOM(t);
  const gem = { films: [opening] };
  const box = countdown(gem);
  assert.ok(box);
  assert.equal(timers.size, 1);
  set("2026-12-16T23:59:59.999");
  tick();
  assert.equal(timers.size, 1);
  assert.equal(box.isConnected, true);
  assert.deepEqual(box.all().filter(n => n.className === "gem-cd-n").map(n => n.textContent), ["00", "00", "00", "01"]);
  set("2026-12-17T00:00:00");
  tick();
  assert.equal(timers.size, 0);
  assert.equal(box.isConnected, false);
  assert.equal(countdown(gem), null);
});

test("unmount before opening still retires the interval", t => {
  clock(t, "2026-12-16T12:00:00");
  const { timers, tick } = localDOM(t);
  countdown({ films: [opening] }).remove();
  tick();
  assert.equal(timers.size, 0);
});

test("if the first tick is already due, no detached box can be mounted later", t => {
  clock(t, "2026-12-16T23:59:59.999");
  const { timers } = localDOM(t);
  Date.now = () => NativeDate.parse("2026-12-17T00:00:00");
  assert.equal(countdown({ films: [opening] }), null);
  assert.equal(timers.size, 0);
});
