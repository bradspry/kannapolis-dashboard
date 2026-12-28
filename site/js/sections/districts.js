// School District Map (etl/build_school_districts.py): the three school systems that serve Kannapolis, with the city
// limits over them, so anyone can see which side of a line an address falls on. The lines are the U.S. Census
// Bureau's school district boundaries (as North Carolina reports them); the city limits are Cabarrus County GIS's.
import { h, fill, dataTable } from "../ui.js";
import { svgEl, projection, pathOf, cityRings } from "../minimap.js";
import { makeMap, firstLabelLayer, maplibregl, nameGeolocate } from "../maps.js";
import { tokens } from "../theme.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const polys = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const short = { kcs: "Kannapolis City", ccs: "Cabarrus County", rss: "Rowan-Salisbury" };

/** Is [lon, lat] inside a GeoJSON polygon or multipolygon (even-odd over every ring)? */
export function inside(g, [x, y]) {
  let ins = false;
  for (const poly of polys(g)) for (const ring of poly)
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) ins = !ins;
    }
  return ins;
}

/** The SVG map for the tile: each district filled in its color and named, the city limits dashed over them. */
function sketch(SD, boundaries, { labels = true } = {}) {
  const city = cityRings(boundaries);
  const P = projection(city.flat(), { pad: 0.04 });
  const svg = svgEl("svg", { viewBox: `0 0 ${P.W} ${P.H}`, class: "mm-svg sd-svg", role: "img", preserveAspectRatio: "xMidYMid meet",
    "aria-label": `Map: ${SD.districts.map((d) => `${d.name} covers ${d.city_pct}% of Kannapolis`).join("; ")}` });
  for (const d of SD.districts)
    svg.append(svgEl("path", { class: "sd-fill", d: polys(d.geometry).map((p) => p.map((r) => pathOf(P.pt, r) + "Z").join("")).join(""), fill: d.color, "fill-rule": "evenodd" }));
  if (city.length) svg.append(svgEl("path", { class: "sd-city", d: city.map((r) => pathOf(P.pt, r) + "Z").join("") }));
  if (labels) {
    // Each name at the middle of the district's part of the frame: where its points inside the city cluster.
    const g = svgEl("g", { class: "mm-labels" });
    for (const d of SD.districts) {
      const pts = city.flat().filter((p) => inside(d.geometry, p));
      if (!pts.length) continue;
      const [x, y] = P.pt([pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length]);
      const t = svgEl("text", { x: x.toFixed(1), y: y.toFixed(1), "text-anchor": "middle", class: "sd-label" });
      t.textContent = short[d.id];
      g.append(t);
    }
    svg.append(g);
  }
  return h("div", { class: "mm-box sd-box" }, svg);
}

/** How much of the city each district covers, as one bar split three ways, each part named. */
const shares = (SD, cls = "") => h("div", { class: `sd-shares ${cls}` },
  h("div", { class: "sd-bar", role: "img", "aria-label": SD.districts.map((d) => `${d.name} ${d.city_pct}%`).join(", ") },
    SD.districts.map((d) => h("span", { style: { width: `${d.city_pct}%`, background: d.color } }))),
  h("ul", { class: "sd-key", role: "list" }, SD.districts.map((d) => h("li", {},
    h("span", { class: "sd-swatch", style: { background: d.color }, "aria-hidden": "true" }), h("span", {}, short[d.id]), h("b", {}, `${d.city_pct}%`)))));

export function districtTile(SD, boundaries, size, head) {
  const top = head("land", "#5b6b7a", "School District Map");
  if (size === "s") return h("div", { class: "tile-body" }, top, shares(SD, "tight"));
  if (size === "m") return h("div", { class: "tile-body sd-tile" }, top, sketch(SD, boundaries, { labels: false }), shares(SD, "tight"));
  const kcs = SD.districts.find((d) => d.id === "kcs");
  return h("div", { class: `tile-body sd-tile sd-${size}` }, top,
    h("div", { class: "sd-split" }, sketch(SD, boundaries),
      h("div", { class: "sd-side" },
        h("p", { class: "sd-lede" }, "Three school systems serve Kannapolis. Their lines don't follow the city limits (dashed)."),
        shares(SD),
        h("ul", { class: "sd-facts", role: "list" }, SD.districts.map((d) => h("li", {},
          h("span", { class: "sd-swatch", style: { background: d.color }, "aria-hidden": "true" }),
          h("span", {}, h("b", {}, d.name), ` · ${d.city_sqmi.toFixed(1)} sq mi of the city${d.outside_city_sqmi ? `, ${d.outside_city_sqmi} more outside it` : ""}`)))),
        h("p", { class: "tile-meta" }, `Of the city's ${SD.city_sqmi} square miles · tap to find your district`))));
}

