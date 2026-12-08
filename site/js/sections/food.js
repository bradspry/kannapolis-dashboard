// Food Resources (etl/build_food.py): food pantries, meals and food programs for people in need, from the Food tab of
// Cabarrus County's Resource Hub, in the hub's own words, about Kannapolis: places in the city, places nearby whose own
// words say they serve Kannapolis, and programs and phone lines. "Open today" reads each location's posted hours ("Mon/Tues/Thurs 8AM-11AM", "2nd Tuesday of the month",
// "M-F 9AM-1PM"); hours it can't be sure of ("every other Saturday", "changes every month") never count as today.
import { h, fill } from "../ui.js";
import { makeMap, firstLabelLayer, maplibregl } from "../maps.js";
import { cityRings } from "../minimap.js";
import { tokens } from "../theme.js";

export const FOOD_COLOR = "#c2702f";
// The county's logo (the one its jobs widget shows): every listing here is from its Resource Hub.
const countyLogo = (F, cls) => F.logo && h("span", { class: `el-logo ${cls} fd-logo` }, h("img", { src: F.logo, alt: "Cabarrus County logo" }));
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

const WD = { sun: 0, sunday: 0, su: 0, mon: 1, monday: 1, m: 1, mo: 1, tue: 2, tues: 2, tuesday: 2, tu: 2, wed: 3, wednesday: 3, w: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, th: 4,
  fri: 5, friday: 5, f: 5, sat: 6, saturday: 6, sa: 6 };
const word = (w) => WD[w.toLowerCase().replace(/s$/, "")] ?? WD[w.toLowerCase()];
const DAYW = "(sun(?:day)?s?|mon(?:day)?s?|tue(?:s(?:day)?)?s?|wed(?:nesday)?s?|thu(?:r(?:s(?:day)?)?)?s?|fri(?:day)?s?|sat(?:urday)?s?|su|mo|tu|th|sa|m|w|f)";
const NTH = { "1st": 1, first: 1, "2nd": 2, second: 2, "3rd": 3, third: 3, "4th": 4, fourth: 4, last: -1 };
const weekOf = (d) => Math.ceil(d.getDate() / 7);
const isLast = (d) => { const n = new Date(d); n.setDate(d.getDate() + 7); return n.getMonth() !== d.getMonth(); };

/** Which days a bit of hours text names: { days: Set, nth?: {n, day}, except?: {n, day} }; null if it names none. */
function daysIn(t) {
  const s = ` ${t.toLowerCase()} `;
  const nth = s.match(new RegExp(`\\b(1st|2nd|3rd|4th|first|second|third|fourth|last)\\s+${DAYW}\\b`));
  const exc = s.match(new RegExp(`except\\s+(?:the\\s+)?(1st|2nd|3rd|4th|first|second|third|fourth|last)\\s+${DAYW}\\b`));
  const days = new Set();
  let rest = s;
  if (exc) rest = rest.replace(exc[0], " ");
  if (nth && !exc) return { days: new Set([word(nth[2])]), nth: NTH[nth[1]] };
  for (const m of rest.matchAll(new RegExp(`\\b${DAYW}\\s*[-–]\\s*${DAYW}\\b`, "g"))) {
    const a = word(m[1]), b = word(m[2]);
    if (a == null || b == null) continue;
    for (let d = a; ; d = (d + 1) % 7) { days.add(d); if (d === b) break; }
    rest = rest.replace(m[0], " ");
  }
  for (const m of rest.matchAll(new RegExp(`\\b${DAYW}\\b(?![:.]?\\d)`, "g"))) { const d = word(m[1]); if (d != null) days.add(d); }
  if (!days.size) return null;
  return exc ? { days, except: { n: NTH[exc[1]], day: word(exc[2]) } } : { days };
}

const UNSURE = /every other|changes|check (?:the )?website|varies|call for (?:dates|schedules?)/i; // an appointment doesn't make the days uncertain
/** Is a location open on day d, by its posted hours? true, false, or null when its hours don't say (or can't be read
 *  for sure). Returns the part of the hours text for that day when true. */
