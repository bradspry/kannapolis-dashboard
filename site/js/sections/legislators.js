// State legislators for Kannapolis, by county (etl/build_legislators.py): the NC House and Senate members whose
// districts include part of Kannapolis (Census Bureau district files), from ncleg.gov's member lists and biographies.
// Two widgets, Cabarrus Legislators and Rowan Legislators; a member whose district covers both counties is in both.
import { h, fill } from "../ui.js";
import { ncLine } from "./sessions.js";
import { inside } from "./districts.js";
import { cityRings } from "../minimap.js";
import { makeMap, firstLabelLayer, maplibregl, nameGeolocate } from "../maps.js";
import { tokens } from "../theme.js";

export const LEG_WIDGETS = {
  "cabarrus-legislators": { county: "Cabarrus", title: "Cabarrus Legislators", color: "#8a3b3b" },
  "rowan-legislators": { county: "Rowan", title: "Rowan Legislators", color: "#2f6b4f" },
};
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (p) => `tel:${p.replace(/[^0-9]/g, "")}`;
const short = (m) => (m.title === "Representative" ? "Rep." : "Sen.");
const avatar = (m) => (m.photo ? h("img", { src: m.photo, alt: "", loading: "lazy" }) : h("span", { class: "avatar-fallback" }, m.name[0]));
const party = (m) => m.party[0];
const pct = (s) => (s >= 0.995 ? "all of Kannapolis" : `${Math.max(1, Math.round(s * 100))}% of Kannapolis`);
/** The district's other counties: "also Rowan", "also Davie, Yadkin". */
const also = (m, county) => { const o = m.counties.filter((c) => c !== county); return o.length ? `also ${o.join(", ")}` : null; };

export const legislatorsOf = (L, id) => (L.counties[LEG_WIDGETS[id].county] || []).map((k) => L.members[k]).filter(Boolean);

const row = (m, county) => h("li", {}, avatar(m),
  h("div", {}, h("b", {}, m.name), h("span", {}, [`${short(m)} · District ${m.district} (${party(m)})`, m.share != null ? pct(m.share) : also(m, county)].filter(Boolean).join(" · "))),
  h("span", { class: "contact-links" },
    h("a", { class: "mail-link", href: tel(m.phone), "aria-label": `Call ${m.name}, ${m.phone}` }, "☎"),
    ext(m.contact, "✉", "mail-link")));

export function legislatorsTile(id, L, size, head, S) {
  const w = LEG_WIDGETS[id], list = legislatorsOf(L, id);
  const top = head("flag", w.color, w.title);
  if (size === "s") return h("div", { class: "tile-body" }, top, h("div", { class: "avatars tight" }, list.map(avatar)),
    h("div", { class: "tile-meta" }, `${list.filter((m) => m.chamber === "House").length} House · ${list.filter((m) => m.chamber === "Senate").length} Senate`));
  const group = (ch) => { const ms = list.filter((m) => m.chamber === ch); return ms.length ? [h("div", { class: "mini-head" }, `NC ${ch}`), h("ul", { class: "council-leaders lg-list" }, ms.map((m) => row(m, w.county)))] : null; };
  return h("div", { class: "tile-body" }, top, S ? ncLine(S, { compact: true }) : null, group("House"), group("Senate"),
    size === "m" ? null : h("p", { class: "tile-meta lg-session" }, `${L.session} session · `, ext(L.find, "Find yours by address ↗")));
}

/** The district map (etl/build_legislative_map.py): House or Senate districts that include part of Kannapolis, the
 *  city limits dashed and the Cabarrus-Rowan county line over them; tap (or use ◎) to see a spot's House and Senate
 *  districts and who represents each. */
