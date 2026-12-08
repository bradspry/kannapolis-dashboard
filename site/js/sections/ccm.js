// Cooperative Christian Ministry (Brad, Dec. 8, 2026): the Concord crisis ministry whose Crisis Center food pantry
// serves all of Kannapolis, with its Kannapolis-area satellite pantries, Samaritan's Table suppers, rent and utility
// help, housing (Grace Place at Caremoor is in Kannapolis) and ways to give. Closings, pantry needs and the
// Christmas programs are read daily from cooperativeministry.com (etl/build_ccm.py); the rest is a snapshot of its
// pages and 2025 Annual Report (data/manual/ccm.json). Open/closed is worked out on the device.
import * as Plot from "@observablehq/plot";
import { h, fill, CARD, cardNow, plotBase, legend } from "../ui.js";
import { tokens } from "../theme.js";
import { openWindow } from "../os.js";
import { fmtClock } from "./made.js";

export const CCM_COLOR = "#d02030"; // the red of CCM's logo
/** The logo's three colors as the charts use them (Brad, Dec. 8, 2026: "especially the yellow"); each theme has its own step (style.css --ccm-*). */
const logoColor = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--ccm-${name}`).trim() || { yellow: "#f2942f", blue: "#02528a", red: "#d02030" }[name];
// CCM's own logo (data/manual/ccm.json), made for a dark background: white lettering, so it sits on a dark badge.
const logoOf = (d, cls) => (d.logo ? h("span", { class: `ccm-logo ${cls}` }, h("img", { src: d.logo, alt: "Cooperative Christian Ministry logo" })) : null);
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/[^0-9]/g, "")}`;
const ymd = (d) => d.toLocaleDateString("en-CA");
const day = (iso) => new Date(`${iso}T12:00`);
const mins = (s) => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const short = (iso, o = { weekday: "short", month: "short", day: "numeric" }) => day(iso).toLocaleDateString("en-US", o);

/** "Tue, Dec 15" or "Wed, Dec 23 – Fri, Dec 25". */
export const span = (c) => (c.start === c.end ? short(c.start) : `${short(c.start)} – ${short(c.end)}`);
const closingOn = (d, iso) => (d.closings || []).find((c) => c.start <= iso && iso <= c.end) || null;
const windows = (d, dow) => d.crisis_center.hours.filter((r) => r.days.includes(dow)).sort((a, b) => mins(a.open) - mins(b.open));

/** The Crisis Center pantry right now: { open, label, closing? }, honoring posted closings. */
export function pantryStatus(d, now = cardNow()) {
  const iso = ymd(now), c = closingOn(d, iso), t = now.getHours() * 60 + now.getMinutes();
  if (c) return { open: false, label: `Closed today: ${c.reason}`, closing: c };
  const today = windows(d, now.getDay());
  if (CARD) return today.length ? { open: true, label: `Open ${today.map((r) => `${fmtClock(r.open)} – ${fmtClock(r.close)}`).join(" & ")} today` } : { open: false, label: "Closed today" };
  const cur = today.find((r) => t >= mins(r.open) && t < mins(r.close));
  if (cur) return { open: true, label: mins(cur.close) - t <= 30 ? `Open, closes soon (${fmtClock(cur.close)})` : `Open until ${fmtClock(cur.close)}` };
  const later = today.find((r) => t < mins(r.open));
  if (later) return { open: false, label: `Opens ${fmtClock(later.open)} today` };
  for (let i = 1; i <= 21; i++) {
    const d2 = addDays(now, i), w = windows(d, d2.getDay());
    if (w.length && !closingOn(d, ymd(d2))) return { open: false, label: `Opens ${i === 1 ? "tomorrow" : DAYS[d2.getDay()]} ${fmtClock(w[0].open)}` };
  }
  return { open: false, label: "Closed" };
}

/** Closings still to come (or under way), soonest first. */
export const upcomingClosings = (d, now = new Date()) => (d.closings || []).filter((c) => c.end >= ymd(now));

