// School district calendars (etl/build_schools.py): Kannapolis City Schools and Cabarrus County Schools, each from its
// Board-approved 2026-2027 calendar. Whether there's school today, the next day off, what's coming (exams, early
// release, breaks), the whole year by month, and each school level's start and end times where the calendar gives them.
import { h, fill } from "../ui.js";
import { openWindow } from "../os.js";

/** The districts, in the order they sit side by side (Kannapolis City on the left). */
export const DISTRICTS = ["kcs", "ccs", "rss"];
const NO_SCHOOL = new Set(["holiday", "workday", "break"]);
const ymd = (d) => d.toLocaleDateString("en-CA");
const noon = (s) => new Date(`${s}T12:00`);
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const clock = (t) => { const [hh, mm] = t.split(":").map(Number); return `${hh % 12 || 12}:${String(mm).padStart(2, "0")}${hh < 12 ? " AM" : " PM"}`; };
const md = (s, o = { month: "short", day: "numeric" }) => noon(s).toLocaleDateString("en-US", o);
const endOf = (e) => e.end || e.date;
const daysUntil = (s, now) => Math.round((noon(s) - noon(ymd(now))) / 864e5);

/** "Dec 21–31", "Mar 26–29", "Oct 12–13", "Nov 11" */
export function span(e) {
  if (!e.end) return md(e.date);
  const a = noon(e.date), b = noon(e.end);
  return a.getMonth() === b.getMonth() ? `${md(e.date)}–${b.getDate()}` : `${md(e.date)} – ${md(e.end)}`;
}

/** When, in words: "today", "tomorrow", "Friday", "Dec 21". */
export function when(e, now = new Date()) {
  const n = daysUntil(e.date, now);
  if (n <= 0 && daysUntil(endOf(e), now) >= 0) return e.end ? `now through ${md(e.end)}` : "today";
  if (n === 1) return "tomorrow";
  if (n < 7) return noon(e.date).toLocaleDateString("en-US", { weekday: "long" });
  return span(e);
}

const plain = (e) => `${e.title}${NO_SCHOOL.has(e.kind) ? (e.kind === "holiday" || e.kind === "break" ? " · no school" : " · no school for students") : ""}`;

/** Today: { state: "school"|"off"|"weekend"|"summer", label, events } */
export function today(K, now = new Date()) {
  const d = ymd(now), on = K.events.filter((e) => e.date <= d && endOf(e) >= d);
  const off = on.find((e) => NO_SCHOOL.has(e.kind));
  if (d < K.first_day) return { state: "summer", label: `School starts ${when({ date: K.first_day }, now)}`, events: on };
  if (d > K.last_day) return { state: "summer", label: "School's out for the summer", events: on };
  if (off) return { state: "off", label: `No school today: ${off.title}`, events: on };
  if (now.getDay() === 0 || now.getDay() === 6) return { state: "weekend", label: "No school this weekend", events: on };
  const el = on.find((e) => e.kind === "elearning");
  if (el) return { state: "school", label: `E-learning day today${el.title.match(/\(.*\)/) ? ` ${el.title.match(/\(.*\)/)[0]}` : ""}`, events: on };
  const extra = on.filter((e) => ["early", "exam", "first", "last"].includes(e.kind)).map((e) => e.title.replace(/ Days?$/, "").toLowerCase());
  return { state: "school", label: `School today${extra.length ? ` · ${extra.join(" · ")}` : ""}`, events: on };
}

/** The next run of days with no school for students (holidays, work days, intersessions), from tomorrow on. */
export function nextOff(K, now = new Date()) {
  const d = ymd(now);
  return K.events.filter((e) => NO_SCHOOL.has(e.kind) && e.date > d).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}

/** The next day that changes the school day for parents (Brad, Dec. 2, 2026): no school for students, an early release
 *  (pick-up hours earlier) or an e-learning day (children home), from tomorrow on. */
const CHANGES = new Set([...NO_SCHOOL, "early", "elearning"]);
export function nextChange(K, now = new Date()) {
  const d = ymd(now);
  return K.events.filter((e) => CHANGES.has(e.kind) && e.date > d).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
}
/** "Early Release Day · Fri, Dec 18 · dismissed 3 hours early" */
const changeText = (K, e, dateText) => [e.title, dateText, e.kind === "early" && K.early_release ? K.early_release.replace(/^School is /, "") : null].filter(Boolean).join(" · ");

/** Dates still ahead (or under way), soonest first; quarter ends ride along with the day they fall on. */
export function upcoming(K, now = new Date(), { n = 99, quarters = false } = {}) {
  const d = ymd(now);
  return K.events.filter((e) => endOf(e) >= d && (quarters || e.kind !== "quarter")).sort((a, b) => a.date.localeCompare(b.date) || (a.end ? 1 : 0) - (b.end ? 1 : 0)).slice(0, n);
}

