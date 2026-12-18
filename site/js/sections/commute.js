// Commuting (Transportation tab; Brad, Dec. 7, 2026): where Kannapolis residents work and where the people who work
// in Kannapolis live, from the Census Bureau's LODES origin-destination data, the data behind OnTheMap
// (etl/build_commute.py). Primary jobs: one per worker. Published yearly, about two years behind.
import { h, fill, legend, segmentedBars } from "../ui.js";
import { tokens } from "../theme.js";
import { miniMap } from "../minimap.js";
import { makeMap, maplibregl } from "../maps.js";
import { openWindow } from "../os.js";

export const COMMUTE_COLOR = "#5a6fd6";
const ext = (href, label) => h("a", { href, target: "_blank", rel: "noopener" }, label);
const n0 = (v) => (v ?? 0).toLocaleString("en-US");
const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const miles = (a, b) => { // straight-line miles between two { lon, lat }
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 3959 * 2 * Math.asin(Math.sqrt(x));
};
const NEAR = 45; // the maps show places within this many miles; the lists show every place
const near = (d, list, within = NEAR) => list.filter((p) => miles(d.home, p) <= within);

/** "Charlotte  ████  7,476": the top places as bars. */
function bars(list, n, max = list[0]?.workers || 1, { compact = false } = {}) {
  return h("ol", { class: `cm-bars${compact ? " compact" : ""}`, role: "list" }, list.slice(0, n).map((p) => h("li", {},
    h("span", { class: "cm-name" }, p.name), h("span", { class: "cm-bar" }, h("i", { style: { width: `${(100 * p.workers) / max}%` } })), h("b", {}, n0(p.workers)))));
}

function stats(d, { compact = false } = {}) {
  const t = d.totals;
  return h("div", { class: `cm-stats${compact ? " compact" : ""}` },
    h("div", {}, h("b", {}, n0(t.commute_out)), h("small", {}, "commute out")),
    h("div", {}, h("b", {}, n0(t.commute_in)), h("small", {}, "commute in")),
    h("div", {}, h("b", {}, n0(t.live_and_work)), h("small", {}, "live & work here")));
}

/** Lines from Kannapolis to each nearby place, as thick as its share. */
function flowMap(d, list, boundaries, { labels = 8, cls = "mini" } = {}) {
  const c = tokens().series[0], places = near(d, list, 35).slice(0, 8), max = places[0]?.workers || 1;
  return miniMap({
    boundaries, cls: `cm-map ${cls}`, label: "Map of where Kannapolis residents work", pad: 0.08, // framed to the places themselves (taller than wide), so the map fills its half of the tile (Brad, Dec. 10, 2026)
    lines: places.map((p) => ({ coords: [[d.home.lon, d.home.lat], [p.lon, p.lat]], stroke: c, width: 3 + 22 * Math.sqrt(p.workers / max), cls: "cm-flow" })),
    points: [{ lon: d.home.lon, lat: d.home.lat, r: 16, fill: "var(--text-primary)", label: null },
      ...places.map((p, i) => ({ lon: p.lon, lat: p.lat, r: 7 + 9 * Math.sqrt(p.workers / max), fill: c, label: i < labels && !p.name.startsWith("Elsewhere in ") ? p.name : null, title: `${p.name}: ${n0(p.workers)}` }))],
    fit: [[d.home.lon, d.home.lat], ...places.map((p) => [p.lon, p.lat])],
  });
}

export function commuteTile(d, size, head, boundaries) {
  const t = d.totals, top = head("road", COMMUTE_COLOR, "Commuting");
  const lead = h("p", { class: "cm-lead" }, h("b", {}, `${pct(t.commute_out, t.residents_working)}%`), ` of working Kannapolis residents commute out of the city (${d.year})`);
  if (size === "s") return h("div", { class: "tile-body cm-tile" }, top, lead);
  if (size === "m") return h("div", { class: "tile-body cm-tile" }, top, stats(d, { compact: true }),
    h("div", { class: "mini-head" }, "Where residents work"), bars(d.out, 3, undefined, { compact: true }));
  return h("div", { class: "tile-body cm-tile" }, top, lead,
    h("div", { class: `cm-l ${size}` }, flowMap(d, d.out, boundaries),
      h("div", {}, stats(d, { compact: true }), h("div", { class: "mini-head" }, "Where residents work"), bars(d.out, size === "xl" ? 8 : 5, undefined, { compact: true }))));
}