/** Is this the nth weekday of its month? (Feed the Souls: 2nd Saturday; Samaritan's Table skips the 2nd Monday.) */
const nth = (date) => Math.ceil(date.getDate() / 7);

/** Samaritan's Table on this day, or null. */
export function supperOn(d, date = new Date()) {
  const s = d.samaritans_table.sites.find((x) => x.day === date.getDay());
  if (!s || (s.except === "the 2nd Monday" && nth(date) === 2)) return null;
  return s;
}

/** Satellite pantries open on this day. */
export const satellitesOn = (d, date = new Date()) => d.satellites.filter((s) => s.days.includes(date.getDay()) && (!s.nth || nth(date) === s.nth));

function statusLine(d, { compact = false } = {}) {
  const st = pantryStatus(d);
  return h("div", { class: "ccm-status" }, h("b", {}, compact ? "Food pantry" : "Crisis Center food pantry"),
    h("span", { class: `pk-status ${st.open ? "open" : ""}` }, st.open ? "● " : "○ ", st.label),
    st.closing?.note ? h("span", { class: "tile-meta" }, st.closing.note.replace(/^./, (c) => c.toUpperCase())) : null);
}

const preorder = (d, { compact = false } = {}) => ext(d.crisis_center.preorder.registered, compact ? "🛒 Pre-order food ↗" : "🛒 Pre-order your food ↗", `btn-primary ccm-order${compact ? " compact" : ""}`);

/** The tile's buttons: pre-order food, and give (SecureGive, CCM's own donation page). */
const actions = (d) => h("div", { class: "ccm-actions" }, preorder(d, { compact: true }),
  ext(d.give.donate, "♥ Donate ↗", "ccm-donate compact"));

function closingList(d, n, { compact = false } = {}) {
  const list = upcomingClosings(d).slice(0, n);
  if (!list.length) return null;
  return h("ul", { class: `ccm-closings${compact ? " compact" : ""}`, role: "list" }, list.map((c) => h("li", {},
    h("b", {}, span(c)), h("span", {}, c.reason, !compact && c.note ? h("small", {}, ` · ${c.note}`) : null))));
}

/** "Today near Kannapolis": satellite pantries and tonight's supper (tomorrow's after supper's over). */
function todayList(d, now = new Date()) {
  const items = [], t = now.getHours() * 60 + now.getMinutes();
  for (const s of satellitesOn(d, now)) if (t < mins(s.close)) items.push(h("li", {}, h("b", {}, `${fmtClock(s.open)} – ${fmtClock(s.close)}`), h("span", {}, `${s.name}, ${s.host === s.name ? s.town : `${s.host.replace(/ Church$/, "")}, ${s.town}`}`)));
  const sup = supperOn(d, now);
  if (sup && t < mins(d.samaritans_table.end)) items.push(h("li", {}, h("b", {}, "5 PM"), h("span", {}, `Free supper: ${sup.place}`)));
  return items.length ? h("ul", { class: "ccm-today", role: "list" }, items) : null;
}

function needsChips(d, n) {
  const items = d.needs?.items || [];
  return items.length ? h("ul", { class: "ccm-needs", role: "list" }, items.slice(0, n).map((x) => h("li", {}, x))) : null;
}

