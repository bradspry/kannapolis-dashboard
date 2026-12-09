// Rowan-Cabarrus Community College (etl/build_schools.py build_rccc): its academic calendars, 2026-2027 and 2027-2028,
// transcribed from the college's PDFs. Whether classes are in session today, the next term, and the dates students
// watch (term starts and ends, closings, breaks, withdrawal deadlines, graduation); faculty and staff dates (grades
// due, enrollment census, workdays) are in the full calendar, in gray.
import { h, fill } from "../ui.js";
import { openWindow } from "../os.js";

const ymd = (d) => d.toLocaleDateString("en-CA");
const noon = (s) => new Date(`${s}T12:00`);
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const md = (s, o = { month: "short", day: "numeric" }) => noon(s).toLocaleDateString("en-US", o);
const endOf = (e) => e.end || e.date;
const daysUntil = (s, now) => Math.round((noon(s) - noon(ymd(now))) / 864e5);
const KEY = new Set(["term_start", "term_end", "closed", "break", "withdraw", "graduation", "subterm_start"]);
/** Which section of the calendar a date sits in, as the PDF has it: Fall to Dec 31, Spring from Jan 1, Summer from its first day. */
const seasonOf = (c, e) => {
  const summer = c.events.find((x) => x.kind === "term_start" && x.title.startsWith("Summer"))?.date;
  return summer && e.date >= summer ? "Summer" : e.date >= `${c.year.slice(5)}-01-01` ? "Spring" : "Fall";
};

const all = (C) => C.calendars.flatMap((c) => c.events.map((e) => ({ ...e, cal: c }))).sort((a, b) => a.date.localeCompare(b.date));
/** "Winter Holidays - College Closed" → "Winter Holidays"; "Fall Term Begins (16-Week and …)" → "Fall term begins" */
export const plain = (e) => e.title.replace(/\s*[-–]\s*College Closed$/, "").replace(/^(Fall|Spring|Summer) Term (Begins|Ends).*$/, (_, s, v) => `${s} term ${v.toLowerCase()}`);
const span = (e) => (e.end ? `${md(e.date)}–${noon(e.end).getMonth() === noon(e.date).getMonth() ? noon(e.end).getDate() : md(e.end)}` : md(e.date));

/** The terms, each { name: "Fall 2026", start, end } from its Begins/Ends rows. */
function terms(C) {
  const ev = all(C), out = [];
  for (const s of ev.filter((e) => e.kind === "term_start")) {
    const season = s.title.split(" ")[0], end = ev.find((e) => e.kind === "term_end" && e.title.startsWith(season) && e.date > s.date);
    if (end) out.push({ name: `${season} ${s.date.slice(0, 4)}`, start: s.date, end: end.date });
  }
  return out;
}

/** Today: closed, a break, in session, a weekend in term, or between terms. { state, label, sub } */
export function today(C, now = new Date()) {
  const d = ymd(now), ev = all(C), on = (k) => ev.find((e) => e.kind === k && e.date <= d && endOf(e) >= d);
  const cur = terms(C).find((t) => t.start <= d && t.end >= d);
  const shut = on("closed");
  if (shut) return { state: "off", label: `College closed: ${plain(shut)}`, sub: cur ? `${cur.name} term` : null, cur };
  const brk = on("break");
  if (brk) return { state: "off", label: `No classes: ${plain(brk)}`, sub: cur ? `${cur.name} term ends ${md(cur.end)}` : null, cur };
  if (cur) {
    const wk = [0, 6].includes(now.getDay());
    return { state: wk ? "weekend" : "on", label: wk ? "Weekend" : "Classes in session", sub: `${cur.name} term · ${d === cur.end ? "ends today" : `ends ${md(cur.end, { weekday: "short", month: "short", day: "numeric" })}`}`, cur };
  }
  return { state: "off", label: "Between terms", sub: null, cur: null };
}

/** The dates students watch, from today on (a range still under way counts). */
export function upcoming(C, now = new Date(), n = 99) {
  const d = ymd(now);
  return all(C).filter((e) => KEY.has(e.kind) && endOf(e) >= d).slice(0, n);
}
const nextTerm = (C, now) => terms(C).find((t) => t.start > ymd(now)) || null;
/** The next term, while it's worth counting down to: between terms, or within 45 days of it. */
const soonTerm = (C, now, t) => { const n = nextTerm(C, now); return n && (!t.cur || daysUntil(n.start, now) <= 45) ? n : null; };

const dot = (state) => h("span", { class: `kcs-dot ${state === "on" ? "school" : state === "weekend" ? "weekend" : "off"}`, "aria-hidden": "true" });
const row = (e, now) => {
  const n = daysUntil(e.date, now);
  return h("li", { class: `kcs-row rc-${e.kind}` }, h("b", {}, n === 0 ? "Today" : n === 1 ? "Tomorrow" : span(e)), h("span", {}, plain(e)));
};
const logo = (C, cls = "") => h("span", { class: cls === "lg" ? "rc-logo lg" : "el-logo wide rc-badge" }, h("img", { src: C.logo, alt: `${C.name} logo` }));

