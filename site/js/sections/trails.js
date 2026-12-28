// Greenways & Trails: the Carolina Thread Trail in and around Kannapolis (Dec. 26, 2026: "there exists land
// conservation and a 'carolina thread trail' that connects kannapolis greenways"; "build it"). The trail's segments,
// open or planned, from the Catawba Lands Conservancy's public map (etl/build_trails.py, weekly); each trail's details
// from its page on the Thread Trail's own map, and the Thread Trail's figures, hand-kept (data/manual/trails.json).
// Parks & Recreation's greenway cards link here, and this window links back.
import { h, fill } from "../ui.js";
import { SHAPED, VIZ, watchViz } from "./clustertiles.js";
import { part, gTile } from "../goldilocks.js";
import { openWindow } from "../os.js";
import { miniMap, projection, cityRings, satFrame } from "../minimap.js";
import { makeMap, maplibregl } from "../maps.js";

const OPEN = "#3a8f4e", PLANNED = "#9aa59c";
const ext = (url, label, cls = "") => (url ? h("a", { href: url, target: "_blank", rel: "noopener", class: cls }, label) : null);
const mi = (n) => `${(Math.round(n * 10) / 10).toFixed(1)} mi`;
const dir = (p) => `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`;

/** Open trails by name, miles summed from the map, each with its hand-kept details (or none). */
function openTrails(T, city) {
  const by = new Map();
  for (const s of T.segments) {
    if (!s.open || s.city !== city || !s.name) continue;
    const o = by.get(s.name) || { name: s.name, mapMiles: 0, surface: s.surface };
    o.mapMiles += s.miles; by.set(s.name, o);
  }
  return [...by.values()].map((o) => {
    const d = (T.trails || []).find((t) => t.seg === o.name) || {};
    return { ...o, ...d, label: d.label || o.name.replace(/^DT /, "Downtown ") };
  }).sort((a, b) => b.mapMiles - a.mapMiles);
}

/** The planned corridors, by name ("Rd" and "Road" as one), the longest first; short pieces and unnamed ones left out. */
function plannedCorridors(T) {
  const by = new Map();
  for (const s of T.segments) {
    if (s.open) continue;
    const name = (s.corridor || "").replace(/\bRd\b\.?/g, "Road").replace(/\bAv\b\.?/g, "Avenue").trim();
    if (!name || /^proposed trail$/i.test(name) || /^from proposed/i.test(name)) continue;
    const o = by.get(name) || { name, miles: 0, city: 0 };
    o.miles += s.miles; if (s.city) o.city += s.miles; by.set(name, o);
  }
  return [...by.values()].filter((o) => o.miles >= 2).sort((a, b) => b.miles - a.miles);
}

/** One trail's pieces joined end to end (each next piece the one whose end is nearest), for the hiker to walk. */
function chain(T, name) {
  const left = T.segments.filter((s) => s.open && s.name === name).flatMap((s) => s.paths).filter((p) => p.length > 1);
  if (!left.length) return [];
  const d = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  left.sort((a, b) => Math.min(a[0][1], a.at(-1)[1]) - Math.min(b[0][1], b.at(-1)[1])); // start at the south end
  let line = left.shift(); if (line[0][1] > line.at(-1)[1]) line = [...line].reverse();
  while (left.length) {
    const end = line.at(-1);
    let best = 0, flip = false, bd = Infinity;
    left.forEach((p, i) => { const a = d(end, p[0]), b = d(end, p.at(-1)); if (a < bd) { bd = a; best = i; flip = false; } if (b < bd) { bd = b; best = i; flip = true; } });
    const next = left.splice(best, 1)[0];
    line = line.concat(flip ? [...next].reverse() : next);
  }
  return line;
}

/** A hiker walking the greenway and back on the tile's map (Dec. 26, 2026: "format the widget more fun"). The
 *  layer over the map moves by transform only (on the compositor), turning to face the way it walks; it walks only while
 *  on screen and the page is showing, and stands still at the trailhead for reduced motion. */
