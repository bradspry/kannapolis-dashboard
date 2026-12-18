// Rider and West Avenue Express service calendars. Pure functions for use
// by both the dashboard tiles and the transportation schedule.
import { DAY, dateKey, kannapolisTime } from "./civic-time.js";

export const hm = (s) => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
export function clock(min) {
  const h24 = Math.floor(min / 60) % 24, m = min % 60;
  return `${h24 % 12 || 12}:${String(m).padStart(2, "0")} ${h24 < 12 ? "AM" : "PM"}`;
}
const weekday = (day) => new Date(day).getUTCDay();
const nthWeekday = (y, m, wd, n) => {
  const first = Date.UTC(y, m, 1);
  return first + ((wd - weekday(first) + 7) % 7 + (n - 1) * 7) * DAY;
};
const lastWeekday = (y, m, wd) => {
  const last = Date.UTC(y, m + 1, 0);
  return last - ((weekday(last) - wd + 7) % 7) * DAY;
};

/** Rider's six no-service holidays for a year, as { "YYYY-MM-DD": name }. */
export function holidays(y) {
  return {
    [dateKey(Date.UTC(y, 0, 1))]: "New Year's Day", [dateKey(lastWeekday(y, 4, 1))]: "Memorial Day",
    [dateKey(Date.UTC(y, 6, 4))]: "July 4th", [dateKey(nthWeekday(y, 8, 1, 1))]: "Labor Day",
    [dateKey(nthWeekday(y, 10, 4, 4))]: "Thanksgiving Day", [dateKey(Date.UTC(y, 11, 25))]: "Christmas Day",
  };
}
const holiday = (day) => holidays(new Date(day).getUTCFullYear())[dateKey(day)] || null;
export const holidayOn = (now) => holiday(kannapolisTime(now).day);
const svcOf = (day) => [0, 6].includes(weekday(day)) ? "weekend" : "weekday";
const dayName = (day, today) => day === today ? "today" : day === today + DAY ? "tomorrow"
  : new Date(day).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" });

/** Is a service with weekday/weekend hours (and Rider's holidays) running? { running, text, short }. */
export function serviceStatus(hours, now = new Date(), { holidaysOff = true, label = "Buses", line = false } = {}) {
  const { day, minute } = kannapolisTime(now);
  const today = holidaysOff ? holiday(day) : null;
  const [o, c] = (hours[svcOf(day)] || []).map(hm);
  if (!today && o != null && minute >= o && minute < c) return { running: true, text: line ? `${label} open until ${clock(c)}` : `${label} running now, until ${clock(c)}`, short: `Running until ${clock(c)}` };
  for (let i = 0; i < 8; i++) {
    const d = day + i * DAY;
    const hol = holidaysOff ? holiday(d) : null, [oo] = (hours[svcOf(d)] || []).map(hm);
    if (hol || oo == null || (i === 0 && minute >= oo)) continue;
    const when = `${dayName(d, day)} at ${clock(oo)}`;
    return { running: false, text: `${today ? `Closed today (${today}). ` : ""}${line ? `${label} opens ${when}` : `Next ${label.toLowerCase()} ${when}`}`, short: `${today ? today : "Not running"} · next ${when}`, holiday: today };
  }
  return { running: false, text: "No service scheduled", short: "No service scheduled" };
}

/** Next holiday within `days`, for a heads-up line. */
export function upcomingHoliday(now = new Date(), days = 10) {
  const { day } = kannapolisTime(now);
  for (let i = 1; i <= days; i++) {
    const d = day + i * DAY, name = holiday(d);
    if (name) return { name, when: dayName(d, day) };
  }
  return null;
}

/** West Avenue Express: running now / next run / off season. */
export function shuttleStatus(sh, now = new Date()) {
  const { day, minute } = kannapolisTime(now);
  const [o, c] = sh.hours.map(hm), [start, end] = sh.season.map(Date.parse);
  const isDay = (d) => sh.days.includes(weekday(d)) && d >= start && d <= end;
  if (isDay(day) && minute >= o && minute < c) return { running: true, text: `Running now, about every ${sh.every_minutes} minutes, until ${clock(c)}`, short: `Running until ${clock(c)}` };
  // At most one week to the next operating day, even in the off-season.
  const first = Math.max(start, day + (minute >= o ? DAY : 0));
  for (let d = first; d <= end && d < first + 7 * DAY; d += DAY) {
    if (!isDay(d)) continue;
    const when = `${dayName(d, day)}, ${clock(o)}–${clock(c)}`;
    return { running: false, laterToday: d === day, text: `Next: ${when}`, short: `Next ${when}` };
  }
  return { running: false, text: `Season over (it ran ${fmtDate(sh.season[0])}–${fmtDate(sh.season[1])}); watch for its return in the spring`, short: "Season over; back in the spring", off: true };
}
export const fmtDate = (s) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/** Next departures on today's local calendar. A trip may serve a loop
 *  stop twice, and a service day's 24:15 is 00:15 on the following day. */
export function nextAt(t, stopIdx, now = new Date(), n = 4) {
  const { day, minute } = kannapolisTime(now);
  const out = [], services = new Map();
  for (const [ri, s, stops, times] of t.trips) {
    for (let i = stops.indexOf(stopIdx); i >= 0 && i < stops.length - 1; i = stops.indexOf(stopIdx, i + 1)) {
      const at = times[i] % 1440;
      if (at < minute) continue;
      const serviceDay = day - Math.floor(times[i] / 1440) * DAY;
      if (!services.has(serviceDay)) services.set(serviceDay, holiday(serviceDay) ? null : svcOf(serviceDay));
      if (s !== services.get(serviceDay)) continue;
      out.push({ route: t.routes[ri], at, toward: t.stops[stops[stops.length - 1]].name });
    }
  }
  return out.sort((a, b) => a.at - b.at).slice(0, n);
}