export function rcccTile(C, size, head) {
  const now = new Date(), t = today(C, now), nt = soonTerm(C, now, t);
  const top = h("div", { class: "lib-tile-head" }, head("cap", C.color, C.short), size === "s" ? null : logo(C));
  const status = h("div", {}, h("p", { class: `kcs-status ${t.state === "on" ? "school" : "off"}` }, dot(t.state), t.label), t.sub ? h("p", { class: "tile-meta" }, t.sub) : null);
  const count = nt ? h("p", { class: "kcs-off change" }, h("span", {}, `${nt.name} term`), h("b", {}, `${daysUntil(nt.start, now)} days · ${md(nt.start, { weekday: "short", month: "short", day: "numeric" })}`)) : null;
  if (size === "s") return h("div", { class: "tile-body" }, top, status);
  const list = (n) => h("ul", { class: "kcs-list rc-list", role: "list" }, upcoming(C, now, n).map((e) => row(e, now)));
  // two real buttons, side by side: the college's gold for the newcomer, an outline for the calendar (Brad, Dec. 8, 2026)
  const btns = h("div", { class: "rc-btns" },
    C.prospect ? h("button", { type: "button", class: "rc-btn gold", onclick: (ev) => { ev.stopPropagation(); openWindow("rccc", null, { at: "rccc-start" }); } }, "🎓 Thinking about college?") : null,
    h("button", { type: "button", class: "rc-btn", onclick: (ev) => { ev.stopPropagation(); openWindow("rccc", null, { at: "rccc-calendar" }); } }, "📅 Academic calendar"));
  const d = ymd(now), year = terms(C).filter((x) => x.end >= d).slice(0, 3), grad = all(C).find((e) => e.kind === "graduation" && e.date >= d);
  const termRows = h("ul", { class: "kcs-times", role: "list" }, year.map((x) => h("li", {}, h("span", {}, `${x.name} term`), h("b", {}, `${md(x.start)} – ${md(x.end)}`))),
    grad ? h("li", {}, h("span", {}, "Graduation"), h("b", {}, md(grad.date, { weekday: "short", month: "short", day: "numeric" }))) : null);
  if (size === "m") return h("div", { class: "tile-body" }, top, status, count, list(2), btns);
  if (size === "xl") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kcs-xl" }, h("div", {}, status, count, h("div", { class: "mini-head" }, "Terms"), termRows, btns),
    h("div", {}, h("div", { class: "mini-head" }, "Coming up"), list(9))));
  return h("div", { class: "tile-body" }, top, status, count, h("div", { class: "mini-head" }, "Coming up"), list(6), btns);
}

const usd = (n) => `$${n.toLocaleString("en-US")}`;

/** For someone thinking about enrolling (rccc.json `prospect`; Brad, Dec. 8, 2026): the college at a glance, what a
 *  semester costs (from the posted rates), the six steps to enroll, the ways in, and where it is. */
function prospectCard(C) {
  const P = C.prospect; if (!P) return null;
  const c = P.cost, fees = c.fees.reduce((a, f) => a + f.amount, 0);
  return h("section", { class: "card rc-prospect", id: "rccc-start" }, h("h3", {}, "Thinking about college?"),
    h("ul", { class: "rc-facts", role: "list" }, P.facts.map((f) => h("li", {}, h("b", {}, f.n), h("span", {}, f.label), f.more ? h("small", {}, f.more) : null))),
    h("h4", {}, "What it costs"),
    h("div", { class: "rc-cost" },
      h("div", {}, h("b", { class: "rc-big" }, usd(c.resident_hour)), h("span", {}, "a credit hour for North Carolina residents"),
        h("small", {}, `Tuition stops rising at ${c.max_hours} hours: ${usd(c.resident_max)} a semester at most. Out of state: ${usd(c.nonresident_hour)} an hour, ${usd(c.nonresident_max)} at most.`)),
      h("div", {}, h("ul", { class: "kcs-times", role: "list" },
        h("li", {}, h("span", {}, `Tuition, ${c.max_hours}+ hours (in state)`), h("b", {}, usd(c.resident_max))),
        c.fees.map((f) => h("li", {}, h("span", {}, f.name, h("small", {}, ` · ${f.note}`)), h("b", {}, usd(f.amount)))),
        h("li", { class: "rc-total" }, h("span", {}, `A fall or spring semester, ${c.max_hours}+ hours, in state`), h("b", {}, usd(c.resident_max + fees)))),
        h("p", { class: "tile-meta" }, `Added up from the college's posted rates, before books. ${c.extra} ${c.set_by}`))),
    h("p", {}, c.aid_note, " ", ext(c.aid, "Paying for college ↗"), " · ", ext(c.apply_aid, "Apply for financial aid ↗")),
    h("h4", {}, "How to enroll"),
    h("ol", { class: "rc-steps" }, P.steps.list.map((x) => h("li", {}, h("b", {}, x.t), h("span", {}, x.d),
      x.links ? h("span", { class: "rc-links" }, x.links.flatMap(([l, u], i) => [i ? " · " : null, ext(u, `${l} ↗`)])) : null))),
    h("p", { class: "tile-meta" }, P.steps.then, " ", ext(P.steps.orientation, "Orientation ↗"), " · ", ext(P.steps.page, "The admissions steps ↗")),
    h("h4", {}, "Ways in"),
    h("div", { class: "rc-paths" }, P.paths.map((x) => h("div", {}, h("b", {}, x.t), h("p", {}, x.d),
      h("p", { class: "rc-links" }, ext(x.url, "More ↗"), x.opens ? [" · ", h("button", { type: "button", class: "linkish", onclick: () => openWindow(x.opens) }, `${x.opens_label} ›`)] : null)))),
    h("h4", {}, "Where it is"),
    h("ul", { class: "rc-places", role: "list" }, P.places.map((x) => h("li", { class: x.here ? "here" : "" }, h("b", {}, x.name), h("span", {}, x.address)))),
    h("p", {}, P.tours.d, " ", ext(P.tours.url, "Book a tour ↗"), " · Questions: ", h("a", { href: `tel:${C.phone.replace(/\D/g, "")}` }, C.phone), " · ", h("a", { href: `mailto:${C.admissions}` }, C.admissions)),
    h("p", { class: "note" }, "From the college's own pages: ", ext(P.facts_src, "Get Started"), ", ", ext(c.page, "Tuition and Fees"), ", ", ext(P.steps.page, "Admissions Process"), ", and the others linked above."));
}