function hiker(T, boundaries, P) {
  const line = chain(T, "Irish Buffalo Creek Greenway");
  const walker = h("span", { class: "tt-walker", "aria-hidden": "true" }, h("span", { class: "tt-hiker" }, "🚶"));
  if (line.length < 2) return null;
  const pct = (p) => { const [x, y] = P.pt(p); return [(x / P.W) * 100, (y / P.H) * 100]; };
  const pts = line.map(pct), at = (q) => `translate(${q[0].toFixed(2)}%, ${q[1].toFixed(2)}%)`;
  walker.style.transform = at(pts[0]);
  if (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches) return walker;
  // even steps: each point's place in the walk by distance along the line, out and back
  const dist = [0]; for (let i = 1; i < pts.length; i++) dist.push(dist[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = dist.at(-1) || 1, out = pts.map((q, i) => ({ transform: at(q), offset: (dist[i] / L) * 0.48 }));
  const back = pts.map((q, i) => ({ transform: at(q), offset: 0.52 + (1 - dist[i] / L) * 0.48 })).reverse();
  const frames = [...out, { transform: at(pts.at(-1)), offset: 0.5 }, ...back.slice(0)].sort((a, b) => a.offset - b.offset);
  const east = pts.at(-1)[0] > pts[0][0]; // the emoji faces left: turned around when the walk heads right
  const face = [{ transform: `scaleX(${east ? -1 : 1})`, offset: 0 }, { transform: `scaleX(${east ? -1 : 1})`, offset: 0.5 }, { transform: `scaleX(${east ? 1 : -1})`, offset: 0.5001 }, { transform: `scaleX(${east ? 1 : -1})`, offset: 1 }];
  let anims = null;
  const start = () => {
    if (anims) return anims.forEach((a) => a.play());
    const o = { duration: 18000, iterations: Infinity, easing: "linear" };
    anims = [walker.animate(frames, o), walker.firstChild.animate(face, { ...o, easing: "steps(1, end)" })];
  };
  if (typeof IntersectionObserver === "function") new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? start() : anims?.forEach((a) => a.pause()))).observe(walker);
  return walker;
}

/** The trail drawn over the city limits: open in green, planned dashed, and the hiker on Irish Buffalo Creek. */
function trailMap(T, boundaries, cls = "", walk = true) {
  const lines = [];
  for (const s of T.segments) for (const p of s.paths) lines.push(s.open ? { coords: p, stroke: OPEN, width: 11, cls: "tt-open" } : { coords: p, stroke: PLANNED, width: 6, dash: "14 12", cls: "tt-plan" });
  lines.sort((a, b) => (a.cls === "tt-open") - (b.cls === "tt-open")); // open on top
  const m = T.miles, pad = 0.04;
  // zoomed in on the trails open in the city, with a margin of town around them, not the whole city limits
  // (Dec. 26, 2026: "do the same nice trail zoom in on greenways page tiles that have little maps")
  const pts = T.segments.filter((s) => s.open && s.city).flatMap((s) => s.paths).flat();
  let fit = null;
  if (pts.length) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const hw = Math.max((Math.max(...xs) - Math.min(...xs)) * 0.75, 0.04), hh = Math.max((Math.max(...ys) - Math.min(...ys)) * 0.75, 0.03);
    fit = [[cx - hw, cy - hh], [cx + hw, cy + hh]];
  }
  const box = miniMap({ boundaries, lines, fit, sat: "tile:trails", cls: `tt-map ${cls}`, label: `Map of the Carolina Thread Trail in Kannapolis: ${m.open_city} miles open (solid green) and ${m.planned_city} more planned inside the city limits (dashed)`, pad });
  const city = cityRings(boundaries);
  const air = satFrame("tile:trails"); // the hiker walks in the same frame as the picture
  if (walk && city.length) { const w = hiker(T, boundaries, air ? projection(air, { pad: 0 }) : projection(fit || city.flat(), { pad })); if (w) box.append(w); }
  return box;
}

/** A wooden trail signpost: a board for each trail, its miles carved in, pointing this way and that. */
// short enough for one line on a phone's tile: the place, not the kind ("Moss Creek", not "Hector H. Henry Greenway (Moss Creek)")
const short = (t) => {
  let n = (t.label || t.name).replace(/^Downtown Kannapolis sidewalks$/, "Downtown");
  const paren = n.match(/\(([^)]+)\)/); if (paren) return paren[1];
  n = n.replace(/\s*-\s*.*Section$/, "").replace(/^.*\//, "").replace(/^DT /, "");
  return n.replace(/ (Greenway|Sidewalk|Wilderness Trail|Park Trail|Trail)$/, "").replace(/^Walter Safrit Park$/, "Safrit Park").replace(/^Downtown Concord$/, "Concord").trim();
};
const surface = (t) => ({ Greenway: "Paved", Sidewalk: "Sidewalk", "Natural Surface": "Dirt path", "Crushed Gravel": "Gravel" }[t.surface] || "Path");
export const signpost = (trails, cls = "") => h("div", { class: `tt-post ${cls}`, role: "list", "aria-label": "Trails and their lengths" }, h("i", { class: "tt-pole", "aria-hidden": "true" }),
  trails.map((t, i) => h("div", { class: `tt-board ${i % 2 ? "l" : "r"}`, role: "listitem" }, h("b", {}, short(t)), h("span", {}, t.miles ? `${t.miles} mi` : mi(t.mapMiles)))));