/** The tile: CCM's logo as its title and its CEO on the right (like a shop's owner), from medium up. */
export function ccmTile(d, size, head, chiefHead) {
  const top = size === "s" || !chiefHead ? head("bread", CCM_COLOR, "CCM")
    : chiefHead("bread", CCM_COLOR, logoOf(d, `inline ${size}`) || "Cooperative Christian Ministry", { name: d.ceo.name, photo: d.ceo.photo }, "CEO");
  const next = upcomingClosings(d)[0];
  const nextLine = next && !closingOn(d, ymd(new Date())) ? h("p", { class: "tile-meta" }, `Closed ${span(next)}: ${next.reason}`) : null;
  if (size === "s") return h("div", { class: "tile-body ccm-tile" }, top, statusLine(d, { compact: true }), nextLine);
  const today = todayList(d);
  if (size === "m") return h("div", { class: "tile-body ccm-tile" }, top,
    h("div", { class: "tile-split top" }, h("div", {}, statusLine(d), actions(d)),
      h("div", {}, today ? [h("div", { class: "mini-head bb-mh" }, "Today near Kannapolis"), today]
        : [h("div", { class: "mini-head bb-mh" }, "Closings"), closingList(d, 3, { compact: true })])));
  const left = h("div", {}, statusLine(d), actions(d),
    today ? h("div", { class: "mini-head" }, "Today near Kannapolis") : null, today,
    upcomingClosings(d).length ? h("div", { class: "mini-head" }, "Pantry closings") : null, closingList(d, 3, { compact: true }));
  if (size === "xl") left.append(h("div", { class: "mini-head" }, "Free suppers, 5 PM (Samaritan's Table)"),
    h("ul", { class: "ccm-today", role: "list" }, d.samaritans_table.sites.map((x) => h("li", {}, h("b", {}, x.except ? "Mon (not 2nd)" : `${DAYS[x.day]}s`), h("span", {}, x.place)))));
  if (size === "l") return h("div", { class: "tile-body ccm-tile" }, top, left, d.needs?.items?.length ? [h("div", { class: "mini-head" }, "The pantry needs"), needsChips(d, 4)] : null);
  return h("div", { class: "tile-body ccm-tile" }, top, h("div", { class: "tile-split top" }, left,
    h("div", {}, h("div", { class: "mini-head bb-mh" }, "The pantry needs"), needsChips(d, 7),
      h("div", { class: "mini-head" }, "Food given out, by year"), yearBars(d, "food_lbs", { fmt: tons, mini: true, height: 110 }),
      h("p", { class: "tile-meta" }, "Behind on rent or a utility bill? Up to $500, once every 2 years."))));
}

// ---------- charts: four years from the annual reports ----------

const n0 = (v) => v.toLocaleString("en-US");

/** One measure by fiscal year, as bars (a single series: the title names it, no legend). */
function yearBars(d, key, { fmt = n0, height = 190, mini = false } = {}) {
  const box = h("div", { class: `ccm-chart${mini ? " mini" : ""}` }), t = tokens();
  const rows = d.years.map((y) => ({ fy: y.fy, v: y[key] }));
  const draw = (tries) => {
    if (!box.isConnected) return tries && requestAnimationFrame(() => draw(tries - 1));
    fill(box, Plot.plot({
      ...plotBase(box.clientWidth || 300, { height, marginLeft: mini ? 6 : 52, marginRight: 6, marginTop: mini ? 16 : 10, marginBottom: 22 }),
      x: { label: null, domain: rows.map((r) => r.fy), padding: 0.3, tickSize: 0 },
      y: mini ? { axis: null } : { label: null, grid: false, ticks: 4, tickFormat: (v) => fmt(v) },
      marks: [
        mini ? null : Plot.gridY({ stroke: t.grid, strokeOpacity: 1, ticks: 4 }),
        Plot.barY(rows, { x: "fy", y: "v", fill: logoColor("yellow"), rx: 4, insetLeft: 1, insetRight: 1 }),
        Plot.ruleY([0], { stroke: t.baseline }),
        mini ? Plot.text(rows, { x: "fy", y: "v", text: (r) => fmt(r.v), dy: -7, fill: t.muted, fontSize: 10 }) : null,
        mini ? null : Plot.tip(rows, Plot.pointerX({ x: "fy", y: "v", title: (r) => `FY ${r.fy}\n${fmt(r.v)}` })),
      ],
    }));
  };
  requestAnimationFrame(() => draw(120));
  return box;
}