export function renderDistricts(SD, boundaries) {
  const body = document.getElementById("districts-body");
  const kcs = SD.districts.find((d) => d.id === "kcs");
  const where = h("p", { class: "sd-where", role: "status", "aria-live": "polite" }, "Tap the map, or use ◎ to find where you are.");
  const el = h("div", { class: "map sd-map", id: "sd-map", role: "region", "aria-roledescription": "map", "aria-label": "Street map of Kannapolis with the three school district boundaries" });
  fill(body,
    h("section", { class: "card" },
      h("p", { class: "gem-p" }, "Kannapolis is served by three public school systems, and their lines don't follow the city limits: an address inside the city can be in any of the three."),
      shares(SD),
      el, where,
      h("p", { class: "tile-meta" }, "Colored areas are school districts; the dashed line is the Kannapolis city limits. Zoom in to see streets.")),
    h("section", { class: "card" }, h("h3", {}, "The three districts"),
      h("ul", { class: "sd-list", role: "list" }, SD.districts.map((d) => h("li", {},
        h("span", { class: "sd-swatch", style: { background: d.color }, "aria-hidden": "true" }),
        h("div", {}, h("a", { href: `#${d.id}` }, d.name),
          h("span", { class: "tile-meta" }, `${d.city_sqmi.toFixed(1)} of the city's ${SD.city_sqmi} square miles (${d.city_pct}%)${d.outside_city_sqmi ? `, plus ${d.outside_city_sqmi} square miles outside the city limits` : ""}`))))),
      kcs?.outside_city_sqmi ? h("p", { class: "tile-meta" }, `Kannapolis City Schools' district isn't the city: it covers less than half of Kannapolis, and reaches ${kcs.outside_city_sqmi} square miles beyond the city limits.`) : null,
      dataTable([
        { key: "name", label: "District" },
        { key: "city_sqmi", label: "Square miles in the city", num: true },
        { key: "city_pct", label: "Share of the city", num: true, format: (v) => `${v}%` },
      ], SD.districts)),
    h("p", { class: "note" }, "District lines: the U.S. Census Bureau's ", ext(SD.source, "school district boundaries"), ` (${SD.vintage}), which it keeps from the boundaries North Carolina reports. City limits: Cabarrus County GIS. Shares worked out from the two. Which school an address is assigned to is up to each district: ask the district.`));

  const t = tokens();
  const fc = { type: "FeatureCollection", features: SD.districts.map((d) => ({ type: "Feature", properties: { id: d.id, name: d.name, color: d.color }, geometry: d.geometry })) };
  const cityF = boundaries?.features?.find((f) => f.properties.year === "current");
  const cb = cityF ? cityRings(boundaries).flat() : [];
  const bounds = cb.length ? [[Math.min(...cb.map((p) => p[0])), Math.min(...cb.map((p) => p[1]))], [Math.max(...cb.map((p) => p[0])), Math.max(...cb.map((p) => p[1]))]] : undefined;
  makeMap(el, { bounds }).then((map) => {
    const under = firstLabelLayer(map);
    map.addSource("sd", { type: "geojson", data: fc });
    map.addLayer({ id: "sd-fill", type: "fill", source: "sd", paint: { "fill-color": ["get", "color"], "fill-opacity": t.dark ? 0.32 : 0.26 } }, under);
    map.addLayer({ id: "sd-edge", type: "line", source: "sd", paint: { "line-color": ["get", "color"], "line-width": 2.5 } }, under);
    if (cityF) {
      map.addSource("city", { type: "geojson", data: cityF });
      map.addLayer({ id: "city", type: "line", source: "city", paint: { "line-color": t.text, "line-width": 1.6, "line-dasharray": [3, 2], "line-opacity": 0.75 } });
    }
    const say = (lngLat, lead) => {
      const p = [lngLat.lng, lngLat.lat], d = SD.districts.find((x) => inside(x.geometry, p));
      const inCity = cityF ? inside(cityF.geometry, p) : null;
      where.replaceChildren(lead, d ? h("b", { style: { color: "inherit" } }, d.name) : "outside these three districts",
        inCity == null ? "" : inCity ? ", inside the Kannapolis city limits." : ", outside the Kannapolis city limits.");
    };
    const pin = new maplibregl.Marker({ color: t.accent });
    map.on("click", (e) => { pin.setLngLat(e.lngLat).addTo(map); say(e.lngLat, "That spot is in "); });
    const geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false, showAccuracyCircle: false });
    map.addControl(geo, "top-right");
    nameGeolocate(map);
    geo.on("geolocate", (pos) => say({ lng: pos.coords.longitude, lat: pos.coords.latitude }, "You're in "));
    geo.on("error", () => where.replaceChildren("Your location isn't available; tap the map instead."));
  });
}