const dot = (state) => h("span", { class: `kcs-dot ${state}`, "aria-hidden": "true" });
const row = (e, now) => h("li", { class: `kcs-row k-${e.kind}` }, h("b", {}, when(e, now)), h("span", {}, plain(e), e.makeup ? h("small", {}, " · possible make-up day") : null));

const times = (K, cls) => h("ul", { class: `kcs-times${cls ? ` ${cls}` : ""}`, role: "list" }, K.times.map((s) => h("li", {}, h("span", {}, s.school), h("b", {}, `${clock(s.start)} – ${clock(s.end)}`))));

/** Ways to give to the district (kcs.json `give`; Brad, Dec. 8, 2026): each organization's purpose, where the money
 *  goes and how to give (its own Donate button: there are several ways to give, so the tile links here, not to one). */
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
/** An apple for the teacher (Brad, Dec. 9, 2026): drawn here, its leaf swaying on the stem and a glint of light on its
 *  shoulder. Each moving part is its own layer, moved by transform and opacity only; still under reduced motion. */
function teacherApple() {
  const svg = (w, hgt, body) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", `0 0 ${w} ${hgt}`); s.setAttribute("aria-hidden", "true"); s.innerHTML = body; return s; };
  const apple = svg(96, 104, `<defs><radialGradient id="tapple-red" cx="38%" cy="38%" r="70%"><stop offset="0" stop-color="#ff5a5f"/><stop offset=".55" stop-color="#d62828"/><stop offset="1" stop-color="#8d0f14"/></radialGradient></defs>
    <path d="M48 30 C 32 16, 6 24, 8 54 C 10 82, 28 102, 42 99 C 46 98, 50 98, 54 99 C 68 102, 86 82, 88 54 C 90 24, 64 16, 48 30 Z" fill="url(#tapple-red)"/>
    <path d="M48 31 C 47 24, 49 17, 54 11" fill="none" stroke="#5b3a1e" stroke-width="4" stroke-linecap="round"/>`);
  const leaf = svg(40, 26, `<defs><linearGradient id="tapple-leaf" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#2d6a1f"/><stop offset="1" stop-color="#6fbf3a"/></linearGradient></defs>
    <path d="M1 25 C 6 8, 22 1, 39 4 C 33 18, 18 27, 1 25 Z" fill="url(#tapple-leaf)"/><path d="M2 24 C 13 17, 24 11, 36 6" fill="none" stroke="#244f18" stroke-width="1.2" opacity=".7"/>`);
  const shine = svg(30, 40, `<ellipse cx="15" cy="20" rx="7" ry="15" transform="rotate(-24 15 20)" fill="#fff"/>`);
  return h("span", { class: "tapple", role: "img", "aria-label": "An apple for the teacher" },
    apple, h("span", { class: "tapple-leaf" }, leaf), h("span", { class: "tapple-shine" }, shine));
}