/** Evictions and utility cut-offs avoided, side by side each year. */
function helpBars(d) {
  const box = h("div", { class: "ccm-chart" }), t = tokens();
  const series = [["evictions_avoided", "Evictions avoided", logoColor("blue")], ["cutoffs_avoided", "Utility cut-offs avoided", logoColor("red")]];
  const rows = d.years.flatMap((y) => series.map(([k, label]) => ({ fy: y.fy, what: label, v: y[k] })));
  const draw = (tries) => {
    if (!box.isConnected) return tries && requestAnimationFrame(() => draw(tries - 1));
    fill(box, Plot.plot({
      ...plotBase(box.clientWidth || 300, { height: 210, marginLeft: 40, marginRight: 6, marginTop: 10, marginBottom: 22 }),
      fx: { label: null, padding: 0.2, domain: d.years.map((y) => y.fy) },
      x: { axis: null, domain: series.map((x) => x[1]), padding: 0.12 },
      y: { label: null, grid: false, ticks: 4 },
      color: { domain: series.map((x) => x[1]), range: series.map((x) => x[2]) },
      marks: [
        Plot.gridY({ stroke: t.grid, strokeOpacity: 1, ticks: 4 }),
        Plot.barY(rows, { fx: "fy", x: "what", y: "v", fill: "what", rx: 4 }),
        Plot.ruleY([0], { stroke: t.baseline }),
        Plot.tip(rows, Plot.pointer({ fx: "fy", x: "what", y: "v", title: (r) => `FY ${r.fy}\n${r.what}: ${n0(r.v)}` })),
      ],
    }));
  };
  requestAnimationFrame(() => draw(120));
  return h("div", {}, legend(series.map(([, label, color]) => ({ label, color }))), box);
}

const tons = (v) => `${Math.round(v / 2000)} tons`;

function numbersPane(d) {
  const ys = d.years, first = ys[0], last = ys.at(-1);
  const fig = (title, sub, chart) => h("figure", { class: "card" }, h("figcaption", {}, h("h3", {}, title), sub ? h("p", { class: "sub" }, sub) : null), chart);
  const pct = (a, b) => Math.round((100 * (b - a)) / a);
  return [
    h("div", { class: "grid" },
      fig("Food given out", `${tons(last.food_lbs)} in FY ${last.fy}, ${pct(first.food_lbs, last.food_lbs)}% more than FY ${first.fy}.`, yearBars(d, "food_lbs", { fmt: tons })),
      fig("Household visits for groceries", `${n0(last.visits)} in FY ${last.fy}, ${pct(first.visits, last.visits)}% more than FY ${first.fy}. Visits, not households: a family can come once a month.`, yearBars(d, "visits"))),
    h("div", { class: "grid" },
      fig("Rent and utility help", `CCM gave $${n0(first.aid_dollars)} in FY ${first.fy}, a year that included the pandemic's Emergency Rental Assistance program, and $${n0(last.aid_dollars)} in FY ${last.fy}.`, helpBars(d)),
      fig("Families housed", `${last.families_housed} families in FY ${last.fy}. FY ${first.fy} counts families served by its Homeless to Housing Stability program.`, yearBars(d, "families_housed"))),
    fig("Volunteers", `${n0(last.volunteers)} volunteers gave ${n0(last.volunteer_hours)} hours in FY ${last.fy} (${n0(first.volunteers)} gave ${n0(first.volunteer_hours)} in FY ${first.fy}).`, yearBars(d, "volunteers", { height: 160 })),
    h("p", { class: "tile-meta" }, "From CCM's annual reports: ", ...ys.flatMap((y, i) => [i ? ", " : "", ext(y.report, `FY ${y.fy}`)]),
      ". A few figures repeat word for word from one report to the next and are left out as likely carried over."),
  ];
}

// ---------- the window ----------

function card(title, ...kids) { return h("section", { class: "card" }, title ? h("h3", {}, title) : null, ...kids); }
const linkBtn = (label, onclick) => h("button", { type: "button", class: "link-btn ccm-link", onclick }, label);