export function openOn(loc, r, d = new Date()) {
  if (/24\s*\/\s*7/.test(loc.hours || "") || (!loc.hours && /24\s*\/\s*7/.test(r.details))) return { open: true, text: "24/7" }; // posted hours win over a 24/7 in the notes
  if (!loc.hours || UNSURE.test(loc.hours) || UNSURE.test(r.details)) return { open: null };
  // "Mon: 3-4:45PM, Wed: 10-11:30PM": each part's days; a part with none (a second time) belongs to the one before
  let last = null, any = false;
  const parts = loc.hours.split(/[,;]|\s+and\s+(?=[A-Za-z])/).map((p) => p.trim()).filter(Boolean);
  const hits = [];
  for (const p of parts) {
    const ds = daysIn(p) || last;
    last = ds;
    if (!ds) continue;
    any = true;
    let on = ds.days.has(d.getDay());
    if (on && ds.nth) on = ds.nth === -1 ? isLast(d) : weekOf(d) === ds.nth;
    if (on && ds.except && ds.except.day === d.getDay()) on = !(ds.except.n === -1 ? isLast(d) : weekOf(d) === ds.except.n);
    if (on) hits.push(p);
  }
  if (!any) return { open: null };
  return hits.length ? { open: true, text: hits.join(", ") } : { open: false };
}

/** "10AM-12PM", "9:15AM-10:30AM", "3-4:45PM", "8am- 5pm" -> [open, close] in minutes; null if no time range. */
export function timeRange(text) {
  const m = /(\d{1,2})(?::(\d\d))?\s*([ap])?\.?m?\.?\s*[-–]\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m/i.exec(text || "");
  if (!m) return null;
  const at = (h, mm, ap) => ((+h % 12) + (ap.toLowerCase() === "p" ? 12 : 0)) * 60 + (+mm || 0);
  const close = at(m[4], m[5], m[6]);
  let open = at(m[1], m[2], m[3] || m[6]);
  if (open > close && !m[3]) open -= 12 * 60; // "10-1PM": the start is the morning
  return open < close ? [open, close] : null;
}

/** Kannapolis resources open on day d, one row per resource (its first open location; `more` counts the others),
 *  the ones open only some days first (a Tuesday-morning pantry), every-weekday offices and 24/7 boxes after. */
export function openToday(F, d = new Date(), groups = ["kannapolis"]) {
  const out = [];
  const daysOpen = (loc, r) => [...Array(7)].reduce((n, _, i) => { const x = new Date(d); x.setDate(d.getDate() - d.getDay() + i); return n + (openOn(loc, r, x).open ? 1 : 0); }, 0);
  for (const g of groups) for (const r of F[g] || []) {
    const locs = r.locations.filter((loc) => (g !== "kannapolis" || loc.town === "Kannapolis") && openOn(loc, r, d).open);
    if (locs.length) out.push({ r, loc: locs[0], text: openOn(locs[0], r, d).text, more: locs.length - 1, group: g, days: daysOpen(locs[0], r) });
  }
  return out.sort((a, b) => a.days - b.days);
}

const tidy = (s) => (s && s === s.toUpperCase() && /[A-Z]{4}/.test(s) ? s.charAt(0) + s.slice(1).toLowerCase() : s); // the hub's ALL-CAPS notes, in sentence case
const phoneOf = (r) => r.contacts.find((c) => c.phone);
const tel = (p) => `tel:${p.replace(/[^0-9]/g, "")}`;

const todayRow = ({ r, loc, text, more }) => h("li", {}, h("b", {}, r.name), h("span", { class: "tile-meta" },
  [loc.label && !/^\d/.test(loc.label) ? loc.label.replace(/\s*\(.*\)$/, "") : null, loc.address.split(",")[0], text, more ? `+${more} more location${more > 1 ? "s" : ""}` : null].filter(Boolean).join(" · ")));

