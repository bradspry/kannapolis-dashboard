// Shell: a home screen of widget tiles (tiles.js) that open into windows (os.js).
// All data is embedded in the page by etl/build_site.py (window.KDASH_DATA), so the
// dashboard is a single file that works offline-from-disk, on any web host, or over Wi-Fi.
import { setSat } from "./minimap.js";
import { initTheme, onThemeChange, tokens } from "./theme.js";
import { h } from "./ui.js";
import { initOS, defineWindow, defineTiles, definePage, openWindow, definePulse, refreshNow, renderHome, invalidate, openFromHash, refreshWindow, setSources, cardMode } from "./os.js";
import { pulses, quiet, countdowns, STORIES, jobsStory } from "./pulse.js";
import { startWeather, onWeather, weather } from "./weather.js";
import { startEmergency } from "./emergency.js";
import { startA11y } from "./a11y.js";
import { startNudge } from "./nudge.js";
import { startReloadCheck } from "./reload.js";
import { initHomeScreen } from "./homescreen.js";
import { startClusters } from "./clusters.js";
import { renderWeather } from "./sections/weather.js";
import { renderPolice } from "./sections/police.js";
import { renderFire } from "./sections/fire.js";
import { renderBaseball } from "./sections/baseball.js";
import { renderUtility } from "./sections/utility.js";
import { renderParks } from "./sections/parks.js";
import { renderGem } from "./sections/gem.js";
import { renderSwanee } from "./sections/swanee.js";
import { renderParade, refreshParadeForecast, renderParadeRoads } from "./sections/parade.js";
import { renderIncidents, INCIDENTS_COLOR } from "./sections/incidents.js";
import { renderShop, SHOPS } from "./sections/shop.js";
import { renderFood, FOOD_COLOR } from "./sections/food.js";
import { renderPickers, PICKERS_COLOR } from "./sections/pickers.js";
import { renderProvisions } from "./sections/provisions.js";
import { renderBk } from "./sections/bktea.js";
import { renderTea } from "./sections/southerntea.js";
import { renderPutthaus } from "./sections/putthaus.js";
import { renderPickleball } from "./sections/pickleball.js";
import { renderRoadready } from "./sections/roadready.js";
import { renderDmv } from "./sections/dmv.js";
import { renderAlive } from "./sections/alive.js";
import { renderDixie } from "./sections/dixie.js";
import { renderBonsai } from "./sections/bonsai.js";
import { renderIndex } from "./sections/siteindex.js";
import { renderSundial } from "./sections/sundial.js";
import { renderFoxfire } from "./sections/foxfire.js";
import { renderSkateland } from "./sections/skateland.js";
import { renderRomanda } from "./sections/romanda.js";
import { renderMarlowe } from "./sections/marlowe.js";
import { renderClinton } from "./sections/clinton.js";
import { renderJoeDavis } from "./sections/joedavis.js";
import { renderTrails } from "./sections/trails.js";
import { renderNcmhof } from "./sections/ncmhof.js";
import { renderCrossword, shownPuzzle } from "./sections/crossword.js";
import { renderSlide, shownSlide } from "./sections/slide.js";
import { renderQuarry } from "./sections/quarry.js";
import { renderMissing, COLOR as MISSING_COLOR } from "./sections/missing.js";
import { oldArmor, renderOldArmor } from "./sections/oldarmor.js";
import { renderGirlGrind } from "./sections/girlgrind.js";
import { renderEatCakes } from "./sections/eatcakes.js";
import { renderVv } from "./sections/venividivici.js";
import { renderDouglas } from "./sections/douglas.js";
import { renderGaelic } from "./sections/gaelic.js";
import { renderMade } from "./sections/made.js";
import { renderEditions } from "./sections/editions.js";
import { renderCcm, CCM_COLOR } from "./sections/ccm.js";
import { renderWhatABurger } from "./sections/whataburger.js";
import { nextCouncil, renderCouncilMeeting } from "./sections/councilmeeting.js";
import { renderWaste } from "./sections/waste.js";
import { renderDrought } from "./sections/drought.js";
import { renderLibrary } from "./sections/library.js";
import { renderEmployer, brandVars } from "./sections/jobs.js";
import { renderFlights } from "./sections/flights.js";
import { renderKtown } from "./sections/ktown.js";
import { renderKtv, ktvPart } from "./sections/ktv.js";
import { renderStocks } from "./sections/stocks.js";
import { renderGas, GAS_COLOR } from "./sections/gas.js";
import { renderWater, WATER_COLOR } from "./sections/water.js";
import { renderWaterSewer } from "./sections/watersewer.js";
import { renderStormwater, refreshRainStatus, STORM_COLOR } from "./sections/stormwater.js";
import { renderHomeless, HOMELESS_COLOR } from "./sections/homeless.js";
import { renderRoads, ROADS_COLOR } from "./sections/roads.js";
import { renderDevelopment, DEV_COLOR } from "./sections/development.js";
import { renderSchoolBus, SCHOOL_BUS_YELLOW } from "./sections/schoolbus.js";
import { renderRider, renderParatransit, renderShuttle, startLive as startTransitLive } from "./sections/transit.js";
import { renderTrain, nextKey as trainKey, tick as trainTick } from "./sections/train.js";
import { tileDefs } from "./tiles.js";
import { renderPeople } from "./sections/people.js";
import { renderGrowth } from "./sections/growth.js";
import { renderLand } from "./sections/land.js";
import { renderBudget } from "./sections/budget.js";
import { renderCouncil } from "./sections/council.js";
import { renderOrg } from "./sections/org.js";
import { renderMeetings } from "./sections/meetings.js";
import { renderNews } from "./sections/news.js";
import { renderCompass } from "./sections/compass.js";
import { renderSchool, DISTRICTS } from "./sections/schools.js";
import { winterSeason, renderWinterBreak } from "./sections/winterbreak.js";
import { renderRccc } from "./sections/rccc.js";
import { renderBoard, BOARDS } from "./sections/boards.js";
import { renderDistricts } from "./sections/districts.js";
import { renderCommissioners } from "./sections/commissioners.js";
import { renderLegislators, LEG_WIDGETS } from "./sections/legislators.js";
import { renderFederal, FED_WIDGETS } from "./sections/federal.js";
import { renderAlerts } from "./sections/alerts.js";
import { renderObits, OBIT_COLOR } from "./sections/obits.js";
import { renderInspections, INSP_COLOR, inspectionCard } from "./sections/inspections.js";
import { renderUnemployment, UNEMP_COLOR } from "./sections/unemployment.js";
import { renderCommute, COMMUTE_COLOR } from "./sections/commute.js";
import { renderSky, SKY_COLOR } from "./sections/sky.js";
import { frontPage } from "./sections/frontpage.js";
import { renderNotices } from "./sections/notices.js";
import { renderEvents } from "./sections/events.js";
import { renderDebtService } from "./sections/debtservice.js";
import { renderAbout, renderFreshness } from "./sections/about.js";