function foodPane(d) {
  const cc = d.crisis_center, now = new Date(), st = d.samaritans_table;
  const supTonight = supperOn(d, now);
  return [
    upcomingClosings(d).length ? h("section", { class: "card ccm-closed-card" }, h("h3", {}, "Pantry closings"),
      h("p", { class: "tile-meta" }, "The Crisis Center food pantry will be closed:"), closingList(d, 8)) : null,
    h("div", { class: "grid" },
      card("The Crisis Center food pantry",
        h("p", {}, cc.how), h("p", {}, h("b", {}, "Who: "), cc.eligibility),
        h("ul", { class: "gem-prices", role: "list" },
          h("li", {}, h("span", {}, "Monday – Friday"), h("b", {}, "10 AM – 1 PM")),
          h("li", {}, h("span", {}, "Thursday evenings, for working clients"), h("b", {}, "4 – 6 PM"))),
        h("p", { class: "tile-meta" }, cc.address, " · ", h("a", { href: tel(d.phone) }, d.phone)),
        h("div", { class: "pk-links" }, ext(cc.map, "Directions ↗"),
          linkBtn("Rider Route 5 stops at CCM ›", () => openWindow("rider")))),
      card("Pre-order your food", h("p", {}, cc.preorder.text),
        h("div", { class: "gem-actions" }, ext(cc.preorder.registered, "Already registered: order ↗", "btn-primary"), ext(cc.preorder.new, "Not yet registered ↗", "btn-secondary")),
        h("div", { class: "pk-links" }, ext(cc.preorder.faq, "Questions ↗")),
        h("p", { class: "tile-meta" }, cc.fresh))),
    card("Pantries near Kannapolis",
      h("p", { class: "tile-meta" }, d.satellites_note),
      h("ul", { class: "ccm-sats", role: "list" }, d.satellites.map((s) => {
        const today = satellitesOn(d, now).includes(s);
        return h("li", { class: today ? "today" : "" }, h("div", {}, h("b", {}, s.name), h("span", { class: "tile-meta" }, `${s.host} · ${s.town}${s.how ? ` · ${s.how.toLowerCase()}` : ""}`)),
          h("div", { class: "ccm-when" }, today ? h("span", { class: "ccm-tag" }, "Today") : null, s.when, " ", ext(s.map, "Map ↗")));
      })),
      h("div", { class: "pk-links" }, linkBtn("Every food pantry and free meal in the county: Food Resources ›", () => openWindow("food")))),
    card("Samaritan's Table: a free supper",
      h("p", {}, st.about),
      h("ul", { class: "ccm-sats", role: "list" }, st.sites.map((s) => h("li", { class: supTonight === s ? "today" : "" },
        h("div", {}, h("b", {}, `${DAYS[s.day]}s${s.except ? `, except ${s.except}` : ""}`), h("span", { class: "tile-meta" }, `${s.place}${s.host ? ` (${s.host})` : ""}`)),
        h("div", { class: "ccm-when" }, supTonight === s ? h("span", { class: "ccm-tag" }, "Tonight") : null, s.address, " ", ext(s.map, "Map ↗"))))),
      h("p", { class: "tile-meta" }, st.gaps)),
    h("div", { class: "grid" },
      card("Mobile food pantry", d.mobile_notice ? h("p", { class: "ccm-notice" }, d.mobile_notice.text) : null, h("p", {}, d.mobile_pantry),
        h("div", { class: "pk-links" }, ext(d.links.food, "Food page (mobile pantry dates) ↗"))),
      card("Pantry Proven Plates", h("p", {}, h("i", {}, cc.cookbook.title), ": ", cc.cookbook.about),
        h("div", { class: "pk-links" }, ext(cc.cookbook.english, "English ↗"), ext(cc.cookbook.spanish, "Español ↗")))),
  ];
}

function moneyPane(d) {
  const f = d.financial;
  return [
    h("section", { class: "card ccm-money" }, h("h3", {}, "Help with rent or a utility bill"), h("p", {}, f.what),
      h("div", { class: "ccm-stat big" }, h("b", {}, "$500"), h("span", {}, f.max)),
      h("p", {}, f.first),
      h("div", { class: "gem-actions" }, ext(f.apply, "Apply for financial assistance ↗", "btn-primary"), h("a", { href: tel(d.phone) }, `☎ ${f.phone_ext}`))),
    h("div", { class: "grid" },
      card("What you'll need", h("ul", { class: "pk-rules" }, f.bring.map((x) => h("li", {}, x))), h("p", { class: "tile-meta" }, f.after)),
      card("Where", h("p", {}, f.office), h("ul", { class: "gem-prices", role: "list" }, h("li", {}, h("span", {}, "Office hours"), h("b", {}, f.office_hours))),
        h("p", { class: "tile-meta" }, f.dream_center),
        h("div", { class: "pk-links" }, ext(f.classes.url, `${f.classes.label} ↗`), ext(f.page, "Financial assistance page ↗")))),
  ];
}