export function foodTile(F, size, head) {
  const top = h("div", { class: "lib-tile-head" }, head("basket", FOOD_COLOR, "Food Resources"), countyLogo(F, size));
  const now = new Date(), today = openToday(F, now), dayName = now.toLocaleDateString("en-US", { weekday: "long" });
  const k = F.kannapolis?.length || 0;
  const lede = h("div", { class: "bb-next-label" }, today.length ? `Open today in Kannapolis (${dayName})` : `Food help in Kannapolis`);
  const list = (n) => today.length ? h("ul", { class: "fd-today", role: "list" }, today.slice(0, n).map(todayRow))
    : h("p", { class: "tile-meta" }, `No Kannapolis pantry lists hours for ${dayName}. ${k} places and programs in the city: open for the list.`);
  const apply = ext(F.apply, "Apply for food stamps (ePASS) ↗", "btn-primary fd-apply");
  const meta = h("p", { class: "tile-meta" }, `${k} in Kannapolis${F.serves?.length ? ` · ${F.serves.length} nearby serving Kannapolis` : ""} · from Cabarrus County's Resource Hub`);
  if (size === "s") return h("div", { class: "tile-body" }, top, lede, h("p", { class: "tile-meta" }, today.length ? `${today.length} open today · ${k} in the city` : `${k} places in the city`));
  if (size === "m") return h("div", { class: "tile-body" }, top, lede, list(2), meta);
  if (size === "l") return h("div", { class: "tile-body" }, top, lede, list(5), h("div", { class: "fd-actions" }, apply), meta);
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top" },
    h("div", {}, lede, list(7)),
    h("div", {}, h("div", { class: "mini-head" }, "Programs & phone lines"),
      h("ul", { class: "fd-today", role: "list" }, (F.programs || []).slice(0, 4).map((r) => h("li", {}, h("b", {}, r.name), phoneOf(r) ? h("span", { class: "tile-meta" }, phoneOf(r).phone) : null))),
      h("div", { class: "fd-actions" }, apply), meta)));
}

function resource(r, d, here = false) {
  // `here`: a Kannapolis place lists its Kannapolis locations; its sites in other towns are counted, not listed
  const locs = here ? r.locations.filter((l) => l.town === "Kannapolis") : r.locations, others = r.locations.length - locs.length;
  return h("li", { class: "fd-item" },
    h("div", { class: "fd-head" }, h("b", {}, r.name), r.categories.length ? h("span", { class: "tile-meta" }, r.categories.join(" · ")) : null),
    r.details ? h("p", { class: "fd-details" }, tidy(r.details)) : null,
    locs.length ? h("ul", { class: "fd-locs", role: "list" }, ...locs.map((loc) => {
      const o = openOn(loc, r, d);
      return h("li", {}, o.open ? h("span", { class: "fd-today-chip" }, "Today") : null,
        loc.label ? h("span", {}, `${loc.label}: `) : null, loc.map ? ext(loc.map, loc.address) : loc.address, loc.hours ? h("span", { class: "tile-meta" }, ` (${loc.hours})`) : null);
    }), others ? h("li", { class: "tile-meta" }, `+${others} more location${others > 1 ? "s" : ""} in other towns (on the hub)`) : null) : null,
    r.contacts.length || r.websites.length ? h("p", { class: "fd-contacts" },
      ...r.contacts.flatMap((c) => [c.phone ? h("a", { href: tel(c.phone) }, `☎ ${c.label ? `${c.label}: ` : ""}${c.phone}`) : c.email ? h("a", { href: `mailto:${c.email}` }, `✉ ${c.email}`) : h("span", {}, c.text), " "]),
      ...r.websites.map((w) => [ext(w.url, `${w.label} ↗`), " "])) : null);
}

/** The map: every Kannapolis location (and each nearby place that serves Kannapolis) with a map point (Cabarrus County GIS's address points, or a checked
 *  Census match), green when it's open today; the city limits dashed over the base map's roads. Opens on the city. */
