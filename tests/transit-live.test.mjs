// Independent Rider feed requests: ordinary decoded objects delivered in a
// chosen order. No map, web requests, real clock delays, or external packages.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const flush = () => new Promise(resolve => setImmediate(resolve));
const vehicle = id => ({ vehicles: id ? [{ id, lat: 35.5, lon: -80.61 }] : [] });
const notice = header => ({ alerts: header ? [{ header }] : [] });
let scenario = 0;

function temporary(t, name, value) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
}

async function setup(t) {
  const requests = { vehicles: [], alerts: [] };
  let tick, visible;
  temporary(t, "location", { search: "", protocol: "https:", hostname: "example.org" });
  temporary(t, "document", {
    hidden: false,
    addEventListener: (name, fn) => { assert.equal(name, "visibilitychange"); visible = fn; },
  });
  t.mock.method(globalThis, "fetch", key => new Promise(resolve => requests[key].push(resolve)));
  t.mock.method(globalThis, "setInterval", (fn, ms) => { assert.equal(ms, 30000); tick = fn; return 1; });
  const hooks = registerHooks({
    resolve(name, context, next) {
      if (name === "maplibre-gl") return { url: "data:text/javascript,export default {}", shortCircuit: true };
      if (name === "../gtfsrt.js") return {
        url: "data:text/javascript,export const fetchFeed = key => fetch(key);", shortCircuit: true,
      };
      return next(name, context);
    },
  });
  t.after(() => hooks.deregister());
  const live = await import(`../site/js/sections/transit.js?live=${++scenario}`);
  const transit = { rider: { links: { tracker: "tracker" }, realtime: { vehicles: "vehicles", alerts: "alerts" } } };
  live.startLive(transit);
  live.startLive(transit);
  assert.equal(requests.vehicles.length, 1);
  assert.equal(requests.alerts.length, 1);
  return { requests, state: live.liveState(), tick, visible, ...live };
}

test("a delayed vehicle request does not delay an alert or erase a later vehicle", async t => {
  const { requests, state, tick, busCount, onLive } = await setup(t);
  let draws = 0;
  const unsubscribe = onLive(() => { draws++; });
  requests.alerts[0](notice("Detour"));
  await flush();
  assert.equal(state.alerts[0]?.header, "Detour");
  assert.equal(busCount(), null);
  assert.equal(draws, 1);
  unsubscribe();
  tick();
  requests.vehicles[1](vehicle("now"));
  await flush();
  requests.vehicles[0](vehicle(""));
  await flush();
  assert.equal(state.vehicles[0].id, "now");
  assert.equal(draws, 1);
});

test("a slow alert feed cannot stall vehicle updates or replace newer alerts", async t => {
  const { requests, state, tick, busCount } = await setup(t);
  requests.vehicles[0](vehicle("ready"));
  await flush();
  assert.equal(busCount(), 1);
  for (let i = 0; i < 4; i++) tick();
  assert.equal(requests.vehicles.length, 5);
  assert.equal(requests.alerts.length, 2);
  requests.alerts[1](notice("New detour"));
  requests.vehicles[4](vehicle(""));
  await flush();
  requests.alerts[0](notice(""));
  await flush();
  assert.equal(state.alerts[0].header, "New detour");
  assert.equal(busCount(), 0);
});

test("failed requests do not supersede pending valid observations; a fresh empty feed does", async t => {
  const { requests, state, tick, busCount } = await setup(t);
  for (let i = 0; i < 4; i++) tick();
  requests.vehicles[4](null);
  requests.alerts[1](null);
  await flush();
  requests.vehicles[0](vehicle("valid"));
  requests.alerts[0](notice("Update"));
  await flush();
  assert.equal(state.alerts[0].header, "Update");
  assert.equal(busCount(), 1);
  for (let i = 0; i < 4; i++) tick();
  requests.vehicles[8](vehicle(""));
  requests.alerts[2](notice(""));
  await flush();
  assert.deepEqual(state.alerts, []);
  assert.equal(busCount(), 0);
});

test("an older feed snapshot served on a later tick does not erase a newer alert", async t => {
  const { requests, state, tick } = await setup(t);
  requests.alerts[0]({ ...notice("Updated"), timestamp: 1700000090 });
  requests.vehicles[0](null);
  await flush();
  for (let i = 0; i < 4; i++) tick();
  requests.alerts[1]({ ...notice(""), timestamp: 1700000030 });
  requests.vehicles[4](null);
  await flush();
  assert.equal(state.alerts[0]?.header, "Updated");
});

test("position age comes from the measurement, with feed time as a fallback", async t => {
  const now = 1800000000;
  t.mock.method(Date, "now", () => now * 1000);
  const { requests, state, busCount } = await setup(t);
  const bus = vehicle("fallback").vehicles[0];
  requests.vehicles[0]({ timestamp: now - 1, vehicles: [
    { ...bus, id: "old", timestamp: now - 91 },
    { ...bus, id: "limit", timestamp: now - 90 },
    bus,
  ] });
  requests.alerts[0](notice("Board downtown"));
  await flush();
  assert.equal(busCount(), 2);
  assert.deepEqual(state.vehicles.map(v => v.id), ["limit", "fallback"]);
  assert.equal(state.at.getTime(), (now - 1) * 1000);
  assert.equal(state.alerts[0].header, "Board downtown");
});

test("a tab returning after an outage retires old positions before a new response", async t => {
  let now = 1800000000;
  t.mock.method(Date, "now", () => now * 1000);
  const { requests, state, busCount, tick, visible } = await setup(t);
  requests.vehicles[0]({ ...vehicle("before"), timestamp: now });
  requests.alerts[0](null);
  await flush();
  now += 90;
  tick();
  requests.vehicles[1](null);
  await flush();
  assert.equal(busCount(), 1);
  document.hidden = true;
  now += 120;
  tick();
  document.hidden = false;
  visible();
  assert.equal(busCount(), 0);
  assert.equal(state.at, null);
  requests.vehicles[2]({ ...vehicle("after"), timestamp: now });
  await flush();
  assert.equal(state.vehicles[0].id, "after");
});

test("a replayed snapshot cannot replace newer measurements or renew an expired position", async t => {
  let now = 1800000000;
  t.mock.method(Date, "now", () => now * 1000);
  const { requests, state, busCount, tick } = await setup(t);
  requests.vehicles[0]({ ...vehicle("current"), timestamp: now });
  requests.alerts[0](null);
  await flush();
  now += 30;
  tick();
  requests.vehicles[1]({ ...vehicle("older"), timestamp: now - 60 });
  await flush();
  assert.equal(state.vehicles[0].id, "current");
  now += 90;
  tick();
  requests.vehicles[2]({ ...vehicle("current"), timestamp: now - 120 });
  await flush();
  assert.equal(busCount(), 0);
  assert.equal(state.at, null);
});
