// No browser, network or real intervals. Each test imports an isolated weather state.
import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate as settle } from "node:timers/promises";
import { normalize } from "../site/js/weather.js";

const later = new Date(Date.now() + 3600_000).toISOString();
const saved = { id: "first", event: "Flood Watch", status: "Actual", expires: later };
const fresh = { id: "second", event: "Wind Advisory", status: "Actual", expires: later };
const goodPeriod = { startTime: new Date().toISOString(), temperature: 50, shortForecast: "Clear" };
const feed = (...messages) => ({ features: messages.map(properties => ({ properties })) });
const urls = { forecast: "daily", hourly: "hourly", alerts: "alerts", observation: "station" };
const names = state => state.alerts.map(a => a.event).sort();

async function run(t, alerts, prior = [], snapshot = {}) {
  const api = await import(`../site/js/weather.js?case=${encodeURIComponent(t.name)}`);
  const replies = {
    daily: { properties: { periods: [goodPeriod] } },
    hourly: { properties: { periods: [goodPeriod] } },
    station: { properties: null }, alerts,
  };
  let refresh;
  const before = { fetch, document: globalThis.document, setInterval };
  t.after(() => {
    globalThis.fetch = before.fetch;
    globalThis.setInterval = before.setInterval;
    if (before.document === undefined) delete globalThis.document;
    else globalThis.document = before.document;
  });
  globalThis.document = { hidden: false, addEventListener() {} };
  globalThis.setInterval = fn => { refresh = fn; return 1; };
  globalThis.fetch = async name => {
    assert.ok(Object.hasOwn(replies, name));
    const body = replies[name];
    return { ok: true, json: async () => body };
  };
  api.startWeather({ urls, snapshot: { forecast: [], hourly: [], ...snapshot, alerts: prior } });
  await settle();
  return { state: api.weather, refresh, replies };
}

test("loose or impossible expiry values are not a confirmed all-clear", () => {
  for (const stamp of ["0", "2026", "2026-11-01", "2026-11-01T00:00:00",
    "2026-02-30T00:00:00Z", "2026-12-31T24:00:00-05:00", "2026-13-01T00:00:00Z"]) {
    for (const field of ["expires", "ends"]) {
      const state = normalize({}, { alerts: [{ ...fresh, [field]: stamp }] }, "live");
      assert.equal(state.alertsCurrent, false, field + ": " + stamp);
    }
  }
});

test("valid zoned CAP cancellations still count as current and non-displayable", () => {
  for (const expires of ["2099-12-16T20:00:00-05:00", "2099-07-01T14:30:00-04:00",
    "2099-12-16T13:30:15.123Z", "2099-12-16T13:30:15+00:00"]) {
    const state = normalize({}, { alerts: [{ ...fresh, messageType: "Cancel", expires }] }, "live");
    assert.equal(state.alertsCurrent, true, expires);
    assert.deepEqual(state.alerts, []);
  }
});

test("a partial batch retains valid prior warnings until a complete response replaces them", async t => {
  const past = { ...saved, id: "old", event: "Expired Watch", expires: "2000-01-01T00:00:00Z" };
  const x = await run(t, feed(fresh, {}), [saved, past]);
  for (let i = 0; i < 2; i++) {
    assert.deepEqual(names(x.state()), [saved.event, fresh.event]);
    assert.equal(x.state().alertsCurrent, false);
    await x.refresh();
  }
  x.replies.alerts = feed();
  await x.refresh();
  assert.equal(x.state().alertsCurrent, true);
  assert.deepEqual(names(x.state()), []);
});

test("an earlier response resolving last cannot erase a newer warning", async t => {
  let finish;
  const delayed = new Promise(resolve => { finish = resolve; });
  const x = await run(t, delayed);
  x.replies.alerts = feed(fresh);
  try {
    await x.refresh();
    assert.deepEqual(names(x.state()), [fresh.event]);
  } finally {
    finish(feed());
    await settle();
  }
  assert.deepEqual(names(x.state()), [fresh.event]);
  assert.equal(x.state().alertsCurrent, true);
});

test("a null forecast or hourly period cannot suppress the independent warning", async t => {
  const x = await run(t, feed());
  x.replies.alerts = feed(fresh);
  x.replies.daily.properties.periods = [null, goodPeriod];
  x.replies.hourly.properties.periods = [goodPeriod, null];
  await x.refresh();
  assert.deepEqual(names(x.state()), [fresh.event]);
  assert.equal(x.state().alertsCurrent, true);
  assert.equal(x.state().periods.length, 1);
  assert.equal(x.state().hourly.length, 1);
});

test("bad descriptive fields cannot suppress the independent warning", async t => {
  const malformed = { ...saved, description: 12, instruction: 50 };
  const x = await run(t, feed(malformed, fresh));
  assert.ok(names(x.state()).includes(fresh.event));
  for (const a of x.state().alerts) {
    assert.equal(typeof (a.description ?? ""), "string");
    assert.equal(typeof (a.instruction ?? ""), "string");
  }
  assert.equal(x.state().alertsCurrent, false);
});

test("a partial result respects explicit cancellation references without dropping unrelated warnings", async t => {
  const cancel = { ...saved, id: "cancel", messageType: "Cancel", references: [{ identifier: saved.id }] };
  const x = await run(t, feed(cancel, {}), [saved, fresh]);
  assert.deepEqual(names(x.state()), [fresh.event]);
  assert.equal(x.state().alertsCurrent, false);
});

test("a malformed time cannot retire a saved active message", async t => {
  const x = await run(t, feed({ ...fresh, expires: "0" }), [saved]);
  assert.deepEqual(names(x.state()), [saved.event]);
  assert.equal(x.state().alertsCurrent, false);
  x.replies.alerts = feed({ ...fresh, messageType: "Cancel" });
  await x.refresh();
  assert.deepEqual(names(x.state()), []);
  assert.equal(x.state().alertsCurrent, true);
});

test("a partial update supersedes its referenced message, not unrelated alerts", async t => {
  const update = { ...fresh, id: "third", event: "Flood Warning", messageType: "Update",
    references: [{ identifier: saved.id }] };
  const x = await run(t, feed(update, null), [saved, fresh]);
  assert.deepEqual(names(x.state()), [update.event, fresh.event]);
  x.replies.alerts = feed({ ...update, headline: "Updated forecast" }, null);
  await x.refresh();
  assert.deepEqual(names(x.state()), [update.event, fresh.event]);
  assert.equal(x.state().alerts[0].headline, "Updated forecast");
});

test("an unreadable forecast leaves saved periods available beside a fresh warning", async t => {
  const x = await run(t, feed(), [], { forecast: [goodPeriod], hourly: [goodPeriod] });
  x.replies.alerts = feed(fresh);
  x.replies.daily.properties.periods = [null];
  x.replies.hourly.properties.periods = [null];
  await x.refresh();
  assert.equal(x.state().alertsCurrent, true);
  assert.deepEqual(names(x.state()), [fresh.event]);
  assert.equal(x.state().current?.temp, goodPeriod.temperature);
});