function load(name, { optional = false } = {}) {
  const d = window.KDASH_DATA?.[name];
  if (d == null && !optional) throw new Error(`Missing data: ${name}. Run python3 etl/run_all.py`);
  return d ?? null;
}



// Icon-chip color per widget (identity only; follows the categorical order).
// Icon colors are CSS variables (--icon-N), so icons can be restyled without touching charts.
function colors() {
  const v = (n) => `var(--icon-${n})`;
  return { people: v(1), growth: v(3), land: v(6), budget: v(7), debt: v(2), news: v(5), meetings: v(4), events: v(8), parade: v(2), weather: v(1), police: v(1), fire: v(2), baseball: v(6), utility: v(3), parks: v(6), gem: v(5), swanee: v(7), made: v(2), stormwater: "#1f8a8a", editions: v(4), whataburger: v(8), videos: v(5), waste: v(3), drought: v(1), library: v(6), train: v(1), council: v(1), org: v(3), about: "var(--muted-fill)", gauge: "var(--accent)" };
}

/** The dialing logo: hold it still while the page
 *  scrolls (so scrolling gets every frame) and let it spin again a moment after. */
function stillLogoWhileScrolling() {
  const mark = document.querySelector(".topbar .brand-mark");
  if (!mark) return;
  let t;
  addEventListener("scroll", () => { mark.classList.add("still"); clearTimeout(t); t = setTimeout(() => mark.classList.remove("still"), 200); }, { passive: true });
}