/** At an easy 3 miles an hour, one way. */
const walkTime = (miles) => { const m = Math.round((miles / 3) * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 >= 5 ? ` ${m % 60} min` : ""}`; };

export function trailsTile(T, size, head, boundaries) {
  const m = T.miles, top = head("trail", T.color, "Greenways & Trails");
  const big = h("div", { class: "tt-big" }, h("b", {}, `${m.open_city} miles`), h("span", {}, "of the Carolina Thread Trail open in Kannapolis"));
  const list = (n) => h("ul", { class: "ub-mini tt-mini" }, openTrails(T, true).filter((t) => t.text).slice(0, n).map((t) => h("li", {}, h("b", {}, t.label), h("span", {}, t.miles ? `${t.miles} mi` : mi(t.mapMiles)))));
  const key = h("p", { class: "tile-meta tt-key" }, h("i", { class: "tt-sw open" }), "Open ", h("i", { class: "tt-sw plan" }), `Planned: ${m.planned_city} more miles in the city`);
  if (size === "s") return h("div", { class: "tile-body tt-body" }, top, big);
  if (size === "m") return h("div", { class: "tile-body tt-body" }, top, h("div", { class: "tt-m" }, trailMap(T, boundaries, "sm"), big));
  const preserves = [h("div", { class: "mini-head" }, "Nature preserves nearby"),
    h("ul", { class: "ub-mini tt-mini" }, (T.preserves || []).map((p) => h("li", {}, h("b", {}, p.name), h("span", {}, `${p.miles} mi`))))];
  const named = openTrails(T, true).filter((t) => t.text);
  if (size === "l") return h("div", { class: "tile-body tt-body" }, top, h("div", { class: "tile-split top" }, trailMap(T, boundaries), h("div", {}, big, signpost(named.slice(0, 4)), ...preserves)), key);
  return h("div", { class: "tile-body tt-body" }, top, h("div", { class: "tile-split top" }, trailMap(T, boundaries, "lg"), h("div", {}, big, signpost(named.slice(0, 5)), ...preserves)), key);
}

/** The window's top in Home's style (Dec. 26, 2026: "let's try to apply our home page widget style to the
 *  window"): a lead-in with the big fact, then glance tiles, each with a picture, a tap taking you to its part below.
 *  The tall one is the trailhead sign over the signpost of the city's trails. */
function glanceCluster(T, city, plans) {
  const m = T.miles, C = T.ctt, named = city.filter((t) => t.text);
  const jump = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  const tile = (area, size, body, to, label) => h("article", { class: `tile-w size-${size} tt-gt`, style: `grid-area:${area}` },
    h("button", { class: "tile-open", type: "button", "aria-label": label, onclick: jump(to) }), body);
  const longest = named[0], mins = (mi) => Math.round((mi / 3) * 60);
  const pres = (T.preserves || [])[0];
  const lead = h("article", { class: "tile-w size-tall cl-story-tile tt-lead", style: "grid-area:st;--cl:#3a8f4e" },
    h("div", { class: "tile-body cl-story" }, h("h2", { class: "cl-kicker" }, "Greenways & Trails"),
      h("div", { class: "cl-big" }, h("b", {}, String(m.open_city)), h("span", { class: "cl-big-unit" }, "Miles"), h("span", { class: "cl-big-label" }, "Of the Carolina Thread Trail open in Kannapolis")),
      h("p", { class: "cl-lede" }, `Kannapolis' greenways are links in a regional network of trails across ${C.counties} counties in two states.`),
      // jump links to the window's parts (one long page: the owner's CCM pattern)
      h("div", { class: "mini-head cl-list-head" }, "Inside"),
      h("ul", { class: "cl-list tt-inside" }, [["tt-live-map", "Map"], ["tt-open", "Open in Kannapolis"], ["tt-near", "Close by"], ["tt-plan", "Planned"], ["tt-pres", "Nature preserves"], ["tt-ctt", "The Carolina Thread Trail"]]
        .map(([id, t]) => h("li", {}, h("button", { type: "button", class: "link-btn", onclick: jump(id) }, t))))));
  const sign = tile("a", "tall", h("div", { class: "tile-body tt-signtile" },
    h("div", { class: "tt-sign sm" }, h("small", {}, "Carolina Thread Trail"), h("b", {}, "Kannapolis")), signpost(named.slice(0, 5))), "tt-open", "Go to the trails open in Kannapolis");
  const g = (o) => SHAPED.glance({ opens: "trails", ...o });
  const tiles = [
    longest && tile("b", "s", g({ icon: "trail", color: "#3a8f4e", title: "Lace up", big: walkTime(longest.miles || longest.mapMiles),
      viz: VIZ.bars(named.slice(0, 4).map((t, i) => ({ label: short(t), value: mins(t.miles || t.mapMiles), text: `${mins(t.miles || t.mapMiles)} min`, mine: i === 0 })), { stack: true }),
      label: `to walk ${short(longest)} one way at an easy 3 mph` }), "tt-open", "Go to the trails open in Kannapolis"),
    tile("c", "s", g({ icon: "trail", color: "#4f9e3c", title: "Built so far", hero: true, inside: `${Math.round((m.open_city / (m.open_city + m.planned_city)) * 100)}%`,
      viz: VIZ.ring(m.open_city / (m.open_city + m.planned_city)), label: `of the city's Thread Trail` }), "tt-live-map", "Go to the map"),
    plans.length && tile("d", "s", g({ icon: "road", color: "#8c9a2c", title: "On the way", big: `${m.planned_area} mi`, viz: VIZ.cols([...plans].reverse().map((p) => p.miles)),
      label: "planned in and around the city" }), "tt-plan", "Go to the planned routes"),
    pres && tile("e", "s", g({ icon: "leaf", color: "#13a0a0", title: "Into the woods", big: `${pres.acres} acres`,
      viz: VIZ.waffle([{ label: pres.name, value: pres.acres }, { label: "Other", value: Math.max(0, T.cabarrus.acres - pres.acres) }], ["#13a0a0", "rgba(255,255,255,.18)"]),
      label: pres.name }), "tt-pres", "Go to the nature preserves"),
  ].filter(Boolean);
  const el = h("section", { class: "cl cl-glance tt-cl", style: "--cl:#3a8f4e", "aria-label": "Greenways & Trails at a glance" }, h("div", { class: "tt-grid" }, lead, sign, ...tiles));
  requestAnimationFrame(() => watchViz(el)); // the pictures play as they come into view, and again each time they come back
  return el;
}

