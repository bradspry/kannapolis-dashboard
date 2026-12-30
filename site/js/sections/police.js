// Kannapolis Police: how to reach police first, things residents can do online, then crime
// statistics from KPD's quarterly reports in plain language.
import { h, contactButtons, segmentedBars, legend, dataTable, fill } from "../ui.js";
import { openWindow } from "../os.js";
import { part, gTile } from "../goldilocks.js";
import { VIZ } from "./clustertiles.js";
import { tokens } from "../theme.js";
import { pct } from "../format.js";

const QUARTER = { Q1: "Jan–Mar", Q2: "Apr–Jun", Q3: "Jul–Sep", Q4: "Oct–Dec" };
export const quarterLabel = (q) => { const [y, n] = q.split("-"); return `${QUARTER[n]} ${y}`; };
const tel = (n) => `tel:${n.replace(/[^0-9]/g, "")}`;

/** The two call buttons: 911 and the department's non-emergency line (police and fire). */
export function callButtons(dept, { compact = false } = {}) {
  const em = dept.phones.find((p) => p.kind === "emergency");
  const main = dept.phones.find((p) => p.kind === "main");
  return h("div", { class: `kpd-calls${compact ? " compact" : ""}` },
    h("a", { class: "kpd-call emergency", href: tel(em.number), "aria-label": `Call 911 for an emergency` },
      h("span", { class: "kpd-call-icon", "aria-hidden": "true" }, "🚨"),
      h("span", {}, h("b", {}, "Call 911"), h("small", {}, compact ? "Emergency" : em.note))),
    h("a", { class: "kpd-call", href: tel(main.number), "aria-label": `Call the ${dept.name} non-emergency line, ${main.number}` },
      h("span", { class: "kpd-call-icon", "aria-hidden": "true" }, "☎"),
      h("span", {}, h("b", {}, main.number), h("small", {}, compact ? main.label : main.note))));
}

/** Notices still open (e.g. a comment deadline). */
export function activeNotices(police) {
  const today = new Date().toISOString().slice(0, 10);
  return (police.notices || []).filter((n) => !n.until || n.until >= today);
}

