// Home-screen tiles: one glanceable summary per widget. Each returns content for os.js to wrap.
import { h, fill } from "./ui.js";
import { tokens } from "./theme.js";
import { gauge } from "./gauge.js";
import { chip, openWindow } from "./os.js";
import { nextCouncil, councilTile } from "./sections/councilmeeting.js";
import { fy, num, pct, usd, usdCompact, ordinal } from "./format.js";
import { upcomingEvents, whenLabel, fmtTime, evTitle } from "./sections/events.js";
import { paradeStatus, paradeForecast, tileParadeMap, closureList as prClosures, legend as prLegend, fmtDate as prDate, fmtTime as prTime, roadsStatus, roadsLine, roadsList, roadsLegend, tileClosureMap } from "./sections/parade.js";
import { datasets, ago, fmtDate, byPublisher, formatCounts, fmtCount, statusDot } from "./sections/about.js";
import { weather, wxIcon } from "./weather.js";
import { alertBanner, alertDetails } from "./sections/weather.js";
import { callButtons, activeNotices, noticeCard, crimeRows, quarterLabel } from "./sections/police.js";
import { freeList, stationList, scannerLink } from "./sections/fire.js";
import { payButtons, feeLine } from "./sections/utility.js";
import { parkButtons, seasonStatus, holidayStatus, trainStatus, trainButton, snowfall } from "./sections/parks.js";
import { gemLineup, whenText as gemWhen, poster as gemPoster, rating as gemRating, ticketsButton, trailerButton, trailerPoster, tomato, countdown as gemCountdown } from "./sections/gem.js";
import { upcomingShows, whenBadge as swBadge, dayOf as swDay, timeOf as swTime, rentButton, showImage, weeklyStatus } from "./sections/swanee.js";
import { videoLine } from "./sections/clips.js";
import { nextShowLine as mkNext, showList as mkShows, featuredMaker, makerImage, statusLine, siteButton, hoursFor, hoursText, hoursTable } from "./sections/made.js";
import { upcoming as edUpcoming, whenText as edWhen, edStatus, cover as edCover, orderButton as edOrder } from "./sections/editions.js";
import { favorites as wabFavorites, wabLogo, orderButton as wabOrder, price as wabPrice, todayHours as wabToday } from "./sections/whataburger.js";
import { splitVideos, whenBadge as vdBadge, thumb as vdThumb, watchButton as vdWatch, dayLabel as vdDay, timeLabel as vdTime } from "./sections/videos.js";
import { notices as wsNotices, missedButtons as wsMissed } from "./sections/waste.js";
import { searchBox as libSearch, upcoming as libUpcoming, eventRow as libRow, closureNote as libClosed, statusLine as libStatus } from "./sections/library.js";
import { nextTrains, trainRow, nextCard as trNext, stationStatus as trStatus, ticketButton as trTickets, trackButton as trTrack, phoneButton as trPhone, logo as trLogo } from "./sections/train.js";
import { countText as jobCount, staleNote as jobStale, careersButton as jobCareers, jobList, sectorColor as jobColor, fmtDay as jobDay, brandVars, brandHead } from "./sections/jobs.js";
import { compassTile } from "./sections/compass.js";
import { schoolTile } from "./sections/schools.js";
import { winterSeason, winterTile } from "./sections/winterbreak.js";
import { boardTile, BOARDS } from "./sections/boards.js";
import { districtTile } from "./sections/districts.js";
import { commissionersTile } from "./sections/commissioners.js";
import { legislatorsTile, legislatorsOf, LEG_WIDGETS } from "./sections/legislators.js";
import { federalTile, fedMembers, FED_WIDGETS } from "./sections/federal.js";
import { alertsTile } from "./sections/alerts.js";
import { noticesTile } from "./sections/notices.js";
import { obitsTile } from "./sections/obits.js";
import { inspectionsTile } from "./sections/inspections.js";
import { unemploymentTile } from "./sections/unemployment.js";
import { commuteTile } from "./sections/commute.js";
import { skyTile } from "./sections/sky.js";
import { ktvTile } from "./sections/ktv.js";
import { hostsChief as ktHosts, latest as ktLatest, logo as ktLogo, meta as ktMeta, thumb as ktThumb, buttons as ktButtons, list as ktList, epLabel as ktEp } from "./sections/ktown.js";
import { headline as kxHead, rows as kxRows, movers as kxMovers, change as kxChange, sinceStart as kxSince, pctText as kxPct, dayText as kxDay } from "./sections/stocks.js";
import { noticeLine, bigPrice as gsBig, list as gsList, avList as gsAv, stationMap as gsMap, trendText as gsTrend, areaLine as gsArea, usd as gsUsd, GAS_COLOR } from "./sections/gas.js";
import { qualityBadges as wsBadges, resultBars as wsResults, overflowRows as wsOverflows, callButton as wsCall, typicalBill as wsTypical } from "./sections/watersewer.js";
import { STORM_COLOR, rainStatus as swStatus, reportButton as swReport, frisButton as swFris, creeks as swCreeks, tileFloodMap as swTileMap, legend as swLegend } from "./sections/stormwater.js";
import { lakeRows as wlLakes, streamRows as wlStreams, tileWaterMap as wlTileMap, allLakes as wlAll, belowText as wlBelow, condition as wlCond, WATER_COLOR } from "./sections/water.js";
import { districtRows as hmRows, changeLine as hmChange, miniChart as hmChart, latestOf as hmLatest, syShort as hmSy, HOMELESS_COLOR } from "./sections/homeless.js";
import { stats as dvStats, devMap as dvMap, shortList as dvList, pzLine as dvPz, DEV_COLOR } from "./sections/development.js";
import { reportButtons as rdReport, projectList as rdProjects, official as rdOfficial, roadMap as rdMap, headline as rdHead, topList as rdTop, share as rdShare, ROADS_COLOR } from "./sections/roads.js";
import { districtsOf as sbDistricts, total as sbTotal, districtRows as sbRows, titleList as sbTitles, SCHOOL_BUS_YELLOW } from "./sections/schoolbus.js";
import { routeMap as flMap, airlineLegend as flLegend, newLine as flNew, destList as flDests } from "./sections/flights.js";
import { serviceStatus as trSvc, shuttleStatus as shStatus, statusLine as trStatusLine, systemMap, shuttleMap, routeLegend, liveCount, alertList as trAlerts, callButton as trCall, upcomingHoliday as trHoliday, clock as trClock } from "./sections/transit.js";
import { levelGauge as drGauge, countyLine as drCounty, strip as drStrip } from "./sections/drought.js";
import { leadEvent as icLead, liveMedia as icMedia, conditionsMini as icCond, activeConditions as icActive, sortEvents as icSort, statusLine as icStatus, updated as icUpdated, list as icList, tileMap as icMap, legend as icLegend, logo as icLogo, INCIDENTS_COLOR } from "./sections/incidents.js";
import { SHOPS, shopTile } from "./sections/shop.js";
import { foodTile } from "./sections/food.js";
import { ccmTile } from "./sections/ccm.js";
import { pickersTile, fresh as pickersFresh } from "./sections/pickers.js";
import { provisionsTile } from "./sections/provisions.js";
import { bkTile } from "./sections/bktea.js";
import { teaTile } from "./sections/southerntea.js";
import { putthausTile } from "./sections/putthaus.js";
import { pickleballTile } from "./sections/pickleball.js";
import { roadreadyTile } from "./sections/roadready.js";
import { dmvTile } from "./sections/dmv.js";
import { dixieTile } from "./sections/dixie.js";
import { bonsaiTile } from "./sections/bonsai.js";
import { indexTile } from "./sections/siteindex.js";
import { sundialTile } from "./sections/sundial.js";
import { foxfireTile } from "./sections/foxfire.js";
import { skatelandTile } from "./sections/skateland.js";
import { romandaTile } from "./sections/romanda.js";
import { marloweTile } from "./sections/marlowe.js";
import { clintonTile } from "./sections/clinton.js";
import { joeDavisTile } from "./sections/joedavis.js";
import { trailsTile } from "./sections/trails.js";
import { ncmhofTile } from "./sections/ncmhof.js";
import { crosswordTile } from "./sections/crossword.js";
import { slideTile } from "./sections/slide.js";
import { quarryTile } from "./sections/quarry.js";
import { missingTile } from "./sections/missing.js";
import { oldArmor, oldArmorTile } from "./sections/oldarmor.js";
import { girlGrindTile } from "./sections/girlgrind.js";
import { eatCakesTile } from "./sections/eatcakes.js";
import { rcccTile } from "./sections/rccc.js";
import { vvTile } from "./sections/venividivici.js";
import { douglasTile } from "./sections/douglas.js";
import { gaelicTile } from "./sections/gaelic.js";
import { prepGames, nextHome, homeStands, standLabel, nextGameCard, ballparkEvents, ballparkCard, fmtDay as bbDay, fmtTime as bbTime } from "./sections/baseball.js";

const NS = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

/** Tiny area sparkline. Stretches to its box. */
function sparkline(values, color) {
  const W = 200, H = 56, pad = 4;
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [pad + ((W - 2 * pad) * i) / (values.length - 1), H - pad - ((H - 2 * pad) * (v - min)) / span]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "none", class: "spark", "aria-hidden": "true" });
  const id = `sg${Math.random().toString(36).slice(2, 8)}`;
  const grad = svgEl("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svgEl("stop", { offset: "0", "stop-color": color, "stop-opacity": ".35" }), svgEl("stop", { offset: "1", "stop-color": color, "stop-opacity": "0" }));
  const defs = svgEl("defs"); defs.append(grad);
  const [lx, ly] = pts.at(-1);
  svg.append(defs,
    svgEl("path", { d: `${line}L${lx},${H}L${pad},${H}Z`, fill: `url(#${id})` }),
    svgEl("path", { d: line, fill: "none", stroke: color, "stroke-width": 2, "vector-effect": "non-scaling-stroke", "stroke-linejoin": "round" }),
    // End dot as a zero-length round-capped stroke, so it stays round when the sparkline stretches.
    svgEl("path", { d: `M${lx},${ly}h0`, stroke: color, "stroke-width": 8, "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
  return svg;
}

/** Donut ring with 2px surface gaps between segments. */
function donut(parts, size = 92, stroke = 12) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, total = parts.reduce((s, p) => s + p.value, 0);
  const svg = svgEl("svg", { viewBox: `0 0 ${size} ${size}`, class: "donut", "aria-hidden": "true" });
  let off = 0;
  for (const p of parts) {
    const len = (c * p.value) / total;
    svg.append(svgEl("circle", { cx: size / 2, cy: size / 2, r, fill: "none", stroke: p.color, "stroke-width": stroke,
      "stroke-dasharray": `${Math.max(0, len - 2)} ${c}`, "stroke-dashoffset": -off, transform: `rotate(-90 ${size / 2} ${size / 2})` }));
    off += len;
  }
  return svg;
}

const head = (iconName, color, title) => h("div", { class: "tile-head" }, chip(iconName, color), h("span", { class: "tile-title" }, title));

/** Department chief for a tile header (photo, name, title), from the City org chart. */
const chiefOf = (org, re) => org?.people?.find((p) => re.test(p.title) && !p.vacant && p.name); // a vacant post shows no one (Fire Chief, Dec. 9, 2026)
const chiefBadge = (p, role) => (p ? h("div", { class: "tile-chief" },
  h("div", { class: "tile-chief-text" }, h("b", {}, p.name), h("span", {}, role)),
  p.photo ? h("img", { src: p.photo, alt: `${p.name}, ${role}`, loading: "lazy" }) : null) : null);
/** A school district's tile header: its superintendent on the right (not on small tiles). */
const supHead = (sup, size) => (icon, color, title) => (size === "s" || !sup ? head(icon, color, title) : headWithChief(icon, color, title, { ...sup, name: sup.name.replace(/^Dr\. (\w+) (?:\w\. )?/, "Dr. $1 ") }, "Superintendent"));
/** Where help is (Dec. 8, 2026): the poverty figure leads to CCM, Food Resources and Homeless Students. */
export const helpLinks = (cls) => {
  const links = [["ccm", "CCM"], ["food", "Food Resources"], ["homeless", "Homeless Students"]].filter(([id]) => document.getElementById(id));
  return links.length ? h("div", { class: cls }, h("span", {}, "Where help is:"), links.map(([id, label]) =>
    h("button", { type: "button", class: "link-btn", onclick: (e) => { e.stopPropagation(); openWindow(id, document.querySelector(`[data-tile="${id}"]`)); } }, `${label} ›`))) : null;
};
/** Header with the chief on the right (medium tiles). */
const headWithChief = (iconName, color, title, chief, role) => h("div", { class: "tile-head tile-head-chief" },
  chip(iconName, color), h("span", { class: "tile-title" }, title), chiefBadge(chief, role));
const big = (value, unit) => h("div", { class: "tile-big" }, value, unit ? h("small", {}, unit) : null);
const parseLocal = (s) => { const [d, t = "00:00"] = s.split("T"); const [y, m, dd] = d.split("-").map(Number); const [hh, mm] = t.split(":").map(Number); return new Date(y, m - 1, dd, hh, mm); };

// Sizes: s = 1×1, m = 2×1, l = 2×2, xl = 4×2. Each build(size) shows more as the tile grows.
const isBig = (size) => size === "l" || size === "xl";

/** Live NOAA radar (national base-reflectivity mosaic) centered on Kannapolis, for the weather tile's
 *  background. The image is a 2:1 box in plain lat/lon, sized so 1° of longitude is drawn at its true
 *  width at this latitude; the overlay SVG uses the same box, and both are cropped the same way
 *  (object-fit: cover / preserveAspectRatio slice), so rain, city limits and town dots line up.
 *  The URL changes every 5 minutes so the browser picks up fresh scans when the tile re-renders. */
const RADAR = { lat0: 34.887, lat1: 36.087, lon0: -82.096, lon1: -79.148, W: 1200, H: 600 };
const RADAR_HOME = [35.4874, -80.6217]; // Kannapolis city center (same point as the forecast)
function radarBackdrop(boundaries) {
  const { lat0, lat1, lon0, lon1, W, H } = RADAR;
  const bucket = Math.floor(Date.now() / 300000);
  const src = "https://opengeo.ncep.noaa.gov/geoserver/conus/conus_bref_qcd/ows?service=WMS&version=1.3.0&request=GetMap"
    + `&layers=conus_bref_qcd&styles=&crs=EPSG:4326&bbox=${lat0},${lon0},${lat1},${lon1}&width=${W}&height=${H}&format=image/png&transparent=true&t=${bucket}`;
  const img = h("img", { class: "wx-radar-img", src, alt: "", decoding: "async" });
  img.addEventListener("error", () => img.remove(), { once: true });
  const px = (lat, lon) => [((lon - lon0) / (lon1 - lon0)) * W, ((lat1 - lat) / (lat1 - lat0)) * H];
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: "xMidYMid slice", class: "wx-radar-svg" });
  const city = boundaries?.features?.find((f) => f.properties.year === "current");
  if (city) svg.append(svgEl("path", { class: "wx-radar-city", d: city.geometry.coordinates.map((poly) => poly.map((ring) =>
    `M${ring.map(([x, y]) => px(y, x).map((v) => v.toFixed(1)).join(",")).join("L")}Z`).join("")).join("") }));
  const [hx, hy] = px(...RADAR_HOME);
  // A 📍 on Kannapolis (Dec. 6, 2026), its point on the city center.
  const pin = svgEl("text", { x: hx, y: hy + 5, class: "wx-radar-home" }); // the glyph's point sits a little above its baseline
  pin.textContent = "📍";
  svg.append(pin);
  return h("div", { class: "wx-radar", "aria-hidden": "true" }, img, svg, h("span", { class: "wx-radar-credit" }, "Radar: NOAA"));
}

/** Static SVG zoning map for the XL Land use tile: one path per color (fast to draw), city limits on top.
 *  Uses a simple equirectangular projection corrected for latitude, which is accurate at city scale.
 *  The interactive map lives in the Land use window. */