function foodMap(F, boundaries, now) {
  const el = h("div", { class: "map fd-map", role: "img", "aria-label": "Map of food pantries, meals and food programs in and around Kannapolis" });
  const pts = ["kannapolis", "serves"].flatMap((g) => (F[g] || []).flatMap((r) => r.locations.filter((l) => l.lat && (g !== "kannapolis" || l.town === "Kannapolis"))
    .map((loc) => ({ r, loc, open: openOn(loc, r, now).open })))); // a Kannapolis place's own sites in other towns stay off the map
  const card = h("section", { class: "card" }, h("h3", {}, "On the map"), el,
    h("p", { class: "fd-legend tile-meta" }, h("span", { class: "fd-dot open", "aria-hidden": "true" }), " Open today  ", h("span", { class: "fd-dot", "aria-hidden": "true" }), " Other days or hours to check",
      ` · ${pts.length} locations. Tap a marker for its hours.`));
  const cityF = boundaries?.features?.find((f) => f.properties.year === "current");
  const cb = cityF ? cityRings(boundaries).flat() : pts.filter((p) => p.loc.town === "Kannapolis").map((p) => [p.loc.lon, p.loc.lat]);
  const bounds = cb.length ? [[Math.min(...cb.map((p) => p[0])), Math.min(...cb.map((p) => p[1]))], [Math.max(...cb.map((p) => p[0])), Math.max(...cb.map((p) => p[1]))]] : undefined;
  queueMicrotask(() => makeMap(el, { bounds }).then((map) => { // once the card is on the page (a detached box has no size)
    // One step closer than the whole city (Brad, Dec. 1, 2026), centered on the Kannapolis places, which cluster north of the city's middle
    const here = pts.filter((p) => p.loc.town === "Kannapolis").map((p) => [p.loc.lon, p.loc.lat]);
    const mid = here.length ? [(Math.min(...here.map((p) => p[0])) + Math.max(...here.map((p) => p[0]))) / 2, (Math.min(...here.map((p) => p[1])) + Math.max(...here.map((p) => p[1]))) / 2] : map.getCenter();
    map.jumpTo({ center: mid, zoom: map.getZoom() + 1 });
    const t = tokens();
    if (cityF) {
      map.addSource("fd-city", { type: "geojson", data: cityF });
      map.addLayer({ id: "fd-city", type: "line", source: "fd-city", paint: { "line-color": t.text, "line-width": 1.6, "line-dasharray": [3, 2], "line-opacity": 0.75 } }, firstLabelLayer(map));
    }
    // closed ones first, so an open one is drawn on top where two share a spot
    for (const { r, loc, open } of [...pts].sort((a, b) => (a.open === true) - (b.open === true))) {
      const pop = h("div", { class: "fd-pop" }, h("b", {}, r.name), loc.label && !/^\d/.test(loc.label) ? h("div", {}, loc.label) : null, h("div", {}, loc.address),
        loc.hours ? h("div", {}, open ? h("span", { class: "fd-today-chip" }, "Today") : null, loc.hours) : h("div", { class: "tile-meta" }, "Hours: see its notes"),
        loc.map ? h("a", { href: loc.map, target: "_blank", rel: "noopener" }, "Directions ↗") : null);
      new maplibregl.Marker({ element: h("div", { class: `fd-marker${open ? " open" : ""}`, title: r.name }) })
        .setLngLat([loc.lon, loc.lat]).setPopup(new maplibregl.Popup({ offset: 10, maxWidth: "260px" }).setDOMContent(pop)).addTo(map);
    }
  }));
  return card;
}

export function renderFood(F, boundaries) {
  const now = new Date(), today = openToday(F, now), dayName = now.toLocaleDateString("en-US", { weekday: "long" });
  const group = (rs, title, blurb, open = true, here = false) => rs?.length ? h("details", { class: "card fd-group", open: open || null },
    h("summary", {}, h("h3", {}, `${title} (${rs.length})`), blurb ? h("span", { class: "tile-meta" }, blurb) : null),
    h("ul", { class: "fd-list", role: "list" }, rs.map((r) => resource(r, now, here)))) : null;
  fill(document.getElementById("food-body"),
    h("section", { class: "card fd-intro" }, countyLogo(F, "lg"), h("div", {},
      h("p", { class: "gem-p" }, "Food pantries, free meals and food programs for anyone who needs them, from Cabarrus County's Resource Hub: programs and phone lines, the places in Kannapolis, and the few nearby whose listings say they serve Kannapolis. Many ask you to call first or bring an ID: read each one's notes."),
      h("div", { class: "fd-actions" }, ext(F.apply, "Apply for food stamps (ePASS) ↗", "btn-primary"), ext(F.source, "Cabarrus County Resource Hub ↗", "pill-btn")))),
    h("section", { class: "card" }, h("h3", {}, `Open today in Kannapolis (${dayName})`),
      today.length ? h("ul", { class: "fd-today big", role: "list" }, today.map(todayRow))
        : h("p", { class: "tile-meta" }, `No Kannapolis pantry or meal lists hours for ${dayName}. See the programs and the places below.`),
      h("p", { class: "tile-meta" }, "From each place's posted hours. Hours that change (\"every other Saturday\", \"changes every month\") aren't counted: call to check.")),
    foodMap(F, boundaries, now),
    group(F.programs, "Programs & phone lines", "Help by phone or online, wherever you are", true), // the tile shows these, so they come first, open
    group(F.kannapolis, "In Kannapolis", null, true, true),
    group(F.serves, "Also serving Kannapolis", "In nearby towns; their listings say they serve Kannapolis", true),
    h("p", { class: "note" }, "From the Food tab of ", ext(F.source, "Cabarrus County's Resource Hub"), `, read daily (last ${F.read}); its words, its hours. The hub says: “${F.disclaimer}” `,
      "This widget is about Kannapolis: the hub lists places in other towns too."));
}