function giveOrg(g) {
  // a platform where teachers post their own requests (DonorsChoose): what it is and a link to the live list there;
  // its listings aren't read here (Brad, Dec. 9, 2026)
  if (g.kind === "link") return h("div", { class: "kcs-give-org kcs-give-link" },
    h("div", {}, h("h4", {}, g.name), h("p", {}, g.purpose)), ext(g.link, `♥ ${g.link_label}`, "ccm-donate give-btn compact"));
  return h("div", { class: "kcs-give-org" },
    h("div", { class: "kcs-give-head" }, g.logo ? h("span", { class: "kcs-give-logo" }, h("img", { src: g.logo, alt: `${g.name} logo` })) : null,
      h("div", {}, h("h4", {}, g.name), h("p", {}, g.purpose))),
    // Where the money goes: a running total and examples (KEF), or the areas a gift can go to, each with its own
    // donate page (A.L. Brown's WON1DER; Brad, Dec. 9, 2026)
    g.given ? h("div", {}, h("b", {}, `Where the money goes: `), `${g.given} given to the schools so far, including`,
      h("ul", { class: "kcs-give-list" }, g.given_for.map((x) => h("li", {}, x))),
      g.focus ? h("p", { class: "tile-meta" }, `Focus: ${g.focus}`) : null) : null,
    g.areas ? h("div", {}, h("b", {}, "Where the money goes: "), "you choose the area",
      h("ul", { class: "kcs-give-list kcs-give-areas" }, g.areas.map((a) => h("li", { class: a.icon === "apple" ? "has-apple" : null },
        a.icon === "apple" ? teacherApple() : null,
        h("div", { class: "kcs-area-head" }, h("span", {}, h("b", {}, a.name), `: ${a.for}`), ext(a.url, `♥ Give to ${a.name} ↗`, "ccm-donate give-btn compact")),
        // the choices in the form's "Select your area" list, all shown (Brad, Dec. 9, 2026: not folded)
        // each with an emoji (Brad, Dec. 9, 2026), as little chips
        a.choices?.length ? h("div", { class: "kcs-area-choices" },
          h("ul", { class: "kcs-choice-chips", role: "list", "aria-label": `${a.name}: areas you can choose` },
            a.choices.map((c) => h("li", {}, a.icons?.[c] ? h("span", { class: "kcs-choice-emoji", "aria-hidden": "true" }, a.icons[c]) : null, c))),
          a.choices_note ? h("p", { class: "tile-meta" }, a.choices_note) : null) : null))),
      g.focus ? h("p", { class: "tile-meta kcs-give-note" }, g.focus) : null,
      g.ways_note ? h("p", { class: "tile-meta kcs-give-note" }, g.ways_note) : null) : null,
    h("div", { class: "kcs-give-ways" },
      g.donate ? h("div", {}, h("h5", {}, "Online"), ext(g.donate, `♥ Donate to ${g.short} ↗`, "ccm-donate give-btn compact")) : null,
      h("div", {}, h("h5", {}, "By mail"), h("p", {}, g.mail.payable ? `Checks payable to ${g.mail.payable}:` : g.mail.note), h("address", {}, g.mail.lines.flatMap((l, i) => [i ? h("br") : null, l]))),
      g.class_gifts ? h("div", {}, h("h5", {}, "A class gift"), h("p", {}, g.class_gifts, " ", g.class_example, " "), ext(g.class_page, "Class honor roll ↗")) : null),
    h("p", { class: "tile-meta" }, g.breakfast ? [`${g.short} also holds a breakfast to support local schools and students (last held ${md(g.breakfast.last, { month: "long", day: "numeric", year: "numeric" })}). `] : null,
      "Questions: ", h("a", { href: tel(g.contact.phone) }, g.contact.phone), " · ", h("a", { href: `mailto:${g.contact.email}` }, g.contact.email), " · ", ext(g.site, "Website ↗")));
}
function giveCard(K) {
  if (!K.give?.length) return null;
  return h("section", { class: "card kcs-give", id: `${K.id}-give` }, h("h3", {}, `Give to ${K.name}`),
    h("p", { class: "tile-meta" }, "Organizations that support the district's students and schools: what each is for, where the money goes, and how to give."),
    K.give.map(giveOrg),
    h("p", { class: "note" }, "From each organization's own website: ", K.give.flatMap((g, i) => [i ? ", " : null, ext(g.site, g.name)]), "."));
}
const giveBtn = (K) => (K.give?.length ? h("button", { type: "button", class: "ccm-donate give-btn compact", onclick: (ev) => { ev.stopPropagation(); openWindow(K.id, null, { at: `${K.id}-give` }); } }, "♥ Ways to give") : null);

export function schoolTile(K, size, head) {
  const now = new Date(), t = today(K, now), off = nextChange(K, now);
  const top = head("school", K.color, K.name);
  const status = h("p", { class: `kcs-status ${t.state}` }, dot(t.state), t.label);
  const offLine = off ? h("p", { class: `kcs-off${NO_SCHOOL.has(off.kind) ? "" : " change"}` }, h("span", {}, "Next schedule change"), h("b", {}, changeText(K, off, off.end ? span(off) : when(off, now)))) : null;
  if (size === "s") return h("div", { class: "tile-body" }, top, status, off ? h("div", { class: "tile-meta" }, `Next: ${off.kind === "early" ? "early release" : off.kind === "elearning" ? "e-learning" : "off"} ${span(off)}`) : null);
  const list = upcoming(K, now).filter((e) => e !== off);
  const items = h("ul", { class: "kcs-list", role: "list" }, list.slice(0, size === "m" ? 2 : size === "l" ? 8 : 10).map((e) => row(e, now)));
  const meta = h("p", { class: "tile-meta" }, `${K.year} calendar${K.student_days ? ` · ${K.student_days} student days` : ""}`);
  const menus = K.menus ? h("a", { class: "rc-btn", href: K.menus, target: "_blank", rel: "noopener" }, "🍽 School menus ↗") : null;
  if (size === "xl") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kcs-xl" },
    h("div", {}, status, offLine, K.times ? [h("div", { class: "mini-head" }, "School hours"), times(K, "compact")] : null),
    h("div", {}, h("div", { class: "mini-head" }, "Coming up"), items, h("div", { class: "kcs-foot" }, meta, h("div", { class: "kcs-foot-btns" }, menus, giveBtn(K))))));
  return h("div", { class: "tile-body" }, top, status, offLine, items, size === "m" ? menus : h("div", { class: "kcs-foot" }, meta, h("div", { class: "kcs-foot-btns" }, menus, giveBtn(K))));
}