/** Where a trail is: the city faintly, every trail in thin gray, this one drawn bold in its tile's color (dashed when
 *  only planned). Dec. 26, 2026, of the trail drawn alone: "it doesn't make visual sense". */
function locator(T, boundaries, pick, dashed = false) {
  const mine = T.segments.filter(pick).flatMap((s) => s.paths).filter((p) => p.length > 1);
  if (!mine.length) return null;
  const city = cityRings(boundaries);
  const lines = T.segments.filter((s) => !pick(s)).flatMap((s) => s.paths).map((p) => ({ coords: p, stroke: "currentColor", width: 9, cls: "tt-other" }))
    .concat(mine.map((p) => ({ coords: p, stroke: "#3a8f4e", width: dashed ? 34 : 44, dash: dashed ? "60 40" : null, cls: "tt-mine" })));
  // a dot on it too, so a short piece still shows at this size (one for each trail, when a tile shows several)
  const pts = [...new Set(T.segments.filter(pick).map((s) => s.name))].map((n) => {
    const all = T.segments.filter((s) => pick(s) && s.name === n).flatMap((s) => s.paths).flat(); const mid = all[Math.floor(all.length / 2)];
    return { lon: mid[0], lat: mid[1], r: 34, fill: "#3a8f4e", cls: "tt-pin" };
  });
  // zoomed in on this trail with some of the town around it, not the whole city (Dec. 26, 2026: "you could
  // certainly zoom in a little bit on these maps"): the trail's own extent, at least about 1.4 miles wide
  const xs = mine.flat().map((p) => p[0]), ys = mine.flat().map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const hw = Math.max((Math.max(...xs) - Math.min(...xs)) * 0.8, 0.012), hh = Math.max((Math.max(...ys) - Math.min(...ys)) * 0.8, 0.007);
  const frame = [[cx - hw, cy - hh], [cx + hw, cy + hh]];
  const el = h("span", { class: "gl-viz gl-locator", "aria-hidden": "true", "data-viz": "locator" });
  // its aerial picture, by what it shows (etl/build_sat.py makes one for each trail, group and corridor)
  const picked = T.segments.filter(pick);
  const sat = dashed ? `plan:${[...new Set(picked.map((x) => (x.corridor || "").replace(/\bRd\b\.?/g, "Road").replace(/\bAv\b\.?/g, "Avenue").trim()))].sort().join("|")}`
    : `open:${[...new Set(picked.map((x) => x.name))].sort().join("|")}`;
  if (satFrame(sat)) el.classList.add("sat");
  el.append(miniMap({ boundaries, lines, sat, points: pts, fit: frame, aspect: 0.45, cls: "tt-loc", label: "", pad: 0.02, labels: false }));
  return el;
}