export function noticeCard(n, { compact = false } = {}) {
  const until = n.until ? new Date(`${n.until}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" }) : null;
  return h("div", { class: `kpd-notice${compact ? " compact" : ""}` },
    h("b", {}, n.title), until ? h("span", { class: "kpd-due" }, `Through ${until}`) : null,
    compact ? null : h("p", {}, n.text),
    n.action ? h("a", { href: n.action.url, class: "kpd-notice-action" }, n.action.label) : null);
}

/** Serious-crime rows: each type with a bar per quarter. */
export function crimeRows(police, { limit = 99, quarters } = {}) {
  const t = tokens();
  const qs = quarters || police.quarters.map((q) => q.quarter);
  const latest = qs.at(-1);
  const types = [...new Set(police.crimes.map((c) => c.crime))]
    .map((name) => ({ name, by: Object.fromEntries(qs.map((q) => [q, police.crimes.find((c) => c.crime === name && c.quarter === q)?.count ?? 0])) }))
    .sort((a, b) => b.by[latest] - a.by[latest]).slice(0, limit);
  const max = Math.max(...types.flatMap((x) => qs.map((q) => x.by[q])), 1);
  const colors = qs.length > 1 ? [t.series[0], t.series[1]] : [t.series[0]];
  return h("ul", { class: "kpd-crimes", role: "list" }, types.map((x) => h("li", {},
    h("span", { class: "kpd-crime-name" }, x.name),
    h("span", { class: "kpd-crime-bars", "aria-hidden": "true" }, qs.map((q, i) =>
      h("span", { class: "kpd-bar", style: { width: `${(100 * x.by[q]) / max}%`, background: colors[i % colors.length] } }))),
    h("span", { class: "kpd-crime-vals" }, qs.map((q) => x.by[q]).join(" → ")),
    h("span", { class: "visually-hidden" }, qs.map((q) => `${quarterLabel(q)}: ${x.by[q]}`).join(", ")))));
}

// ---- Police Dispatch Calls, day by day (Dec. 28, 2026), from KPD's public dispatch (CAD) log (etl/build_policecalls.py) ----
// Named for what they are (Dec. 30, 2026: "make it Police Dispatch Calls"): dispatch records, officers' own stops included.
// Counts only: what the calls were about, never where (no addresses, no map), so no home is pointed to.
const AP_MONTH = ["Jan.", "Feb.", "March", "April", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const dayOf = (iso) => new Date(`${iso}T12:00:00`);
export const apDay = (iso) => { const d = dayOf(iso); return `${AP_MONTH[d.getMonth()]} ${d.getDate()}`; };
const weekday = (iso) => WEEKDAY[dayOf(iso).getDay()];
/** "yesterday", or the weekday and date when the newest day is older than that */
export function callsDayLabel(iso) {
  const y = new Date(); y.setDate(y.getDate() - 1);
  const ymd = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, "0")}-${String(y.getDate()).padStart(2, "0")}`;
  return iso === ymd ? `Yesterday, ${weekday(iso)}, ${apDay(iso)}` : `${weekday(iso)}, ${apDay(iso)}`;
}

export function policeCalls(pc) {
  const days = pc?.days || [];
  if (!days.length) return [];
  const t = tokens();
  const last = days.at(-1), week = days.slice(-7), recent = days.slice(-14);
  const sums = {};
  for (const d of week) for (const [g, n] of Object.entries(d.groups)) sums[g] = (sums[g] || 0) + n;
  const kinds = Object.entries(sums).sort((a, b) => b[1] - a[1]);
  const maxK = Math.max(...kinds.map((k) => k[1]), 1), maxD = Math.max(...recent.map((d) => d.total), 1);
  const sameMonth = week[0].date.slice(0, 7) === last.date.slice(0, 7);
  const span = week.length > 1 ? `${apDay(week[0].date)}–${sameMonth ? dayOf(last.date).getDate() : apDay(last.date)}` : apDay(last.date);
  return [
    h("div", { class: "grid kpd-callgrid", id: "police-calls" },
      h("figure", { class: "card" },
        h("figcaption", {}, h("h3", {}, "Dispatch calls each day"), h("p", { class: "sub" }, `The last ${recent.length} day${recent.length === 1 ? "" : "s"}.`)),
        h("ul", { class: "kpd-dcols", role: "list" }, recent.map((d, i) => h("li", { "data-last": i === recent.length - 1 ? "1" : null },
          h("span", { class: "kpd-dcol" }, h("b", {}, String(d.total)), h("i", { "aria-hidden": "true", style: { height: `calc((100% - 24px) * ${(d.total / maxD).toFixed(3)})` } })),
          h("span", { class: "kpd-dday" }, weekday(d.date).slice(0, 3), h("small", {}, apDay(d.date))))))),
      h("figure", { class: "card" },
        h("figcaption", {}, h("h3", {}, "What the dispatch calls were about"), h("p", { class: "sub" }, `${span}, all ${week.reduce((a, d) => a + d.total, 0)} dispatch calls by kind.`)),
        h("ul", { class: "kpd-crimes kpd-kinds", role: "list" }, kinds.map(([g, n]) => h("li", {},
          h("span", { class: "kpd-crime-name" }, g),
          h("span", { class: "kpd-crime-bars", "aria-hidden": "true" }, h("span", { class: "kpd-bar", style: { width: `${(100 * n) / maxK}%`, background: t.series[1] } })),
          h("span", { class: "kpd-crime-vals" }, String(n))))))),
    h("p", { class: "note" }, "From the ", h("a", { href: pc.source, target: "_blank", rel: "noopener" }, "Kannapolis Police dispatch log (CAD calls) ↗"),
      " on its Police to Citizen site. A dispatch call is a record of police work: calls from the public and stops officers make themselves, like traffic stops. It isn't a confirmed crime. Calls show up after a short delay, and the department leaves some out of its public log."),
  ];
}

/** The window, Goldilocks (Dec. 28, 2026: "I think it's time to Goldilocks Police"): parts, each a lead-in with one
 *  big fact and glance tiles with pictures; reaching police first, then the calls, things to do online, and crime.
 *  Each part keeps its full detail under its tiles. */
const PC = { call: "#1f4e8c", calls: "#2a6fb0", online: "#3d7cc9", crime: "#3d5a99" }; // one blue family

/** The chief, his portrait and how to reach him (Who Runs the City); a tap opens that window. */
function chiefTile(chief) {
  const body = h("div", { class: "tile-body pk-dir" },
    h("div", { class: "pk-dir-top" },
      chief.photo ? h("img", { class: "pk-dir-face", src: chief.photo, alt: chief.name, width: 96, height: 96, loading: "lazy", decoding: "async" }) : null,
      h("div", {}, h("small", {}, "Police Chief"), h("b", {}, chief.name), h("span", {}, "Kannapolis Police"))),
    h("ul", { class: "pk-dir-info kpd-chief-info" },
      chief.phone ? h("li", {}, h("span", { "aria-hidden": "true" }, "📞"), h("a", { href: tel(chief.phone) }, chief.phone)) : null,
      chief.email ? h("li", {}, h("span", { "aria-hidden": "true" }, "✉️"), h("a", { href: `mailto:${chief.email}` }, chief.email)) : null),
    chief.email ? h("a", { class: "gl-act", href: `mailto:${chief.email}` }, `Email Chief ${chief.name.split(" ").at(-1)}`) : null);
  return { el: h("article", { class: "tile-w size-s tt-gt" }, h("button", { class: "tile-open", type: "button", "aria-label": "Open Who Runs the City", onclick: () => openWindow("org") }), body) };
}

/** Non-Emergency's picture (Dec. 29, 2026: "Non-Emergency and Records tiles have boring graphs"): a phone handset that
 *  rings, a little shake with sound waves going out. */
function ringPhone() {
  const el = h("span", { class: "gl-viz pc-ring", "aria-hidden": "true", "data-viz": "phone" });
  el.innerHTML = '<svg viewBox="0 0 64 44"><g class="pr-set"><path d="M14 31c-3-9 1-19 9-24l3 1 3 8-1 3-4 2c-1 4 0 8 2 11l5-1 2 1 5 6v3c-8 6-19 3-24-10Z" class="pr-hand"/></g>'
    + [0, 1, 2].map((i) => `<path d="M${38 + i * 6} ${13 - i * 3}a${8 + i * 6} ${8 + i * 6} 0 0 1 ${5 + i * 3} ${10 + i * 5}" class="pr-wave" style="--i:${i}"/>`).join("")
    + '</svg>';
  return el;
}
/** Records' picture: a report page and a rubber stamp that comes down and leaves "COPY" on it. */
function copyStamp() {
  const el = h("span", { class: "gl-viz pc-stamp", "aria-hidden": "true", "data-viz": "stamp" });
  el.innerHTML = '<svg viewBox="0 0 64 44"><rect x="6" y="6" width="30" height="36" rx="2" class="ps-page"/>'
    + [12, 17, 22].map((y, i) => `<rect x="10" y="${y}" width="${[20, 16, 18][i]}" height="2" rx="1" class="ps-txt"/>`).join("")
    + '<g class="ps-mark"><rect x="9" y="27" width="24" height="10" rx="1.5"/><text x="21" y="34.6" text-anchor="middle">COPY</text></g>'
    + '<g class="ps-stamp"><rect x="40" y="2" width="8" height="12" rx="3" class="ps-grip"/><rect x="36" y="13" width="16" height="4" rx="1" class="ps-grip"/><rect x="35" y="17" width="18" height="4" rx="1" class="ps-pad"/></g></svg>';
  return el;
}

function callPart(police, chief) {
  const main = police.phones.find((p) => p.kind === "main"), rec = police.phones.find((p) => p.kind === "records");
  return part({ id: "kpd-reach", name: "Reach Police", color: PC.call, big: "911", unit: "", label: "for any emergency or a crime happening now",
    lede: `For anything else, the non-emergency line or Records. Police headquarters is at ${police.address.replace(/, Kannapolis.*/, "")}.`,
    extra: h("p", { class: "kpd-lead-act" }, h("a", { class: "kpd-911", href: "tel:911" }, "☎ Call 911")),
    tiles: [
      { el: gTile({ icon: "police", color: PC.call, title: "Non-Emergency", big: main.number, viz: ringPhone(), label: "the main line, for police help that isn't an emergency", action: { href: tel(main.number), label: "☎ Call" }, opens: "police" }, null, "Non-emergency") },
      { el: gTile({ icon: "clipboard", color: "#2f6fa8", title: "Records", big: rec.number, viz: copyStamp(), label: `${rec.note.toLowerCase()}; accident reports in person with ID`, action: { href: `mailto:${rec.email}`, label: "Email Records" }, opens: "police" }, null, "Records") },
      chief ? chiefTile(chief) : null,
    ] });
}

/** Around the Clock (Dec. 28, 2026: "It should now be some kind of clock. we built some interesting clocks recently"):
 *  one plain clock face (Dec. 28: "super simplify", then "merge into one clock"): the day's busiest hour as one lit
 *  slice, the hour hand on it and the big hand at 12 (Dec. 29: "there should be a big hand on the clock pointing at
 *  12"). It runs forward through the day (Dec. 29: "the clock should spin to show the am, pause, then spin to show the
 *  pm"): to the busiest AM hour, a pause, then on to the busiest PM hour, where it stays; twice, the second
 *  day following on from the first without a jump (Dec. 29: "animation should repeat once", then "an odd flash"). */
const hourName = (i) => `${i % 12 || 12} ${i < 12 ? "AM" : "PM"}`;
/** "from 5 to 6 PM", "from 11 PM to Midnight", "from Midnight to 1 AM", "from 11 AM to Noon" (Midnight and Noon capped,
 *  Dec. 29: "Midnight should be capped in descriptive text below") */
const hourSpan = (i) => {
  const nm = (k) => (k % 24 === 0 ? "Midnight" : k === 12 ? "Noon" : hourName(k)), a = nm(i), b = nm(i + 1);
  return `from ${/[AP]M$/.test(a) && a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`;
};
/** The hour on the clock face as a range: "Midnight–1 AM", "5–6 PM", "11 AM–Noon", "11 PM–Midnight" */
const hourRange = (i) => {
  const nm = (k) => (k % 24 === 0 ? "Midnight" : k === 12 ? "Noon" : hourName(k)), a = nm(i), b = nm(i + 1);
  return /[AP]M$/.test(a) && a.slice(-2) === b.slice(-2) ? `${a.slice(0, -3)}–${b}` : `${a}–${b}`;
};
function dayClocks(hours) {
  const peak = (from) => { const hs = hours.slice(from, from + 12); return from + hs.indexOf(Math.max(...hs)); };
  const am = peak(0), pm = peak(12);
  // the hour hand's angle at each stop, running forward from 12; when the AM peak is the midnight hour the clock just
  // holds at 12 first (Dec. 29: "the hands weirdly move together"). The big hand turns once on the way to any other AM
  // stop and twice more to the PM stop (Dec. 29: "spinning too fast like a
  // propeller"), so it lands on 12 each time without whirling
  const h1 = am * 30, h2 = h1 + (pm - am) * 30, m1 = am ? 360 : 0;
  const slice = (hr, cls) => h("i", { class: `gl-hr-pie ${cls}`, style: `background: conic-gradient(transparent 0 ${(hr % 12) * 30}deg, var(--gc) 0 ${(hr % 12 + 1) * 30}deg, transparent 0)` });
  const side = (hr) => (hr % 12 < 6 ? "lt" : "rt"); // AM/PM on the side away from the hour hand
  return h("span", { class: "gl-viz pc-clocks", "aria-hidden": "true", "data-viz": "dayclocks" },
    h("span", { class: "gl-hours pc-face", style: `--h1:${h1}deg;--h2:${h2}deg;--h3:${h1 + 720}deg;--h4:${h2 + 720}deg;--m1:${m1}deg;--m2:${m1 + 720}deg;--m3:${m1 + 1080}deg;--m4:${m1 + 1800}deg` },
      slice(am, "pc-am"), slice(pm, "pc-pm"),
      h("i", { class: "gl-hr-hand" }), h("i", { class: "pc-min" }), h("i", { class: "gl-hr-hub" }),
      // the hour on the face (Dec. 29: "when you show 12am is should say midnight on the clock face too", "clock now needs
      // to say 5 PM", then "should properly show the time range. Midnight - 1AM. 5-6 PM.")
      h("b", { class: `pc-ampm pc-am ${am === 0 ? "low" : side(am)}` }, hourRange(am)), h("b", { class: `pc-ampm pc-pm ${pm === 12 ? "low" : side(pm)}` }, hourRange(pm))));
}

/** A little car for each crash call, rolling in one after another; the newest day's cars brightest. */
function cars(perDay) {
  const all = perDay.flatMap((n, d) => Array.from({ length: n }, () => d === perDay.length - 1));
  const car = '<svg viewBox="0 0 24 14"><path d="M3 9.5V7.2c0-.5.3-.9.8-1.1L6 5.2 8.2 2.3c.3-.4.8-.6 1.3-.6h5.3c.5 0 1 .2 1.3.6L18.5 5l2 .6c.5.2.9.6.9 1.2v2.7c0 .5-.4.9-.9.9h-1.1a2.4 2.4 0 0 0-4.7 0H9.1a2.4 2.4 0 0 0-4.7 0H3.9c-.5 0-.9-.4-.9-.9Z"/><circle cx="6.8" cy="10.6" r="1.8"/><circle cx="17.3" cy="10.6" r="1.8"/></svg>';
  const el = h("span", { class: "gl-viz gl-cars", "aria-hidden": "true", "data-viz": "cars" });
  el.innerHTML = all.slice(-40).map((now, i) => `<i class="${now ? "now" : ""}" style="--i:${i}">${car}</i>`).join("");
  return el;
}

function callsPart(pc) {
  const days = pc?.days || [];
  if (!days.length) return null;
  const last = days.at(-1), week = days.slice(-7), recent = days.slice(-14);
  const sum = (g) => week.reduce((a, d) => a + (d.groups[g] || 0), 0);
  const avg = Math.round(week.reduce((a, d) => a + d.total, 0) / week.length);
  const sums = {};
  for (const d of week) for (const [g, n] of Object.entries(d.groups)) sums[g] = (sums[g] || 0) + n;
  const top = Object.entries(sums).sort((a, b) => b[1] - a[1]);
  const hours = Array.from({ length: 24 }, (_, i) => week.reduce((a, d) => a + (d.hours?.[i] || 0), 0));
  const jump = () => document.getElementById("police-calls")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const label = callsDayLabel(last.date);
  return part({ id: "kpd-callog", name: "Police Dispatch Calls", color: PC.calls, big: last.total, unit: "dispatch calls", label: label[0].toLowerCase() + label.slice(1),
    lede: "Calls Kannapolis Police were dispatched to or logged, day by day, from the department's public dispatch log.",
    tiles: [
      { el: gTile({ icon: "gauge", color: PC.calls, title: "Dispatch Calls Around the Clock", big: `${avg} a day`, viz: dayClocks(hours),
        label: `busiest ${hourSpan(12 + hours.slice(12).indexOf(Math.max(...hours.slice(12))))}; in the AM, ${hourSpan(hours.slice(0, 12).indexOf(Math.max(...hours.slice(0, 12))))}. Over the last ${week.length} day${week.length === 1 ? "" : "s"}`, opens: "police" }, jump, "Go to dispatch calls each day") },
      { el: gTile({ icon: "clipboard", color: "#3d7cc9", title: "Most Dispatch Calls", big: top[0][0].replace(/ &.*/, ""), viz: VIZ.bars(top.slice(0, 3).map(([g, n]) => ({ label: g.replace(/ &.*/, ""), value: n, text: String(n) })), { stack: true }),
        label: `${top[0][1]} of ${week.reduce((a, d) => a + d.total, 0)} dispatch calls since ${apDay(week[0].date)}`, opens: "police" }, jump, "Go to what the dispatch calls were about") },
      sum("Crashes") ? { el: gTile({ icon: "road", color: "#c0392b", title: "Crash Dispatch Calls", big: sum("Crashes"), viz: cars(week.map((d) => d.groups.Crashes || 0)),
        label: `dispatch calls about crashes since ${apDay(week[0].date)}`, opens: "police" }, () => openWindow("incidents"), "Open Traffic Incidents") } : null,
    ],
    extra: null });
}

/** Little police officers (Dec. 29, 2026: "the little people should be blue police"): a peaked cap and a gold badge,
 *  the cap sitting on the head (Dec. 29: "make the hat smaller and put it on the head"), the one being thanked lit; they stand up like the other little people (gl-people). */
function officers(lit, of = 5) {
  const one = '<svg viewBox="0 5.4 14 20.6"><path d="M3.1 7.7c1.5-1.6 6.3-1.6 7.8 0l-1 2.1H4.1Z"/><rect x="4.1" y="9.5" width="5.8" height="1" class="pc-band"/><path d="M3.9 10.4h6.2c-.5.9-1.6 1.3-3.1 1.3s-2.6-.4-3.1-1.3Z" class="pc-visor"/><circle cx="7" cy="8.3" r=".7" class="pc-badge"/><path d="M4.5 11.2a2.6 2.6 0 1 0 5 0Z"/><path d="M1.6 26v-5.2a5.4 5.4 0 0 1 10.8 0V26Z"/><path class="pc-badge" d="m9.4 18.9.5 1 1.1.2-.8.8.2 1.1-1-.5-1 .5.2-1.1-.8-.8 1.1-.2Z"/></svg>';
  const el = h("span", { class: "gl-viz gl-people pc-officers", "aria-hidden": "true", "data-viz": "people" });
  for (let i = 0; i < of; i++) { const p = h("i", { class: i < lit ? "on" : null }); p.innerHTML = one; el.append(p); }
  return el;
}

/** Report It's picture (Dec. 29, 2026: "The graphs on Report It and Records Visit are boring"): a report form whose
 *  lines write themselves in, then a check mark. */
function reportForm() {
  const el = h("span", { class: "gl-viz pc-form", "aria-hidden": "true", "data-viz": "form" });
  el.innerHTML = '<svg viewBox="0 0 64 44"><rect x="2" y="2" width="40" height="40" rx="4" class="pf-page"/><rect x="8" y="9" width="16" height="3" rx="1.5" class="pf-head"/>'
    + [17, 24, 31].map((y, i) => `<rect x="8" y="${y}" width="${[28, 24, 18][i]}" height="2.4" rx="1.2" class="pf-line" style="--i:${i}"/>`).join("")
    + '<circle cx="50" cy="30" r="11" class="pf-ok"/><path d="m44.6 30.2 3.7 3.7 7-7.4" class="pf-tick"/></svg>';
  return el;
}
/** Records Visit's picture (Dec. 29: "they could come out of the top of the folder. it is the pages themselves that
 *  should be landscape oriented"): three landscape copies of reports rising out of the top of a file folder, one after
 *  another, each settling at its own slight angle. */
function recordsFolder() {
  const sheet = (i) => `<g class="pd-paper" style="--i:${i}"><rect x="13" y="16" width="38" height="25" rx="2"/><rect x="18" y="21" width="14" height="2" rx="1" class="pd-txt"/><rect x="18" y="26" width="27" height="2" rx="1" class="pd-txt"/><rect x="18" y="31" width="20" height="2" rx="1" class="pd-txt"/></g>`;
  const el = h("span", { class: "gl-viz pc-folder", "aria-hidden": "true", "data-viz": "folder" });
  el.innerHTML = '<svg viewBox="0 0 64 50"><path d="M4 18a3 3 0 0 1 3-3h13l4 4h33a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3Z" class="pd-back"/>'
    + [0, 1, 2].map(sheet).join("")
    + '<path d="M2 28a3 3 0 0 1 3-3h54a3 3 0 0 1 3 3l-2 17a3 3 0 0 1-3 2.8H7A3 3 0 0 1 4 45Z" class="pd-front"/></svg>';
  return el;
}

function onlinePart(police) {
  const S = police.services, on = S.filter((s) => s.group === "Online"), find = (re) => S.find((s) => re.test(s.title));
  const t = (x, o) => x ? { el: gTile({ ...o, action: { href: x.url, label: o.act }, opens: "police" }, x.url, x.title) } : null;
  return part({ id: "kpd-online", name: "Do It Online", color: PC.online, big: on.length, unit: "things", label: "to do on KPD's Police to Citizen site, any time",
    lede: "Report a non-emergency, see recent calls on a map, or thank an officer.",
    tiles: [
      t(find(/^Report a non-emergency/), { icon: "clipboard", color: PC.online, title: "Report it", big: "Online", viz: reportForm(), label: "a non-emergency incident, no call needed", act: "Report" }),
      t(find(/^Commend/), { icon: "heart", color: "#3d7cc9", title: "Thank an officer", big: "Commend", viz: officers(1, 5), label: "tell the department about good work", act: "Commend" }),
      t(find(/Records appointment/), { icon: "events", color: "#2f6fa8", title: "Records visit", big: "Book", viz: recordsFolder(), label: "an appointment with the Records office", act: "Book" }),
    ] });
}

function crimePart(police) {
  const t = tokens(), qs = police.quarters, last = qs.at(-1), prev = qs.at(-2);
  const change = prev ? Math.round((100 * (last.total_reports - prev.total_reports)) / prev.total_reports) : null;
  const inQ = police.crimes.filter((c) => c.quarter === last.quarter).sort((a, b) => b.count - a.count);
  const dist = Object.entries(last.districts).sort((a, b) => b[1] - a[1]);
  const jump = () => document.getElementById("kpd-figures")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return part({ id: "kpd-crime", name: "Crime in 2026", color: PC.crime, big: last.total_reports, unit: "serious crimes", label: `reported ${quarterLabel(last.quarter)}`,
    lede: change != null ? `${change >= 0 ? "Up" : "Down"} ${Math.abs(change)}% from ${prev.total_reports} in ${quarterLabel(prev.quarter)}, by KPD's quarterly reports.` : "From KPD's quarterly reports.",
    tiles: [
      { el: gTile({ icon: "police", color: PC.crime, title: "Solved by arrest", big: pct(last.status["Cleared by arrest"], 0), viz: VIZ.ring(last.status["Cleared by arrest"] / 100), hero: true,
        label: `of ${quarterLabel(last.quarter)}'s reports, when the report was made`, opens: "police" }, jump, "Go to the crime figures") },
      { el: gTile({ icon: "chart", color: "#5a6fb0", title: "Most reported", big: inQ[0].crime, viz: VIZ.bars(inQ.slice(0, 3).map((c) => ({ label: c.crime, value: c.count, text: String(c.count) })), { stack: true }),
        label: `${inQ[0].count} reports ${quarterLabel(last.quarter)}`, opens: "police" }, jump, "Go to the crime figures") },
      { el: gTile({ icon: "pin", color: "#4a6fa5", title: "Busiest district", big: `District ${dist[0][0].replace("K", "")}`, viz: VIZ.split(dist[0][1], 100),
        label: `${pct(dist[0][1], 0)} of reports, of KPD's four patrol districts`, opens: "police" }, jump, "Go to the crime figures") },
    ] });
}

export function renderPolice(police, org, calls) {
  const root = document.getElementById("police-body");
  const t = tokens();
  const qs = police.quarters;
  const last = qs.at(-1);
  const chief = org?.people?.find((p) => /police chief/i.test(p.title));
  const groups = [...new Set(police.services.map((s) => s.group))];
  const statusExplain = {
    "Cleared by arrest": "someone was arrested and charged",
    "Exceptionally cleared": "closed without an arrest for reasons outside police control",
    "Open": "still being investigated",
    "Inactive": "no current leads; can reopen if new information comes in",
    "Unfounded": "investigation found no crime happened",
  };
  const statusOrder = Object.keys(statusExplain);
  const statusColors = [t.series[0], t.series[2], t.series[3], t.mutedFill, t.series[4]];

  fill(root,
    ...activeNotices(police).map((n) => noticeCard(n)),
    callPart(police, chief),

    callsPart(calls),
    ...policeCalls(calls),

    onlinePart(police),
    h("div", { class: "kpd-services" }, groups.map((g) => h("section", { class: "card" },
      h("h4", {}, g),
      h("ul", { role: "list" }, police.services.filter((s) => s.group === g).map((s) =>
        h("li", {}, h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title, " ↗"))))))),

    crimePart(police),
    // crimes by type on the left at full height, the other two stacked beside it (Dec. 29, 2026: "tremendous waste of
    // space here")
    h("div", { class: "grid kpd-figgrid", id: "kpd-figures" },
      h("figure", { class: "card kpd-bytype" },
        h("figcaption", {}, h("h3", {}, "Serious crimes by type"),
          h("p", { class: "sub" }, "These are the major crimes police track nationwide (the FBI's “Part 1” offenses), counted by quarter. Shoplifting and thefts from cars are types of larceny that KPD lists separately.")),
        legend(qs.map((q, i) => ({ label: quarterLabel(q.quarter), color: [t.series[0], t.series[1]][i % 2] }))),
        crimeRows(police),
        dataTable([{ key: "crime", label: "Crime" }, ...qs.map((q) => ({ key: q.quarter, label: quarterLabel(q.quarter), num: true }))],
          [...new Set(police.crimes.map((c) => c.crime))].map((crime) => ({ crime, ...Object.fromEntries(qs.map((q) => [q.quarter, police.crimes.find((c) => c.crime === crime && c.quarter === q.quarter)?.count ?? 0])) })))),
      h("figure", { class: "card" },
        h("figcaption", {}, h("h3", {}, "What happened to the cases"),
          h("p", { class: "sub" }, "Share of each quarter's reports by status when the report was made.")),
        legend(statusOrder.map((s, i) => ({ label: s, color: statusColors[i] }))),
        segmentedBars(qs.map((q) => ({ name: quarterLabel(q.quarter), parts: statusOrder.map((s, i) => ({ label: s, value: q.status[s] || 0, color: statusColors[i] })) }))),
        h("dl", { class: "facts kpd-glossary" }, statusOrder.flatMap((s) => [h("dt", {}, s), h("dd", {}, statusExplain[s])]))),
      h("figure", { class: "card" },
        h("figcaption", {}, h("h3", {}, "Where: by police district"),
          h("p", { class: "sub" }, "Share of reports in each of KPD's four patrol districts.")),
        h("ul", { class: "kpd-districts", role: "list" }, Object.entries(last.districts).sort((a, b) => b[1] - a[1]).map(([d, v]) =>
          h("li", {}, h("span", {}, `District ${d.replace("K", "")}`),
            h("span", { class: "fb-track" }, h("span", { style: { width: `${v * 2}%` } })),
            h("b", {}, pct(v, 0))))),
        h("p", { class: "note" }, `${quarterLabel(last.quarter)}. `,
          h("a", { href: police.services.find((s) => /sector map/i.test(s.title))?.url, target: "_blank", rel: "noopener" }, "See the district map ↗")))),

    h("p", { class: "note" }, "From the ",
      h("a", { href: police.page, target: "_blank", rel: "noopener" }, "Kannapolis Police Department"),
      " website and its quarterly crime reports (",
      ...qs.flatMap((q, i) => [h("a", { href: q.source_url, target: "_blank", rel: "noopener" }, quarterLabel(q.quarter)), i < qs.length - 1 ? ", " : ""]),
      "). Figures are KPD's own, machine-parsed from each report and checked against its total."));
}