/** "How they get there": the Census survey's Getting to Work chart, in the People window (Brad, Dec. 7, 2026). */
function howLink(census) {
  const c = census?.geographies?.Kannapolis?.commute;
  if (!c) return null;
  const n = census.geographies.Kannapolis.commute_people || {}, about = (k) => (n[k] ? ` (about ${(Math.round(n[k] / 100) * 100).toLocaleString("en-US")})` : "");
  const parts = Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${Math.round(v)}% ${k.toLowerCase()}${about(k)}`).join(", ");
  return h("button", { type: "button", class: "link-btn cm-link", onclick: () => {
    openWindow("people", null, { at: "commute" });
  } }, `How they get there: ${parts} ›`);
}

/** The big map: real streets, lines to each nearby place. */
function bigMap(box, d, list) {
  const places = near(d, list).slice(0, 20), max = places[0]?.workers || 1, c = tokens().series[0];
  const pts = [[d.home.lon, d.home.lat], ...places.map((p) => [p.lon, p.lat])];
  const bounds = [[Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1]))], [Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))]];
  makeMap(box, { bounds }).then((m) => {
    m.addSource("flows", { type: "geojson", data: { type: "FeatureCollection", features: places.map((p) => ({ type: "Feature",
      properties: { w: 1.5 + 12 * Math.sqrt(p.workers / max) }, geometry: { type: "LineString", coordinates: [[d.home.lon, d.home.lat], [p.lon, p.lat]] } })) } });
    m.addSource("places", { type: "geojson", data: { type: "FeatureCollection", features: places.map((p) => ({ type: "Feature",
      properties: { r: 3 + 9 * Math.sqrt(p.workers / max), name: p.name, n: p.workers }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) } });
    m.addLayer({ id: "flows", type: "line", source: "flows", layout: { "line-cap": "round" }, paint: { "line-color": c, "line-opacity": 0.55, "line-width": ["get", "w"] } });
    m.addLayer({ id: "places", type: "circle", source: "places", paint: { "circle-color": c, "circle-radius": ["get", "r"], "circle-stroke-color": "#fff", "circle-stroke-width": 1.5 } });
    new maplibregl.Marker({ color: tokens().accent, scale: 0.8 }).setLngLat([d.home.lon, d.home.lat]).addTo(m);
    const pop = new maplibregl.Popup({ closeButton: false, closeOnClick: false });
    m.on("mousemove", "places", (e) => { const f = e.features[0]; pop.setLngLat(f.geometry.coordinates).setText(`${f.properties.name}: ${n0(f.properties.n)}`).addTo(m); });
    m.on("mouseleave", "places", () => pop.remove());
  });
}

export function renderCommute(d, census) {
  const root = document.getElementById("commuting-body");
  const t = d.totals, ser = tokens().series;
  let dir = "out";
  const mapBox = h("div", { class: "map cm-bigmap", id: "cm-map" }), listBox = h("div", {}), chips = h("div", { class: "chip-row" });
  const draw = () => {
    const list = dir === "out" ? d.out : d.in;
    fill(chips, ...[["out", "Where residents work"], ["in", "Where workers live"]].map(([k, label]) =>
      h("button", { class: "chip", type: "button", "aria-pressed": String(dir === k), onclick: () => { dir = k; draw(); } }, label)));
    const extra = dir === "out"
      ? (d.out_to_sc ? `Plus ${n0(d.out_to_sc)} who work in South Carolina.` : "")
      : (d.in_from_states.length ? `Plus ${n0(d.in_from_states.reduce((s, x) => s + x.workers, 0))} who live in other states: ${d.in_from_states.map((x) => `${x.name} ${n0(x.workers)}`).join(", ")}.` : "");
    // The export keeps up to 25 NC places; its "other" count excludes all of them, not just the visible bars.
    const limit = 15;
    const other = list.slice(limit).reduce((n, p) => n + p.workers, (dir === "out" ? d.out_other : d.in_other) ?? 0);
    fill(listBox, bars(list, limit), h("p", { class: "tile-meta" }, `${n0(other)} more elsewhere in North Carolina. ${extra}`));
    bigMap(mapBox, d, list);
  };
  const groups = [["commute_out", "Commute out"], ["commute_in", "Commute in"], ["live_and_work", "Live & work here"]];
  const band = (key, title) => {
    const labels = d.bands.commute_out[key].map((b) => b.label);
    return h("div", { class: "cm-band" }, h("h4", {}, title), legend(labels.map((l, i) => ({ label: l, color: ser[i] }))),
      segmentedBars(groups.map(([g, name]) => {
        const parts = d.bands[g][key], sum = parts.reduce((s, b) => s + b.workers, 0) || 1;
        return { name, parts: parts.map((b, i) => ({ label: b.label, value: (100 * b.workers) / sum, color: ser[i] })) };
      })));
  };
  fill(root,
    h("section", { class: "card cm-hero" },
      h("p", { class: "cm-lead big" }, h("b", {}, `${pct(t.commute_out, t.residents_working)}%`), ` of the ${n0(t.residents_working)} Kannapolis residents with a job work outside the city, and ${pct(t.commute_in, t.jobs_here)}% of the ${n0(t.jobs_here)} people who work in Kannapolis live somewhere else.`),
      stats(d), howLink(census)),
    h("section", { class: "card" }, chips, h("div", { class: "cm-split" }, mapBox, listBox),
      h("p", { class: "tile-meta" }, `The map shows places within ${NEAR} miles, each at the middle of its census blocks; the list has them all. "Elsewhere in" a county: outside its towns.`)),
    h("section", { class: "card" }, h("h3", {}, "Who commutes"), h("p", { class: "sub" }, "Shares of each group, by age, monthly earnings and the kind of work."),
      band("age", "Age"), band("earnings", "Monthly earnings"), band("industry", "Industry")),
    h("p", { class: "note" }, `From the Census Bureau's `, ext(d.source, "LEHD Origin-Destination Employment Statistics"), ` (LODES), ${d.year}, the data behind its `, ext(d.tool, "OnTheMap"),
      ` tool, built from state unemployment-insurance wage records and federal employment. Primary jobs only, one per worker (the one that paid most), so the counts are people. Kannapolis means its city limits, in both Cabarrus and Rowan counties. Published yearly, about two years behind.`));
  draw();
}