export function renderSchool(K, sup) {
  const now = new Date(), t = today(K, now), off = nextChange(K, now), d = ymd(now);
  const months = new Map();
  for (const e of K.events) {
    const k = e.date.slice(0, 7);
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(e);
  }
  const makeups = K.events.filter((e) => e.makeup);
  fill(document.getElementById(`${K.id}-body`),
    h("section", { class: "card kcs-hero" },
      h("p", { class: `kcs-status big ${t.state}` }, dot(t.state), t.label),
      off ? h("p", { class: `kcs-off${NO_SCHOOL.has(off.kind) ? "" : " change"}` }, h("span", {}, "Next schedule change"), h("b", {}, changeText(K, off, span(off)))) : null,
      h("div", { class: "gem-actions" }, ext(K.calendar_pdf, "📅 District calendar (PDF) ↗", "btn-primary"),
        K.menus ? ext(K.menus, "🍽 School menus ↗", "pill-btn") : null)),
    sup ? h("section", { class: "card lg-card sup-card" },
      sup.photo ? h("img", { class: "lg-photo", src: sup.photo, alt: sup.name, loading: "lazy" }) : null,
      h("div", {}, h("div", { class: "bb-next-label" }, "Superintendent"), h("h3", {}, sup.name),
        sup.since ? h("p", { class: "tile-meta" }, `Sworn in ${md(sup.since, { month: "long", day: "numeric", year: "numeric" })}`) : null,
        h("div", { class: "gem-actions" }, sup.email ? h("a", { class: "btn-primary", href: `mailto:${sup.email}`, title: sup.email }, "✉ Email") : null,
          sup.phone ? h("a", { class: sup.email ? "pill-btn" : "btn-primary", href: `tel:${sup.phone.replace(/[^0-9]/g, "")}` }, `☎ ${sup.phone}`) : null,
          ext(sup.page, "About ↗", "pill-btn")),
        h("p", { class: "tile-meta" }, sup.note || (sup.email ? "Email from the superintendent's page." : "The district office's main number; the superintendent's page lists no direct line.")))) : null,
    h("section", { class: "card" }, h("h3", {}, "Coming up"),
      h("ul", { class: "kcs-list big", role: "list" }, upcoming(K, now, { n: 8, quarters: true }).map((e) => row(e, now)))),
    K.times ? h("section", { class: "card" }, h("h3", {}, "School start and end times"), times(K),
      K.early_release ? h("p", { class: "tile-meta" }, `Early release days: ${K.early_release.charAt(0).toLowerCase()}${K.early_release.slice(1)}.`) : null) : null,
    h("section", { class: "card" }, h("h3", {}, makeups.length ? "Inclement weather make-up days" : "Inclement weather"),
      makeups.length ? h("ul", { class: "kcs-makeup", role: "list" }, makeups.flatMap((e) => (e.end ? [e.date, e.end] : [e.date])).map((s) => h("li", {}, md(s, { weekday: "short", month: "long", day: "numeric", year: "numeric" })))) : null,
      h("p", { class: "tile-meta" }, K.makeup_note)),
    h("section", { class: "card" }, h("h3", {}, `The ${K.year} school year`),
      h("p", { class: "tile-meta" }, K.student_days ? `${K.student_days} student days, ` : "School runs ", `${md(K.first_day, { month: "long", day: "numeric" })} to ${md(K.last_day, { month: "long", day: "numeric", year: "numeric" })}`,
        K.terms ? `: ${K.terms.map((q) => `${q.name} ${q.days}`).join(" · ")}` : "", K.hours ? ` · ${K.hours.toLocaleString("en-US")} hours of instruction` : "", "."),
      h("div", { class: "kcs-months" }, [...months].map(([k, evs]) => h("div", { class: `kcs-month${evs.every((e) => endOf(e) < d) ? " past" : ""}` },
        h("h4", {}, noon(`${k}-01`).toLocaleDateString("en-US", { month: "long", year: "numeric" })),
        h("ul", { role: "list" }, evs.map((e) => h("li", { class: `k-${e.kind}${endOf(e) < d ? " past" : ""}` }, h("b", {}, span(e).replace(/^[A-Z][a-z]{2} /, "")), " ", plain(e), e.makeup ? h("small", {}, " · possible make-up day") : null))))))),
    giveCard(K),
    h("p", { class: "note" }, `From ${K.name}' `, ext(K.calendar_pdf, `${K.year} ${K.calendar_title}`), K.approved ? `, approved by ${K.approved_by} on ${md(K.approved, { month: "long", day: "numeric", year: "numeric" })}` : "", ". ",
      "Whether there's school today is worked out from that calendar (weekdays from the first day to the last, less holidays, workdays and breaks); weather closings aren't included, so check the district's announcements on stormy days."));
}