function districtMap(L, M, boundaries, county) {
  const who = (d) => L.members[d.member];
  const name = (d) => { const m = who(d); return m ? `${short(m)} ${m.name}` : ""; };
  let chamber = "House";
  const where = h("p", { class: "sd-where", role: "status", "aria-live": "polite" }, "Tap the map, or use ◎ to find where you are.");
  const el = h("div", { class: "map sd-map", role: "region", "aria-roledescription": "map", "aria-label": `Street map of Kannapolis with its NC House and Senate district lines and the Cabarrus-Rowan county line` });
  const key = h("ul", { class: "sd-list lm-key", role: "list" });
  const drawKey = () => key.replaceChildren(...M.districts.filter((d) => d.chamber === chamber).map((d) => { const m = who(d); return h("li", {},
    h("span", { class: "sd-swatch", style: { background: d.color }, "aria-hidden": "true" }),
    h("div", {}, h("span", {}, h("b", {}, `${d.chamber} District ${d.district}`), m ? ` · ${name(d)}` : ""),
      h("span", { class: "tile-meta" }, [m?.counties?.length ? `${m.counties.join(" and ")} ${m.counties.length > 1 ? "counties" : "County"}` : null, m?.share != null ? pct(m.share) : null].filter(Boolean).join(" · ")))); }));
  let map = null, onChamber = () => {};
  const btns = ["House", "Senate"].map((c) => h("button", { type: "button", class: `pill-btn${c === chamber ? " on" : ""}`, "aria-pressed": String(c === chamber), onclick: () => {
    chamber = c; btns.forEach((b) => { const on = b.textContent === `NC ${c}`; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    drawKey(); if (map?.getLayer("lm-fill")) for (const l of ["lm-fill", "lm-edge"]) map.setFilter(l, ["==", ["get", "chamber"], chamber]);
    onChamber();
  } }, `NC ${c}`));
  drawKey();
  const card = h("section", { class: "card" }, h("h3", {}, "District map"),
    h("p", { class: "tile-meta" }, `District lines don't follow county lines or the city limits: one House district takes in parts of both counties. Shown: the districts that include part of Kannapolis, ${county} County's and the others.`),
    h("div", { class: "gem-actions lm-switch", role: "group", "aria-label": "Which districts" }, btns), el, where, key,
    h("p", { class: "tile-meta" }, "Colored areas are districts; the dashed line is the Kannapolis city limits, the solid line the Cabarrus–Rowan county line. Lines simplified for the web: near a line, ", ext(L.find, "check your address"), " on ncleg.gov."));
  const t = tokens();
  const fc = { type: "FeatureCollection", features: M.districts.map((d) => ({ type: "Feature", properties: { chamber: d.chamber, color: d.color }, geometry: d.geometry })) };
  const cityF = boundaries?.features?.find((f) => f.properties.year === "current");
  const cb = cityF ? cityRings(boundaries).flat() : [];
  const bounds = cb.length ? [[Math.min(...cb.map((p) => p[0])), Math.min(...cb.map((p) => p[1]))], [Math.max(...cb.map((p) => p[0])), Math.max(...cb.map((p) => p[1]))]] : undefined;
  // The card is put on the page by the caller; make the map once it's there (a detached box has no size).
  queueMicrotask(() => makeMap(el, { bounds }).then((m) => {
    map = m;
    const under = firstLabelLayer(map), only = ["==", ["get", "chamber"], chamber];
    map.addSource("lm", { type: "geojson", data: fc });
    map.addLayer({ id: "lm-fill", type: "fill", source: "lm", filter: only, paint: { "fill-color": ["get", "color"], "fill-opacity": t.dark ? 0.32 : 0.26 } }, under);
    map.addLayer({ id: "lm-edge", type: "line", source: "lm", filter: only, paint: { "line-color": ["get", "color"], "line-width": 2.5 } }, under);
    map.addSource("lm-cty", { type: "geojson", data: { type: "FeatureCollection", features: M.counties.map((c) => ({ type: "Feature", properties: { name: c.name }, geometry: c.geometry })) } });
    map.addLayer({ id: "lm-cty", type: "line", source: "lm-cty", paint: { "line-color": t.text, "line-width": 2, "line-opacity": 0.8 } });
    if (cityF) {
      map.addSource("lm-city", { type: "geojson", data: cityF });
      map.addLayer({ id: "lm-city", type: "line", source: "lm-city", paint: { "line-color": t.text, "line-width": 1.6, "line-dasharray": [3, 2], "line-opacity": 0.75 } });
    }
    const say = (ll, lead) => {
      const p = [ll.lng, ll.lat];
      const at = (c) => M.districts.find((d) => d.chamber === c && inside(d.geometry, p));
      const cty = M.counties.find((c) => inside(c.geometry, p));
      const inCity = cityF ? inside(cityF.geometry, p) : null;
      const hs = at("House"), sn = at("Senate");
      const part = (d, c) => (d ? [h("b", {}, `${c} District ${d.district}`), ` (${name(d)})`] : [`a ${c} district that doesn't include Kannapolis`]);
      if (!hs && !sn) return where.replaceChildren(`${lead === "You're in " ? "You're" : "That spot is"} outside the districts that include Kannapolis`, cty ? ` (${cty.name} County).` : ".");
      where.replaceChildren(lead, ...part(hs, "House"), " and ", ...part(sn, "Senate"),
        cty ? `, in ${cty.name} County` : "", inCity == null ? "." : inCity ? ", inside the Kannapolis city limits." : ", outside the Kannapolis city limits.");
    };
    // Labels: each district's number and member, at the middle of its part of the opening view (or the nearest point
    // well inside it); each county's name on its own side of the county line. Markers, so taps go through.
    const tag = (text, sub, cls, ll) => new maplibregl.Marker({ element: h("div", { class: `lm-label ${cls}`, "aria-hidden": "true" }, h("b", {}, text), sub ? h("small", {}, sub) : null), anchor: "center" }).setLngLat(ll);
    const spot = (g, pts) => {
      // Points of the district in view, preferring ones whose neighbors a label's width and height away are in the district too
      // (so a label doesn't sit on an edge).
      const all = pts.filter((p) => inside(g, p));
      const ctyOf = (p) => M.counties.findIndex((c) => inside(c.geometry, p));
      const distOf = (p) => M.districts.filter((d) => d.chamber === "House").findIndex((d) => inside(d.geometry, p));
      // ...and clear of the county line and the House lines (a label on a line reads as either side's).
      const inner = all.filter(([x, y]) => { const c = ctyOf([x, y]), k = distOf([x, y]); return [[5, 0], [-5, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [4, 2], [-4, 2], [4, -2], [-4, -2]].every(([a, b]) => {
        const q = [x + a * dx, y + b * dy]; return inside(g, q) && ctyOf(q) === c && distOf(q) === k; }); });
      const ins = inner.length ? inner : all;
      if (!ins.length) return null;
      const avg = [ins.reduce((a, p) => a + p[0], 0) / ins.length, ins.reduce((a, p) => a + p[1], 0) / ins.length];
      return ins.reduce((b, p) => (Math.hypot(p[0] - avg[0], p[1] - avg[1]) < Math.hypot(b[0] - avg[0], b[1] - avg[1]) ? p : b));
    };
    const grid = []; // points across the frame the map opens on (the city's), for label spots
    const dx = bounds ? (bounds[1][0] - bounds[0][0]) / 40 : 0, dy = bounds ? (bounds[1][1] - bounds[0][1]) / 40 : 0;
    if (bounds) for (let x = bounds[0][0]; x <= bounds[1][0]; x += (bounds[1][0] - bounds[0][0]) / 40) for (let y = bounds[0][1]; y <= bounds[1][1]; y += (bounds[1][1] - bounds[0][1]) / 40) grid.push([x, y]);
    const dLabels = M.districts.map((d) => { const ll = spot(d.geometry, grid); return ll && { d, mk: tag(`${d.chamber} ${d.district}`, who(d)?.name.replace(/,.*$/, "").split(" ").pop(), "dist", ll) }; }).filter(Boolean);
    const cLabels = M.counties.map((c) => { const ll = spot(c.geometry, grid); return ll && tag(`${c.name} County`, null, "cty", ll); }).filter(Boolean);
    // County names in the House view only: around Kannapolis the Senate districts follow the county line, so their
    // labels would sit on the county names (the key gives each district's counties).
    const showLabels = () => {
      for (const { d, mk } of dLabels) (d.chamber === chamber ? mk.addTo(map) : mk.remove());
      for (const mk of cLabels) (chamber === "House" ? mk.addTo(map) : mk.remove());
    };
    showLabels();
    onChamber = showLabels;
    const pin = new maplibregl.Marker({ color: t.accent });
    map.on("click", (e) => { pin.setLngLat(e.lngLat).addTo(map); say(e.lngLat, "That spot is in "); });
    const geo = new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false, showAccuracyCircle: false });
    map.addControl(geo, "top-right");
    nameGeolocate(map);
    geo.on("geolocate", (pos) => say({ lng: pos.coords.longitude, lat: pos.coords.latitude }, "You're in "));
    geo.on("error", () => where.replaceChildren("Your location isn't available; tap the map instead."));
  }));
  return card;
}

export function renderLegislators(id, L, S, M, boundaries) {
  const w = LEG_WIDGETS[id], list = legislatorsOf(L, id);
  const card = (m) => h("section", { class: "card lg-card" },
    m.photo ? h("img", { class: "lg-photo", src: m.photo, alt: `${m.title} ${m.name}`, loading: "lazy" }) : null,
    h("div", {},
      h("div", { class: "bb-next-label" }, `NC ${m.chamber} · District ${m.district}`),
      h("h3", {}, `${short(m)} ${m.name}`),
      h("p", { class: "tile-meta" }, [m.party, `District ${m.district}: ${m.counties.join(", ")} ${m.counties.length > 1 ? "counties" : "County"}`, m.share != null ? `covers ${pct(m.share)}` : null,
        m.note ? m.note.replace(/[()]/g, "") : m.terms ? `${ordinal(m.terms)} term in the ${m.chamber}${m.terms_other ? ` (${m.terms_other} in the ${m.chamber === "House" ? "Senate" : "House"})` : ""}` : null,
        m.occupation].filter(Boolean).join(" · ")),
      h("p", { class: "tile-meta" }, `Raleigh office: ${m.office} · `, h("a", { href: tel(m.phone) }, `☎ ${m.phone}`)),
      h("div", { class: "gem-actions" }, ext(m.contact, "✉ Contact ↗", "btn-primary"), ext(m.page, "Biography ↗", "pill-btn"), ext(m.bills, "Bills ↗", "pill-btn"), ext(m.committees, "Committees ↗", "pill-btn"))));
  const chamber = (ch) => { const ms = list.filter((m) => m.chamber === ch); return ms.length ? [h("h3", { class: "about-h" }, `NC ${ch}`), ...ms.map(card)] : []; };
  fill(document.getElementById(`${id}-body`),
    h("p", { class: "gem-p" }, `The members of the North Carolina General Assembly whose districts include part of Kannapolis and part of ${w.county} County. Which ones represent you depends on your address: `,
      ext(L.find, "find yours"), " on ncleg.gov."),
    S ? h("section", { class: "card ss-card" }, ncLine(S), h("p", { class: "tile-meta" }, "From the General Assembly's ", ext(S.nc_calendar, "Legislative Calendar"), ", read daily.")) : null,
    ...chamber("House"), ...chamber("Senate"),
    M?.districts?.length ? districtMap(L, M, boundaries, w.county) : null,
    h("p", { class: "note" }, "Which districts include Kannapolis, and each one's share of the city's land area: the Census Bureau's ", ext(L.districts_source, "district files"), ` for the plans used in the ${L.plan} elections. Members from the General Assembly's `, ext(L.source, "member lists"), ` and each member's biography on ncleg.gov, ${L.session} session, read daily (updated ${L.generated}). `,
      "Members elected in November appear once ncleg.gov lists the next session. Emails are behind each member's ncleg.gov contact page.",
      M ? [" District map: the Census Bureau's ", ext(M.source, `${M.plan} state legislative districts`), " and ", ext(M.counties_source, "county lines"), " (TIGERweb); city limits from Cabarrus County GIS."] : null));
}

const ordinal = (n) => { if (!Number.isInteger(n)) return `${n}`; const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