function housingPane(d) {
  const ho = d.housing, gp = ho.grace_place;
  return [
    card("Path to Stability", h("p", {}, ho.what),
      h("div", { class: "ccm-levels" }, ho.levels.map((l) => h("div", { class: "ccm-level" },
        h("span", { class: "bb-next-label" }, `Level ${l.n} · ${l.months}`), h("b", {}, l.name),
        h("ul", { role: "list" }, h("li", {}, l.home), h("li", {}, l.care), h("li", {}, l.goals), h("li", {}, h("b", {}, l.fee))))))),
    h("div", { class: "grid" },
      card("Who can apply", h("ul", { class: "pk-rules" }, ho.criteria.map((x) => h("li", {}, x))), h("p", { class: "tile-meta" }, ho.apply_note),
        h("div", { class: "pk-links" }, ext(ho.page, "Housing page and application ↗"), ext(ho.elsewhere.url, `${ho.elsewhere.label} ↗`))),
      h("section", { class: "card ccm-kann" }, h("div", { class: "bb-next-label" }, "In Kannapolis"), h("h3", {}, gp.name), h("p", {}, gp.text),
        h("p", { class: "tile-meta" }, gp.where), h("div", { class: "pk-links" }, ext(gp.url, "Grace Place ↗")))),
    card("Coming: the Tucker Rebuilders Campus", h("p", {}, ho.rebuilders), h("div", { class: "pk-links" }, ext(ho.rebuilders_url, "rebuilderscampus.com ↗"),
      linkBtn("Students without a home in the three districts: Homeless Students ›", () => openWindow("homeless")))),
  ];
}

function givePane(d, now = new Date()) {
  const v = d.volunteer, x = d.christmas || {}, iso = ymd(now), xmas = iso <= `${now.getFullYear()}-12-25` && now.getMonth() >= 9;
  return [
    h("div", { class: "grid" },
      d.needs?.items?.length ? card("The pantry needs", needsChips(d, 12), d.needs.note ? h("p", { class: "tile-meta" }, d.needs.note) : null, h("p", {}, d.give.dropoff)) : null,
      card("Give", h("p", {}, "Online, by mail (PO Box 1717, Concord, NC 28026), by text or Venmo, or with stock."),
        h("div", { class: "gem-actions" }, ext(d.give.donate, "Donate ↗", "btn-primary"), ext(d.give.page, "Ways to give ↗")))),
    xmas && (x.adopt_status || x.shoebox_deadline) ? card("Christmas at CCM",
      x.adopt_status ? h("p", {}, h("b", {}, "Adopt-A-Family: "), x.adopt_status) : null,
      x.shoebox_deadline ? h("p", {}, h("b", {}, "Senior Care & Share Shoeboxes: "), x.shoebox_deadline < iso ? `were due ${short(x.shoebox_deadline, { month: "long", day: "numeric" })}. Thank you!` : `drop off by ${short(x.shoebox_deadline, { weekday: "long", month: "long", day: "numeric" })}, Monday – Friday 10 AM – 1 PM at the Crisis Center.`) : null,
      h("div", { class: "pk-links" }, ext(d.links.christmas, "Christmas programs ↗"))) : null,
    card("Volunteer", h("p", {}, v.what),
      h("div", { class: "gem-actions" }, ext(v.apply, "New volunteers, 16 and up: start here ↗", "btn-primary"),
        h("a", { href: tel(v.coordinator.phone) }, `☎ ${v.coordinator.name}, ${v.coordinator.title}: ${v.coordinator.phone}`)),
      h("p", { class: "tile-meta" }, v.court)),
  ];
}

