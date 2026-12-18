// Only a local stub for the countdown, never a browser or external request.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.location = { search: "" };
const { gemLineup, countdown, whenText, renderGem, buildGemTile } = await import("../site/js/sections/gem.js");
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
  const old = { Node: globalThis.Node, document: globalThis.document, setInterval, clearInterval, setTimeout };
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
    writes = 0;
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; this.writes++; }
    get lastElementChild() { return this.children.findLast(c => c instanceof Node); }
    get text() { return this.children.map(c => c instanceof Node ? c.text : c).join(" "); }
    setAttribute() {}
    remove() { this.isConnected = false; }
    all() { return [this, ...this.children.flatMap(c => c instanceof Node ? c.all() : [])]; }
  };
  const root = new Node();
  globalThis.document = { head: new Node(), createElement: () => new Node(), createTextNode: String, getElementById: () => root };
  globalThis.setInterval = fn => { timers.add(fn); return fn; };
  globalThis.clearInterval = fn => timers.delete(fn);
  globalThis.setTimeout = (fn, ms) => {
    assert.ok(ms > 0 && ms <= 60000);
    const due = Date.now() + ms;
    const once = () => {
      if (Date.now() < due) return;
      timers.delete(once);
      fn();
    };
    once.delay = ms;
    timers.add(once);
    return once;
  };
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

test("a known upcoming start is useful on Home even without an end date", t => {
  clock(t, "2026-12-16T12:00:00");
  assert.equal(whenText({ ...opening, end: null }), "Starts Dec 17 (in 1 day)");
});

test("a mounted countdown refreshes the lineup once at opening", t => {
  const set = clock(t, "2026-12-16T23:59:59");
  const { timers, tick } = localDOM(t);
  const later = { ...opening, start: "2027-01-07", end: null, title: "Next", countdown: false };
  const gem = { films: [current, opening, later] };
  const changes = [];
  countdown(gem, { mini: true, onOpen: () => changes.push(gemLineup(gem)) });
  assert.deepEqual(changes, []);
  set("2026-12-17T00:00:00");
  tick();
  tick();
  assert.deepEqual(changes, [{ now: opening, next: [later], specials: [] }]);
  assert.equal(timers.size, 0);
});

test("unmount and an already-due first tick never refresh a detached tile", t => {
  const set = clock(t, "2026-12-16T23:59:59");
  const { timers, tick } = localDOM(t);
  const gem = { films: [opening] };
  const onOpen = () => assert.fail("unexpected refresh");
  countdown(gem, { onOpen }).remove();
  set("2026-12-17T00:00:00");
  tick();
  set("2026-12-16T23:59:59.999");
  Date.now = () => NativeDate.parse("2026-12-17T00:00:00");
  assert.equal(countdown(gem, { onOpen }), null);
  assert.equal(timers.size, 0);
});

// Run the compact tile through the last millisecond. Advance the clock on
// a selected read during construction rather than only between timer ticks.
function checkCrossing(at, crossOn, timers, tick) {
  const old = Date;
  let reads = 0, now = at - 1;
  function read() {
    const stamp = now;
    if (++reads === crossOn) now = at;
    return stamp;
  }
  try {
    globalThis.Date = class extends NativeDate {
      constructor(...args) { super(...(args.length ? args : [read()])); }
      static now() { return read(); }
    };
    const tile = buildGemTile(schedule, "s", new Node());
    now = at + 1;
    tick();
    assert.doesNotMatch(tile.text, /Feature/);
    assert.match(tile.text, /Premiere/);
    assert.equal(timers.size, 0);
  } finally { globalThis.Date = old; }
}

const laterFilm = { title: "Coming next", start: "2027-01-07", rating: "PG" };
const schedule = { films: [current, opening, laterFilm], prices: [], online_fee: "", good_to_know: [],
  phones: { movie_info: "555-0101" }, support: {} };

for (const size of ["s", "m", "l", "xl", "detail"]) {
  test("a mounted " + size + " view updates its actual listings at opening", t => {
    const set = clock(t, "2026-12-16T23:59:58");
    const { root, timers, tick } = localDOM(t);
    const view = size === "detail" ? root : buildGemTile(schedule, size, new Node());
    if (size === "detail") renderGem(schedule);
    assert.match(view.text, /Feature/);
    if (size === "s") assert.equal([...timers][0].delay, 2000);
    const boxes = () => view.all().filter(n => n.className?.split(" ").includes("gem-cd"));
    assert.equal(boxes().length, size === "s" ? 0 : 1);
    set("2026-12-16T23:59:59.999");
    tick();
    assert.equal(view.writes, 1);
    set("2026-12-17T00:00:00");
    tick();
    tick();
    assert.doesNotMatch(view.text, /Feature/);
    assert.match(view.text, /Premiere/);
    assert.equal(boxes().length, 0);
    assert.equal(view.writes, 2);
    assert.equal(timers.size, 0);
    if (size === "s") {
      for (const crossOn of [1, 2, 3]) checkCrossing(Date.now(), crossOn, timers, tick);
    }
    if (size === "m") assert.match(view.text, /Coming soon.*Coming next/);
  });
}

test("the compact tile stops watching after unmount and never builds a hidden clock", t => {
  const set = clock(t, "2026-12-16T12:00:00");
  const { timers, tick } = localDOM(t);
  const tile = buildGemTile(schedule, "s", new Node());
  assert.equal(timers.size, 1);
  tile.remove();
  set("2026-12-17T00:00:00");
  tick();
  assert.equal(timers.size, 0);
  assert.equal(tile.writes, 1);
  assert.equal(document.head.children.length, 0);
});