/** The page's hours, shorter: "8a–8p Apr–Sep; 8a–5p Oct–Mar" (each time range with its months, whichever order the
 *  page writes them in); left as written when it doesn't read that way. */
function shortHours(raw, now = new Date()) {
  const s0 = String(raw).trim();
  if (/^dawn\s*-\s*dusk$/i.test(s0)) return "Dawn to dusk";
  const s = s0.replace(/^Park Hours:\s*/i, "")
    .replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g, (m) => m.slice(0, 3))
    .replace(/\s\d{1,2}(st|nd|rd|th)\b/g, "").replace(/\s+thru\s+/gi, "-")
    .replace(/(\d{1,2})(?::00)?\s*([ap])\.?m?\.?/g, "$1$2");
  const times = s.match(/\d{1,2}[ap]\s*-\s*\d{1,2}[ap]/g) || [], months = s.match(/[A-Z][a-z]{2}\s*-\s*[A-Z][a-z]{2}/g) || [];
  const dash = (x) => x.replace(/\s*-\s*/, "–");
  if (!times.length || times.length !== months.length) return s0;
  // only this month's hours (Dec. 26, 2026: "the hours can be relevant to this month"); a month in two
  // ranges (a page writing "November-March" and "March-November") shows both, rather than guessing
  const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], m = now.getMonth();
  const has = (r) => { const [a, b] = r.split(/\s*-\s*/).map((x) => M.indexOf(x)); return a <= b ? m >= a && m <= b : m >= a || m <= b; };
  const fits = months.map((r, k) => has(r) ? k : -1).filter((k) => k >= 0);
  if (fits.length === 1) return `${dash(times[fits[0]])} (${dash(months[fits[0]])})`;
  return times.map((t, k) => `${dash(t)} ${dash(months[k])}`).join("; ");
}

/** What a trail's page lists, as a row of small icons and words: restrooms, parking, dogs, bikes, access, fees,
 *  difficulty and hours (Dec. 26, 2026: "I want relevant information from these pages added to window; things
 *  like restrooms, amenities"). Read weekly from the page (build_trails.py). */
function amenityRow(a, t = null) {
  if (!a) return null;
  // where the counted spaces are, when the trail's own note names one lot ("Vietnam Veterans Park, 50 to 75 spaces"):
  // the greenway has a small lot at Rogers Lake Road too (Dec. 28, 2026: "50–75 at Vietnam Veterans")
  const lot = (t?.parking || "").match(/^([^,]+?)(?: Park)?, \d/)?.[1];
  const uses = a.uses || [], items = [
    a.restrooms && [a.restrooms === "Yes" ? "🚻" : "🚫", a.restrooms === "Yes" ? "Restrooms" : "No restrooms", a.restrooms !== "Yes"],
    a.parking && ["🅿️", lot ? `${a.parking.replace("-", "–")} at ${lot}` : `${a.parking.replace("-", "–")} spaces`],
    /leash/i.test(a.pets || "") && ["🐕", "Dogs on leash"], /not permitted/i.test(a.pets || "") && ["🚫", "No dogs", true],
    uses.some((u) => /biking/i.test(u)) && ["🚲", "Bikes"],
    uses.some((u) => /accessible/i.test(u)) && ["♿", "Accessible"],
    a.fees === "No" && ["🎟️", "Free"],
    a.difficulty && ["⛰️", a.difficulty],
    a.hours && ["🕐", shortHours(a.hours)],
  ].filter(Boolean);
  return h("ul", { class: "tt-am", "aria-label": "Amenities" }, items.map(([i, t, no]) => h("li", { class: no ? "no" : null }, h("span", { "aria-hidden": "true" }, i), t)));
}

/** A photo from the trail's page, its credit on it: a picture tile of its own, or the top of a preserve's tile. */
const photo = (P, cls = "") => {
  const el = h("span", { class: `gl-viz gl-photo ${cls}`, "data-viz": "photo" }, h("img", { src: P.src, alt: P.alt, loading: "lazy", decoding: "async" }), h("small", {}, `Photo: ${P.credit}`));
  return el;
};
/** Trails with a photo first, each photo's tile just before its trail's. */
const withPhotos = (list) => [...list.filter((t) => t.photo), ...list.filter((t) => !t.photo)].flatMap((t) => t.photo ? [{ photoOf: t }, t] : [t]);
const photoTile = (t) => h("article", { class: "tile-w size-s tt-gt tt-phototile" },
  t.page ? h("a", { class: "tile-open", href: t.page, target: "_blank", rel: "noopener", "aria-label": `${t.label || t.name}: photos on its Thread Trail page` }) : null,
  h("div", { class: "tile-body" }, photo(t.photo, "big"), h("b", { class: "tt-photo-cap" }, t.label || t.name)));