function aboutPane(d) {
  const im = d.impact;
  return [
    card(`What CCM did in ${im.year}`, h("div", { class: "ccm-stats" }, d.stats.map((s) => h("div", {}, h("b", {}, s.value), h("span", {}, s.label)))),
      h("p", {}, im.county),
      h("div", { class: "mini-head" }, `Where the money went (${im.expenses_total})`),
      h("ul", { class: "ccm-spend", role: "list" }, im.expenses.map((e) => h("li", {}, h("span", {}, e.what), h("span", { class: "cm-bar" }, h("i", { style: { width: `${e.pct}%` } })), h("b", {}, `${e.pct}%`)))),
      h("div", { class: "pk-links" }, ext(im.report, "2025 Annual Report (PDF) ↗"), ext(d.links.newsletters, "Newsletters ↗"))),
    h("div", { class: "grid" },
      card("Mission", h("p", {}, d.mission), h("p", {}, d.about),
        h("div", { class: "el-owner-card ccm-ceo" }, d.ceo.photo ? h("img", { src: d.ceo.photo, alt: d.ceo.name, loading: "lazy" }) : null,
          h("div", {}, h("b", {}, d.ceo.name), h("span", {}, `${d.ceo.title}, Cooperative Christian Ministry`)))),
      card("Since 1981", h("p", {}, d.history), h("blockquote", { class: "ccm-verse" }, `“${d.verse.text}” `, h("cite", {}, d.verse.ref)),
        h("div", { class: "pk-links" }, ext(d.links.facebook, "Facebook ↗"), ext(d.links.instagram, "Instagram ↗"), ext(d.links.youtube, "YouTube ↗"), ext(d.seniors.url, `${d.seniors.label} ↗`)))),
  ];
}

export function renderCcm(d) {
  const root = document.getElementById("ccm-body");
  // One long page (Brad, Dec. 8, 2026: not tabs): each part under its own heading, with jump links at the top.
  const parts = [["food", "Food", foodPane], ["money", "Rent & bills", moneyPane], ["housing", "Housing", housingPane],
    ["give", "Give & volunteer", givePane], ["numbers", "By the numbers", numbersPane], ["about", "About CCM", aboutPane]];
  const secs = parts.map(([k, label, fn]) => h("section", { class: "ccm-part", id: `ccm-${k}`, "aria-labelledby": `ccm-${k}-h` },
    h("h3", { class: "about-h ccm-part-h", id: `ccm-${k}-h` }, label), ...fn(d).filter(Boolean)));
  const jump = h("nav", { class: "ccm-jump", "aria-label": "On this page" }, h("span", {}, "On this page:"),
    parts.map(([k, label]) => h("button", { type: "button", class: "link-btn", onclick: () => document.getElementById(`ccm-${k}`)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }) }, label)));
  const today = todayList(d);
  fill(root,
    h("section", { class: "card ccm-hero" },
      h("div", {}, logoOf(d, "hero"), h("div", { class: "bb-next-label" }, "Food · rent help · housing"), h("h3", {}, d.name),
        h("p", { class: "gem-p" }, `${d.tagline}. Serving ${d.serves}, Kannapolis included.`),
        h("div", { class: "gem-actions" }, preorder(d), ext(d.give.donate, "♥ Donate ↗", "ccm-donate"), h("a", { href: tel(d.phone) }, `☎ ${d.phone}`), ext(d.crisis_center.map, "Directions ↗"))),
      h("div", { class: "ccm-hero-side" }, statusLine(d),
        today ? [h("div", { class: "mini-head" }, "Today near Kannapolis"), today] : null)),
    jump, ...secs,
    h("p", { class: "note" }, "From Cooperative Christian Ministry's website: closings, pantry needs and the Christmas programs are read once a day (updated ", d.generated,
      "); hours, pantries, suppers, help and housing are copied from its pages, and the yearly figures from its ", ext(d.impact.report, "2025 Annual Report"),
      ". Open/closed is worked out on your device. Call ", d.phone, " to be sure."));
}