export function renderRccc(C) {
  const now = new Date(), d = ymd(now), t = today(C, now), nt = nextTerm(C, now);
  fill(document.getElementById("rccc-body"),
    h("section", { class: "card kcs-hero rc-hero" }, logo(C, "lg"),
      h("div", {}, h("p", { class: `kcs-status big ${t.state === "on" ? "school" : "off"}` }, dot(t.state), t.label), t.sub ? h("p", { class: "tile-meta" }, t.sub) : null,
        nt ? h("p", { class: "kcs-off change" }, h("span", {}, "Next term"), h("b", {}, `${nt.name} begins ${md(nt.start, { weekday: "long", month: "long", day: "numeric" })} · in ${daysUntil(nt.start, now)} days`)) : null,
        h("div", { class: "gem-actions" }, ext(C.calendar_page, "📅 Academic calendar ↗", "btn-primary"), ext(C.site, "rccc.edu ↗", "pill-btn"),
          h("a", { class: "pill-btn", href: `tel:${C.phone.replace(/\D/g, "")}` }, `☎ ${C.phone}`)))),
    h("section", { class: "card" }, h("h3", {}, "Coming up"),
      h("p", { class: "tile-meta" }, "Term starts and ends, closings, breaks, withdrawal deadlines and graduation."),
      h("ul", { class: "kcs-list big rc-list", role: "list" }, upcoming(C, now, 12).map((e) => row(e, now)))),
    prospectCard(C),
    // a year's card shows from 90 days before its first date until its last (Brad, Dec. 8, 2026: hide 2027-2028 "until closer")
    ...C.calendars.filter((c) => daysUntil(c.events[0].date, now) <= 90 && endOf(c.events.at(-1)) >= d).map((c, i) => h("section", { class: "card rc-year", id: i ? null : "rccc-calendar" }, h("h3", {}, `The ${c.year} academic year`),
      h("div", { class: "kcs-months rc-terms" }, ["Fall", "Spring", "Summer"].map((s) => {
        const evs = c.events.filter((e) => seasonOf(c, e) === s);
        return evs.length ? h("div", { class: `kcs-month${evs.every((e) => endOf(e) < d) ? " past" : ""}` },
          h("h4", {}, `${s} ${evs[0].date.slice(0, 4)}`),
          h("ul", { role: "list" }, evs.map((e) => h("li", { class: `rc-${KEY.has(e.kind) ? e.kind : "staff"}${endOf(e) < d ? " past" : ""}` }, h("b", {}, span(e)), " ", e.title)))) : null;
      })),
      h("p", { class: "tile-meta" }, "Faculty and staff dates (grades due, enrollment census, workdays) are in gray. From the college's ", ext(c.pdf, `${c.year} academic calendar (PDF)`), `, revised ${md(c.revised, { month: "long", day: "numeric", year: "numeric" })}.`))),
    h("p", { class: "note" }, "From ", ext(C.calendar_page, "Rowan-Cabarrus Community College's academic calendars"), ". Whether classes meet today is worked out from those dates (terms, holidays and breaks); weather closings aren't included, so check the college's announcements on stormy days."));
}