export function renderTrails(T, boundaries) {
  const body = document.getElementById("trails-body"), m = T.miles, C = T.ctt;
  const mapBox = h("div", { class: "map tt-live", id: "tt-live-map", role: "region", "aria-roledescription": "map", "aria-label": `Map of the Carolina Thread Trail around Kannapolis: open segments in green, planned ones dashed` });
  const city = openTrails(T, true), near = openTrails(T, false).filter((t) => t.mapMiles >= 0.3);
  const plans = plannedCorridors(T), ibc = (T.trails || []).find((t) => t.bridges), lake = (T.trails || []).find((t) => t.area_miles);
  // a trail's tile: its shape, its length, what it's made of and the walk; a tap opens its page on the Thread Trail's map
  // (the City's two loop greenways: Parks & Recreation, which has them); Directions when it has a trailhead
  const trailTile = (t, color) => gTile({ icon: "trail", color, title: short(t), big: t.miles ? `${t.miles} mi` : mi(t.mapMiles), viz: locator(T, boundaries, (s) => s.open && s.name === t.name),
    label: `${/gravel/i.test(t.kind || "") ? "Paved + gravel" : surface(t)} · ${walkTime(t.miles || t.mapMiles)} walk`,
    action: t.lat ? { href: dir(t), label: "Directions" } : null },
  t.page || (t.city ? () => openWindow("parks") : null), t.page ? `${t.label}: its page on the Thread Trail map` : t.city ? `${t.label}: Parks & Recreation` : t.label, amenityRow(t.amenities, t));
  /** The short pieces (under a mile, no page of their own) together in one tile: one map, a line each (
   *  Dec. 26, 2026: "some of these smaller things take up a lot of room"). */
  const isShort = (t) => !t.page && (t.miles || t.mapMiles) < 1;
  const shortTile = (list, color) => {
    const names = new Set(list.map((t) => t.name)), total = list.reduce((a, t) => a + (t.miles || t.mapMiles), 0);
    const rows = h("ul", { class: "tt-shortlist" }, list.map((t) => {
      const name = short(t), m = t.miles || t.mapMiles, txt = [h("b", {}, name), h("span", {}, `${mi(m)} · ${walkTime(m)}`)];
      return h("li", {}, t.city ? h("button", { type: "button", class: "link-btn", onclick: () => openWindow("parks"), "aria-label": `${name}: Parks & Recreation` }, ...txt) : txt);
    }));
    return gTile({ icon: "trail", color, title: "Short stretches", big: mi(total), viz: locator(T, boundaries, (s) => s.open && names.has(s.name)),
      label: "together, each under a mile" }, null, "Short stretches", rows);
  };
  const pack = (list, colors) => {
    const long = list.filter((t) => !isShort(t)), shorts = list.filter(isShort);
    const tiles = withPhotos(long).map((t, i) => t.photoOf ? { el: photoTile(t.photoOf) } : { el: trailTile(t, colors[i % colors.length]) });
    if (shorts.length > 1) tiles.push({ el: shortTile(shorts, colors[tiles.length % colors.length]) });
    else shorts.forEach((t) => tiles.push({ el: trailTile(t, colors[tiles.length % colors.length]) }));
    return tiles;
  };
  const mapTile = h("article", { class: "tile-w tt-gt tt-maptile" }, h("div", { class: "tile-body" }, mapBox,
    h("p", { class: "tile-meta tt-key" }, h("i", { class: "tt-sw open" }), "Open ", h("i", { class: "tt-sw plan" }), "Planned (not built yet; plans can change)")));
  const pres = T.preserves || [];
  fill(body,
    glanceCluster(T, city, plans),

    part({ id: "tt-open", name: "Open in Kannapolis", color: "#3a8f4e", big: ibc?.bridges, unit: "bridges", label: "over Irish Buffalo Creek on the city's longest greenway",
      lede: "Paved greenways, a gravel path in the woods and Downtown sidewalks: every piece a link in the Thread Trail.",
      cols: 4, tiles: [{ el: mapTile, w: 4 }, ...pack(city.map((t) => ({ ...t, city: !t.page && /Bakers|8th/.test(t.name) })), ["#3a8f4e", "#4f9e3c", "#2f8a6a", "#5aa05a"])] }),

    near.length && part({ id: "tt-near", name: "Close by", color: "#4f9e3c", big: lake?.area_miles, unit: "miles", label: `of trails in the Lake Corriher Wilderness Area, ${lake?.where}`,
      lede: "Next door in Landis and Concord, more of the Thread Trail.", cols: 4, tiles: pack(near, ["#4f9e3c", "#6aa03a", "#3f9e6a"]) }),

    plans.length && part({ id: "tt-plan", name: "Planned", color: "#8c9a2c", big: m.planned_city, unit: "miles",
      label: m.planned_city > m.open_city ? `planned inside the city limits, more than the ${m.open_city} open today` : "planned inside the city limits", lede: "Routes on the Thread Trail's plan, not built yet. Plans can change, and a route on the map isn't a date.",
      tiles: plans.map((p, i) => ({ el: gTile({ icon: "road", color: ["#8c9a2c", "#9a8a2c", "#7a9a3c"][i % 3], title: p.name.replace(/ Corridor$/, ""), big: mi(p.miles),
        viz: locator(T, boundaries, (s) => !s.open && (s.corridor || "").replace(/\bRd\b\.?/g, "Road").replace(/\bAv\b\.?/g, "Avenue").trim() === p.name, true),
        label: p.city >= 0.5 ? `${mi(p.city)} in Kannapolis` : "planned" }, null, p.name) })) }),

    pres.length && part({ id: "tt-pres", name: "Nature preserves", color: "#13a0a0", big: T.cabarrus.acres.toLocaleString(), unit: "acres",
      label: `the Catawba Lands Conservancy protects in Cabarrus County, on ${T.cabarrus.properties} properties`, lede: "Two have trails open to everyone.",
      cols: 4, // each preserve's photo standing tall beside it (Dec. 26, 2026: "I love the vertical photo")
      tiles: pres.flatMap((p, i) => { const th = (T.trailheads || []).find((x) => x.trail.replace(/ Preserve/, "") === p.trail.replace(/ Preserve/, "")) || {};
        return [p.photo && { el: photoTile({ ...p, label: p.name }) }, { el: gTile({ icon: "leaf", color: ["#13a0a0", "#1b8f9e"][i % 2], title: p.name.replace(/ Preserve$/, ""), big: `${p.acres} acres`, viz: VIZ.dots(Math.round(p.acres / 10), "dot"), // a dot for every 10 acres: the dots match the number above them (Dec. 26)
          label: `${p.miles}-mile trail${/kayak/i.test(p.text) ? " · kayak launch" : ` · ${p.where}`}`, action: th.lat ? { href: dir(th), label: "Directions" } : null }, p.page, `${p.name}: its page on the Thread Trail map`, amenityRow(p.amenities)), w: 1 }].filter(Boolean); }) }),

    part({ id: "tt-ctt", name: "The Carolina Thread Trail", color: "#199e70", big: `${C.miles_open}+`, unit: "miles", label: `of trail open across ${C.counties} counties in two states`, lede: "A regional network of greenways, trails and blueways, led by the Catawba Lands Conservancy.",
      tiles: [
        { el: gTile({ icon: "paddle", color: "#1f8fb3", title: "Grab a paddle", big: `${C.blueway_open} mi`, viz: VIZ.split(C.blueway_open, C.blueway_open + C.miles_open), label: "of trails on the water" }, C.url, "The Carolina Thread Trail's site") },
        { el: gTile({ icon: "road", color: "#199e70", title: "Still to build", big: `${C.to_build} mi`, viz: VIZ.split(C.miles_open, C.miles_open + parseInt(String(C.to_build).replace(/\D/g, ""), 10)), label: "of trail still to come" }, C.url, "The Carolina Thread Trail's site") },
        { el: gTile({ icon: "pin", color: "#2f8a6a", title: "Find a trail", big: `${C.counties} counties`, viz: VIZ.dots(C.counties, "dot"), label: "on the Thread Trail's map", action: { href: C.map, label: "Trail map ↗" } }, C.map, "The Thread Trail's trail map") },
      ] }),

    h("p", { class: "tile-meta tt-src" }, `Trail routes from the Catawba Lands Conservancy's public map, read weekly (last ${T.generated}); `, ext(C.clc_map, "its map ↗"),
      `. Trail details from each trail's page on the Thread Trail's map; its figures from its site (read ${C.read}). Lengths are the trails' own where they post one, else measured on the map.`));

  const bounds = [[-80.70, 35.43], [-80.59, 35.57]];
  makeMap(mapBox, { bounds }).then((map) => {
    // the window was still opening when the map was made: fit again once it has its size
    const fit = () => { map.resize(); map.fitBounds(bounds, { padding: 16, animate: false }); };
    fit(); setTimeout(fit, 450);
    const fc = (open) => ({ type: "FeatureCollection", features: T.segments.filter((s) => s.open === open).map((s) => ({ type: "Feature", properties: { name: s.name || s.corridor }, geometry: { type: "MultiLineString", coordinates: s.paths } })) });
    map.addSource("tt-plan", { type: "geojson", data: fc(false) });
    map.addLayer({ id: "tt-plan", type: "line", source: "tt-plan", paint: { "line-color": PLANNED, "line-width": 3, "line-dasharray": [2, 2] }, layout: { "line-cap": "butt" } });
    map.addSource("tt-open", { type: "geojson", data: fc(true) });
    map.addLayer({ id: "tt-open-case", type: "line", source: "tt-open", paint: { "line-color": "#ffffff", "line-width": 8 }, layout: { "line-cap": "round", "line-join": "round" } });
    map.addLayer({ id: "tt-open", type: "line", source: "tt-open", paint: { "line-color": OPEN, "line-width": 5 }, layout: { "line-cap": "round", "line-join": "round" } });
    map.on("click", "tt-open", (e) => new maplibregl.Popup().setLngLat(e.lngLat).setText(e.features[0].properties.name).addTo(map));
    map.on("mouseenter", "tt-open", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "tt-open", () => { map.getCanvas().style.cursor = ""; });
    for (const t of T.trailheads || []) new maplibregl.Marker({ element: h("div", { class: "pk-marker", title: t.trail }, "🥾") }).setLngLat([t.lon, t.lat])
      .setPopup(new maplibregl.Popup({ offset: 14 }).setText(`${t.trail}: ${t.address}`)).addTo(map);
  });
}

