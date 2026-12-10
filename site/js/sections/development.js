// City Planning: What's Being Built: the City Planning Department's development projects (etl/build_development.py, read weekly):
// what's proposed, approved, under construction and finished, the new homes in the works, and a map. Brad, Dec. 9, 2026.
import { h, fill, legend } from "../ui.js";
import { projection, pathOf, svgEl } from "../minimap.js";
import { makeMap, firstLabelLayer, maplibregl } from "../maps.js";
import { tokens } from "../theme.js";
import { openWindow } from "../os.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
export const DEV_COLOR = "#c77d1e";
const KIND_COLOR = { Residential: "#3fa66b", Commercial: "#3f7fd9", Industrial: "#8a63d2", "Mixed Use": "#d9773f", City: "#2f9aa8", School: "#d4a62a", Civic: "#c2557a" };
const STAGES = [
  { key: "planned", label: "Proposed & in review", match: (s) => s === "Proposed" || s === "In review" },
  { key: "approved", label: "Approved", match: (s) => s === "Approved" },
  { key: "building", label: "Under construction", match: (s) => s === "Under construction" },
  { key: "done", label: "Completed", match: (s) => s === "Complete" },
];
const inWorks = (p) => ["Proposed", "In review", "Approved", "Under construction"].includes(p.status);
const n = (v) => v.toLocaleString("en-US");

/** New homes (houses, townhomes and apartments the City lists) in residential and mixed-use projects at these stages:
 *  under construction or approved, which are coming, apart from those only proposed or in review, which may not be
 *  approved (Brad, Dec. 9, 2026: "do all three"). */
const homes = (d, statuses) => d.projects.filter((p) => statuses.includes(p.status) && ["Residential", "Mixed Use"].includes(p.kind)).reduce((s, p) => s + (p.units || 0), 0);
export const homesComing = (d) => homes(d, ["Under construction", "Approved"]);
export const homesProposed = (d) => homes(d, ["Proposed", "In review"]);
export const count = (d, key) => d.projects.filter((p) => STAGES.find((x) => x.key === key).match(p.status)).length;
/** "As of April 2026": the City last updated its development map then; shown with the numbers so nobody takes them as today's. */
export const asOf = (d, long = false) => (d.updated ? `As of ${new Date(`${d.updated}T12:00`).toLocaleDateString("en-US", long ? { month: "long", day: "numeric", year: "numeric" } : { month: "long", year: "numeric" })}` : null);

/** The headline numbers: homes under way, more proposed, the date they're from, and projects at each stage. */
export function stats(d, { compact = false, brief = false, tiny = false } = {}) {
  return h("div", { class: `dv-stats${compact ? " compact" : ""}` },
    h("div", { class: "dv-stat big" }, h("b", {}, n(homesComing(d))), h("small", {}, tiny ? "new homes under way" : "new homes under construction or approved"),
      tiny ? null : h("small", { class: "dvb-more" }, `+ ${n(homesProposed(d))} more proposed`),
      asOf(d) ? h("small", { class: "dv-asof" }, tiny ? asOf(d) : `${asOf(d)}, the City's latest update`) : null),
    brief ? null : h("div", { class: "dv-stat-row" }, STAGES.slice(0, compact ? 3 : 4).map((s) => h("div", { class: "dv-stat" }, h("b", {}, count(d, s.key)), h("small", {}, s.label)))));
}

/** The city (its limits, from the Streets widget's data) with a dot for each project not finished, by kind. */
export function devMap(d, roads, { cls = "", all = false } = {}) {
  if (!roads?.boundary) return null;
  const decode = (flat) => { const [x0, y0] = roads.origin, out = []; for (let i = 0; i < flat.length; i += 2) out.push([x0 + flat[i] / roads.scale, y0 + flat[i + 1] / roads.scale]); return out; };
  const rings = roads.boundary.map(decode);
  const P = projection(rings.flat(), { pad: 0.03 });
  const list = d.projects.filter((p) => p.at && (all || inWorks(p)));
  const svg = svgEl("svg", { viewBox: `0 0 ${P.W} ${P.H}`, class: `dv-svg ${cls}`, role: "img", preserveAspectRatio: "xMidYMid meet",
    "aria-label": `Map of Kannapolis with ${list.length} development projects${all ? "" : " not yet finished"}, colored by kind` });
  svg.append(svgEl("path", { class: "tr-city rd-limits", d: rings.map((ring) => pathOf(P.pt, ring) + "Z").join("") }));
  for (const p of list) {
    const [x, y] = P.pt(p.at);
    const c = svgEl("circle", { cx: x, cy: y, r: p.status === "Complete" ? 4 : 6, fill: KIND_COLOR[p.kind] || "#888", class: `dv-dot${p.status === "Complete" ? " done" : ""}` });
    c.append(svgEl("title", {}, `${p.name}: ${p.adds || p.type || p.kind} (${p.status})`));
    svg.append(c);
  }
  return h("div", { class: `dv-map ${cls}` }, svg);
}

