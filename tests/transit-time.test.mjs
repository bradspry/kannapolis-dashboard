// Node 22+, independent of the browser and its host time zone.
import test from "node:test";
import assert from "node:assert/strict";
import { holidays, serviceStatus, upcomingHoliday, shuttleStatus, nextAt, clock } from "../site/js/transit-time.js";

const hours = { weekday: ["05:30", "20:30"], weekend: ["08:30", "20:30"] };
const sh = { hours: ["17:00", "22:00"], season: ["2026-04-03", "2026-12-19"], days: [5, 6], every_minutes: 15 };
const timetable = (...trips) => ({
  routes: [{ name: "Red" }], stops: [{ name: "Bay" }, { name: "Market" }, { name: "Center" }], trips,
});
const departures = (t, iso) => nextAt(t, 0, new Date(iso)).map(d => d.at);

test("Rider's start and close are Eastern, on both sides of daylight saving", () => {
  for (const [iso, expected] of [
    ["2026-12-16T10:29:59Z", false], ["2026-12-16T10:30:00Z", true],
    ["2026-12-17T01:29:59Z", true], ["2026-12-17T01:30:00Z", false],
    ["2026-03-08T12:29:59Z", false], ["2026-03-08T12:30:00Z", true],
    ["2026-11-01T13:29:59Z", false], ["2026-11-01T13:30:00Z", true],
  ]) assert.equal(serviceStatus(hours, new Date(iso)).running, expected, iso);
});

test("holiday calculations use the service date and preserve local next-day labels", () => {
  assert.equal(holidays(2026)["2026-11-26"], "Thanksgiving Day");
  assert.equal(holidays(2027)["2027-05-31"], "Memorial Day");
  assert.deepEqual(upcomingHoliday(new Date("2027-01-01T01:00Z")), { name: "New Year's Day", when: "tomorrow" });
  assert.equal(serviceStatus(hours, new Date("2027-01-01T01:00Z")).running, true);
  const closed = serviceStatus(hours, new Date("2027-01-01T13:00Z"));
  assert.equal(closed.running, false);
  assert.match(closed.text, /New Year's Day.*tomorrow at 8:30 AM/);
});

test("a reservation line can have weekday hours only", () => {
  assert.match(serviceStatus({ weekday: ["08:00", "16:00"] }, new Date("2026-12-19T20:00Z"),
    { line: true, label: "Bookings" }).text, /Bookings opens Monday, Dec 21 at 8:00 AM/);
});

test("the season's last shuttle can be running after midnight UTC", () => {
  assert.equal(shuttleStatus(sh, new Date("2026-12-20T02:59:59Z")).running, true);
  assert.equal(shuttleStatus(sh, new Date("2026-12-20T03:00Z")).short, "Season over; back in the spring");
  const next = shuttleStatus(sh, new Date("2026-04-03T20:59Z"));
  assert.equal(next.short, "Next today, 5:00 PM–10:00 PM");
  assert.equal(next.laterToday, true);
  assert.equal(shuttleStatus(sh, new Date("2026-04-03T03:59Z")).laterToday, false);
});

test("next departures use city time, not the viewer's day or time", () => {
  const t = timetable([0, "weekday", [0, 1], [355, 390]], [0, "weekend", [0, 2], [510, 522]]);
  assert.deepEqual(departures(t, "2026-12-16T10:55Z"), [355]);
  assert.deepEqual(departures(t, "2026-12-16T10:56Z"), []);
  assert.deepEqual(departures(t, "2026-12-19T13:28Z"), [510]);
  assert.deepEqual(departures(t, "2026-12-25T10:54Z"), []);
});

test("a loop can pick up at a stop twice, but never on final arrival", () => {
  const t = timetable([0, "weekday", [0, 1, 0, 2, 0], [660, 670, 690, 695, 705]]);
  assert.deepEqual(departures(t, "2026-12-16T15:00Z"), [660, 690]);
  assert.deepEqual(departures(t, "2026-12-16T16:15Z"), [690]);
  assert.deepEqual(departures(t, "2026-12-16T16:31Z"), []);
});

test("extended GTFS times belong to the preceding service day, not tonight", () => {
  const t = timetable([0, "weekday", [0, 1], [1455, 1480]]);
  assert.deepEqual(departures(t, "2026-12-19T04:45Z"), []);
  assert.deepEqual(departures(t, "2026-12-19T05:10Z"), [15]);
  assert.deepEqual(departures(t, "2026-12-19T05:16Z"), []);
  // The stop list explicitly covers today, not the rest of a service day.
  // Friday's early trip can be from Thursday even if Friday is a holiday.
  assert.deepEqual(departures(t, "2026-12-25T05:15Z"), [15]);
  assert.deepEqual(departures(t, "2026-12-26T05:15Z"), []);
  assert.equal(clock(1455), "12:15 AM");
});