const linkBack = () => h("button", { type: "button", class: "pill-btn", onclick: () => openWindow("parks") }, "Parks & Recreation ›");

/** The Parks & Recreation window's greenways, in this window's style (Dec. 26, 2026, of the plain cards left
 *  there: "we did all that amazing work on the greenways window and this is what you put on the Parks page? Tsk
 *  tsk"): a lead-in that opens Greenways & Trails, Irish Buffalo Creek's photo, and a tile for each of the City's two
 *  greenways with its locator map and the City's own parking advice (parks.json greenways). */
export function greenwayCluster(T, boundaries, cityWays = []) {
  if (!T?.segments?.length) return null;
  const all = openTrails(T, true), ibc = all.find((t) => /Irish Buffalo/.test(t.name));
  const park = (re) => cityWays.find((g) => re.test(g.name))?.parking;
  const parking = (txt) => txt ? h("p", { class: "tt-park" }, h("b", {}, "Parking: "), txt) : null;
  const both = (a, b) => (a || b) ? h("div", {}, a, b) : null;
  const tiles = [];
  if (ibc?.photo) tiles.push({ el: photoTile(ibc) });
  if (ibc) tiles.push({ el: gTile({ icon: "trail", color: "#3a8f4e", title: "Irish Buffalo Creek", big: `${ibc.miles || mi(ibc.mapMiles)}${ibc.miles ? " mi" : ""}`,
    viz: locator(T, boundaries, (s) => s.open && s.name === ibc.name), label: `${ibc.bridges ? `${ibc.bridges} bridges` : "Paved + gravel"} · ${walkTime(ibc.miles || ibc.mapMiles)} walk`,
    action: ibc.lat ? { href: dir(ibc), label: "Directions" } : null }, ibc.page, `${ibc.label}: its page on the Thread Trail map`,
    both(amenityRow(ibc.amenities, ibc), parking(park(/Irish Buffalo/)))) });
  const loop = cityWays.find((g) => /Bakers/.test(g.name));
  if (loop) tiles.push({ el: gTile({ icon: "trail", color: "#4f9e3c", title: "Bakers Creek & 8th Street", big: loop.length.replace(/-mile loop/, " mi"),
    viz: locator(T, boundaries, (s) => s.open && /Bakers|8th/.test(s.name)), label: /loop/.test(loop.length) ? "a loop, Bakers Creek Park to Village Park" : loop.route },
    null, loop.name, parking(loop.parking)) });
  const el = part({ id: "pk-greenways", name: "Greenways: walk & bike", color: "#3a8f4e", big: T.miles.open_city, unit: "miles",
    label: "of greenway open in Kannapolis, every piece a link in the Carolina Thread Trail",
    lede: "The trails near you, what's planned and the nature preserves nearby:", more: "Greenways & Trails ›",
    open: { label: "Open Greenways & Trails", go: () => openWindow("trails") }, tiles });
  return el;
}