const line = (p) => [p.adds || p.type, p.address].filter(Boolean).join(" · ");

/** A project in the lists; with `onSelect`, a button that takes the map to it (Brad, Dec. 9, 2026). */
function projectItem(p, onSelect) {
  const body = [h("i", { class: "dv-kind", style: { background: KIND_COLOR[p.kind] || "#888" }, "aria-hidden": "true" }),
    h("div", {}, h("b", {}, p.name), h("small", {}, line(p)),
      h("small", { class: "dvb-meta" }, [p.kind, p.rezoning ? `rezoning ${p.rezoning}` : null, p.finished ? `finished ${new Date(`${p.finished}T12:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })}` : null].filter(Boolean).join(" · ")))];
  return h("li", {}, onSelect && p.at
    ? h("button", { class: "dv-item dv-pick", type: "button", "aria-label": `Show ${p.name} on the map`, onclick: () => onSelect(p) }, ...body, h("span", { class: "dv-go", "aria-hidden": "true" }, "📍"))
    : h("div", { class: "dv-item" }, ...body));
}

/** The Planning & Zoning Commission's meetings, from the Public Meetings widget's data (meetings.json, the City's
 *  CivicClerk portal): the next one with its agenda once posted, and the recent ones with their packets (Brad, Dec. 10, 2026). */
const PZ = /planning\s*(and|&)\s*zoning/i;
const localDate = (s) => { const [d, t = "00:00"] = s.split("T"), [y, m, dd] = d.split("-").map(Number), [hh, mm] = t.split(":").map(Number); return new Date(y, m - 1, dd, hh, mm); };
export function pzMeetings(meetings, now = new Date()) {
  const all = (meetings?.meetings || []).filter((m) => PZ.test(`${m.category || ""} ${m.title}`) && !m.canceled).sort((a, b) => a.start.localeCompare(b.start));
  const next = all.find((m) => localDate(m.start) >= new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  return { next, past: all.filter((m) => m !== next && localDate(m.start) < now).reverse() };
}
const whenText = (m, opts = { weekday: "long", month: "long", day: "numeric" }) => {
  const d = localDate(m.start);
  return `${d.toLocaleDateString("en-US", opts)}, ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
};
/** "Next P&Z meeting: Tue, Dec 15" for the tile. */
export function pzLine(meetings, { compact = false } = {}) {
  const { next } = pzMeetings(meetings);
  return next ? h("p", { class: "tile-meta dv-pz-line" }, compact ? "🏛 Planning & Zoning: " : "🏛 Next Planning & Zoning meeting: ", h("b", { class: "nowrap" }, whenText(next, { weekday: "short", month: "short", day: "numeric" }).replace(":00 ", " "))) : null;
}
function pzCard(meetings) {
  const { next, past } = pzMeetings(meetings);
  if (!next && !past.length) return null;
  const doc = (m) => m.agenda?.url ? h("a", { href: m.agenda.url, target: "_blank", rel: "noopener" }, `${m.agenda.type || "Agenda"} ↗`) : null;
  return h("section", { class: "card dv-pz" }, h("h3", {}, "Planning & Zoning Commission"),
    h("p", { class: "tile-meta" }, "Development cases (rezonings, site plans, subdivisions) go to the Planning & Zoning Commission, and many then to City Council, at public hearings anyone can speak at."),
    next ? h("div", { class: "dv-pz-next" }, h("div", { class: "bb-next-label" }, "Next meeting"), h("b", {}, whenText(next)),
      h("div", { class: "tile-meta" }, next.location || ""),
      h("div", {}, doc(next) || ext(next.meeting_url, "Agenda not posted yet: the meeting's page ↗"))) : null,
    past.length ? [h("h4", {}, "Recent meetings"), h("ul", { class: "dv-pz-past", role: "list" }, past.slice(0, 4).map((m) => h("li", {},
      h("span", {}, whenText(m, { month: "short", day: "numeric", year: "numeric" }).replace(/, \d+:\d+ [AP]M$/, "")), doc(m) || ext(m.meeting_url, "Meeting page ↗"),
      m.minutes?.url ? h("a", { href: m.minutes.url, target: "_blank", rel: "noopener" }, "Minutes ↗") : null)))] : null,
    h("button", { class: "pill-btn", type: "button", onclick: () => openWindow("meetings") }, "📅 All City meetings (Public Meetings)"));
}

/** The tile's short list: proposed and in review first (what's newest), then approved, then under construction. */
export function shortList(d, k) {
  return h("ul", { class: "dv-list compact", role: "list" }, d.projects.filter(inWorks).slice(0, k).map((p) => h("li", {},
    h("i", { class: "dv-kind", style: { background: KIND_COLOR[p.kind] || "#888" }, "aria-hidden": "true" }),
    h("span", {}, h("b", {}, p.name), h("small", {}, [p.status, p.adds || p.type].filter(Boolean).join(" · "))))));
}

export function renderDevelopment(d, roads, boundaries, meetings) {
  const kinds = [...new Set(d.projects.map((p) => p.kind).filter(Boolean))];
  // The window's map zooms down to the streets (Brad, Dec. 9, 2026): the site's MapLibre basemap with a dot per project
  const mapBox = h("div", { class: "map dv-zoommap", id: "dv-map", role: "img", "aria-label": `Map of ${d.projects.length} development projects in Kannapolis, by kind` });
  // Tap a project in the lists: scroll up to the map, glide there (a jump under reduced motion), zoom in and open it
  let theMap = null, popup = null;
  const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const popupFor = (p) => h("div", { class: "dv-pop" }, h("b", {}, p.name), h("div", {}, [p.status, p.adds || p.type].filter(Boolean).join(" · ")),
    p.address ? h("div", {}, p.address) : null, p.rezoning ? h("div", {}, `Rezoning ${p.rezoning}`) : null);
  const open = (p) => { popup?.remove(); popup = new maplibregl.Popup({ offset: 10 }).setLngLat(p.at).setDOMContent(popupFor(p)).addTo(theMap); };
  const select = (p) => {
    if (!theMap) return;
    mapBox.scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "center" });
    const go = { center: p.at, zoom: Math.max(theMap.getZoom(), 15.5) };
    if (still()) theMap.jumpTo(go); else theMap.flyTo({ ...go, duration: 1400 });
    theMap.once("moveend", () => open(p));
  };
  fill(document.getElementById("development-body"),
    h("section", { class: "card dv-hero" }, stats(d),
      h("p", { class: "tile-meta" }, "From the City Planning Department's map of current and upcoming development", d.updated ? `, last updated ${asOf(d, true).replace("As of ", "")}; a project's stage may have changed since` : "", ".")),
    pzCard(meetings), // above the map (Brad, Dec. 10, 2026)
    h("section", { class: "card" }, h("div", { class: "rd-two dv-two" }, mapBox,
      h("div", {}, h("h3", {}, "On the map"), h("p", { class: "tile-meta" }, "Every project, by kind; finished ones are smaller and faded. Zoom in to see the streets, and tap a dot for the project."),
        legend(kinds.map((k) => ({ label: k, color: KIND_COLOR[k] || "#888" })))))),
    STAGES.map((s) => {
      const list = d.projects.filter((p) => s.match(p.status));
      return list.length ? h("section", { class: "card" }, h("h3", {}, `${s.label} (${list.length})`), h("ul", { class: "dv-items", role: "list" }, list.map((p) => projectItem(p, select)))) : null;
    }),
    h("p", { class: "note" }, "From the City of Kannapolis Planning Department's development map, the data behind its ", ext(d.story, "2026 Development in Kannapolis story map"),
      ", read weekly. New homes count the houses, townhomes and apartments the City lists for residential and mixed-use projects: under construction or approved, and separately those only proposed or in review, which may not be approved. Labels are the City's, put in one style. ",
      "Planning cases go to the Planning & Zoning Commission and City Council; their meetings are in Public Meetings."));

  const pts = d.projects.filter((p) => p.at);
  if (!pts.length) return;
  const lons = pts.map((p) => p.at[0]), lats = pts.map((p) => p.at[1]);
  const geo = { type: "FeatureCollection", features: pts.map((p, i) => ({ type: "Feature", id: i, geometry: { type: "Point", coordinates: p.at },
    properties: { i, kind: p.kind || "", done: p.status === "Complete" ? 1 : 0 } })) };
  makeMap(mapBox, { bounds: [[Math.min(...lons) - 0.01, Math.min(...lats) - 0.01], [Math.max(...lons) + 0.01, Math.max(...lats) + 0.01]] }).then((map) => {
    theMap = map;
    // the city limits, dashed, as on the site's other maps (Brad, Dec. 9, 2026)
    const cityF = boundaries?.features?.find((f) => f.properties.year === "current");
    if (cityF) {
      map.addSource("dv-city", { type: "geojson", data: cityF });
      map.addLayer({ id: "dv-city", type: "line", source: "dv-city", paint: { "line-color": tokens().text, "line-width": 1.6, "line-dasharray": [3, 2], "line-opacity": 0.75 } }, firstLabelLayer(map));
    }
    map.addSource("dv", { type: "geojson", data: geo });
    map.addLayer({ id: "dv-dots", type: "circle", source: "dv", paint: {
      "circle-color": ["match", ["get", "kind"], ...Object.entries(KIND_COLOR).flat(), "#888"],
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, ["case", ["==", ["get", "done"], 1], 3, 5], 15, ["case", ["==", ["get", "done"], 1], 6, 10]],
      "circle-opacity": ["case", ["==", ["get", "done"], 1], 0.5, 0.95],
      "circle-stroke-color": "#ffffff", "circle-stroke-width": 1.2 } });
    map.on("click", "dv-dots", (e) => open(pts[e.features[0].properties.i]));
    map.on("mouseenter", "dv-dots", () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", "dv-dots", () => { map.getCanvas().style.cursor = ""; });
  });
}