function main() {
  initTheme();
  stillLogoWhileScrolling();
  const D = {
    census: load("census.json"), budget: load("budget.json"),
    property: load("property.json", { optional: true }), boundaries: load("boundaries.geojson", { optional: true }),
    grid: load("value_grid.geojson", { optional: true }),
    zoning: load("zoning.json", { optional: true }), zoningGeo: load("zoning.geojson", { optional: true }),
    council: load("council.json", { optional: true }), org: load("org.json", { optional: true }),
    meetings: load("meetings.json", { optional: true }), cityboards: load("cityboards.json", { optional: true }), news: load("news.json", { optional: true }), compass: load("compass.json", { optional: true }), obits: load("obits.json", { optional: true }), inspections: load("inspections.json", { optional: true }), unemployment: load("unemployment.json", { optional: true }), commute: load("commute.json", { optional: true }), sky: load("sky.json", { optional: true }), starmap: load("starmap.json", { optional: true }), kcs: load("kcs.json", { optional: true }), rccc: load("rccc.json", { optional: true }), ccs: load("ccs.json", { optional: true }), rss: load("rss.json", { optional: true }), kcsboard: load("kcsboard.json", { optional: true }), superintendents: load("superintendents.json", { optional: true }), districts: load("school_districts.json", { optional: true }), ccsboard: load("ccsboard.json", { optional: true }), rssboard: load("rssboard.json", { optional: true }), commissioners: load("commissioners.json", { optional: true }), rowan: load("rowan.json", { optional: true }), legislators: load("legislators.json", { optional: true }), pickers: load("pickers.json", { optional: true }), legmap: load("legislative_map.json", { optional: true }), federal: load("federal.json", { optional: true }), sessions: load("sessions.json", { optional: true }), alerts: load("alerts.json", { optional: true }), frontpage: load("frontpage.json", { optional: true }), notices: load("notices.json", { optional: true }),
    southerntea: load("southerntea.json", { optional: true }), events: load("events.json", { optional: true }), weatherMeta: load("weather.json", { optional: true }),
    police: load("police.json", { optional: true }), policecalls: load("policecalls.json", { optional: true }), arrests: load("arrests.json", { optional: true }), fire: load("fire.json", { optional: true }),
    baseball: load("baseball.json", { optional: true }), ballpark: load("ballpark.json", { optional: true }), utility: load("utility.json", { optional: true }),
    parks: load("parks.json", { optional: true }), gem: load("gem.json", { optional: true }),
    swanee: load("swanee.json", { optional: true }), parade: load("parade.json", { optional: true }), incidents: load("incidents.json", { optional: true }), ellestique: load("ellestique.json", { optional: true }), lennon: load("lennon.json", { optional: true }), falls: load("falls.json", { optional: true }), surcee: load("surcee.json", { optional: true }), gaelicalley: load("gaelicalley.json", { optional: true }), venividivici: load("venividivici.json", { optional: true }), douglas: load("douglas.json", { optional: true }), foxfire: load("foxfire.json", { optional: true }), skateland: load("skateland.json", { optional: true }), marketplace: load("marketplace.json", { optional: true }), halfmoon: load("halfmoon.json", { optional: true }), ktownmerch: load("ktownmerch.json", { optional: true }), oldarmormerch: load("oldarmormerch.json", { optional: true }), jems: load("jems.json", { optional: true }), sweetest: load("sweetest.json", { optional: true }), cardiacs: load("cardiacs.json", { optional: true }), cookcattle: load("cookcattle.json", { optional: true }), spicetea: load("spicetea.json", { optional: true }), provisions: load("provisions.json", { optional: true }), bktea: load("bktea.json", { optional: true }), putthaus: load("putthaus.json", { optional: true }), girlgrind: load("girlgrind.json", { optional: true }), eatcakes: load("eatcakes.json", { optional: true }), made: load("made.json", { optional: true }),
    editions: load("editions.json", { optional: true }), ccm: load("ccm.json", { optional: true }), romanda: load("romanda.json", { optional: true }), trails: load("trails.json", { optional: true }), sat: load("sat.json", { optional: true }), slide: load("slide.json", { optional: true }), quarry: load("quarry.json", { optional: true }), missing: load("missing.json", { optional: true }), marlowe: load("marlowe.json", { optional: true }), clinton: load("clinton.json", { optional: true }), joedavis: load("joedavis.json", { optional: true }), ncmhof: load("ncmhof.json", { optional: true }), crossword: load("crossword.json", { optional: true }), whataburger: load("whataburger.json", { optional: true }),
    videos: load("videos.json", { optional: true }), waste: load("waste.json", { optional: true }),
    drought: load("drought.json", { optional: true }), library: load("library.json", { optional: true }),
    train: load("train.json", { optional: true }), jobs: load("jobs.json", { optional: true }), transit: load("transit.json", { optional: true }), flights: load("flights.json", { optional: true }), ktown: load("ktown.json", { optional: true }), ktv: load("ktv.json", { optional: true }),
    stocks: load("stocks.json", { optional: true }), gas: load("gas.json", { optional: true }), pickleball: load("pickleball.json", { optional: true }), roadready: load("roadready.json", { optional: true }), dmv: load("dmv.json", { optional: true }), dixie: load("dixie.json", { optional: true }), bonsai: load("bonsai.json", { optional: true }), sundial: load("sundial.json", { optional: true }), ev: load("ev.json", { optional: true }), water: load("water.json", { optional: true }), watersewer: load("watersewer.json", { optional: true }), stormwater: load("stormwater.json", { optional: true }), homeless: load("homeless.json", { optional: true }), food: load("food.json", { optional: true }), roads: load("roads.json", { optional: true }), development: load("development.json", { optional: true }),
  };
  setSat(D.sat); // the little maps' aerial pictures (etl/build_sat.py)
  const sub = (id) => document.querySelector(`#${id} .section-sub`)?.textContent.trim() || "";
  // a place's kitchen inspections at the foot of its window, when it has any (inspections.js inspectionCard; Dec. 30, 2026)
  const withInsp = (id, render) => (D.inspections?.widgets?.[id] ? (...a) => { const r = render(...a);
    Promise.resolve(r).then(() => { const sec = document.getElementById(id); if (!sec) return; sec.querySelectorAll(".insp-card").forEach((c) => c.remove());
      const card = inspectionCard(id, D.inspections); if (card) (sec.querySelector(`#${id}-body`) || sec).append(card); }); return r; } : render);
  const win = (id, def) => document.getElementById(id) && defineWindow(id, { ...def, sub: def.sub ?? sub(id), render: def.render && withInsp(id, def.render) });
  win("people", { title: "People", icon: "people", color: "var(--icon-1)", render: () => renderPeople(D.census, D.budget, D.development) });
  win("growth", { title: "Growth & Property", icon: "growth", color: "var(--icon-3)", render: () => renderGrowth(D.property, D.boundaries, D.grid) });
  if (D.zoning && D.zoningGeo) win("land", { title: "Land Use & Zoning", icon: "land", color: "var(--icon-6)", render: () => renderLand(D.zoning, D.zoningGeo) });
  win("budget", { title: "Budget & Debt", icon: "budget", color: "var(--icon-7)", render: () => renderBudget(D.budget) });
  if (D.budget.debt_service_fy2027) win("debt-service", { title: "City Debt", icon: "debt", color: "var(--icon-2)", render: () => renderDebtService(D.budget) });
  for (const [k, b] of Object.entries(BOARDS)) if (D[k]?.members?.length) win(k, { title: D[k].name, icon: "school", color: b.color, render: () => renderBoard(k, D[k]) });
  if (D.districts?.districts?.length) win("districts", { title: "School District Map", icon: "land", color: "#5b6b7a", render: () => renderDistricts(D.districts, D.boundaries) });
  if (D.rccc?.calendars?.length) win("rccc", { title: "Rowan-Cabarrus Community College", icon: "cap", color: D.rccc.color, render: () => renderRccc(D.rccc) });
  if (winterSeason(D)) win("winterbreak", { title: "Schools Winter Break", icon: "snowflake", color: "#2f7fb8", render: () => renderWinterBreak(D) });
  for (const k of DISTRICTS) if (D[k]?.events?.length) win(k, { title: D[k].name, icon: "school", color: D[k].color, render: () => renderSchool(D[k], D.superintendents?.[k]) });
  if (D.compass?.posts?.length) win("compass", { title: "The Cabarrus Compass", icon: "compass", color: "#1d6b8f", render: () => renderCompass(D.compass) });
  if (D.commissioners?.meetings?.length) win("commissioners", { title: "Cabarrus Commissioners", icon: "landmark", color: "#7a4b2a", render: () => renderCommissioners("commissioners", D.commissioners) });
  if (D.rowan?.meetings?.length) win("rowan", { title: "Rowan Commissioners", icon: "landmark", color: "#3d5a80", render: () => renderCommissioners("rowan", D.rowan) });
  if (D.legislators) for (const [id, w] of Object.entries(LEG_WIDGETS)) win(id, { title: w.title, icon: "flag", color: w.color, render: () => renderLegislators(id, D.legislators, D.sessions, D.legmap, D.boundaries) });
  if (D.federal) for (const [id, w] of Object.entries(FED_WIDGETS)) win(id, { title: w.title, icon: w.icon, color: w.color, render: () => renderFederal(id, D.federal, D.sessions) });
  if (D.commute?.out?.length) win("commuting", { title: "Commuting", icon: "road", color: COMMUTE_COLOR, render: () => renderCommute(D.commute, D.census) });
  if (D.unemployment?.areas?.length) win("unemployment", { title: "Unemployment", icon: "chart", color: UNEMP_COLOR, render: () => renderUnemployment(D.unemployment) });
  if (D.inspections?.places?.length) win("inspections", { title: "Restaurant Grades", icon: "clipboard", color: INSP_COLOR, render: () => renderInspections(D.inspections) });
  if (D.obits?.obits?.length) win("obits", { title: "Obituaries", icon: "flower", color: OBIT_COLOR, render: () => renderObits(D.obits) });
  if (D.alerts?.stories?.length) win("alerts", { title: "Local Headlines", icon: "news", color: "#c2410c", render: () => renderAlerts(D.alerts) });
  if (D.notices) win("notices", { title: "City Notices", icon: "gavel", color: "#4f6d7a", render: () => renderNotices(D.notices) });
  if (D.news) win("news", { title: "City News", icon: "news", color: "var(--icon-5)", render: () => renderNews(D.news) });
  if (D.police) win("police", { title: "Kannapolis Police", icon: "police", color: "var(--icon-1)", render: () => renderPolice(D.police, D.org, D.policecalls, D.arrests) });
  if (D.fire) win("fire", { title: "Kannapolis Fire Department", icon: "fire", color: "var(--icon-2)", render: () => renderFire(D.fire, D.org, D.boundaries) });
  if (D.sky?.moon) win("sky", { title: "Tonight's Night Sky", icon: "moon", color: SKY_COLOR, render: () => renderSky(D.sky, D.starmap) });
  if (D.baseball) win("baseball", { title: "Kannapolis Cannon Ballers", icon: "baseball", color: "var(--icon-6)", render: () => renderBaseball(D.baseball, D.ballpark) });
  if (D.utility) win("utility", { title: "Pay Utility Bill", icon: "bill", color: "var(--icon-3)", render: () => renderUtility(D.utility) });
  if (D.parks) win("parks", { title: "Parks & Recreation", icon: "tree", color: "var(--icon-6)", render: () => renderParks(D.parks, D.trails, D.boundaries, D.org, D.cityboards) });
  if (D.gem) win("gem", { title: "The Gem Theatre", icon: "gem", color: "var(--icon-5)", render: () => renderGem(D.gem) });
  if (D.swanee) win("swanee", { title: "The Swanee Theatre", icon: "mic", color: "var(--icon-7)", render: () => renderSwanee(D.swanee) });
  if (D.made) win("made", { title: "Made in Kannapolis", icon: "mug", color: "var(--icon-2)", render: () => renderMade(D.made) });
  if (D.editions) D.editions.books = (D.editions.books || []).filter((b) => b.cover); // new books always show a cover: skip any without one
  if (D.ccm) win("ccm", { title: "Cooperative Christian Ministry", icon: "bread", color: CCM_COLOR, render: () => renderCcm(D.ccm) });
  if (D.editions) win("editions", { title: "Editions Coffee Shop & Bookstore", icon: "book", color: "var(--icon-4)", render: () => renderEditions(D.editions) });
  if (D.whataburger) win("whataburger", { title: "What-A-Burger #1", icon: "burger", color: "var(--icon-8)", render: () => renderWhatABurger(D.whataburger) });
  if (D.waste) win("waste", { title: "Waste Collection", icon: "trash", color: "var(--icon-3)", render: () => renderWaste(D.waste) });
  // Only employers with openings get a widget: none posted, or a careers site that can't be read (failing past the
  // 7-day rule, so nothing left to show), and it waits until there are (Dec. 8 and 9, 2026); paused employers
  // aren't in the data at all (etl/build_jobs.py).
  if (D.jobs?.employers) D.jobs.employers = D.jobs.employers.filter((e) => e.jobs.length);
  // Jobs: a window per employer, built from the data (no fixed <section> in index.html).
  for (const emp of D.jobs?.employers || []) {
    const id = `job-${emp.slug}`;
    document.getElementById("store").append(h("section", { id, "aria-labelledby": `${id}-h` },
      h("header", { class: "section-head" }, h("h2", { id: `${id}-h` }, emp.name),
        h("p", { class: "section-sub" }, `${emp.subtitle || `Job openings at ${emp.name}${emp.where ? `, ${emp.where}` : ""}`}, updated ${emp.weekly ? "weekly" : "daily"}`)),
      h("div", { class: "kpd", id: `${id}-body` })));
    win(id, { title: emp.name, icon: "briefcase", color: emp.color || `var(--icon-${D.jobs.sectors[emp.sector]?.color || 4})`,
      ink: brandVars(emp)["--brand-ink"], render: () => renderEmployer(D.jobs, emp) });
  }
  if (D.jobs?.school_bus) {
    document.getElementById("store").append(h("section", { id: "school-bus", "aria-labelledby": "school-bus-h" },
      h("header", { class: "section-head" }, h("h2", { id: "school-bus-h" }, "School Bus Drivers"),
        h("p", { class: "section-sub" }, "Openings to drive school buses and vans for Kannapolis City, Cabarrus County and Rowan-Salisbury Schools, updated daily")),
      h("div", { class: "kpd", id: "school-bus-body" })));
    win("school-bus", { title: "School Bus Drivers", icon: "bus", color: SCHOOL_BUS_YELLOW, ink: "#1d1d1d", render: () => renderSchoolBus(D.jobs) });
  }
  if (D.transit) {
    D.transit._city = D.boundaries?.features?.find((f) => f.properties.year === "current") || null; // for the mini-maps
    win("rider", { title: "Rider Transit", icon: "bus", color: D.transit.rider.color, render: () => renderRider(D.transit) });
    win("paratransit", { title: "Rider ADA Paratransit", icon: "accessible", color: D.transit.paratransit.color, render: () => renderParatransit(D.transit) });
    win("shuttle", { title: "West Avenue Express Shuttle", icon: "shuttle", color: D.transit.shuttle.color, render: () => renderShuttle(D.transit) });
  }
  if (D.ktv?.channels?.length) win("ktv", { title: "KTV", icon: "tv", color: "#1b2f9e", full: true, render: () => renderKtv(D.ktv, D.pickers, D.sky), part: ktvPart });
  if (D.ktown?.episodes?.length) win("ktown", { title: "K-Town Connection", icon: "mic", color: D.ktown.color, render: () => renderKtown(D.ktown) });
  if (D.stocks?.companies?.length) win("stocks", { title: "KANDEX", icon: "growth", color: "var(--icon-3)", render: () => renderStocks(D.stocks) });
  if (D.gas?.grades?.regular) win("gas", { title: "Gas Prices", icon: "fuel", color: GAS_COLOR, render: () => renderGas(D.gas, D.boundaries, D.roads, D.ev) });
  if (D.gaelicalley) win("gaelicalley", { title: "Gaelic Alley Irish Pub", icon: "mug", color: D.gaelicalley.color, render: () => renderGaelic(D.gaelicalley) });
  if (D.eatcakes) win("eatcakes", { title: "Eat Cakes Bakery", icon: "cake", color: D.eatcakes.color, render: () => renderEatCakes(D.eatcakes) });
  if (D.girlgrind) win("girlgrind", { title: "Girl Grind Beverage Co.", icon: "cup", color: D.girlgrind.color, render: () => renderGirlGrind(D.girlgrind) });
  if (D.douglas) win("douglas", { title: "Douglas Vineyards", icon: "wine", color: D.douglas.color, render: () => renderDouglas(D.douglas) });
  if (D.venividivici) win("venividivici", { title: "Veni Vidi Vici Cafe", icon: "cup", color: D.venividivici.color, render: () => renderVv(D.venividivici) });
  if (oldArmor(D.made)?.events?.length) win("oldarmor", { title: "Old Armor Events", icon: "beer", color: "#3f6e3c", render: () => renderOldArmor(oldArmor(D.made)) });
  if (D.marlowe?.album?.songs?.length) win("marlowe", { title: "Kameron Marlowe", icon: "guitar", color: D.marlowe.color, render: () => renderMarlowe(D.marlowe) });
  if (D.clinton?.classics?.length) win("clinton", { title: "George Clinton", icon: "ufo", color: D.clinton.color, render: () => renderClinton(D.clinton) });
  if (D.trails?.segments?.length) win("trails", { title: "Greenways & Trails", icon: "trail", color: D.trails.color, render: () => renderTrails(D.trails, D.boundaries) });
  if (D.joedavis?.songs?.length) win("joedavis", { title: "The Joe Davis Band", icon: "guitar", color: D.joedavis.color, render: () => renderJoeDavis(D.joedavis) });
  // Kannapolis Crossword: #crossword opens the newest puzzle, #crossword/car-town that one (each puzzle's share page,
  // /crossword/car-town/, links there and shows that puzzle's picture, so a post keeps its puzzle when a newer one comes)
  let cwPick = null;
  if (D.crossword?.puzzles?.length) win("crossword", { title: D.crossword.name, icon: "crossword", color: D.crossword.color, render: () => renderCrossword(D.crossword, cwPick),
    part: (slug) => { cwPick = slug; refreshWindow("crossword"); },
    sharing: () => { const p = shownPuzzle(); return p && { id: `crossword/${p.slug}`, title: `${p.title} · ${D.crossword.name}` }; },
    shares: D.crossword.puzzles.map((p) => ({ id: `crossword/${p.slug}`, title: `${p.title} · ${D.crossword.name}`, query: `puzzle=${p.slug}`, description: p.share || p.intro, alt: `${p.title}, a Kannapolis Crossword puzzle, on Kannapolis Talk` })) });
  // Kannapolis Slide Puzzle: the same as the Crossword, #slide the newest, #slide/<slug> that one, each with its share page
  let slPick = null;
  if (D.slide?.puzzles?.length) win("slide", { title: D.slide.name, icon: "puzzle", color: D.slide.color, render: () => renderSlide(D.slide, slPick),
    part: (slug) => { slPick = slug; refreshWindow("slide"); },
    sharing: () => { const p = shownSlide(); return p && { id: `slide/${p.slug}`, title: `${p.title} · ${D.slide.name}` }; },
    shares: D.slide.puzzles.map((p) => ({ id: `slide/${p.slug}`, title: `${p.title} · ${D.slide.name}`, query: `puzzle=${p.slug}`, description: p.share || p.about, alt: `${p.title}, a Kannapolis Slide Puzzle (photo: ${p.photographer}), on Kannapolis Talk` })) });
  if (D.missing) win("missing", { title: "Kannapolis Missing", icon: "search", color: MISSING_COLOR, render: () => renderMissing(D.missing) });
  if (D.quarry?.wave) win("quarry", { title: D.quarry.name, icon: "quake", color: D.quarry.color, render: () => renderQuarry(D.quarry) });
  if (D.ncmhof?.inductees?.length) win("ncmhof", { title: "NC Music Hall of Fame", icon: "trophy", color: D.ncmhof.color, render: () => renderNcmhof(D.ncmhof) });
  if (D.romanda?.galleries?.length) win("romanda", { title: "RomanDA Photography", icon: "camera", color: D.romanda.color, render: () => renderRomanda(D.romanda) });
  if (D.skateland) win("skateland", { title: "Skateland", icon: "skate", color: D.skateland.color, render: () => renderSkateland(D.skateland) });
  if (D.foxfire) win("foxfire", { title: "Foxfire Lanes", icon: "bowling", color: D.foxfire.color, render: () => renderFoxfire(D.foxfire, D.kcs) });
  if (D.sundial) win("sundial", { title: D.sundial.name, icon: "sundial", color: D.sundial.color, render: () => renderSundial(D.sundial) });
  win("index", { title: "Index", icon: "book", color: "#8a6d3b", render: renderIndex });
  if (D.dixie) win("dixie", { title: D.dixie.name, icon: "hanger", color: D.dixie.color, render: () => renderDixie(D.dixie) });
  if (D.bonsai) win("bonsai", { title: D.bonsai.name, icon: "bowl", color: D.bonsai.color, render: () => renderBonsai(D.bonsai) });
  win("alive", { title: "The Site Is Alive", icon: "heart", color: "#d64b3a", render: () => renderAlive() }); // the Heartbeat tile opens it
  if (D.dmv) win("dmv", { title: "NCDMV Near Kannapolis", icon: "idcard", color: "#1f4e8c", render: () => renderDmv(D.dmv, { boundaries: D.boundaries, roads: D.roads }) });
  if (D.roadready) win("roadready", { title: D.roadready.name, icon: "steering", color: D.roadready.color, render: () => renderRoadready(D.roadready) });
  if (D.pickleball) win("pickleball", { title: D.pickleball.name, icon: "paddle", color: D.pickleball.color, render: () => renderPickleball(D.pickleball) });
  if (D.putthaus) win("putthaus", { title: "Putthaus", icon: "flag", color: D.putthaus.color, render: () => renderPutthaus(D.putthaus) });
  if (D.southerntea) win("southerntea", { title: "Spilling the Southern Tea", icon: "cup", color: D.southerntea.color, render: () => renderTea(D.southerntea) });
  if (D.bktea) win("bktea", { title: "B&K Tea Cafe", icon: "cup", color: D.bktea.color, render: () => renderBk(D.bktea) });
  if (D.provisions) win("provisions", { title: "Provisions on Main Market & Deli", icon: "basket", color: D.provisions.color, render: () => renderProvisions(D.provisions) });
  if (D.pickers) win("pickers", { title: "Kannapolis Pickers", icon: "tag", color: PICKERS_COLOR, render: () => renderPickers(D.pickers) });
  for (const id of SHOPS) if (D[id]) win(id, { title: D[id].name, icon: D[id].icon || "bag", color: D[id].color, render: () => renderShop(D[id]) });
  if (D.incidents?.events) win("incidents", { title: "NCDOT Incidents", icon: "cone", color: INCIDENTS_COLOR, render: () => renderIncidents(D.incidents) });
  if (D.roads?.lines) win("roads", { title: "City Roads", icon: "road", color: ROADS_COLOR, render: () => renderRoads(D.roads, D.development) });
  if (D.development?.projects?.length) win("development", { title: "City Planning: What's Being Built", icon: "growth", color: DEV_COLOR, render: () => renderDevelopment(D.development, D.roads, D.boundaries, D.meetings) });
  if (D.flights) win("flights", { title: "Flights", icon: "plane", color: D.flights.airport.color, render: () => renderFlights(D.flights) });
  if (D.train) win("train", { title: "NC By Train", icon: "train", color: "var(--icon-1)", render: () => renderTrain(D.train) });
  if (D.library) win("library", { title: "Cabarrus County Public Library", icon: "library", color: "var(--icon-6)", render: () => renderLibrary(D.library) });
  const director = (re) => D.org?.people?.find((p) => re.test(p.title));
  if (D.watersewer) win("water", { title: "City Water & Sewer", icon: "waves", color: WATER_COLOR, render: () => renderWaterSewer(D.watersewer, D.water, D.boundaries, director(/^water resources$/i)) });
  else if (D.water?.streams) win("water", { title: "Lakes & Rivers", icon: "waves", color: WATER_COLOR, render: () => renderWater(D.water, D.boundaries) });
  if (D.stormwater) win("stormwater", { title: "Stormwater & Flooding", icon: "drop", color: STORM_COLOR, render: () => renderStormwater(D.stormwater, D.water, D.boundaries, director(/^transportation/i)) });
  if (D.food?.kannapolis) win("food", { title: "Food Resources", icon: "basket", color: FOOD_COLOR, render: () => renderFood(D.food, D.boundaries) });
  if (D.homeless?.districts) win("homeless", { title: "Homeless Students", icon: "school", color: HOMELESS_COLOR, render: () => renderHomeless(D.homeless) });
  if (D.drought) win("drought", { title: "Current Drought Conditions", icon: "drop", color: "var(--icon-1)", render: () => renderDrought(D.drought) });
  if (D.weatherMeta) win("weather", { title: "Weather", icon: "weather", color: "var(--icon-1)", render: () => renderWeather(weather(), D.boundaries, D.ktv, D.sky) });
  if (D.parade) win("parade", { title: "Kannapolis Christmas Parade", icon: "parade", color: "var(--icon-2)", render: () => renderParade(D.parade, D.editions) });
  if (D.parade) win("parade-roads", { title: "Parade Road Closures", icon: "cone", color: "#d62c2c", render: () => renderParadeRoads(D.parade) });
  if (D.events) win("events", { title: "Upcoming Events", icon: "events", color: "var(--icon-8)", render: () => renderEvents(D.events) });
  // City Council Meeting: only while the next meeting has its agenda and live stream posted (councilmeeting.js)
  const cm = nextCouncil(D);
  if (cm) win("councilmeeting", { title: "Upcoming City Council Meeting", icon: "gavel", color: "var(--icon-1)", render: () => renderCouncilMeeting(cm) });
  if (D.meetings) win("meetings", { title: "Public Meetings", icon: "meetings", color: "var(--icon-4)", render: () => renderMeetings(D.meetings, D.cityboards) });
  if (D.council) win("council", { title: "City Council", icon: "council", color: "var(--icon-1)", render: () => renderCouncil(D.council, D.videos) });
  if (D.org) win("org", { title: "Who Runs the City", icon: "org", color: "var(--icon-3)", render: () => renderOrg(D.org) });
  win("about", { title: "Works Cited", icon: "book", color: "#5c6bc0", render: () => renderAbout(D) }); // was About the Data (Dec. 26, 2026: the sources became Works Cited)
  win("freshness", { title: "How Fresh Is the Data", icon: "gauge", color: "#11a0c4", render: () => renderFreshness(D) });

  setSources(D.budget.sources);
  startWeather(D.weatherMeta);
  onWeather(() => {
    if (!document.body.classList.contains("is-dragging")) renderHome();
    refreshWindow("weather");
    refreshParadeForecast(D.parade); // the parade window's Parade Day Forecast
    refreshRainStatus(); // Stormwater & Flooding: flood alerts and rain chances
  });
  // Dashboard Feedback: add which widget is open (if any) and the page address to the email.
  // The top bar's button, and Clusters' (the logo tile's 📬), alike.
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("#feedback-btn, .st-fd-btn");
    if (!btn) return;
    const open = location.hash.slice(1), title = open && document.getElementById(`${open}-h`)?.textContent.trim();
    const body = `${title ? `Widget: ${title}\n` : ""}Page: ${location.href}\n\nMy feedback:\n`;
    btn.href = `mailto:bradspry@gmail.com?subject=${encodeURIComponent("Kannapolis Talk dashboard feedback")}&body=${encodeURIComponent(body)}`;
  });
  defineTiles(() => tileDefs(D, colors())); // before initOS: a tab's starting widgets come from the tile list
  STORIES.jobs = jobsStory(D.jobs); // Jobs' chapters come from the employer list
  // News tab, Smart mode: the front page (its serif faces load the first time it's shown).
  if (D.frontpage?.stories?.length) definePage("news", () => {
    if (!document.getElementById("fp-fonts")) document.head.append(Object.assign(document.createElement("link"), { id: "fp-fonts", rel: "stylesheet",
      href: "https://fonts.googleapis.com/css2?family=Jacquard+12+Charted&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Libre+Caslon+Display&display=swap" }));
    return frontPage(D, { open: (id) => openWindow(id, null) });
  });
  definePulse(() => pulses(D), (tab) => quiet(D, tab), () => countdowns(D)); // Smart tabs: what's timely right now, and what to say when nothing is
  setInterval(refreshNow, 10 * 60e3); // the picks follow the clock (morning weather, tonight's event)
  // The council meeting goes live on the minute it starts, and leaves when it ends, not up to 10 minutes later
  if (cm) for (const at of [cm.start, cm.end]) { const ms = at - Date.now() + 1500; if (ms > 0 && ms < 864e5) setTimeout(refreshNow, ms); }
  initOS({ defaultLayout: load("home_layout.json", { optional: true }) });
  // The top bar's A–Z button opens the Index (Dec. 20, 2026: an Index for phone visitors to get around quickly).
  document.getElementById("index-btn")?.addEventListener("click", (e) => { e.preventDefault(); openWindow("index", null, { via: "topbar" }); });
  const boot = document.getElementById("boot"); // the dialing logo while the page loads (index.html)
  if (cardMode()) { boot?.remove(); return; } // a share-card picture for the build (os.js cardMode), not the dashboard
  startA11y(); // site-wide accessibility fixes, as things appear (a11y.js)
  if (!cardMode()) startNudge(); // tiles hop now and then while a visitor holds still, to show they open (nudge.js)
  renderHome();
  startEmergency(D.missing); // a warning, an emergency message or a missing-person alert above everything, on every page (emergency.js)
  if (boot) { boot.classList.add("gone"); setTimeout(() => boot.remove(), 400); }
  openFromHash();
  startReloadCheck(); // a tab left open picks up a newer build when you come back to it
  initHomeScreen(); // iPhone and iPad: how to put the site on the Home Screen (homescreen.js)

  // Rider Transit: live bus positions and alerts (every 30 s while the page is visible).
  if (D.transit) startTransitLive(D.transit);

  // NC By Train countdowns: refresh the text every 30 seconds, and redraw when a train leaves.
  if (D.train) {
    let key = trainKey(D.train);
    setInterval(() => {
      trainTick();
      const k = trainKey(D.train);
      if (k !== key) { key = k; if (!document.body.classList.contains("is-dragging")) renderHome(); refreshWindow("train"); }
    }, 30000);
  }

  // the footer's date: the newest of every data set the site reads, written out ("Dec. 24, 2026", AP style)
  const gen = Object.values(D).map((d) => (typeof d?.generated === "string" ? d.generated.slice(0, 10) : null)).filter((g) => /^\d{4}-\d\d-\d\d$/.test(g || "")).sort().at(-1);
  if (gen) {
    const dt = new Date(`${gen}T12:00`), mo = ["Jan.", "Feb.", "March", "April", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."][dt.getMonth()];
    const el = document.getElementById("updated"); el.textContent = `Data refreshed ${mo} ${dt.getDate()}, ${dt.getFullYear()}`;
    const days = Math.round((new Date(new Date().toDateString()) - new Date(dt.toDateString())) / 864e5);
    el.closest(".ft-updated")?.classList.toggle("old", days > 2);
  }

  // Charts bake in literal colors and widths: redraw on theme change and real width changes.
  // Clusters, the default (index.html sets html.clusters unless a visitor chose tabs with ?clusters=0): Home as clusters, each tab a cluster page.
  if (document.documentElement.classList.contains("clusters")) startClusters();

  onThemeChange(invalidate);
  let lastW = window.innerWidth, timer;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => { if (Math.abs(window.innerWidth - lastW) > 40) { lastW = window.innerWidth; invalidate(); } }, 200);
  });
}

try { main(); } catch (e) {
  document.getElementById("home").replaceChildren(h("p", { class: "error" }, e.message));
  throw e;
}