const zoningMapCache = new Map();
function zoningMap(geo, colorFor, boundaries) {
  const key = geo.features.map((f) => colorFor(f.properties.category)).join("|").length + ":" + colorFor("Residential");
  if (!zoningMapCache.has(key)) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of geo.features) for (const ring of f.geometry.coordinates) for (const [x, y] of ring) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180), W = 1000, H = Math.round((W * (y1 - y0)) / ((x1 - x0) * k));
    const px = (x, y) => `${((x - x0) / (x1 - x0) * W).toFixed(1)},${((y1 - y) / (y1 - y0) * H).toFixed(1)}`;
    const ringPath = (ring) => `M${ring.map(([x, y]) => px(x, y)).join("L")}Z`;
    const byColor = new Map();
    for (const f of geo.features) {
      const c = colorFor(f.properties.category);
      byColor.set(c, (byColor.get(c) || "") + f.geometry.coordinates.map(ringPath).join(""));
    }
    const city = boundaries?.features?.find((f) => f.properties.year === "current");
    const outline = city ? city.geometry.coordinates.map((poly) => poly.map(ringPath).join("")).join("") : null;
    zoningMapCache.set(key, { W, H, byColor, outline });
  }
  const { W, H, byColor, outline } = zoningMapCache.get(key);
  const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, class: "zoning-svg", role: "img", "aria-label": "Map of Kannapolis zoning by category" });
  for (const [c, d] of byColor) svg.append(svgEl("path", { d, fill: c, "fill-rule": "evenodd", stroke: "var(--surface-1)", "stroke-width": 0.6 }));
  if (outline) svg.append(svgEl("path", { d: outline, fill: "none", stroke: "var(--text-primary)", "stroke-width": 2, "stroke-opacity": 0.55, "stroke-linejoin": "round" }));
  return svg;
}
const facts = (rows, cls = "") => h("dl", { class: `facts ${cls}` }, rows.filter(Boolean).flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
/** ☎ and ✉ links for a person; omitted when the number or address isn't published. */
const contactLinks = (p) => [
  p.phone ? h("a", { class: "mail-link", href: `tel:${p.phone.replace(/[^0-9+]/g, "")}`, "aria-label": `Call ${p.name}, ${p.phone}` }, "☎") : null,
  p.email ? h("a", { class: "mail-link", href: `mailto:${p.email}`, "aria-label": `Email ${p.name}` }, "✉") : null,
];
const shortDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

export function tileDefs(data, COLORS) {
  const { census, budget, property, zoning, council, org, meetings, news, events, parade, incidents, police, fire, baseball, utility, parks, gem, swanee, made, editions, whataburger, videos, waste, drought, library, train, jobs, transit, flights, ktown, stocks, gas, water, watersewer, stormwater, homeless, roads, boundaries } = data;
  const jobSize = jobSizes(jobs);
  const t = tokens();
  const geo = census.geographies;
  const k = geo.Kannapolis, nc = geo["North Carolina"], cab = geo["Cabarrus County"], us = geo["United States"];
  const debt = budget.debt_history.at(-1), debt0 = budget.debt_history[0];
  const rate = budget.tax_rate_history.at(-1);
  const ds = budget.debt_service_fy2027 || [];
  const dsTot = (i) => i.principal + i.interest + i.other;
  const gfDs = ds.filter((i) => i.fund === "General Fund").reduce((s, i) => s + dsTot(i), 0);
  const gfSpend = budget.funds_fy2027.find((f) => f.fund === "General Fund")?.amount;
  const pct0 = (v) => `${Math.round(v)}%`;

  // Gauge tiles: dial alone when small; dial + facts when bigger.
  const gaugeTile = (def, g, extra) => ({
    ...def, kind: "gauge", size: def.size || "s",
    build: (size) => {
      // Small: the NC marker key (if any) replaces the caption; otherwise a short caption.
      const dial = gauge({ ...g, id: `${def.id}-${size}`, context: size === "s" && !g.marker ? (g.short || g.context) : null });
      if (size === "s") return dial;
      return h("div", { class: `gauge-tile gt-${size}` },
        h("div", { class: "gt-dial" }, dial),
        h("div", { class: "gt-info" },
          head("gauge", COLORS.gauge, def.label),
          h("p", { class: "tile-meta" }, g.context),
          facts(isBig(size) ? extra : extra.slice(0, 2))));
    },
  });

  const parseM = () => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    return meetings.meetings.map((m) => ({ ...m, _d: parseLocal(m.start) })).filter((m) => m._d >= today && !m.canceled).sort((a, b) => a._d - b._d);
  };

  return [
    data.weatherMeta && {
      id: "weather", opens: "weather", size: "s", label: "Weather",
      build: (size) => {
        const w = weather();
        if (!w?.current) return null;
        const c = w.current, today = w.days[0];
        const hilo = today ? [today.hi != null ? `H ${today.hi}°` : null, today.lo != null ? `L ${today.lo}°` : null].filter(Boolean).join(" · ") : "";
        const now = h("div", { class: "wx-now" },
          h("span", { class: "wx-now-icon", "aria-hidden": "true" }, wxIcon(c.text, c.isDay)),
          h("div", {}, h("div", { class: "wx-now-temp" }, `${c.temp}°`), h("div", { class: "wx-now-text" }, c.text), h("div", { class: "tile-meta" }, hilo)));
        // Weekday from the date, not the name: the forecast says "Thanksgiving Day", not "Thursday".
        const dayName = (d) => /^(tonight|overnight)$/i.test(d.name) ? "Tonight" : /^(today|this afternoon)$/i.test(d.name) ? "Today"
          : (d.day || d.night).start.toLocaleDateString("en-US", { weekday: "short" });
        // 5-day strip (3 days on phones): day, icon, high (low below), rain chance.
        const fiveDay = h("ul", { class: "wx-hours wx-five" }, w.days.slice(0, 5).map((d) => h("li", {},
          h("span", {}, dayName(d)), h("i", { "aria-hidden": "true" }, wxIcon((d.day || d.night).text, !!d.day)),
          h("b", {}, d.hi != null ? `${d.hi}°` : `${d.lo}°`), h("em", {}, d.hi != null && d.lo != null ? `${d.lo}°` : ""),
          h("small", {}, d.pop >= 10 ? `${d.pop}%` : ""))));
        const all = w.days.flatMap((d) => [d.hi, d.lo]).filter((v) => v != null);
        const lo = Math.min(...all), span = Math.max(...all) - lo || 1;
        const days = (n) => h("ul", { class: "wx-days" }, w.days.slice(0, n).map((d) => {
          const p = d.day || d.night, l = d.lo ?? d.hi, u = d.hi ?? d.lo;
          return h("li", {},
            h("span", {}, dayName(d)),
            h("i", { "aria-hidden": "true" }, wxIcon(p.text, !!d.day)),
            h("small", {}, d.lo != null ? `${d.lo}°` : ""),
            h("span", { class: "wx-range" }, h("i", { style: { left: `${(100 * (l - lo)) / span}%`, width: `${Math.max(6, (100 * (u - l)) / span)}%` } })),
            h("b", {}, d.hi != null ? `${d.hi}°` : ""));
        }));
        const alert = w.alerts?.length > 0, big = size === "l" || size === "xl";
        // Large tiles spell the alert out (when, what, impacts, what to do); smaller ones show its name and end time.
        const top = [radarBackdrop(data.boundaries), head("weather", COLORS.weather, "Kannapolis Weather"), alert && big ? null : alertBanner(w.alerts, { compact: true })];
        if (size === "s") return h("div", { class: "tile-body wx-tile" }, ...top, now);
        if (size === "m") return h("div", { class: "tile-body wx-tile" }, ...top, h("div", { class: "tile-split wx-m" }, now, fiveDay));
        // An alert goes first, above the current conditions.
        if (size === "l") return h("div", { class: "tile-body wx-tile" }, ...top, alert ? [alertDetails(w.alerts, { short: true }), now, days(2)] : [now, days(5)]);
        return h("div", { class: "tile-body wx-tile" }, ...top, alert ? alertDetails(w.alerts) : null, h("div", { class: "tile-split wx-xl" }, now, days(5)));
      },
    },
    police && {
      id: "police", opens: "police", size: "m", label: "Kannapolis Police",
      build: (size) => {
        const last = police.quarters.at(-1);
        const notice = activeNotices(police)[0];
        const headline = h("div", { class: "kpd-headline" },
          h("b", {}, String(last.total_reports)), h("span", {}, ` serious crimes reported ${quarterLabel(last.quarter)} · ${last.status["Cleared by arrest"]}% cleared by arrest`));
        const quick = h("div", { class: "kpd-quick" },
          police.services.filter((s) => /Report a non-emergency|Map of recent/.test(s.title)).map((s) =>
            h("a", { href: s.url, target: "_blank", rel: "noopener" }, /Report/.test(s.title) ? "Report online ↗" : "Event map ↗")));
        const top = [head("police", COLORS.police, "Kannapolis Police")];
        if (size === "s") return h("div", { class: "tile-body" }, ...top, callButtons(police, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, headWithChief("police", COLORS.police, "Kannapolis Police", chiefOf(org, /police chief/i), "Police Chief"),
          h("div", { class: "tile-split kpd-m" }, callButtons(police, { compact: true }),
            h("div", {}, headline, crimeRows(police, { limit: 3, quarters: [last.quarter] }))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, callButtons(police, { compact: true }),
          notice ? noticeCard(notice, { compact: true }) : null, headline, crimeRows(police, { limit: notice ? 4 : 6, quarters: [last.quarter] }), quick);
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split kpd-xl" },
            h("div", {}, callButtons(police), notice ? noticeCard(notice, { compact: true }) : null, quick),
            h("div", {}, headline,
              h("ul", { class: "mini-legend" }, police.quarters.map((q, i) => h("li", {}, h("i", { style: { background: t.series[i % 2] } }), quarterLabel(q.quarter)))),
              crimeRows(police, { limit: 7 }))));
      },
    },
    fire && {
      id: "fire", opens: "fire", size: "m", label: "Kannapolis Fire Department",
      build: (size) => {
        const top = [head("fire", COLORS.fire, "Kannapolis Fire Dept.")];
        const freeHead = h("div", { class: "mini-head" }, "Free for residents");
        if (size === "s") return h("div", { class: "tile-body" }, ...top, callButtons(fire, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, headWithChief("fire", COLORS.fire, "Kannapolis Fire Dept.", chiefOf(org, /fire chief/i), "Fire Chief"),
          h("div", { class: "tile-split kpd-m" }, callButtons(fire, { compact: true }), h("div", { class: "kfd-m-free" }, freeHead, freeList(fire, 3))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, callButtons(fire, { compact: true }),
          freeHead, freeList(fire, 2), h("div", { class: "mini-head kfd-st-head" }, "Fire stations"), stationList(fire, { compact: true }), scannerLink(fire));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split kpd-xl" },
            h("div", {}, callButtons(fire), freeHead, freeList(fire, 4)),
            h("div", {}, h("div", { class: "mini-head" }, "Fire stations"), stationList(fire, { compact: true }),
              h("p", { class: "tile-meta" }, "ISO Class 1: the best fire-protection rating possible"), scannerLink(fire))));
      },
    },
    transit && {
      id: "rider", opens: "rider", size: "l", label: "Rider Transit",
      build: (size) => {
        const r = transit.rider, st = trSvc(r.hours), hol = trHoliday();
        const top = head("bus", r.color, "Rider Transit");
        const status = trStatusLine(st);
        const holLine = hol ? h("p", { class: "tile-meta" }, `No buses ${hol.when} (${hol.name})`) : null;
        const facts = h("p", { class: "tile-meta" }, `Fare ${r.fare} · free transfers · ${r.phone}`);
        if (size === "s") return h("div", { class: "tile-body" }, top, status, liveCount());
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top tx-m" }, systemMap(transit, null, { cls: "mini" }),
          h("div", { class: "tr-m-side" }, status, liveCount(), holLine, trAlerts(transit, { compact: true }), routeLegend(transit, { kannapolisOnly: true, compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, top, status, liveCount(), systemMap(transit, null, { cls: "mini big" }), routeLegend(transit, { compact: true }), facts);
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top tx-big" }, systemMap(transit, null, { cls: "mini big" }),
          h("div", { class: "tr-m-side" }, status, liveCount(), holLine, trAlerts(transit, { compact: true }), routeLegend(transit), facts,
            h("p", { class: "tile-meta" }, r.hours_text))));
      },
    },
    transit && {
      id: "paratransit", opens: "paratransit", size: "m", label: "Rider ADA Paratransit",
      build: (size) => {
        const p = transit.paratransit, res = trSvc(p.reservation_hours, new Date(), { label: "Booking line", line: true });
        const top = head("accessible", p.color, "Rider ADA Paratransit");
        const book = trCall(`Book ${p.phones.reservations}`, p.phones.reservations, { primary: true, compact: true });
        const elig = trCall(`Eligibility ${p.phones.eligibility}`, p.phones.eligibility, { compact: true });
        const fare = h("p", { class: "tile-meta" }, `Curb-to-curb rides · ${p.fare} each way · book the day before`);
        if (size === "s") { // the number is dropped on the smallest phones (CSS): the button still dials it
          const bookS = trCall("Book", p.phones.reservations, { primary: true, compact: true });
          bookS.append(h("span", { class: "tr-num" }, ` ${p.phones.reservations}`));
          return h("div", { class: "tile-body" }, top, h("p", { class: "tr-para-s" }, `${p.fare} each way`), h("div", { class: "tr-actions" }, bookS));
        }
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top tx-m" }, systemMap(transit, null, { corridor: true, cls: "mini" }),
          h("div", { class: "tr-m-side" }, trStatusLine(res), fare, h("div", { class: "tr-actions col" }, book),
            h("a", { class: "tr-link", href: `tel:${p.phones.eligibility.replace(/[^0-9]/g, "")}` }, `Eligibility: ${p.phones.eligibility}`))));
        const area = h("p", { class: "tile-meta" }, `Shaded: within ¾ mile of a bus route, the service area. Rides run the same hours as the buses.`);
        if (size === "l") return h("div", { class: "tile-body" }, top, trStatusLine(res), fare, systemMap(transit, null, { corridor: true, cls: "mini big" }), h("div", { class: "tr-actions" }, book, elig));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top tx-big" }, systemMap(transit, null, { corridor: true, cls: "mini big" }),
          h("div", { class: "tr-m-side" }, trStatusLine(res), fare, area, h("div", { class: "tr-actions" }, book, elig))));
      },
    },
    transit && {
      id: "shuttle", opens: "shuttle", size: "m", label: "West Avenue Express Shuttle",
      build: (size) => {
        const sh = transit.shuttle, st = shStatus(sh);
        const top = head("shuttle", sh.color, "West Avenue Express");
        const status = trStatusLine({ running: st.running, text: st.short.replace(/, 5:00 PM–10:00 PM$/, ", 5 PM") });
        const what = h("p", { class: "tile-meta" }, `Free · every ~${sh.every_minutes} min · Fri & Sat 5–10 PM`);
        const stops = h("ol", { class: "sh-stops compact" }, sh.stops.map((s) => h("li", {}, s.name)));
        if (size === "s") return h("div", { class: "tile-body" }, top, status, what);
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top tx-m" }, shuttleMap(sh, { cls: "mini" }), h("div", { class: "tr-m-side" }, status, what, stops)));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top" }, shuttleMap(sh, { cls: "mini big" }), h("div", { class: "tr-m-side" }, status, what, stops)));
      },
    },
    flights && {
      id: "flights", opens: "flights", size: "m", label: "Flights",
      build: (size) => {
        const F = flights, n = F.flights.length;
        const top = head("plane", F.airport.color, "Flights");
        const count = h("p", { class: "fl-count" }, h("b", {}, String(n)), " nonstops from Concord");
        const where = h("p", { class: "tile-meta" }, `Concord-Padgett (${F.airport.code}) · parking ${F.airport.parking.rate.replace(" per day", "/day")}`);
        if (size === "s") return h("div", { class: "tile-body" }, top, count, flLegend(F, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top tx-m" }, flMap(F, { cls: "mini", mainland: true, aspect: 1.7 }),
          h("div", { class: "tr-m-side" }, count, flLegend(F, { compact: true }), flNew(F), where)));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top fl-l" }, flMap(F, { cls: "mini big", labels: true }),
          h("div", { class: "tr-m-side" }, count, flLegend(F, { compact: true }), flDests(F, { cols: size === "xl" ? 2 : 1 }), where)));
      },
    },
    train && {
      id: "train", opens: "train", size: "m", label: "NC By Train",
      build: (size) => {
        const top = h("div", { class: "lib-tile-head" }, head("train", COLORS.train, "NC By Train"), trLogo(train, size));
        const [first, ...rest] = nextTrains(train, { n: 8 });
        const rows = (list, n, short = false) => h("ul", { class: "tr-list mini", role: "list" }, list.slice(0, n).map((t) => trainRow(train, t, { compact: true, short })));
        const buttons = h("div", { class: "tr-actions" }, trTickets(train, { compact: true }), isBig(size) ? trTrack(train, { compact: true }) : null);
        const label = (t) => h("div", { class: "mini-head" }, t);
        if (size === "s") return h("div", { class: "tile-body" }, top, trNext(train, first, { compact: true, short: true }));
        if (size === "m") return h("div", { class: "tile-body" }, top,
          h("div", { class: "tile-split top tr-m" },
            h("div", { class: "tr-m-left" }, trNext(train, first, { compact: true, service: false }), h("div", { class: "tr-actions" }, trTickets(train, { compact: true }), trPhone(train, { compact: true }))),
            h("div", {}, label("Later trains"), rows(rest, 3, true))));
        if (size === "l") return h("div", { class: "tile-body" }, top, trNext(train, first), trStatus(train), label("Coming up"), rows(rest, 4), buttons);
        const dir = (d, title) => h("div", {}, label(title), rows(nextTrains(train, { n: 4, direction: d }), 4));
        return h("div", { class: "tile-body" }, top,
          h("div", { class: "tile-split top" },
            h("div", { class: "tr-xl-left" }, train.photo ? h("img", { class: "tr-tile-photo", src: train.photo, alt: "", loading: "lazy" }) : null, trNext(train, first), trStatus(train), buttons),
            h("div", {}, dir("southbound", "Southbound to Charlotte"), dir("northbound", "Northbound to Raleigh & New York"))));
      },
    },
    library && {
      id: "library", opens: "library", size: "m", label: "Cabarrus County Public Library",
      build: (size) => {
        const top = h("div", { class: "lib-tile-head" }, head("library", COLORS.library, "Cabarrus County Library"),
          library.mark ? h("span", { class: `lib-mark lib-mark-${size}` }, h("img", { src: library.mark, alt: "Cabarrus County Public Library logo" })) : null);
        const local = libUpcoming(library, { local: true });
        const rows = (evs, n, o = {}) => h("ul", { class: "lib-evs mini", role: "list" }, evs.slice(0, n).map((e) => libRow(library, e, { compact: true, ...o })));
        const search = libSearch(library, { compact: true, id: `lib-q-${size}` });
        const label = (t) => h("div", { class: "mini-head" }, t);
        if (size === "s") return h("div", { class: "tile-body" }, top, search, rows(local, 2)); // the second shows on a phone, in place of the search box
        if (size === "m") return h("div", { class: "tile-body" }, top, search, libStatus(library), rows(local, 1));
        if (size === "l") return h("div", { class: "tile-body" }, top, search, libStatus(library), libClosed(library, { compact: true }), label("Next in Kannapolis"), rows(local, 5));
        const col = (code) => h("div", {}, label(`${library.branches[code].short} (${code})`), rows(libUpcoming(library, { branch: code }), 5, { badge: false }));
        return h("div", { class: "tile-body" }, top, search, libStatus(library), libClosed(library, { compact: true }), h("div", { class: "tile-split top" }, col("KAN"), col("AFT")));
      },
    },
    drought && {
      id: "drought", opens: "drought", size: "m", label: "Current Drought Conditions",
      build: (size) => {
        const dr = drought, lv = dr.levels[String(dr.city.level)];
        const top = [head("drop", COLORS.drought, "Current Drought Conditions")];
        const monitor = h("div", {}, h("div", { class: "mini-head bb-mh" }, `Drought Monitor · ${new Date(`${dr.counties[0].weeks.at(-1).date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`),
          ...dr.counties.map((c) => drCounty(dr, c)));
        const year = h("div", {}, h("div", { class: "mini-head" }, "Cabarrus County, past year"), drStrip(dr, dr.counties[0], 52),
          h("div", { class: "dr-strip-axis" }, h("span", {}, "a year ago"), h("span", {}, "this week")));
        const tips = h("ul", { class: "pk-rules dr-tile-tips" }, (lv.mandatory ? ["Mandatory rules are in effect. See the City's drought page."] : dr.voluntary_tips.slice(0, 3)).map((x) => h("li", {}, x)));
        const dial = drGauge(dr, `drought-${size}`);
        // Level 0 (Dec. 18, 2026): restrictions lifted, so no cutback goal
        // with the City's own notice linked (Dec. 20, 2026: "I want the city's official lift notice linked here")
        const notice = !dr.city.level && (dr.city.news || []).find((n) => n.date === dr.city.effective);
        const goal = dr.city.level ? `City goal: ${lv.goal.replace(/^Cut/, "cut")}.` : h("span", {}, `All water restrictions lifted ${new Date(`${dr.city.effective}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}. `,
          notice ? h("a", { href: notice.url, target: "_blank", rel: "noopener" }, "The City's notice ↗") : null);
        if (size === "s") return h("div", { class: "tile-body" }, ...top, dial);
        if (size === "m") return h("div", { class: "tile-body" }, ...top, h("div", { class: "tile-split top dr-m" }, dial, monitor));
        if (size === "l") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top dr-m" }, dial, h("div", {}, monitor, h("p", { class: "tile-meta dr-goal" }, goal))), year, tips);
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, h("div", {}, dial, h("p", { class: "tile-meta dr-goal" }, dr.city.level ? lv.goal : goal), tips),
            h("div", {}, monitor, year, h("div", { class: "mini-head" }, "Rowan County, past year"), drStrip(dr, dr.counties[1], 52))));
      },
    },
    data.ccm && { id: "ccm", opens: "ccm", size: "l", label: "Cooperative Christian Ministry", build: (size) => ccmTile(data.ccm, size, head, headWithChief) },
    data.food?.kannapolis && { id: "food", opens: "food", size: "l", label: "Food Resources", build: (size) => foodTile(data.food, size, head) },
    homeless?.districts && {
      id: "homeless", opens: "homeless", size: "m", label: "Homeless Students",
      build: (size) => {
        const hm = homeless, k = hm.districts[0], ky = hmLatest(k), top = head("school", HOMELESS_COLOR, "Homeless Students");
        const kcs = h("div", {}, h("div", { class: "bb-next-label" }, `Kannapolis City · ${hmSy(ky.year)}`),
          h("div", { class: "hm-big" }, String(Math.round(ky.students)), h("small", {}, " students")),
          h("div", { class: "tile-meta" }, `${ky.per_1000_enrolled} per 1,000 enrolled`));
        // The chart fills whatever height is left in the tile (once the tile is on the page), up to ht.
        const chart = (w, ht) => {
          const box = h("div", { class: "hm-mini" });
          const draw = (tries) => (box.isConnected ? fill(box, hmChart(hm, box.clientWidth || w, box.clientHeight >= 80 ? Math.min(ht, box.clientHeight - 2) : ht)) : tries && requestAnimationFrame(() => draw(tries - 1)));
          requestAnimationFrame(() => draw(120));
          return box;
        };
        if (size === "s") return h("div", { class: "tile-body" }, top, kcs);
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top hm-m" }, kcs,
          h("div", {}, h("div", { class: "mini-head bb-mh" }, `All three · ${hmSy(ky.year)}`), hmRows(hm, { rate: false }))));
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top hm-m hm-l-top" }, kcs, hmRows(hm)),
          h("div", { class: "mini-head" }, "Per 1,000 enrolled, by school year"), chart(480, 210));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top hm-xl" },
          h("div", {}, kcs, h("p", { class: "tile-meta" }, hmChange(k)), h("div", { class: "mini-head" }, "All three districts"), hmRows(hm),
            h("p", { class: "tile-meta hm-def" }, "Homeless under federal law: no fixed, regular, adequate place to sleep, including doubled-up and motels."),
            k.liaison ? h("p", { class: "tile-meta" }, `Need help? Kannapolis City's liaison: ${k.liaison.name}, ${k.liaison.phone}`) : null),
          h("div", { class: "hm-xl-chart" }, h("div", { class: "mini-head bb-mh" }, "Per 1,000 enrolled, by school year"), chart(560, 300))));
      },
    },
    (watersewer || water?.streams) && {
      id: "water", opens: "water", size: "m", label: "City Water & Sewer",
      build: (size) => {
        // City Water & Sewer: the quality report's headline, the 24/7 line, and the lakes (Lakes & Rivers) as the tile grows.
        // The City's Director of Water Resources in the header (like the police and fire chiefs), except on the small tile.
        const w = water?.streams ? water : null, ws = watersewer;
        const title = "City Water & Sewer";
        const top = size === "s" ? head("waves", WATER_COLOR, title) : headWithChief("waves", WATER_COLOR, title, chiefOf(org, /^water resources$/i), "Director of Water Resources");
        const lakes = w ? h("div", {}, h("div", { class: "mini-head bb-mh" }, "Lakes"), wlLakes(w, size === "xl" ? 6 : size === "l" ? 4 : 3)) : null;
        const streams = w ? [h("div", { class: "mini-head" }, "Streams"), wlStreams(w)] : null;
        if (!ws) return h("div", { class: "tile-body" }, top, lakes);
        const call = wsCall(ws, { compact: true, label: size === "s" ? "Report" : "Report a problem 24/7" });
        if (size === "s") return h("div", { class: "tile-body" }, top, wsBadges(ws, { compact: true, one: true }), call);
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top wsw-m" },
          h("div", {}, wsBadges(ws, { compact: true }), call), lakes || h("div", {}, h("div", { class: "mini-head bb-mh" }, "Your water"), wsResults(ws, 3, { compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, top, wsBadges(ws), h("div", { class: "tile-split top wsw-l" },
          h("div", {}, h("div", { class: "mini-head bb-mh" }, "Your water"), wsResults(ws, 4, { compact: true })),
          h("div", {}, lakes, streams)), h("div", { class: "wsw-foot" }, call, wsTypical(ws)));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top wsw-xl" },
          w ? wlTileMap(w, boundaries, "wl-tile-xl") : null,
          h("div", {}, wsBadges(ws), h("div", { class: "tile-split top wsw-xl-cols" },
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Your water"), wsResults(ws, 5, { compact: true })),
            h("div", {}, lakes, streams)),
            h("div", { class: "mini-head" }, "Latest sewer spills reported"), wsOverflows(ws, 2),
            h("div", { class: "wsw-foot" }, call, wsTypical(ws)))));
      },
    },
    stormwater && {
      id: "stormwater", opens: "stormwater", size: "m", label: "Stormwater & Flooding",
      build: (size) => {
        // Flood alerts and rain (NWS, live), the report line, streams, and FEMA flood zones on the larger tiles.
        const sw = stormwater, title = "Stormwater & Flooding";
        const top = size === "s" ? head("drop", STORM_COLOR, title) : headWithChief("drop", STORM_COLOR, title, chiefOf(org, /^transportation/i), "Director of Transportation & Environmental Services");
        const report = swReport(sw, { compact: true, label: size === "s" ? "Report" : "Report a problem" });
        const streams = water?.streams ? [h("div", { class: "mini-head" }, "Streams"), swCreeks(water)] : null;
        if (size === "s") return h("div", { class: "tile-body" }, top, swStatus({ compact: true }), report);
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top sw-m" },
          h("div", {}, swStatus({ compact: true }), h("div", { class: "el-btns" }, report)),
          h("div", {}, streams || swLegend({ compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top sw-l" },
          swTileMap(sw, boundaries, "sw-tile-l"),
          h("div", {}, swStatus(), streams, h("div", { class: "el-btns sw-btns" }, report, swFris(sw, { compact: true })))));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top sw-xl" },
          h("div", {}, swTileMap(sw, boundaries, "sw-tile-xl"), swLegend({ compact: true })),
          h("div", {}, swStatus(), streams,
            h("div", { class: "mini-head" }, "Only rain down the drain"),
            h("ul", { class: "sw-tips compact", role: "list" }, sw.tips.slice(0, 4).map((t) => h("li", {}, h("span", { "aria-hidden": "true" }, t.icon), h("span", {}, t.text)))),
            h("div", { class: "el-btns sw-btns" }, report, swFris(sw, { compact: true })))));
      },
    },
    waste && {
      id: "waste", opens: "waste", size: "m", label: "Waste Collection",
      build: (size) => {
        const top = [head("trash", COLORS.waste, "Waste Collection")];
        const now = wsNotices(waste);
        const noteList = (n) => now.length ? h("ul", { class: "ub-mini ws-mini" }, now.slice(0, n).map((x) => h("li", {}, h("b", { "aria-hidden": "true" }, x.emoji), h("span", {}, x.short)))) : null;
        const finder = h("a", { class: "ws-finder", href: waste.cartology.page, target: "_blank", rel: "noopener" }, "📅 Find your pickup day (CARTology) ↗");
        const schedule = (n) => h("ul", { class: "ub-mini ws-sched" }, waste.services.slice(0, n).map((s) => h("li", {}, h("b", {}, s.name), h("span", {}, s.every))));
        const sched = schedule(3);
        const label = h("div", { class: "bb-next-label ws-label" }, "Missed a pickup? Within 24 hours:");
        if (size === "s") return h("div", { class: "tile-body" }, ...top, label, wsMissed(waste, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, h("div", {}, label, wsMissed(waste, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, now.length ? "Heads up" : "Schedule"), noteList(2) || sched, finder)));
        // Large: the department director in the header (like the police and fire chiefs) and the CARTology app links.
        if (size === "l") return h("div", { class: "tile-body" }, headWithChief("trash", COLORS.waste, "Waste Collection", waste.director, "Director of Transportation & Environmental Services"),
          label, wsMissed(waste, { compact: true, side: true }),
          // Heads up: the first two notes stacked, the third (usually loose-leaf season) beside them.
          now.length ? [h("div", { class: "mini-head" }, "Heads up"),
            h("div", { class: "ws-heads" }, noteList(2),
              now[2] ? h("ul", { class: "ub-mini ws-mini" }, h("li", {}, h("b", { "aria-hidden": "true" }, now[2].emoji), h("span", {}, now[2].short))) : null)] : null,
          h("div", { class: "mini-head" }, "What goes where"),
          h("ul", { class: "ws-where", role: "list" }, waste.services.map((x) => h("li", {},
            h("span", { class: "ws-where-emoji", "aria-hidden": "true" }, x.emoji), h("span", {}, h("b", {}, x.short_name), h("small", {}, x.short))))),
          h("div", { class: "ws-finder-row" }, h("a", { href: waste.cartology.page, target: "_blank", rel: "noopener" }, "📅 Find your day ↗"),
            h("a", { href: waste.cartology.app_store, target: "_blank", rel: "noopener" }, "iPhone app ↗"),
            h("a", { href: waste.cartology.google_play, target: "_blank", rel: "noopener" }, "Android app ↗")));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, label, wsMissed(waste, { compact: true }), finder),
            h("div", {}, now.length ? [h("div", { class: "mini-head bb-mh" }, "Heads up"), noteList(3)] : null,
              h("div", { class: "mini-head" }, "Schedule"), sched)));
      },
    },
    whataburger && {
      id: "whataburger", opens: "whataburger", size: "m", label: "What-A-Burger #1",
      build: (size) => {
        const wab = whataburger;
        const top = [head("burger", COLORS.whataburger, "What-A-Burger #1")];
        const who = h("div", { class: "gem-tile-now mk-tile-now" }, wabLogo(wab, "sm"),
          h("div", {}, h("div", { class: "bb-next-label" }, "Drive-in · N Cannon Blvd"), h("div", { class: "gem-tile-title" }, wab.name),
            h("div", { class: "tile-meta" }, `Today: ${wabToday(wab)}`), statusLine(wab, "", { compact: true })));
        const favs = (n) => h("ul", { class: "ub-mini mk-mini wab-mini" }, wabFavorites(wab).slice(0, n).map((f) => h("li", {}, h("b", {}, f.item ? wabPrice(f.item) : ""), h("span", {}, f.label))));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, who);
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, who, h("div", {}, h("div", { class: "mini-head bb-mh" }, "Local favorites"), favs(3), wabOrder(wab, { compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, who, h("div", { class: "mini-head" }, "Local favorites"), favs(5), wabOrder(wab, { compact: true })),
            h("div", {}, wab.coupon ? h("div", { class: "wab-coupon" }, h("span", { class: "bb-next-label" }, "First online order"), h("b", {}, wab.coupon.text.replace(/ your first online order$/, "")),
              h("span", {}, "Code ", h("code", {}, wab.coupon.code))) : null,
              wab.reviews?.length ? h("div", { class: "mini-head" }, "What locals say") : null,
              ...(wab.reviews || []).slice(0, 2).map((r) => h("figure", { class: "wab-tile-quote" }, h("blockquote", {}, `“${r.text}”`), h("figcaption", {}, `— ${r.who}`))))));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, h("div", {}, who, wabOrder(wab, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Local favorites"), favs(6))));
      },
    },
    editions && {
      id: "editions", opens: "editions", size: "m", label: "Editions",
      build: (size) => {
        const ed = editions;
        const top = [size === "s" ? head("book", COLORS.editions, "Editions") : headWithChief("book", COLORS.editions, "Editions", { name: ed.owner, photo: ed.owner_photo }, "Owner")];
        const evs = edUpcoming(ed);
        const status = h("div", { class: "ed-tile-status" }, h("div", { class: "gem-tile-title" }, "Coffee, Books, & Yarn · S Main St"), edStatus(ed, "store", { compact: true }), edStatus(ed, "drive", { compact: true }));
        const covers = (n) => h("div", { class: "ed-covers" }, ed.books.slice(0, n).map((b) => edCover(b, "sm")));
        const events = (n) => h("ul", { class: "ub-mini ed-mini" }, evs.slice(0, n).map((e) => h("li", {}, h("b", {}, edWhen(e).split(" · ")[0]), h("span", {}, e.title))));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, status);
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, h("div", {}, status, edOrder(ed, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "New books"), covers(4))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, h("div", { class: "ed-l-top" }, status, edOrder(ed, { compact: true })),
          h("div", { class: "mini-head" }, "New books"), covers(7), h("div", { class: "mini-head" }, "Coming up"), events(3));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, status, h("div", { class: "mini-head" }, "Coming up"), events(4), edOrder(ed, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "New books"), covers(12))));
      },
    },
    data.ktv?.channels?.length && { id: "ktv", opens: "ktv", size: "l", label: "KTV", build: (size) => ktvTile(data.ktv, size) },
    ktown?.episodes?.length && {
      id: "ktown", opens: "ktown", size: "m", label: "K-Town Connection",
      build: (size) => {
        const k = ktown, e = ktLatest(k);
        const bar = head("mic", k.color, "K-Town Connection"), chief = size !== "s" && ktHosts(k);
        if (chief) bar.classList.add("tile-head-chief"), bar.append(chief);
        const top = h("div", { class: "lib-tile-head" }, bar, ktLogo(k, "kt-logo-badge"));
        const title = h("div", { class: "gem-tile-title kt-title" }, e.title);
        const sub = h("p", { class: "tile-meta" }, ktMeta(e));
        if (size === "s") return h("div", { class: "tile-body" }, top, h("div", { class: "bb-next-label" }, ktEp(e)), title);
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kt-m" }, ktThumb(e),
          h("div", { class: "kt-m-side" }, title, sub, ktButtons(e, { compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kt-m" }, ktThumb(e),
          h("div", { class: "kt-m-side" }, title, sub, ktButtons(e, { compact: true }))),
          h("div", { class: "mini-head" }, "Earlier episodes"), ktList(k, 1, 5));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kt-xl" },
          h("div", { class: "kt-xl-main" }, ktThumb(e, "wide"), title, sub, ktButtons(e, { compact: true })),
          h("div", {}, h("div", { class: "mini-head bb-mh" }, "Earlier episodes"), ktList(k, 1, 7))));
      },
    },
    // Shopping: one widget per local shop (shop.js), in SHOPS order.
    pickersFresh(data.pickers) && { id: "pickers", opens: "pickers", size: "xl", label: "Kannapolis Pickers", build: (size) => pickersTile(data.pickers, size, head) },
    ...SHOPS.filter((id) => data[id]).map((id) => ({ id, opens: id, size: "m", label: data[id].short || data[id].name, build: (size) => shopTile(data[id], size, head) })),
    data.gaelicalley && { id: "gaelicalley", opens: "gaelicalley", size: "l", label: "Gaelic Alley", build: (size) => gaelicTile(data.gaelicalley, size, head) },
    data.eatcakes && { id: "eatcakes", opens: "eatcakes", size: "l", label: "Eat Cakes", build: (size) => eatCakesTile(data.eatcakes, size, head) },
    data.girlgrind && { id: "girlgrind", opens: "girlgrind", size: "l", label: "Girl Grind", build: (size) => girlGrindTile(data.girlgrind, size, head) },
    data.marlowe?.album?.songs?.length && { id: "marlowe", opens: "marlowe", size: "xl", label: "Kameron Marlowe", build: (size) => marloweTile(data.marlowe, size, head) },
    data.clinton?.classics?.length && { id: "clinton", opens: "clinton", size: "xl", label: "George Clinton", build: (size) => clintonTile(data.clinton, size, head) },
    data.trails?.segments?.length && { id: "trails", opens: "trails", size: "l", label: "Greenways & Trails", build: (size) => trailsTile(data.trails, size, head, data.boundaries) },
    data.joedavis?.songs?.length && { id: "joedavis", opens: "joedavis", size: "xl", label: "The Joe Davis Band", build: (size) => joeDavisTile(data.joedavis, size, head) },
    data.crossword?.puzzles?.length && { id: "crossword", opens: "crossword", size: "l", label: "Kannapolis Crossword", build: (size) => crosswordTile(data.crossword, size, head) },
    data.slide?.puzzles?.length && { id: "slide", opens: "slide", size: "l", label: "Kannapolis Slide Puzzle", build: (size) => slideTile(data.slide, size, head) },
    data.missing && { id: "missing", opens: "missing", size: "m", label: "Kannapolis Missing", build: (size) => missingTile(data.missing, size, head) },
    data.quarry?.wave && { id: "quarry", opens: "quarry", size: "l", label: "Kannapolis Quarry", build: (size) => quarryTile(data.quarry, size, head) },
    data.ncmhof?.inductees?.length && { id: "ncmhof", opens: "ncmhof", size: "xl", label: "NC Music Hall of Fame", build: (size) => ncmhofTile(data.ncmhof, size, head) },
    data.romanda?.galleries?.length && { id: "romanda", opens: "romanda", size: "l", label: "RomanDA Photography", build: (size) => romandaTile(data.romanda, size, head) },
    data.skateland && { id: "skateland", opens: "skateland", size: "l", label: "Skateland", build: (size) => skatelandTile(data.skateland, size, head) },
    data.foxfire && { id: "foxfire", opens: "foxfire", size: "l", label: "Foxfire Lanes", build: (size) => foxfireTile(data.foxfire, data.kcs, size, head) },
    data.sundial && { id: "sundial", opens: "sundial", size: "m", label: "Kannapolis Time", build: (size) => sundialTile(data.sundial, size) },
    { id: "index", opens: "index", size: "s", label: "Index", build: (size) => indexTile(size, head) },
    data.dixie && { id: "dixie", opens: "dixie", size: "m", label: "Dixie Cleaners", build: (size) => dixieTile(data.dixie, size, head) },
    data.dmv && { id: "dmv", opens: "dmv", size: "l", label: "NCDMV Near Kannapolis", build: (size) => dmvTile(data.dmv, size, head) },
    data.roadready && { id: "roadready", opens: "roadready", size: "l", label: "Road Ready Driving School", build: (size) => roadreadyTile(data.roadready, size, head) },
    data.pickleball && { id: "pickleball", opens: "pickleball", size: "l", label: "Carolina Pickleball Club", build: (size) => pickleballTile(data.pickleball, size, head) },
    data.putthaus && { id: "putthaus", opens: "putthaus", size: "l", label: "Putthaus", build: (size) => putthausTile(data.putthaus, size, head) },
    data.douglas && { id: "douglas", opens: "douglas", size: "l", label: "Douglas Vineyards", build: (size) => douglasTile(data.douglas, size, head) },
    data.venividivici && { id: "venividivici", opens: "venividivici", size: "l", label: "Veni Vidi Vici", build: (size) => vvTile(data.venividivici, size, head) },
    data.southerntea && { id: "southerntea", opens: "southerntea", size: "l", label: "Spilling the Southern Tea", build: (size) => teaTile(data.southerntea, size, head) },
    data.bktea && { id: "bktea", opens: "bktea", size: "l", label: "B&K Tea Cafe", build: (size) => bkTile(data.bktea, size, head) },
    data.bonsai && { id: "bonsai", opens: "bonsai", size: "l", label: "Bonsai Kitchen", build: (size) => bonsaiTile(data.bonsai, size, head) },
    data.provisions && { id: "provisions", opens: "provisions", size: "l", label: "Provisions on Main", build: (size) => provisionsTile(data.provisions, size, head) },
    made && {
      id: "made", opens: "made", size: "m", label: "Made in Kannapolis",
      build: (size) => {
        const m = featuredMaker(made);
        const ownersBadge = m.owners?.length ? h("div", { class: "tile-chief tile-owners" }, h("div", { class: "tile-chief-text" }, h("b", {}, m.owner), h("span", {}, m.owner_role || "Owners")),
          h("span", { class: "owner-faces" }, m.owners.map((o) => h("img", { src: o.photo, alt: `${o.name}, owner`, loading: "lazy" })))) : null;
        const top = [size !== "s" && ownersBadge ? h("div", { class: "tile-head tile-head-chief" }, chip("mug", COLORS.made), h("span", { class: "tile-title" }, "Made in Kannapolis"), ownersBadge) : head("mug", COLORS.made, "Made in Kannapolis")];
        const today = hoursText(hoursFor(m, new Date().getDay()));
        const who = h("div", { class: "gem-tile-now mk-tile-now" }, makerImage(m, size === "s" ? "sm" : "md"),
          h("div", {}, h("div", { class: "bb-next-label" }, `${m.kind.split(" &")[0]} · Est. ${m.est}`), h("div", { class: "gem-tile-title" }, m.name),
            h("div", { class: "tile-meta" }, "🎖 Veteran-owned · West Ave"), statusLine(m)));
        const beers = h("ul", { class: "ub-mini mk-mini" }, m.beers.map((b) => h("li", {}, h("b", {}, b.abv), h("span", {}, b.name))));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, who);
        if (size === "m") { const phoneShow = mkNext(m); phoneShow?.classList.add("mk-phone-only"); who.lastChild.append(phoneShow || ""); }
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, who, h("div", {}, h("div", { class: "mini-head bb-mh" }, "Made here"), beers,
            mkNext(m) || h("p", { class: "tile-meta" }, `Today: ${today}`), siteButton(m, { compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, who, h("div", { class: "mini-head" }, "Made here"), beers, siteButton(m, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Live music"), mkShows(m, 7, { stack: true }))));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, who, h("div", { class: "mini-head" }, "Made here"), beers, videoLine(m) || h("p", { class: "tile-meta" }, `Today: ${today}`), siteButton(m, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Live music"), mkShows(m, 7))));
      },
    },
    // Old Armor Events: the brewery's own calendar (oldarmor.js; read for Made in Kannapolis)
    oldArmor(made)?.events?.length && { id: "oldarmor", opens: "oldarmor", size: "m", label: "Old Armor Events", build: (size) => oldArmorTile(oldArmor(made), size, head, "#3f6e3c") },
    swanee && {
      id: "swanee", opens: "swanee", size: "m", label: "The Swanee Theatre",
      build: (size) => {
        const shows = upcomingShows(swanee);
        const next = shows[0];
        const top = [head("mic", COLORS.swanee, "The Swanee Theatre")];
        const nextBlock = next ? h("div", { class: "gem-tile-now" }, showImage(next, "sm"),
          h("div", {}, h("div", { class: "bb-next-label" }, swBadge(next._d) || "Next show"), h("div", { class: "gem-tile-title" }, next.title),
            h("div", { class: "tile-meta" }, `${swDay(next._d)} · ${swTime(next._d)}`))) : h("p", { class: "tile-meta" }, "No shows listed right now.");
        const list = (n) => h("ul", { class: "mini-list" }, shows.slice(1, 1 + n).map((e) =>
          h("li", {}, h("span", { class: "mini-date" }, swDay(e._d, { month: "short", day: "numeric" })), h("span", {}, e.title))));
        const weekly = h("ul", { class: "ub-mini pk-mini" }, swanee.weekly.map((w) => h("li", {}, h("b", {}, w.title), h("span", {}, weeklyStatus(w).label))));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, nextBlock);
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, nextBlock, h("div", {}, h("div", { class: "mini-head bb-mh" }, "Coming up"), list(2), rentButton(swanee, { compact: true }))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, nextBlock,
          h("div", { class: "mini-head" }, "Coming up"), list(4), rentButton(swanee, { compact: true }));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, nextBlock, h("div", { class: "mini-head" }, "Weekly happenings"), weekly, rentButton(swanee, { compact: true })),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Coming up"), list(7))));
      },
    },
    gem && {
      id: "gem", opens: "gem", size: "m", label: "The Gem Theatre",
      build: (size) => {
        const { now, next: films, specials } = gemLineup(gem);
        // Coming soon: the next films and the special screenings (Christmas matinees) by start date; no heading when empty
        const next = [...films, ...specials.filter((f) => f.start)].sort((a, b) => (a.start || "").localeCompare(b.start || ""));
        const soonHead = (cls) => (next.length ? h("div", { class: cls }, "Coming soon") : null);
        const top = [head("gem", COLORS.gem, "The Gem Theatre")];
        const nowBlock = (ps) => now ? h("div", { class: "gem-tile-now" }, gemPoster(now, ps),
          h("div", {}, h("div", { class: "bb-next-label" }, "Now showing"), h("div", { class: "gem-tile-title" }, now.title, " ", gemRating(now), " ", tomato(now.rt)),
            h("div", { class: "tile-meta" }, gemWhen(now)))) : h("p", { class: "tile-meta" }, "See the ticket page for what's showing.");
        // A special with a schedule ("12 p.m. Dec. 21 - Elf", from the Gem's listing) becomes one row per screening, with
        // that film's Rotten Tomatoes score (its extras); anything else is one row on its start date.
        const md = (iso) => new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
        const rows = next.flatMap((f) => {
          const shows = (f.schedule || []).map((line) => line.match(/^(.+?)\s+([A-Z][a-z]{2})[a-z]*\.?\s+(\d{1,2})\s+[-–]\s+(.+)$/)).filter(Boolean);
          if (!shows.length) return [{ date: md(f.start), label: `${f.title}${f.rating ? ` (${f.rating})` : ""}` }];
          // only screenings still to come (Dec. 23, 2026: the Dec. 21 and 22 matinees still showed as "Coming soon"), the
          // year from the special's own start date
          const today = new Date(); today.setHours(0, 0, 0, 0);
          return shows.map(([, time, mon, day, film]) => {
            const x = (f.extras || []).find((e) => film.includes(e.film));
            return { date: `${mon} ${day}`, on: new Date(`${mon} ${day}, ${(f.start || "").slice(0, 4) || today.getFullYear()} 12:00`), label: film, time, rt: x?.rt };
          }).filter((r) => isNaN(r.on) || r.on >= today);
        });
        const nextList = (n) => h("ul", { class: "mini-list" }, rows.slice(0, n).map((r) =>
          h("li", {}, h("span", { class: "mini-date" }, r.date), h("span", {}, r.label, r.time ? h("small", { class: "tile-meta" }, ` · ${r.time}`) : null, r.rt ? [" ", tomato(r.rt)] : null))));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, nowBlock("sm"));
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, nowBlock("sm"), h("div", {}, ...(gemCountdown(gem, { mini: true }) ? [gemCountdown(gem, { mini: true })] : [soonHead("mini-head bb-mh"), next.length ? nextList(2) : null]), ticketsButton(gem, "Tickets"))));
        if (size === "l") { // the buttons sit with the film they're for, under its title, above Coming soon
          const nb = nowBlock("md");
          (nb.lastElementChild || nb).append(h("div", { class: "gem-actions gem-tile-actions" }, ticketsButton(gem), trailerButton(now?.trailer, { compact: true })));
          return h("div", { class: "tile-body" }, ...top, nb, gemCountdown(gem, { compact: true }), soonHead("mini-head"), next.length ? nextList(5) : null);
        }
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "gem-strip" }, [now, ...next].filter(Boolean).slice(0, 4).map((f, i) => h("div", { class: "gem-strip-item" }, trailerPoster(f, "md"),
            h("b", {}, f.title), h("small", {}, i === 0 && f === now ? "Now showing" : gemWhen(f), f.rt?.score != null ? ` · 🍅 ${f.rt.score}%` : "")))),
          h("div", { class: "gem-xl-foot" }, ticketsButton(gem), gemCountdown(gem, { compact: true })));
      },
    },
    parks && {
      id: "parks", opens: "parks", size: "m", label: "Parks & Recreation",
      build: (size) => {
        const hol = holidayStatus(parks.holiday);
        const holLine = hol ? h("p", { class: "pk-hol-line" }, h("span", { "aria-hidden": "true" }, "🎄 "), h("b", {}, "Celebration of Lights: "), hol.label, hol.open ? h("span", { "aria-hidden": "true" }, " ✨") : null) : null;
        const train = trainStatus(parks.holiday);
        // Winterland Express: tonight's reservation situation, plus the reserve button when online seats apply.
        const trainLine = train && !train.reserve ? h("p", { class: "pk-hol-line pk-train-line" }, h("span", { "aria-hidden": "true" }, "🚂 "), h("b", {}, "Winterland Express: "), train.short) : null;
        const trainBtn = train?.reserve ? trainButton(parks.holiday, { compact: true }) : null;
        // During the holiday season the tile title gets a little festive (decorative only).
        const title = hol ? h("div", { class: "tile-head" }, chip("tree", COLORS.parks), h("span", { class: "tile-title" }, "Parks & Recreation"), h("span", { class: "pk-hol-tilt", "aria-hidden": "true" }, "🎄❄️🎁")) : head("tree", COLORS.parks, "Parks & Recreation");
        const snow = hol ? snowfall(size === "s" ? 14 : size === "m" ? 24 : 34) : null;
        const top = [snow, title, holLine, trainLine];
        const parkRows = (n) => h("ul", { class: "ub-mini pk-mini" }, parks.parks.slice(0, n).map((p) =>
          h("li", {}, h("b", {}, p.name), h("span", {}, p.tags.slice(0, 3).join(" · ")))));
        const seasonal = h("ul", { class: "ub-mini pk-mini" }, parks.seasonal.map((s) => { const st = seasonStatus(s); return h("li", {}, h("b", {}, s.what.replace("Village Park ", "")), h("span", {}, st.label)); }));
        const counts = h("p", { class: "tile-meta pk-counts" }, `${parks.parks.length} parks · ${parks.greenways.length} greenways · weather hotline ${parks.weather_hotline}`);
        if (size === "s") return h("div", { class: "tile-body" }, snow, title, holLine, trainBtn || parkButtons(parks, { compact: true, primaryOnly: true }));
        if (size === "m") return h("div", { class: "tile-body" }, snow, title,
          h("div", { class: "tile-split top ub-m" }, parkButtons(parks, { compact: true }),
            h("div", {}, hol ? holLine : h("div", { class: "mini-head bb-mh" }, "Popular parks"),
              train ? [trainLine, trainBtn] : parkRows(hol ? 2 : 3))), hol ? null : counts);
        if (size === "l") return h("div", { class: "tile-body" }, ...top, trainBtn, parkButtons(parks, { compact: true }),
          h("div", { class: "mini-head" }, "Parks"), parkRows(train ? 4 : 5), counts);
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, parkButtons(parks), trainBtn, h("div", { class: "mini-head" }, "Village Park, seasonal"), seasonal, counts),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Parks"), parkRows(7))));
      },
    },
    utility && {
      id: "utility", opens: "utility", size: "m", label: "Pay Utility Bill",
      build: (size) => {
        const top = [head("bill", COLORS.utility, "Pay Utility Bill")];
        const t = utility.terms;
        const callMain = h("a", { href: `tel:${utility.phones.main.replace(/[^0-9]/g, "")}`, class: "ub-inline" }, utility.phones.main);
        const ways = (n) => h("ul", { class: "ub-mini" }, utility.ways.filter((w) => !/Online|phone/i.test(w.how)).slice(0, n).map((w) =>
          h("li", {}, h("b", {}, w.how), h("span", {}, w.detail.split(/[.:]/)[0]))));
        const dueDays = h("ul", { class: "ub-mini" },
          h("li", {}, h("b", {}, `Day ${t.past_due_day}`), h("span", {}, "Past due")),
          h("li", {}, h("b", {}, `Day ${t.late_fee_day}`), h("span", {}, `Late fee: ${t.late_fee_rate * 100}%, max $${t.late_fee_max}`)),
          h("li", {}, h("b", {}, `Day ${t.disconnect_day}`), h("span", {}, "Service may be cut off")));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, payButtons(utility, { compact: true }));
        // Medium: pay buttons beside the late-payment timeline; other ways and fees underneath.
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top ub-m" }, h("div", {}, payButtons(utility, { compact: true }),
            h("p", { class: "ub-fee-line" }, h("b", {}, "Card "), `${(utility.card_fee.rate * 100).toFixed(2)}% fee, min $${utility.card_fee.minimum.toFixed(2)}`, " · ", h("b", {}, "Bank free"))),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "After the bill date"),
              h("ul", { class: "ub-mini ub-due" },
                h("li", {}, h("b", {}, `Day ${t.past_due_day}`), h("span", {}, "Past due")),
                h("li", {}, h("b", {}, `Day ${t.late_fee_day}`), h("span", {}, `${t.late_fee_rate * 100}% late fee (max $${t.late_fee_max})`)),
                h("li", {}, h("b", {}, `Day ${t.disconnect_day}`), h("span", {}, "Service may be cut off"))),
              h("p", { class: "tile-meta ub-m-help" }, "Behind? Payment plans: ", callMain),
              h("p", { class: "tile-meta ub-m-ways" }, h("b", {}, "Also: "), "City Hall kiosk (cash), drop box, desk, mail"))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, payButtons(utility, { compact: true }), feeLine(utility),
          h("div", { class: "mini-head" }, "After your bill date"), dueDays,
          h("p", { class: "tile-meta" }, "Behind? Ask for a payment plan: ", callMain));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" },
            h("div", {}, payButtons(utility), feeLine(utility), h("div", { class: "mini-head" }, "Other ways"), ways(4)),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "After your bill date"), dueDays,
              h("p", { class: "tile-meta" }, "Behind on your bill? Customer Service will set up a payment plan: ", callMain))));
      },
    },
    baseball && {
      id: "baseball", opens: "baseball", size: "m", label: "Cannon Ballers",
      build: (size) => {
        const games = prepGames(baseball);
        const today0 = new Date(); today0.setHours(0, 0, 0, 0);
        const stands = homeStands(games).filter((s) => s.end >= today0);
        const g = nextHome(games);
        const top = [h("div", { class: "bb-tile-head" }, head("baseball", COLORS.baseball, "Cannon Ballers 2027"),
          baseball.logo ? h("img", { class: `bb-logo bb-logo-${size}`, src: baseball.logo, alt: "Kannapolis Cannon Ballers logo" }) : null)];
        const upcoming = (n) => h("ul", { class: "mini-list" }, games.filter((x) => x.home && x._d >= today0 && x !== g).slice(0, n).map((x) =>
          h("li", {}, h("span", { class: "mini-date" }, bbDay(x._d, { month: "short", day: "numeric" })), h("span", {}, `vs ${x.opp} · ${bbTime(x.time)}`))));
        const standList = (n) => h("ul", { class: "bb-stands compact", role: "list" }, stands.slice(0, n).map((s) =>
          h("li", {}, h("span", { class: "bb-stand-dates" }, standLabel(s)), h("b", {}, `vs ${s.name}`), h("small", {}, `${s.games.length}`))));
        // A non-game event at the ballpark in the next three weeks (tree lighting, holiday market) shows first, beside the next game
        const ev = ballparkEvents(data.ballpark).find((e) => (new Date(`${e.start}T00:00`) - today0) / 864e5 <= 21);
        if (ev && size === "s") return h("div", { class: "tile-body" }, ...top, ballparkCard(ev, { compact: true }));
        if (ev && size === "m") return h("div", { class: "tile-body" }, ...top, h("div", { class: "tile-split top" }, ballparkCard(ev, { compact: true }), nextGameCard(baseball, games, { compact: true })));
        if (ev && size === "l") return h("div", { class: "tile-body" }, ...top, ballparkCard(ev), ev.about ? h("p", { class: "tile-meta bb-ev-about" }, ev.about) : null, nextGameCard(baseball, games, { compact: true }));
        if (ev) return h("div", { class: "tile-body" }, ...top, h("div", { class: "tile-split top" }, h("div", {}, ballparkCard(ev), ev.about ? h("p", { class: "tile-meta bb-ev-about" }, ev.about) : null),
          h("div", {}, nextGameCard(baseball, games), h("div", { class: "mini-head" }, "Upcoming home stands"), standList(4))));
        if (!g) return h("div", { class: "tile-body" }, ...top, nextGameCard(baseball, games, { compact: true }));
        if (size === "s") return h("div", { class: "tile-body" }, ...top, nextGameCard(baseball, games, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, nextGameCard(baseball, games, { compact: true }), h("div", {}, h("div", { class: "mini-head bb-mh" }, "Next at home"), upcoming(3))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, nextGameCard(baseball, games),
          h("div", { class: "mini-head" }, "Upcoming home stands"), standList(5));
        return h("div", { class: "tile-body" }, ...top,
          h("div", { class: "tile-split top" }, h("div", {}, nextGameCard(baseball, games), h("div", { class: "mini-head" }, "Next at home"), upcoming(4)),
            h("div", {}, h("div", { class: "mini-head bb-mh" }, "Upcoming home stands"), standList(8))));
      },
    },
    gaugeTile({ id: "g-debt-limit", opens: "budget", label: "Legal Debt Limit Used" },
      { label: "Legal Debt Limit Used", value: (100 * debt.net_debt_applicable) / debt.debt_limit, max: 100, format: (v) => pct(v), tickFormat: pct0,
        context: `${usdCompact(debt.net_debt_applicable)} of ${usdCompact(debt.debt_limit)} allowed by state law` },
      [["Debt counted toward limit", usd(debt.net_debt_applicable)], ["State limit (8% of value)", usd(debt.debt_limit)], ["Room left", usd(debt.legal_debt_margin)], ["As of", `June 30, ${debt.fiscal_year}`]]),
    gfDs && gfSpend && gaugeTile({ id: "g-debt-policy", opens: "debt-service", label: "Taxes Going to Debt" },
      { label: "Taxes Going to Debt", value: (100 * gfDs) / gfSpend, max: 20, zones: [{ from: 15, to: 20 }], format: (v) => pct(v), tickFormat: pct0,
        context: "Red: over the City's 15% policy cap" },
      [["General Fund debt payments", usd(gfDs)], ["General Fund spending", usd(gfSpend)], ["City policy cap", "15%"], ["Budget year", "FY27"]]),
    {
      id: "people", opens: "people", size: "m", label: "Residents",
      build: (size) => {
        const pops = budget.debt_history.map((d) => d.population);
        const growth = (100 * (debt.population - debt0.population)) / debt0.population;
        // North Carolina's 19th largest city (census.rank, Dec. 30, 2026), under the growth
        const rk = census.rank ? h("div", { class: "tile-delta pp-rank" }, `NC's ${ordinal(census.rank.rank)} largest city`) : null;
        const number = h("div", {}, big(num(debt.population)), h("div", { class: "tile-delta up" }, `▲ ${pct(growth, 0)} since ${debt0.fiscal_year}`), rk);
        if (size === "s") return h("div", { class: "tile-body" }, head("people", COLORS.people, "Residents"), number, h("div", { class: "tile-spark sm" }, sparkline(pops, t.series[0])));
        const stats = [["Median household income", `${usd(k.median_household_income)}`, `NC ${usd(nc.median_household_income)}`],
          ["Median home value", usd(k.median_home_value), `NC ${usd(nc.median_home_value)}`],
          ["Median age", String(k.median_age), `NC ${nc.median_age}`],
          ["Below poverty line", pct(k.poverty_rate), `NC ${pct(nc.poverty_rate)}`],
          ["Bachelor's degree or higher", pct(k.bachelors_plus_pct), `NC ${pct(nc.bachelors_plus_pct)}`],
          ["Median rent", usd(k.median_gross_rent), `NC ${usd(nc.median_gross_rent)}`]];
        if (size === "m") {
          // Left: population + three key numbers vs. NC. Right: population trend + age mix.
          const quick = h("ul", { class: "ub-mini pp-mini" },
            [["Income", usdCompact(k.median_household_income), usdCompact(nc.median_household_income)],
             ["Home value", usdCompact(k.median_home_value), usdCompact(nc.median_home_value)],
             ["Median age", String(k.median_age), String(nc.median_age)]].map(([a, b, c]) =>
              h("li", {}, h("span", {}, a), h("b", {}, b), h("small", {}, `NC ${c}`))));
          const ages = Object.entries(k.age).map(([label, v], i) => ({ label: label.replace(" and over", "+").replace(" to ", "–"), v, c: t.series[i] }));
          const ageBar = h("div", {}, h("div", { class: "mini-head bb-mh" }, "Age mix"),
            h("div", { class: "mini-bar", "aria-hidden": "true" }, ages.map((a) => h("span", { style: { flex: `${a.v} 1 0`, background: a.c } }))),
            h("ul", { class: "mini-legend" }, ages.map((a) => h("li", {}, h("i", { style: { background: a.c } }), `${a.label} ${pct(a.v, 0)}`))));
          return h("div", { class: "tile-body" }, head("people", COLORS.people, "Residents"),
            h("div", { class: "tile-split top pp-m" },
              h("div", {}, number, quick),
              h("div", { class: "pp-m-right" }, h("div", { class: "tile-spark pp-spark" }, sparkline(pops, t.series[0])), ageBar)));
        }
        return h("div", { class: "tile-body" }, head("people", COLORS.people, "Residents"),
          h("div", { class: `tile-split ${size === "xl" ? "wide" : ""}` }, number, h("div", { class: "tile-spark" }, sparkline(pops, t.series[0]))),
          h("ul", { class: `stat-rows ${size === "xl" ? "cols-2" : ""}` }, stats.slice(0, size === "xl" ? 6 : 4).map(([a, b, c]) =>
            h("li", {}, h("span", {}, a), h("b", {}, b), h("small", {}, c), a === "Below poverty line" ? helpLinks("pp-help") : null))),
          h("div", { class: "tile-meta" }, `${census.release} · population from City audit (${debt.fiscal_year})`));
      },
    },
    meetings && {
      id: "meetings", opens: "meetings", size: "l", label: "Next Meetings",
      build: (size) => {
        const up = parseM(), next = up[0];
        const nextBlock = next ? h("div", { class: "next-mtg" },
          h("div", { class: "date-block" }, h("span", {}, next._d.toLocaleDateString("en-US", { month: "short" })), h("b", {}, next._d.getDate())),
          h("div", {},
            h("div", { class: "next-title" }, next.title),
            h("div", { class: "tile-meta" }, `${next._d.toLocaleDateString("en-US", { weekday: size === "s" ? "short" : "long" })} · ${next._d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`),
            h("span", { class: `pill ${next.agenda ? "ok" : ""}` }, next.agenda ? "Agenda posted" : size === "s" ? "No agenda yet" : "Agenda not posted yet"))) : h("p", { class: "tile-meta" }, "No upcoming meetings posted.");
        const list = (n) => up.length > 1 ? [h("div", { class: "mini-head" }, "Coming up"),
          h("ul", { class: `mini-list ${size === "xl" ? "cols-2" : ""}` }, up.slice(1, 1 + n).map((m) => h("li", {}, h("span", { class: "mini-date" }, shortDate(m._d)), h("span", {}, m.title))))] : [];
        if (size === "m") return h("div", { class: "tile-body" }, head("meetings", COLORS.meetings, "Public Meetings"),
          h("div", { class: "tile-split top" }, nextBlock, h("div", {}, ...list(2))));
        return h("div", { class: "tile-body" }, head("meetings", COLORS.meetings, "Public Meetings"), nextBlock, ...(size === "s" ? [] : list(size === "xl" ? 8 : 5)));
      },
    },
    events?.events?.length && {
      id: "events", opens: "events", size: "m", label: "Upcoming Events",
      build: (size) => {
        const up = upcomingEvents(events);
        const n = { s: 1, m: 2, l: 5, xl: 8 }[size];
        const row = (e) => {
          const series = e.count > 1;
          const when = whenLabel(e);
          return h("li", { class: "ev-mini" },
            h("span", { class: `ev-chip${series && e._onNow ? " now" : ""}` },
              series && e._onNow ? "On now" : shortDate(e._next)),
            h("div", {},
              h("div", { class: "ev-mini-title" }, evTitle(e)),
              h("div", { class: "tile-meta" }, series ? `${e._closed ? `${when} · ` : ""}${e.recurrence.split(",")[0]} to ${shortDate(e._dates.at(-1))}${e._closed ? "" : ` · ${fmtTime(e.time)}`}`
                : [when, fmtTime(e.time), size !== "m" ? e.location : null].filter(Boolean).join(" · "))));
        };
        return h("div", { class: "tile-body" }, head("events", COLORS.events, "Upcoming Events"),
          up.length ? h("ul", { class: `ev-mini-list ${size === "s" ? "solo" : ""} ${size === "xl" ? "cols-2" : ""}` }, up.slice(0, n).map(row))
            : h("p", { class: "tile-meta" }, "Nothing on the calendar right now."));
      },
    },
    // City Council Meeting: only while the next meeting's agenda and live stream are both posted (councilmeeting.js).
    (() => { const n = nextCouncil({ meetings, videos }); return n && { id: "councilmeeting", opens: "councilmeeting", size: "m", label: "Upcoming City Council Meeting", build: (size) => councilTile(n, size, head) }; })(),
    // only while it has something to show: a tile that draws nothing still took a slot, leaving a hole in its chapter
    // (Dec. 13, 2026: Entertainment's Shows & Events)
    parade && paradeStatus(parade) && {
      // Shown from the City's announcement through parade night, then it steps aside until next year's data.
      id: "parade", opens: "parade", size: "m", label: "Christmas Parade",
      build: (size) => {
        const st = paradeStatus(parade);
        if (!st) return null;
        const top = head("parade", COLORS.parade, "Christmas Parade");
        const snow = snowfall({ s: 10, m: 16, l: 22, xl: 30 }[size], { big: true }); // big flakes, over the map too
        const when = h("div", { class: "pr-tile-when" }, h("div", { class: `bb-next-label${st.tonight ? " pr-tonight" : ""}` }, st.short),
          h("div", { class: "pr-big" }, prDate(parade.date, { weekday: "short", month: "short", day: "numeric" })), h("div", { class: "tile-meta" }, `${prTime(parade.time)} · Laureate Way & West Ave`));
        const gmr = parade.grand_marshal, gm = gmr ? h("div", { class: "pr-gm-row" }, h("img", { src: gmr.photo, alt: "", loading: "lazy" }),
          h("div", {}, h("div", { class: "bb-next-label" }, "Grand Marshal"), h("b", {}, gmr.name), h("span", { class: "tile-meta" }, gmr.title))) : null;
        const f = paradeForecast(parade), fc = f ? h("p", { class: "tile-meta pr-first pr-fc" }, h("span", { "aria-hidden": "true" }, `${f.icon} `), f.short) : null;
        const first = parade.closures[0], westAve = h("p", { class: "tile-meta pr-first" }, `🚧 West Ave closed from ${prTime(first.time)}`);
        if (size === "s") return h("div", { class: "tile-body" }, snow, top, when, fc || westAve);
        if (size === "m") return h("div", { class: "tile-body" }, snow, top, h("div", { class: "tile-split top pr-m" },
          tileParadeMap(parade, "pr-tile-m", { labels: false }), h("div", {}, when, fc, gmr ? h("p", { class: "tile-meta pr-first" }, `⭐ Grand Marshal: ${gmr.name}`) : westAve)));
        return h("div", { class: "tile-body" }, snow, top, h("div", { class: `tile-split top pr-${size}` },
          h("div", { class: "pr-mapcol" }, tileParadeMap(parade, `pr-tile-${size}`), prLegend()),
          h("div", {}, when, f ? h("div", {}, h("div", { class: "mini-head" }, "Parade Day Forecast"), h("p", { class: "tile-meta pr-fc" }, h("span", { "aria-hidden": "true" }, `${f.icon} `), f.short, f.pop >= 10 ? ` · ${f.pop}% rain` : "")) : null, gm, h("div", { class: "mini-head" }, "Road closures"), prClosures(parade, 3, { compact: size === "l" }),
            h("p", { class: "tile-meta" }, parade.reopen))));
      },
    },
    parade && {
      // Parade Road Closures (Dec. 10, 2026): three days before the parade through parade night, then it steps aside.
      id: "parade-roads", opens: "parade-roads", size: "m", label: "Parade Road Closures",
      build: (size) => {
        const st = roadsStatus(parade);
        if (!st) return null;
        const top = head("cone", "#d62c2c", "Parade Road Closures");
        const line = h("p", { class: "prr-now" }, roadsLine(parade));
        const when = h("p", { class: "tile-meta" }, `Christmas Parade · ${st.label}`);
        if (size === "s") return h("div", { class: "tile-body" }, top, line, when);
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top pr-m" },
          tileClosureMap(parade, "prr-tile-m", { labels: false }), h("div", {}, line, roadsList(parade, { compact: true }))));
        return h("div", { class: "tile-body" }, top, h("div", { class: `tile-split top pr-${size}` },
          h("div", { class: "pr-mapcol" }, tileClosureMap(parade, `prr-tile-${size}`), roadsLegend()),
          h("div", {}, line, when, roadsList(parade, { compact: size === "l" }), h("p", { class: "tile-meta" }, parade.reopen))));
      },
    },
    gaugeTile({ id: "g-tax-rate", opens: "budget", label: "City Tax Rate" },
      { label: "City Tax Rate", value: rate.rate_per_100 * 100, max: 150, format: (v) => `${v.toFixed(2)}¢`, tickFormat: (v) => (v ? "$1.50" : "0¢"),
        context: `per $100 of value (${fy(rate.fiscal_year)}) · dial ends at the state max`, short: `per $100 · state max $1.50` },
      [["On a $300,000 home", `${usd(3000 * rate.rate_per_100)} a year`], ["State maximum", "$1.50 per $100"], ["Taxable value (est.)", usdCompact(rate.assessed_value)], ["Change from last year", (() => { const prev = budget.tax_rate_history.at(-2)?.rate_per_100; return prev == null ? "—" : prev === rate.rate_per_100 ? "No change" : `from ${(prev * 100).toFixed(2)}¢`; })()]]),
    gaugeTile({ id: "g-owners", opens: "people", label: "Homeowners" },
      { label: "Homeowners", value: k.owner_occupied_pct, max: 100, format: (v) => pct(v), tickFormat: pct0,
        marker: { value: nc.owner_occupied_pct, label: `NC ${pct(nc.owner_occupied_pct)}` }, context: "Share of occupied homes lived in by their owner" },
      [["Kannapolis", pct(k.owner_occupied_pct)], ["Cabarrus County", pct(cab.owner_occupied_pct)], ["North Carolina", pct(nc.owner_occupied_pct)], ["United States", pct(us.owner_occupied_pct)]]),
    {
      id: "budget", opens: "budget", size: "m", label: "City Budget",
      build: (size) => {
        const funds = [...budget.funds_fy2027].sort((a, b) => b.amount - a.amount);
        const top = funds.slice(0, 3), rest = funds.slice(3).reduce((s, f) => s + f.amount, 0);
        const parts = [...top.map((f, i) => ({ label: f.fund.replace(" Fund", ""), value: f.amount, color: t.series[i] })), { label: "Other funds", value: rest, color: t.mutedFill }];
        const sum = parts.reduce((s, p) => s + p.value, 0);
        const bar = h("div", { class: "mini-bar", "aria-hidden": "true" }, parts.map((p) => h("span", { style: { flex: `${p.value} 1 0`, background: p.color } })));
        const body = [head("budget", COLORS.budget, "FY27 Budget"), big(usdCompact(budget.headline.total_budget_fy2027))];
        if (size === "s") return h("div", { class: "tile-body" }, ...body, h("div", { class: "tile-meta" }, `${num(budget.headline.full_time_positions_fy2027)} full-time jobs`), bar);
        if (size === "m") return h("div", { class: "tile-body" }, ...body, bar,
          h("ul", { class: "mini-legend" }, parts.map((p) => h("li", {}, h("i", { style: { background: p.color } }), `${p.label} ${pct((100 * p.value) / sum, 0)}`))));
        const max = funds[0].amount;
        return h("div", { class: "tile-body" }, ...body, h("div", { class: "tile-meta" }, `All funds, adopted · ${num(budget.headline.full_time_positions_fy2027)} full-time jobs`),
          h("ul", { class: `fund-bars ${size === "xl" ? "cols-2" : ""}` }, funds.map((f) => h("li", {},
            h("div", { class: "fb-label" }, h("span", {}, f.fund), h("b", {}, usdCompact(f.amount))),
            h("div", { class: "fb-track" }, h("span", { style: { width: `${(100 * f.amount) / max}%` } }))))));
      },
    },
    ds.length && {
      id: "debt-service", opens: "debt-service", size: "s", label: "City Debt",
      build: (size) => {
        const sum = (key) => ds.reduce((s, i) => s + i[key], 0);
        const tot = ds.reduce((s, i) => s + dsTot(i), 0);
        const parts = [{ label: "Principal", v: sum("principal"), c: t.series[0] }, { label: "Interest", v: sum("interest"), c: t.series[1] }, { label: "Issuance & new debt", v: sum("other"), c: t.series[2] }];
        const bar = h("div", { class: "mini-bar", "aria-hidden": "true" }, parts.map((p) => h("span", { style: { flex: `${p.v} 1 0`, background: p.c } })));
        const legend = (n) => h("ul", { class: "mini-legend" }, parts.slice(0, n).map((p) => h("li", {}, h("i", { style: { background: p.c } }), `${p.label} ${usdCompact(p.v)}`)));
        // Lead with what the City owes (latest audit); this year's payments come second.
        const body = [head("debt", COLORS.debt, "City Debt"), big(usdCompact(debt.total_debt)),
          h("div", { class: "tile-meta" }, `Total owed · June 30, ${debt.fiscal_year} audit · ${usd(debt.debt_per_capita)} per resident`)];
        const pay = (n) => h("div", { class: "ds-tile-pay" }, h("div", { class: "mini-head" }, `Payments this year (FY27): ${usdCompact(tot)}`), bar, n ? legend(n) : null);
        if (size === "s") return h("div", { class: "tile-body" }, ...body, pay(0));
        if (size === "m") return h("div", { class: "tile-body" }, ...body, pay(3));
        const topPay = ds.filter((i) => dsTot(i) > 0).sort((a, b) => dsTot(b) - dsTot(a)).slice(0, size === "xl" ? 8 : 4);
        return h("div", { class: "tile-body" }, ...body, pay(3),
          h("div", { class: "mini-head" }, "Biggest payments this year"),
          h("ul", { class: `mini-list money ${size === "xl" ? "cols-2" : ""}` }, topPay.map((i) => h("li", {}, h("span", {}, i.project), h("b", {}, usdCompact(dsTot(i)))))));
      },
    },
    data.commissioners?.meetings?.length && { id: "commissioners", opens: "commissioners", size: "l", label: "Cabarrus Commissioners", build: (size) => commissionersTile("commissioners", data.commissioners, size, head) },
    ...Object.entries(LEG_WIDGETS).map(([id, w]) => data.legislators && legislatorsOf(data.legislators, id).length && { id, opens: id, size: "l", label: w.title, build: (size) => legislatorsTile(id, data.legislators, size, head, data.sessions) }),
    ...Object.entries(FED_WIDGETS).map(([id, w]) => data.federal && fedMembers(data.federal, id).length && { id, opens: id, size: "m", label: w.title, build: (size) => federalTile(id, data.federal, size, head, data.sessions) }),
    data.rowan?.meetings?.length && { id: "rowan", opens: "rowan", size: "l", label: "Rowan Commissioners", build: (size) => commissionersTile("rowan", data.rowan, size, head) },
    data.districts?.districts?.length && { id: "districts", opens: "districts", size: "xl", label: "School District Map", build: (size) => districtTile(data.districts, data.boundaries, size, head) },
    data.rccc?.calendars?.length && { id: "rccc", opens: "rccc", size: "l", label: "Rowan-Cabarrus Community College", build: (size) => rcccTile(data.rccc, size, head) },
    winterSeason(data) && { id: "winterbreak", opens: "winterbreak", size: "xl", label: "Schools Winter Break", build: (size) => winterTile(data, size, head) },
    data.kcs?.events?.length && { id: "kcs", opens: "kcs", size: "l", label: "Kannapolis City Schools", build: (size) => schoolTile(data.kcs, size, supHead(data.superintendents?.kcs, size)) },
    data.ccs?.events?.length && { id: "ccs", opens: "ccs", size: "l", label: "Cabarrus County Schools", build: (size) => schoolTile(data.ccs, size, supHead(data.superintendents?.ccs, size)) },
    ...Object.entries(BOARDS).map(([k, b]) => data[k]?.members?.length && { id: k, opens: k, size: "l", label: b.title, build: (size) => boardTile(k, data[k], size, head) }),
    data.rss?.events?.length && { id: "rss", opens: "rss", size: "l", label: "Rowan-Salisbury Schools", build: (size) => schoolTile(data.rss, size, supHead(data.superintendents?.rss, size)) },
    data.compass?.posts?.length && { id: "compass", opens: "compass", size: "l", label: "The Cabarrus Compass", build: (size) => compassTile(data.compass, size, head) },
    data.sky?.moon && { id: "sky", opens: "sky", size: "m", label: "Tonight's Night Sky", build: (size) => skyTile(data.sky, size, head, data.starmap) },
    data.commute?.out?.length && { id: "commuting", opens: "commuting", size: "l", label: "Commuting", build: (size) => commuteTile(data.commute, size, head, data.boundaries) },
    data.unemployment?.areas?.length && { id: "unemployment", opens: "unemployment", size: "m", label: "Unemployment", build: (size) => unemploymentTile(data.unemployment, size, head) },
    data.inspections?.places?.length && { id: "inspections", opens: "inspections", size: "m", label: "Restaurant Grades", build: (size) => inspectionsTile(data.inspections, size, head) },
    data.obits?.obits?.length && { id: "obits", opens: "obits", size: "m", home: false, label: "Obituaries", build: (size) => obitsTile(data.obits, size, head) },
    data.alerts?.stories?.length && { id: "alerts", opens: "alerts", size: "l", label: "Local Headlines", build: (size) => alertsTile(data.alerts, size, head) },
    data.notices && { id: "notices", opens: "notices", size: "m", home: false, label: "City Notices", build: (size) => noticesTile(data.notices, size, head) },
    news?.items?.length && {
      id: "news", opens: "news", size: "l", label: "City News",
      build: (size) => {
        const n = { s: 1, m: 2, l: 5, xl: 6 }[size];
        const items = news.items.slice(0, n);
        return h("div", { class: "tile-body" }, head("news", COLORS.news, "City News"),
          h("ul", { class: `news-mini ${size === "s" ? "solo" : ""} ${size === "xl" ? "cols-2" : ""}` }, items.map((it) => h("li", {},
            h("span", { class: "mini-date" }, it.date ? shortDate(new Date(`${it.date}T12:00`)) : ""),
            h("div", {}, h("span", { class: "news-mini-title" }, it.title),
              size === "xl" && it.snippet ? h("p", { class: "news-mini-snippet" }, it.snippet) : null)))));
      },
    },
    {
      id: "growth", opens: "growth", size: "m", label: "Taxable Property",
      build: (size) => {
        const rows = budget.tax_rate_history.filter((r) => r.assessed_value);
        const first = rows[0], last = rows.at(-1);
        const number = h("div", {}, big(usdCompact(last.assessed_value)), h("div", { class: "tile-delta up" }, `▲ ${Math.round((last.assessed_value / first.assessed_value) * 10) / 10}× since ${fy(first.fiscal_year)}`));
        const spark = h("div", { class: `tile-spark ${size === "s" ? "sm" : ""}` }, sparkline(rows.map((r) => r.assessed_value), t.series[2]));
        if (size === "s") return h("div", { class: "tile-body" }, head("growth", COLORS.growth, "Taxable Property"), number, spark);
        if (size === "m") return h("div", { class: "tile-body" }, head("growth", COLORS.growth, "Taxable Property"),
          h("div", { class: "tile-split" }, h("div", {}, number, h("div", { class: "tile-meta" }, property?.current ? `${property.current.area_sqmi.toFixed(0)} sq mi in Cabarrus County` : "Assessed value, whole city")), spark));
        const c = property?.current;
        return h("div", { class: "tile-body" }, head("growth", COLORS.growth, "Taxable Property"),
          h("div", { class: "tile-split" }, number, spark),
          c ? facts([["Land area (Cabarrus part)", `${c.area_sqmi.toFixed(1)} sq mi`], ["Tax parcels", num(c.parcels)], ["Median parcel value", usd(c.median_value)],
            ["Vacant parcels", `${num(c.vacant_parcels)} (${pct((100 * c.vacant_parcels) / c.parcels, 0)})`],
            size === "xl" && ["Buildings' share of value", pct((100 * c.building_value) / c.total_value, 0)], size === "xl" && ["County appraised value", usdCompact(c.total_value)]], size === "xl" ? "cols-2" : "") : null);
      },
    },
    zoning && {
      id: "land", opens: "land", size: "s", label: "Land Use",
      build: (size) => {
        const cats = [...zoning.categories].sort((a, b) => b.acres - a.acres);
        const n = size === "s" ? 3 : size === "m" ? 3 : 6;
        const parts = [...cats.slice(0, n).map((c, i) => ({ ...c, value: c.acres, color: t.series[i] })),
          { category: "Other", value: cats.slice(n).reduce((s, c) => s + c.acres, 0), pct: cats.slice(n).reduce((s, c) => s + c.pct, 0), color: t.mutedFill }].filter((p) => p.value > 0);
        const ring = h("div", { class: "ring-wrap" }, donut(parts, isBig(size) ? 150 : 104, isBig(size) ? 16 : 12),
          h("div", { class: "ring-label" }, h("b", {}, pct(cats[0].pct, 0)), h("span", {}, cats[0].category)));
        if (size === "s") return h("div", { class: "tile-body" }, head("land", COLORS.land, "Land Use"), ring);
        const leg = h("ul", { class: `ring-legend${isBig(size) ? " with-acres" : ""}` }, parts.map((p) => h("li", {}, h("i", { style: { background: p.color } }), h("span", {}, p.category),
          isBig(size) ? h("small", {}, `${num(Math.round(p.value))} ac`) : null, h("b", {}, pct(p.pct, 0)))));
        if (size === "m") return h("div", { class: "tile-body" }, head("land", COLORS.land, "Land Use"), h("div", { class: "tile-split ring-split" }, ring, leg));
        // Large / XL: acres per category, the biggest zoning districts, and (XL) a zoning map.
        const districts = h("div", {}, h("div", { class: "mini-head" }, "Largest zoning districts"),
          h("ul", { class: "ub-mini land-districts" }, zoning.districts.slice(0, 3).map((d) => h("li", {}, h("b", {}, d.code), h("span", {}, d.category), h("small", {}, `${num(d.acres)} ac`)))));
        const meta = h("div", { class: "tile-meta" }, `${num(zoning.total_acres)} zoned acres · Cabarrus County part of the city`);
        if (size === "l") return h("div", { class: "tile-body" }, head("land", COLORS.land, "Land Use"), h("div", { class: "tile-split ring-split" }, ring, leg), districts, meta);
        const colorOf = new Map(parts.map((p) => [p.category, p.color]));
        const map = data.zoningGeo ? zoningMap(data.zoningGeo, (cat) => colorOf.get(cat) || t.mutedFill, data.boundaries) : null;
        return h("div", { class: "tile-body" }, head("land", COLORS.land, "Land Use"),
          h("div", { class: "tile-split top land-xl" },
            h("div", {}, h("div", { class: "tile-split ring-split" }, ring, leg), districts, meta),
            map ? h("figure", { class: "land-map" }, map) : null));
      },
    },
    council && {
      id: "council", opens: "council", size: "m", label: "City Council",
      build: (size) => {
        const avatar = (m) => (m.photo ? h("img", { src: m.photo, alt: "" }) : h("span", { class: "avatar-fallback" }, m.name[0]));
        const mayor = council.members.find((m) => m.role === "Mayor");
        const email = h("a", { class: "tile-action", href: `mailto:${council.group_email}` }, size === "s" ? "Email all" : "Email all of Council");
        if (size === "s") return h("div", { class: "tile-body" }, head("council", COLORS.council, "City Council"),
          h("div", { class: "avatars tight" }, council.members.map(avatar)), // all seven, overlapped to fit
          h("div", { class: "tile-meta" }, `${council.members.length} members`), email);
        if (size === "m") {
          // Right side: the next Council meeting, and the two Council leaders.
          const next = meetings && parseM().find((m) => /council/i.test(`${m.category || ""} ${m.title}`));
          const leaders = council.members.filter((m) => m.role === "Mayor" || m.role === "Mayor Pro Tem");
          return h("div", { class: "tile-body" }, head("council", COLORS.council, "Your City Council"),
            h("div", { class: "council-m" },
              h("div", { class: "council-m-left" },
                h("div", { class: "avatars" }, council.members.map(avatar)),
                h("div", { class: "tile-meta" }, `${council.members.length} members · one email reaches them all`), email),
              h("div", { class: "council-m-right" },
                next ? h("div", { class: "council-next" },
                  h("div", { class: "date-block sm" }, h("span", {}, next._d.toLocaleDateString("en-US", { month: "short" })), h("b", {}, next._d.getDate())),
                  h("div", {},
                    h("div", { class: "mini-head" }, "Next Council meeting"),
                    h("div", { class: "council-next-when" }, h("span", {}, next._d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })), " · ", h("span", {}, next._d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }))),
                    h("span", { class: `pill ${next.agenda ? "ok" : ""}` }, next.agenda ? "Agenda posted" : "No agenda yet"))) : null,
                h("ul", { class: "council-leaders" }, leaders.map((m) => h("li", {}, avatar(m),
                  h("div", {}, h("b", {}, m.name), h("span", {}, m.role)), ...contactLinks(m)))))));
        }
        // Large/XL: everyone, then the next Council meetings (agenda link once it's posted), then the group email.
        const upcomingCouncil = meetings ? parseM().filter((m) => /council/i.test(`${m.category || ""} ${m.title}`)).slice(0, size === "xl" ? 3 : 2) : [];
        const meetingRows = upcomingCouncil.length ? h("div", { class: "council-up" }, h("div", { class: "mini-head" }, "Next Council meetings"),
          h("ul", { class: "ub-mini council-up-list" }, upcomingCouncil.map((m) => h("li", {},
            h("b", {}, m._d.toLocaleDateString("en-US", { month: "short", day: "numeric" })),
            h("span", {}, `${m._d.toLocaleDateString("en-US", { weekday: "short" })} ${m._d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })} · ${m.title.replace(/^Kannapolis /, "")}`),
            m.agenda?.url ? h("a", { class: "council-agenda", href: m.agenda_page || m.meeting_url, target: "_blank", rel: "noopener" }, "Agenda ↗") : h("small", {}, "No agenda yet"))))) : null;
        // Meeting videos (part of this widget): the next meeting's live stream once posted, and the latest recording.
        // Meeting videos (part of this widget): the next meeting's live stream once posted, and the latest recording,
        // on the bottom row beside the group email (the group email's note is in the window).
        const vd = videos ? splitVideos(videos) : null, rec = vd?.recent[0];
        const latest = rec ? h("a", { class: "vd-tile-latest council-rec", href: rec.url, target: "_blank", rel: "noopener", "aria-label": `Watch the ${vdDay(rec._d, { month: "long", day: "numeric" })} Council meeting on YouTube` },
          vdThumb(rec, "sm"), h("div", {}, h("div", { class: "bb-next-label" }, "Latest recording"), h("b", {}, vdDay(rec._d, { month: "short", day: "numeric" })))) : null;
        return h("div", { class: "tile-body" }, head("council", COLORS.council, "Your City Council"),
          h("ul", { class: "people-list cols-2 council-list" }, council.members.map((m) => h("li", {}, avatar(m),
            h("div", {}, h("b", {}, m.name), h("span", {}, m.role)), h("span", { class: "contact-links" }, contactLinks(m))))),
          meetingRows,
          h("div", { class: "council-email-row" }, email, vd?.next ? vdWatch(vd.next, { compact: true }) : null,
            latest || h("span", { class: "tile-meta" }, council.group_note)));
      },
    },
    org && {
      id: "org", opens: "org", size: "s", label: "City Staff",
      build: (size) => {
        const ppl = org.people.filter((p) => p.id !== "council" && !p.vacant);
        const mgr = ppl.find((p) => p.title === "City Manager");
        const person = (p) => h("div", { class: "person" }, p.photo ? h("img", { src: p.photo, alt: "" }) : null, h("div", {}, h("b", {}, p.name), h("span", {}, p.title)));
        if (size === "s") return h("div", { class: "tile-body" }, head("org", COLORS.org, "Who Runs the City"), mgr ? person(mgr) : null, h("div", { class: "tile-meta" }, `${ppl.length} leaders and departments`));
        const n = { m: 4, l: 10, xl: 15 }[size];
        const list = ppl.slice(0, n);
        return h("div", { class: "tile-body" }, head("org", COLORS.org, "Who Runs the City"),
          h("ul", { class: `people-list cols-2 org-list ${size === "xl" ? "cols-3" : ""}` }, list.map((p) => h("li", {},
            p.photo ? h("img", { src: p.photo, alt: "" }) : h("span", { class: "avatar-fallback" }, p.name[0]),
            h("div", {}, h("b", {}, p.name), h("span", {}, p.title)),
            h("span", { class: "contact-links" }, contactLinks(p))))),
          h("div", { class: "tile-meta" }, `${ppl.length} leaders in all`));
      },
    },
    {
      // How Fresh Is the Data (Dec. 26, 2026): its own window, opened by Home's Today's harvest and Heartbeat;
      // this tile for the Index and anyone who arranges their own Home
      id: "freshness", opens: "freshness", size: "s", label: "How Fresh Is the Data",
      build: () => {
        const fresh = datasets(data), watched = fresh.filter((f) => f.status !== "manual");
        const today = watched.filter((f) => f.age <= 0).length, stale = watched.filter((f) => f.status === "stale").length;
        return h("div", { class: "tile-body" }, head("gauge", "#11a0c4", "How Fresh Is the Data"),
          h("div", { class: "about-big" }, big(String(today)), h("span", {}, `of ${watched.length} read today`)),
          h("div", { class: "tile-meta" }, stale ? `${stale} overdue` : "everything on schedule"));
      },
    },
    {
      id: "about", opens: "about", size: "s", label: "Works Cited",
      // its numbers, for Home's About This Site cluster (clusters.js ABOUT): sources, publishers, formats and freshness
      stats: () => ({ sources: budget.sources, n: Object.keys(budget.sources).length, pubs: byPublisher(budget.sources), formats: formatCounts(budget.sources), fresh: datasets(data) }),
      build: (size) => {
        const sources = budget.sources, n = Object.keys(sources).length;
        const fresh = datasets(data);
        const newest = fresh.reduce((x, y) => (y.date > x.date ? y : x), fresh[0]);
        const counts = h("ul", { class: "fmt-counts" }, formatCounts(sources).map(([f, c]) => h("li", {}, h("b", {}, c), fmtCount(f, c).slice(String(c).length))));
        const top = [head("about", COLORS.about, "Works Cited"),
          h("div", { class: "about-big" }, big(String(n)), h("span", {}, "official sources"))];
        const refreshed = h("div", { class: "tile-meta" }, newest ? `Data refreshed ${ago(newest.age).toLowerCase()} · ${fmtDate(newest.date)}` : "");
        if (size === "s") return h("div", { class: "tile-body" }, ...top, refreshed);
        if (size === "m") return h("div", { class: "tile-body" }, ...top, counts, refreshed);
        const freshList = (k) => h("ul", { class: "fresh-mini" }, fresh.slice(0, k).map((f) =>
          h("li", {}, statusDot(f.status), h("span", {}, f.name), h("small", {}, f.status === "manual" ? "parsed" : ago(f.age)))));
        if (size === "l") return h("div", { class: "tile-body" }, ...top, counts,
          h("div", { class: "mini-head" }, "Freshness"), freshList(6));
        // XL: a summary beside the big number, the top publishers, and every data set's freshness (overdue first).
        const pubs = byPublisher(sources), per = (c) => fresh.filter((f) => f.cadence === c).length;
        const stale = fresh.filter((f) => f.status === "stale").length;
        const summary = h("div", { class: "about-xl-sum" },
          h("p", {}, h("b", {}, `${pubs.length} publishers`), ` · ${formatCounts(sources).length} formats · ${fresh.length} data sets: `,
            `${per("daily")} refreshed daily, ${per("weekly")} weekly, ${per("manual")} machine-parsed snapshots`),
          h("p", { class: stale ? "about-xl-warn" : "" }, stale ? `${stale} data set${stale === 1 ? " is" : "s are"} overdue for a refresh` : "Everything is up to date", newest ? ` · newest data ${ago(newest.age).toLowerCase()}` : ""),
          counts);
        const order = { stale: 0, fresh: 1, manual: 2 };
        const sorted = [...fresh].sort((a, b) => order[a.status] - order[b.status] || a.age - b.age);
        const fRow = (f) => h("li", {}, statusDot(f.status), h("span", {}, f.name), h("small", {}, f.status === "manual" ? "parsed" : ago(f.age)));

        return h("div", { class: "tile-body" }, head("about", COLORS.about, "Works Cited"),
          h("div", { class: "about-xl-top" }, h("div", { class: "about-big" }, big(String(n)), h("span", {}, "official sources")), summary),
          h("div", { class: "about-xl two" },
            h("div", {}, h("div", { class: "mini-head" }, "Top publishers"),
              h("ul", { class: "pub-list compact" }, pubs.slice(0, 8).map(([pub, list]) => h("li", {}, h("b", {}, pub), h("small", {}, list.length))))),
            h("div", {}, h("div", { class: "mini-head" }, "Freshness"), h("ul", { class: "fresh-mini small" }, sorted.slice(0, 9).map(fRow)))));
      },
    },
    gas?.grades?.regular && {
      id: "gas", opens: "gas", size: "m", label: "Gas Prices",
      build: (size) => {
        const g = gas, reg = g.grades.regular.stations, dsl = g.grades.diesel?.stations || [];
        const top = head("fuel", GAS_COLOR, "Gas Prices"), tax = () => noticeLine(g, { compact: true });
        const trend = gsTrend(g.grades.regular.trend);
        const dieselLine = dsl[0] ? h("p", { class: "gs-mini-line" }, h("b", {}, gsUsd(dsl[0].price)), ` diesel · ${dsl[0].name}`) : null;
        const avLine = g.aviation[0] ? h("p", { class: "gs-mini-line" }, h("b", {}, gsUsd(g.aviation[0].price)), ` ${g.aviation[0].fuel} · ${g.aviation[0].code}`) : null;
        if (size === "s") return h("div", { class: "tile-body" }, top, gsBig(reg[0], { compact: true }), tax());
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top gs-m" },
          h("div", {}, gsBig(reg[0], { compact: true }), tax() || (trend ? h("p", { class: "tile-meta" }, trend) : null)),
          h("div", {}, h("div", { class: "mini-head bb-mh" }, "Next cheapest"), gsList(reg, 3, { from: 1 }), dieselLine)));
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top gs-m" },
          h("div", {}, gsBig(reg[0], { compact: true }), tax(), trend ? h("p", { class: "tile-meta" }, trend) : null, gsArea(g)),
          gsMap(g, boundaries, { cls: "mini", roads })),
          h("div", { class: "tile-split top gs-l" }, h("div", {}, h("div", { class: "mini-head" }, "Regular"), gsList(reg, 5, { from: 1 })),
            h("div", {}, h("div", { class: "mini-head" }, "Diesel"), gsList(dsl, 2, { numbered: false }), h("div", { class: "mini-head" }, "Aviation"), gsAv(g, 2))));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top gs-xl" },
          h("div", {}, gsBig(reg[0], { compact: true }), tax(), trend ? h("p", { class: "tile-meta" }, trend) : null, gsArea(g), gsMap(g, boundaries, { cls: "mini", roads })),
          h("div", {}, h("div", { class: "mini-head bb-mh" }, "Regular"), gsList(reg, 7, { from: 1 })),
          h("div", {}, h("div", { class: "mini-head bb-mh" }, "Diesel"), gsList(dsl, 4, { numbered: false }), h("div", { class: "mini-head" }, "Aviation"), gsAv(g, 4))));
      },
    },
    incidents?.events && {
      // NCDOT DriveNC: crashes, closures and roadwork around Kannapolis, as of the last deploy.
      id: "incidents", opens: "incidents", size: "m", label: "NCDOT Incidents",
      build: (size) => {
        const now = new Date(), { now: on, soon } = icSort(incidents, now);
        const top = h("div", { class: "lib-tile-head" }, head("cone", INCIDENTS_COLOR, "NCDOT Incidents"), icLogo(incidents, `ic-logo ${size}`));
        const meta = h("p", { class: "tile-meta" }, icUpdated(incidents, now));
        const rows = (n, o) => {
          const all = [...on, ...soon];
          if (!all.length) return h("p", { class: "tile-meta" }, "Nothing reported on I-85 or the roads around Kannapolis.");
          return h("div", {}, on.length ? null : h("div", { class: "mini-head" }, "Coming up"), icList(all, n, { compact: true, now, ...o }));
        };
        if (size === "s") return h("div", { class: "tile-body" }, top, icStatus(incidents, now), meta);
        if (size === "m") return h("div", { class: "tile-body" }, top, icStatus(incidents, now), rows(2), meta);
        const all = [...on, ...soon.filter((e) => new Date(e.start) - now <= 7 * 864e5)]; // maps: this week only (Dec. 26, 2026)
        // Something happening now (a crash, a closure, snow or ice: Home makes the tile full width, pulse.js `xl`):
        // as much as fits about it: the lead event's nearest camera and nearby signs, winter conditions, the map, the list
        const lead = icLead(incidents, now), live = lead || icActive(incidents, now).length;
        if (live && size === "l") return h("div", { class: "tile-body" }, top, icStatus(incidents, now), icCond(incidents, now),
          icMedia(lead, incidents, { signs: 1, cams: 1 }) || h("div", { class: "ic-tile-map" }, icMap(incidents, all, "ic-tile-l"), icLegend(all)), meta);
        if (live && size === "xl") return h("div", { class: "tile-body" }, top, h("div", { class: "ic-xl-live" }, // status | map | camera (map in the middle)
          h("div", {}, icStatus(incidents, now), icCond(incidents, now), rows(4), meta),
          h("div", { class: "ic-tile-map" }, icMap(incidents, all, "ic-tile-xl"), icLegend(all)),
          icMedia(lead, incidents, { cams: 1 })));
        if (size === "l") return h("div", { class: "tile-body" }, top, icStatus(incidents, now),
          h("div", { class: "ic-tile-map" }, icMap(incidents, all, "ic-tile-l"), icLegend(all)), rows(4), meta);
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top ic-xl" },
          h("div", { class: "ic-tile-map" }, icMap(incidents, all, "ic-tile-xl"), icLegend(all)),
          h("div", {}, icStatus(incidents, now), rows(6), meta)));
      },
    },
    roads?.lines && {
      id: "roads", opens: "roads", size: "m", label: "City Roads",
      build: (size) => {
        const r = roads, d = r.dept;
        const top = size === "s" || !d ? head("road", ROADS_COLOR, "City Roads") : headWithChief("road", ROADS_COLOR, "City Roads", d.director, "Streets Director");
        if (size === "s") return h("div", { class: "tile-body" }, top, rdHead(r, { compact: true }), rdReport(r, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top rd-m" },
          h("div", {}, rdHead(r, { compact: true }), rdReport(r, { compact: true })), rdMap(r, { cls: "mini", thin: true })));
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top rd-l" },
          h("div", {}, rdHead(r), rdReport(r, { compact: true }), h("div", { class: "mini-head" }, "In the works"), rdProjects(r, 3, { compact: true })), rdMap(r, { cls: "mini", thin: true })));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top rd-xl" },
          h("div", {}, rdHead(r), rdOfficial(r), rdReport(r, { compact: true }), h("div", { class: "mini-head" }, "Longest City streets"), rdTop(r.top_city, 4)),
          rdMap(r, { cls: "mini", thin: true }),
          h("div", {}, h("div", { class: "mini-head bb-mh" }, "In the works"), rdProjects(r, 5, { compact: true }))));
      },
    },
    data.development?.projects?.length && {
      id: "development", opens: "development", size: "l", label: "City Planning: What's Being Built",
      build: (size) => {
        // the Director of Planning in the header (not on the small tile), like City Roads' Streets director (Dec. 9, 2026)
        const d = data.development, planner = org?.people?.find((p) => p.title === "Planning" && p.name && !p.vacant);
        const top = size === "s" || !planner ? head("growth", DEV_COLOR, "City Planning: What's Being Built") : headWithChief("growth", DEV_COLOR, "City Planning: What's Being Built", planner, "Director of Planning");
        if (size === "s") return h("div", { class: "tile-body" }, head("growth", DEV_COLOR, "City Planning: What's Being Built"), dvStats(d, { compact: true, brief: true, tiny: true }));
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top dv-m" }, dvStats(d, { compact: true, brief: true }), dvMap(d, roads, { cls: "mini" }))); // medium: the headline and the map; it fits
        // the next Planning & Zoning meeting at the bottom right, clear of the project list (Dec. 10, 2026)
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top dv-l" }, h("div", {}, dvStats(d, { compact: true }), dvList(d, 3)),
          h("div", { class: "dv-right" }, dvMap(d, roads, { cls: "mini" }), dvPz(data.meetings, { compact: true }))));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top dv-xl" }, h("div", {}, dvStats(d)), dvMap(d, roads, { cls: "mini" }),
          h("div", { class: "dv-right" }, h("div", {}, h("div", { class: "mini-head" }, "Proposed and coming"), dvList(d, 5)), dvPz(data.meetings, { compact: true }))));
      },
    },
    stocks?.companies?.length && {
      id: "stocks", opens: "stocks", size: "xl", label: "KANDEX",
      build: (size) => {
        const s = stocks, top = head("growth", "var(--icon-3)", "KANDEX");
        const line = sparkline(s.index.slice(-66), tokens().series[0]); // about three months of trading days
        const since = h("p", { class: "tile-meta" }, `${kxPct(kxSince(s))} since 1,000 on ${kxDay(s.dates[0], { month: "short", day: "numeric", year: "numeric" })}`);
        const m = kxMovers(s);
        if (size === "s") return h("div", { class: "tile-body" }, top, kxHead(s, { compact: true }));
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kx-m" },
          h("div", {}, kxHead(s, { compact: true }), since), h("div", {}, h("div", { class: "mini-head bb-mh" }, "Biggest moves"), kxRows(s, 3, { price: false, list: [m[0], m[1], m.at(-1)] }))));
        if (size === "l") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kx-m" }, kxHead(s, { compact: true }), h("div", { class: "kx-spark-box" }, line, since)),
          h("div", { class: "kx-l-rows" }, kxRows(s, 10)));
        return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top kx-xl" },
          h("div", {}, kxHead(s), h("div", { class: "mini-head" }, "Past three months"), h("div", { class: "kx-spark-box big" }, line), since),
          h("div", {}, kxRows(s, 10))));
      },
    },
    jobs?.school_bus && {
      // Pinned to the Jobs tab's top-right corner by default (see DEFAULT_PINNED).
      id: "school-bus", opens: "school-bus", size: "m", label: "School Bus Drivers", home: "timely",
      vars: { "--brand": SCHOOL_BUS_YELLOW, "--brand-ink": "#1d1d1d" },
      build: (size) => {
        const n = sbTotal(jobs), ds = sbDistricts(jobs), all = ds.flatMap((d) => d.jobs);
        const top = h("div", { class: "tile-head" }, chip("bus", SCHOOL_BUS_YELLOW, "#1d1d1d"), h("span", { class: "tile-title" }, "School Bus Drivers"));
        const count = h("p", { class: "sb-total" }, h("b", {}, String(n)), ` driving opening${n === 1 ? "" : "s"}`);
        if (size === "s") return h("div", { class: "tile-body" }, top, count, h("p", { class: "tile-meta" }, "KCS · Cabarrus · Rowan-Salisbury"));
        if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "sb-m" },
          h("div", {}, count, h("p", { class: "tile-meta sb-what" }, "School bus, field trip and van drivers in 3 districts")), sbRows(jobs, { short: true })));
        if (size === "l") return h("div", { class: "tile-body" }, top, count, sbRows(jobs), h("div", { class: "mini-head" }, "Most posted"), sbTitles(all, 5));
        return h("div", { class: "tile-body" }, top, h("div", { class: "sb-xl" }, h("div", {}, count, sbRows(jobs)),
          ...ds.map((d) => h("div", {}, h("div", { class: "mini-head" }, d.name.replace(/ Schools$/, "")), sbTitles(d.jobs, 6)))));
      },
    },
    // (jobSize below: 0–9 openings small, 10–49 medium, 50+ large; then the small employers with the most
    // openings move up to medium until the tiles fill whole rows of the 4-column grid, leaving no holes.)
    // Jobs: one widget per employer, A to Z. They live on the Jobs tab; Home shows one only while it has new openings this week (home: "timely").
    ...(jobs ? [...jobs.employers].sort((a, b) => a.name.localeCompare(b.name)).map((emp) => ({
      // Size follows how much is posted: 0–9 openings small, 10–49 medium, 50+ large (a saved size wins).
      id: `job-${emp.slug}`, opens: `job-${emp.slug}`, size: jobSize.get(emp.slug), label: emp.name, home: "timely",
      // No openings this week (and the check didn't fail): a dimmed, dashed "empty folder".
      kind: !emp.jobs.length && !emp.error ? "jobs-none" : undefined,
      vars: brandVars(emp), // the employer's color, measured from its logo
      build: (size) => {
        const top = brandHead(emp, size);
        const n = emp.jobs.length;
        if (!n && !emp.error) {
          return h("div", { class: "tile-body job-tile" }, top,
            h("p", { class: "job-none" }, "No openings this week"), h("p", { class: "tile-meta job-where" }, emp.where.replace(/^[a-z]/, (c) => c.toUpperCase())),
            size === "s" ? null : h("div", { class: "job-actions" }, jobCareers(emp, { compact: true, label: "Careers site ↗" })));
        }
        if (!n) { // the check failed and there's no earlier list: don't say there are no openings
          return h("div", { class: "tile-body job-tile" }, top, jobStale(emp, { compact: true }), h("p", { class: "tile-meta job-where" }, emp.where.replace(/^[a-z]/, (c) => c.toUpperCase())),
            h("div", { class: "job-actions" }, jobCareers(emp, { compact: true, label: "Careers site ↗" })));
        }
        const count = h("div", { class: "job-tile-count" }, h("b", {}, n || "0"), h("span", {}, n === 1 ? "opening" : "openings"));
        const where = h("p", { class: "tile-meta job-where" }, emp.where.replace(/^[a-z]/, (c) => c.toUpperCase()));
        const stale = jobStale(emp, { compact: true });
        const btn = jobCareers(emp, { compact: true, label: n ? "All openings ↗" : "Careers site ↗" });
        const label = (x) => h("div", { class: "mini-head" }, x);
        const none = h("p", { class: "tile-meta" }, "No openings posted right now.");
        if (size === "s") return h("div", { class: "tile-body job-tile" }, top, count, stale || where);
        if (size === "m") return h("div", { class: "tile-body job-tile" }, top,
          h("div", { class: "tile-split top job-m" }, h("div", { class: "job-m-left" }, count, stale || where, btn),
            h("div", {}, n ? jobList(emp.jobs, 3, { compact: true, location: false }) : none)));
        const head2 = h("div", { class: "job-l-head" }, count, h("div", {}, stale || where, h("p", { class: "tile-meta" }, emp.fetched ? `Checked ${jobDay(emp.fetched)}` : "")));
        if (size === "l") return h("div", { class: "tile-body job-tile" }, top, head2, n ? jobList(emp.jobs, 5, { compact: true }) : none, h("div", { class: "job-actions" }, btn));
        const half = Math.ceil(Math.min(n, 12) / 2);
        return h("div", { class: "tile-body job-tile" }, top, head2,
          n ? h("div", { class: "tile-split top" }, jobList(emp.jobs, half, { compact: true }), jobList(emp.jobs.slice(half), 12 - half, { compact: true })) : none,
          h("div", { class: "job-actions" }, btn));
      },
    })) : []),
  ].filter(Boolean);
}

/** Default size of each employer's Jobs widget: by openings, then whole rows (see tileDefs). */
function jobSizes(jobs) {
  const sizes = new Map(), cells = { s: 1, m: 2, l: 4 };
  if (!jobs) return sizes;
  for (const e of jobs.employers) sizes.set(e.slug, e.jobs.length >= 50 ? "l" : e.jobs.length >= 10 ? "m" : "s");
  // The School Bus Drivers widget (medium, pinned) shares the Jobs tab, so count its cells too (KANDEX, extra-large, fills whole rows).
  let total = [...sizes.values()].reduce((n, s) => n + cells[s], 0) + (jobs.school_bus ? cells.m : 0);
  const promote = jobs.employers.filter((e) => sizes.get(e.slug) === "s" && e.jobs.length).sort((a, b) => b.jobs.length - a.jobs.length);
  while (total % 4 && promote.length) { sizes.set(promote.shift().slug, "m"); total += 1; }
  return sizes;
}