/** The City page's Police chapter (Dec. 29, 2026: "now that's we've goldilocked police window, it should a cluster on
 *  the City page"): the window's own glance tiles, each opening the window. Its lead-in fact is yesterday's calls
 *  (callsFact), so no tile here repeats that number. */
export function callsFact(pc) {
  const last = pc?.days?.at(-1);
  if (!last) return null;
  const label = callsDayLabel(last.date);
  return { n: last.total, label: `police dispatch calls ${label[0].toLowerCase() + label.slice(1)}` };
}
export function policeGlances(police, pc) {
  const out = [], days = pc?.days || [];
  const main = police?.phones?.find((p) => p.kind === "main");
  if (main) out.push({ id: "gl-pcphone", icon: "police", color: PC.call, title: "Non-Emergency", big: main.number, viz: ringPhone(),
    label: "when it isn't an emergency", action: { href: tel(main.number), label: "☎ Call" } });
  if (days.length) {
    const week = days.slice(-7), total = week.reduce((a, d) => a + d.total, 0);
    const hours = Array.from({ length: 24 }, (_, i) => week.reduce((a, d) => a + (d.hours?.[i] || 0), 0));
    const sums = {};
    for (const d of week) for (const [g, n] of Object.entries(d.groups)) sums[g] = (sums[g] || 0) + n;
    const top = Object.entries(sums).sort((a, b) => b[1] - a[1]);
    const pmPeak = 12 + hours.slice(12).indexOf(Math.max(...hours.slice(12)));
    out.push({ id: "gl-pcclock", icon: "gauge", color: PC.calls, title: "Dispatch Calls Around the Clock", big: `${Math.round(total / week.length)} a day`, viz: dayClocks(hours),
      label: `busiest ${hourSpan(pmPeak)}` });
    // a tall tile (Dec. 29, 2026: "make Most Calls vertical tile"), room for the eight kinds called most
    out.push({ id: "gl-pctop", tall: true, icon: "clipboard", color: "#3d7cc9", title: "Most Dispatch Calls", big: top[0][0].replace(/ &.*/, ""),
      viz: VIZ.bars(top.slice(0, 8).map(([g, n]) => ({ label: g.replace(/ &.*/, ""), value: n, text: String(n) })), { stack: true }),
      label: `${top[0][1]} of ${total} dispatch calls since ${apDay(week[0].date)}` });
    if (sums.Crashes) out.push({ id: "gl-pccrash", icon: "road", color: "#c0392b", title: "Crash Dispatch Calls", big: sums.Crashes, viz: cars(week.map((d) => d.groups.Crashes || 0)),
      label: `dispatch calls about crashes since ${apDay(week[0].date)}` });
  }
  const rep = police?.services?.find((x) => /^Report a non-emergency/.test(x.title));
  if (rep) out.push({ id: "gl-pcreport", icon: "clipboard", color: PC.online, title: "Report it", big: "Online", viz: reportForm(),
    label: "no call needed", action: { href: rep.url, label: "Report" } });
  return out;
}
