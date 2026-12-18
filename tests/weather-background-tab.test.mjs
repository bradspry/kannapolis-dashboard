// Node 22+: a page opened in a background tab asks NWS when it's shown. The endpoints are in-memory replies, never real URLs.
import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";

const meta = {
  urls: { forecast: "forecast", hourly: "hourly", observation: "station", alerts: "alerts" },
  snapshot: { forecast: [], hourly: [], alerts: [] },
};

async function start(t, { hidden, down = false }) {
  const api = await import(`../site/js/weather.js?test=${encodeURIComponent(t.name)}`);
  const before = { fetch, document: globalThis.document, setInterval, warn: console.warn, now: Date.now };
  t.after(() => {
    globalThis.fetch = before.fetch;
    globalThis.document = before.document;
    globalThis.setInterval = before.setInterval;
    console.warn = before.warn;
    Date.now = before.now;
  });
  const page = { asked: 0, now: before.now(), shown: null };
  Date.now = () => page.now;
  globalThis.document = { hidden, addEventListener: (type, fn) => { if (type === "visibilitychange") page.shown = fn; } };
  globalThis.setInterval = () => 0;
  console.warn = () => {};
  globalThis.fetch = async (url) => {
    page.asked++;
    if (down) throw new Error("Unavailable");
    const periods = [{ startTime: "2026-12-16T12:00:00-05:00", temperature: 50, shortForecast: "Sunny", isDaytime: true }];
    return { ok: true, json: async () => url === "alerts" ? { features: [] } : { properties: { periods } } };
  };
  api.startWeather(meta);
  await settle();
  page.show = async () => { document.hidden = false; page.shown(); await settle(); };
  page.state = api.weather;
  return page;
}

test("a page that starts hidden asks NWS when it is first shown", async (t) => {
  const page = await start(t, { hidden: true });
  assert.equal(page.asked, 0);
  await page.show();
  assert.ok(page.asked > 0);
  assert.equal(page.state().source, "live");
});

test("while NWS is down, showing the tab asks again at most once a minute", async (t) => {
  const page = await start(t, { hidden: false, down: true });
  const first = page.asked;
  assert.ok(first > 0);
  assert.equal(page.state().source, "snapshot");
  page.now += 30e3;
  await page.show();
  assert.equal(page.asked, first);
  page.now += 31e3;
  await page.show();
  assert.ok(page.asked > first);
});
