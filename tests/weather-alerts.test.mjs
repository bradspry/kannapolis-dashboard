// Node 22+; the four weather endpoints are in-memory replies, never real URLs.
import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";

const later = new Date(Date.now() + 3600000).toISOString();
const warning = { event: "Flood Watch", status: "Actual", expires: later };
const meta = {
  urls: { forecast: "forecast", hourly: "hourly", observation: "station", alerts: "alerts" },
  snapshot: { forecast: [], hourly: [], alerts: [] },
};

async function start(t, alerts, { saved = [], missingForecast = false } = {}) {
  const api = await import(`../site/js/weather.js?test=${encodeURIComponent(t.name)}`);
  const before = { fetch, document: globalThis.document, setInterval, warn: console.warn };
  t.after(() => {
    globalThis.fetch = before.fetch;
    globalThis.document = before.document;
    globalThis.setInterval = before.setInterval;
    console.warn = before.warn;
  });
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.setInterval = () => 0;
  console.warn = () => {};
  globalThis.fetch = async url => {
    if ((url === "alerts" && !alerts) || (url === "forecast" && missingForecast)) throw new Error("Unavailable");
    return { ok: true, json: async () => url === "alerts" ? alerts : { properties: { periods: [] } } };
  };
  api.startWeather({ ...meta, snapshot: { ...meta.snapshot, alerts: saved } });
  await settle();
  return api.weather();
}

test("a saved empty list is not a current all-clear", async () => {
  const { normalize } = await import("../site/js/weather.js");
  assert.equal(normalize(meta, meta.snapshot, "snapshot").alertsCurrent, false);
});

test("a successful empty live response is a current all-clear", async t => {
  const state = await start(t, { features: [] }, { saved: [warning] });
  assert.equal(state.alertsCurrent, true);
  assert.deepEqual(state.alerts, []);
});

test("an unavailable endpoint cannot imply all-clear", async t => {
  const state = await start(t, null, { saved: [warning] });
  assert.equal(state.alertsCurrent, false);
  assert.equal(state.alerts[0]?.event, warning.event);
});

test("a response missing the features field is not an empty list", async t => {
  const state = await start(t, {});
  assert.equal(state.alertsCurrent, false);
});

test("a failed forecast request cannot suppress a live warning", async t => {
  const state = await start(t, { features: [{ properties: warning }] }, { missingForecast: true });
  assert.equal(state.alertsCurrent, true);
  assert.equal(state.alerts[0]?.event, warning.event);
});

test("cached alerts cannot outlive CAP expiry even if the expected event lasts longer", async t => {
  const stale = { ...warning, expires: "2000-01-01T00:00:00Z", ends: later };
  const state = await start(t, null, { saved: [stale] });
  assert.deepEqual(state.alerts, []);
  assert.equal(state.alertsCurrent, false);
});

test("a valid Cancel beside a live warning does not mark that warning as saved", async t => {
  const canceled = { ...warning, event: "Winter Storm Watch", messageType: "Cancel" };
  const state = await start(t, { features: [{ properties: warning }, { properties: canceled }] });
  assert.equal(state.alertsCurrent, true);
  assert.deepEqual(state.alerts.map(a => a.event), [warning.event]);
});

test("a well-formed Test-only feed is current, but its message is not an active warning", async t => {
  const state = await start(t, { features: [{ properties: { ...warning, status: "Test" } }] });
  assert.equal(state.alertsCurrent, true);
  assert.deepEqual(state.alerts, []);
});

test("other excluded messages and already expired events do not imply a broken feed", async () => {
  const { normalize } = await import("../site/js/weather.js");
  const past = "2000-01-01T00:00:00Z";
  for (const excluded of [{ messageType: "Ack" }, { messageType: "Error" }, { status: "Exercise" },
    { expires: past, ends: later }, { ends: past, expires: later }]) {
    const state = normalize(meta, { alerts: [{ ...warning, ...excluded }] }, "live");
    assert.equal(state.alertsCurrent, true);
    assert.deepEqual(state.alerts, []);
  }
});

test("a missing or unreadable message is not a verified all-clear", async () => {
  const { normalize } = await import("../site/js/weather.js");
  for (const bad of [null, {}, { ...warning, event: "   " }, { ...warning, expires: "not dated" },
    { ...warning, ends: "not dated" }, { ...warning, status: "Unknown" }]) {
    const state = normalize(meta, { alerts: [bad] }, "live");
    assert.equal(state.alertsCurrent, false);
    assert.deepEqual(state.alerts, []);
  }
});

test("keep the usable message from a structurally incomplete response", async t => {
  const state = await start(t, { features: [{ properties: warning }, {}] });
  assert.equal(state.alertsCurrent, false);
  assert.deepEqual(state.alerts.map(a => a.event), [warning.event]);
});
