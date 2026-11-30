// When the legislatures meet (etl/build_sessions.py): the NC General Assembly's session days (its Legislative Calendar),
// the U.S. Senate's next convening (senate.gov's floor schedule) and the U.S. House's bills for the week (docs.house.gov).
// A status line for the State and Federal widgets: "In session today · convenes 12 PM" with the live streams, or when
// they meet next.
import { h } from "../ui.js";

const ymd = (d) => d.toLocaleDateString("en-CA");
const at = (date, time) => new Date(`${date}T${time || "12:00"}`);
const clock = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
const day = (date, now) => {
  const n = Math.round((new Date(`${date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
  return n === 0 ? "today" : n === 1 ? "tomorrow" : new Date(`${date}T12:00`).toLocaleDateString("en-US", n < 7 ? { weekday: "long" } : { weekday: "short", month: "short", day: "numeric" });
};
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

/** The NC General Assembly: today's session (both chambers) or the next one. */
export function ncSession(S, now = new Date()) {
  const list = (S?.nc || []).filter((e) => e.date >= ymd(now)).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
  if (!list.length) return null;
  const date = list[0].date, evs = list.filter((e) => e.date === date);
  const start = at(date, evs[0].time);
  return { date, today: date === ymd(now), started: now >= start, start, chambers: evs.map((e) => e.chamber), streams: evs.filter((e) => e.stream) };
}

export function usSenate(S, now = new Date()) {
  const s = S?.us_senate;
  if (!s || s.date < ymd(now)) return null;
  const start = at(s.date, s.time);
  return { ...s, today: s.date === ymd(now), started: now >= start, start };
}

/** The House's floor bills, for the current week only (the file names the Monday it covers). */
export function usHouse(S, now = new Date()) {
  const w = S?.us_house;
  if (!w?.week || !w.bills?.length) return null;
  const days = (now - new Date(`${w.week}T00:00`)) / 864e5;
  return days > -3 && days < 7 ? w : null;
}

function line(cls, live, text, buttons) {
  return h("div", { class: `ss-line${live ? " on" : ""} ${cls || ""}`.trim() }, h("span", { class: "ss-dot", "aria-hidden": "true" }, live ? "●" : "○"),
    h("span", { class: "ss-text" }, text), buttons?.length ? h("span", { class: "ss-btns" }, buttons) : null);
}

/** "● NC House & Senate in session today · convened 12 PM  [House ▶] [Senate ▶]" */
export function ncLine(S, { compact = false, now = new Date() } = {}) {
  const n = ncSession(S, now);
  if (!n) return line("", false, "NC General Assembly: no session on the calendar yet", [ext(S?.nc_calendar || "https://www.ncleg.gov/LegislativeCalendar", "Calendar ↗")]);
  const who = n.chambers.length > 1 ? "NC House & Senate" : `NC ${n.chambers[0]}`;
  const text = n.today ? (compact ? `In session today · ${clock(n.start)}` : `${who} in session today · ${n.started ? "convened" : "convenes"} ${clock(n.start)}`)
    : `${compact ? "Next session" : `${who} meet`} ${day(n.date, now)} at ${clock(n.start)}`;
  const btns = n.today ? n.streams.map((e) => ext(e.stream, compact ? `▶ ${e.chamber}` : `▶ Watch the ${e.chamber} ↗`, "pill-btn compact")) : [];
  return line("", n.today, text, btns);
}

export function senateLine(S, { compact = false, now = new Date() } = {}) {
  const s = usSenate(S, now);
  if (!s) return null;
  const text = s.today ? (compact ? `In session today · ${clock(s.start)}` : `Senate in session today · ${s.started ? "convened" : "convenes"} ${clock(s.start)}`)
    : `${compact ? "Next session" : "Senate meets"} ${day(s.date, now)}${s.time ? ` at ${clock(s.start)}` : ""}`;
  return line("", s.today, text, s.today ? [ext(s.webcast, compact ? "▶ Watch" : "▶ Floor webcast ↗", "pill-btn compact")] : []);
}

export function houseLine(S, { compact = false, now = new Date() } = {}) {
  const w = usHouse(S, now);
  if (!w) return null;
  return line("", true, `${compact ? "Floor this week" : "House floor this week"}: ${w.bills.length} bill${w.bills.length === 1 ? "" : "s"}`, [ext(w.live, compact ? "▶ Live" : "▶ House live ↗", "pill-btn compact")]);
}

/** The House's bills for the week, for its window. */
export function houseBills(S) {
  const w = usHouse(S);
  if (!w) return null;
  return h("section", { class: "card" }, h("h3", {}, `On the House floor, week of ${new Date(`${w.week}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}`),
    h("ul", { class: "ss-bills", role: "list" }, w.bills.map((b) => h("li", {}, h("b", {}, b.num), " ", b.url ? ext(b.url, b.title) : b.title))),
    h("p", { class: "tile-meta" }, "Bills the House may take up this week, from its ", ext(w.source, "floor schedule"), ". Each links to its text."));
}
