// About the data: official sources (grouped by publisher), data freshness, and caveats.
// Shared helpers feed both the window and the home tile.
import { h } from "../ui.js";
import { initSheet } from "../sheet.js";
import { part, gTile } from "../goldilocks.js";
import { VIZ } from "./clustertiles.js";

export const REPO = "https://github.com/bradspry/kannapolis-dashboard";
const CONTACT = "bradspry@gmail.com";
const MAIL = `mailto:${CONTACT}?subject=${encodeURIComponent("Kannapolis Talk dashboard: data problem")}&body=${encodeURIComponent("What looks wrong (widget, number, and where you saw it):\n\n")}`;
const DAY_MS = 86400000;

/** Each dataset, when it was last fetched, and how often it should refresh. */
export function datasets(D) {
  const DAILY = "Daily", WEEKLY = "Weekly", firstJob = D.jobs?.employers?.[0]?.slug;
  const list = [
    ["Weather", "weather", D.weatherMeta, "Live in your browser; backup copy daily", 2],
    ["Public meetings", "meetings", D.meetings, DAILY, 2],
    ["City boards & commissions (members by hand; the City page checked daily)", "meetings", D.cityboards, DAILY, 2],
    ["Council meeting videos", "council", D.videos, DAILY, 2],
    ["City news", "news", D.news, DAILY, 2],
    ["Upcoming events", "events", D.events, DAILY, 2],
    ["Gem Theatre shows", "gem", D.gem, DAILY, 2],
    ["Swanee Theatre shows", "swanee", D.swanee, DAILY, 2],
    ["Editions books & events", "editions", D.editions, DAILY, 2],
    ["Old Armor live music", "made", D.made, DAILY, 2],
    ["Gaelic Alley cocktails & events", "gaelicalley", D.gaelicalley, DAILY, 2],
    ["Elle's Tique new arrivals", "ellestique", D.ellestique, DAILY, 2],
    ["3 Jems Boutique sisters' picks", "jems", D.jems, DAILY, 2],
    ["Sweetest Beginnings products", "sweetest", D.sweetest, DAILY, 2],
    ["Half-Moon Outfitters products", "halfmoon", D.halfmoon, DAILY, 2],
    ["CARDIACS new releases", "cardiacs", D.cardiacs, DAILY, 2],
    ["Cook Cattle Farm store", "cookcattle", D.cookcattle, DAILY, 2],
    ["The Spice & Tea Exchange hours", "spicetea", D.spicetea, DAILY, 2],
    ["Provisions on Main events & menu", "provisions", D.provisions, DAILY, 2],
    ["Veni Vidi Vici Cafe hours", "venividivici", D.venividivici, DAILY, 2],
    ["Douglas Vineyards hours", "douglas", D.douglas, DAILY, 2],
    ["RomanDA Photography galleries", "romanda", D.romanda, DAILY, 2],
    ["Kameron Marlowe music & videos", "marlowe", D.marlowe, DAILY, 2],
    ["George Clinton music & videos", "clinton", D.clinton, DAILY, 2],
    ["The Joe Davis Band music & videos", "joedavis", D.joedavis, DAILY, 2],
    ["NC Music Hall of Fame inductees & events", "ncmhof", D.ncmhof, DAILY, 2],
    ["Kannapolis Crossword (hand-kept puzzles)", "crossword", D.crossword, WEEKLY, 9],
    ["Kannapolis Slide Puzzle (hand-kept photos)", "slide", D.slide, WEEKLY, 9],
    ["Kannapolis Quarry (a one-time story)", "quarry", D.quarry, "Written once, Dec. 19, 2026", null],
    ["Old Armor events calendar", "oldarmor", D.made, DAILY, 2],
    ["Skateland sessions & prices", "skateland", D.skateland, DAILY, 2],
    ["Carolina Pickleball Club sessions", "pickleball", D.pickleball, DAILY, 2],
    ["Road Ready driver ed classes and prices", "roadready", D.roadready, DAILY, 2],
    ["NCDMV offices, hours, holidays and waits", "dmv", D.dmv, DAILY, 2],
    ["Dixie Cleaners (from the shop's own pages, by hand)", "dixie", D.dixie, "Written once, Dec. 20, 2026", 1],
    ["Bonsai Kitchen (its own site and posted hours, by hand)", "bonsai", D.bonsai, "Written once, Dec. 30, 2026", 1],
    ["Kannapolis Time (the sundial; the sun worked out in your browser)", "sundial", D.sundial, "Written once, Dec. 19, 2026", null],
    ["Foxfire Lanes hours & prices", "foxfire", D.foxfire, DAILY, 2],
    ["B&K Tea Cafe menu", "bktea", D.bktea, "Machine-parsed", null],
    ["Putthaus rates & hours", "putthaus", D.putthaus, "Machine-parsed", null],
    ["Girl Grind menu & monthly drinks", "girlgrind", D.girlgrind, "Machine-parsed", null],
    ["Eat Cakes Bakery prices, flavors & hours", "eatcakes", D.eatcakes, "Machine-parsed", null],
    ["K-Town Connection episodes", "ktown", D.ktown, DAILY, 2],
    ["KTV channel lineup (from the videos on the other widgets)", "ktv", D.ktv, DAILY, 2],
    ["Library events", "library", D.library, DAILY, 2],
    ["NC By Train schedule", "train", D.train, DAILY, 2],
    ["Drought conditions", "drought", D.drought, DAILY, 2],
    ["Lake levels & stream flow", "water", D.water, DAILY, 2],
    ["Gas prices", "gas", D.gas, DAILY, 2],
    ["Electricity price for EV charging (EIA)", "ev", D.ev, DAILY, 1],
    ["KANDEX stock prices", "stocks", D.stocks, "Daily (last market close)", 4],
    ["Rider bus schedule", "rider", D.transit, "Weekly; live buses in your browser", 9],
    ["Flights", "flights", D.flights, WEEKLY, 9],
    ["Greenways & Trails (Carolina Thread Trail)", "trails", D.trails, WEEKLY, 9],
    ["Traffic incidents (DriveNC)", "incidents", D.incidents, "With every site rebuild", 1],
    ["City roads", "roads", D.roads, WEEKLY, 9],
    ["Homeless students", "homeless", D.homeless, "Weekly (federal data runs about two years behind)", 9],
    ["Job openings", firstJob ? `job-${firstJob}` : "about", D.jobs, "Daily (9 employers weekly)", 2, "/jobs/"],
    ["People (Census)", "people", D.census, WEEKLY, 9],
    ["Growth & property", "growth", D.property, WEEKLY, 9],
    ["Land use & zoning", "land", D.zoning, WEEKLY, 9],
    ["Budget, debt & debt service", "budget", D.budget, "Machine-parsed, each budget year", null],
    ["City Council", "council", D.council, "Machine-parsed", null],
    ["Police statistics", "police", D.police, "Machine-parsed, each quarterly report", null],
    ["Fire department", "fire", D.fire, "Machine-parsed", null],
    ["City staff", "org", D.org, "Machine-parsed", null],
    ["Parks & recreation", "parks", D.parks, "Machine-parsed", null],
    ["Kannapolis City Schools calendar", "kcs", D.kcs, "Machine-parsed, each school year", null],
    ["Cabarrus County Schools calendar", "ccs", D.ccs, "Machine-parsed, each school year", null],
    ["Rowan-Salisbury Schools calendar", "rss", D.rss, "Machine-parsed, each school year", null],
    ["Rowan-Cabarrus Community College calendar", "rccc", D.rccc, "Hand-transcribed, each academic year", null],
    ["School District Map", "districts", D.districts, WEEKLY, 8],
    ["Local headlines (news alerts)", "alerts", D.alerts, DAILY, 2],
    ["Kannapolis Missing (NCMEC's list and missing-person news)", "missing", D.missing, "Every 30 minutes", 2],
    ["The Cabarrus Compass", "compass", D.compass, DAILY, 2],
    ["City notices", "notices", D.notices, DAILY, 2],
    ["Cabarrus County Commissioners", "commissioners", D.commissioners, DAILY, 2],
    ["Rowan County Commissioners", "rowan", D.rowan, DAILY, 2],
    ["State legislators", "cabarrus-legislators", D.legislators, DAILY, 2],
    ["Legislative district map", "cabarrus-legislators", D.legmap, WEEKLY, 9],
    ["Members of Congress", "us-house", D.federal, DAILY, 2],
    ["Food Resources (Cabarrus County Resource Hub)", "food", D.food, DAILY, 2],
    ["Kannapolis Pickers (eBay listings)", "pickers", D.pickers, "With every site rebuild", 1],
    ["Old Armor Merch", "oldarmormerch", D.oldarmormerch, DAILY, 2],
    ["K-Town Connection Merch", "ktownmerch", D.ktownmerch, DAILY, 2],
    ["Stormwater", "stormwater", D.stormwater, WEEKLY, 9],
    ["KCS Board of Education", "kcsboard", D.kcsboard, "Updated by hand", null],
    ["CCS Board of Education", "ccsboard", D.ccsboard, "Daily", 2],
    ["RSS Board of Education", "rssboard", D.rssboard, "Daily", 2],
    ["Christmas Parade", "parade", D.parade, "Machine-parsed, each year", null],
    ["Parade Road Closures", "parade-roads", D.parade, "Machine-parsed, each year", null],
    ["Waste collection", "waste", D.waste, "Machine-parsed", null],
    ["Utility billing", "utility", D.utility, "Machine-parsed", null],
    ["Cannon Ballers", "baseball", D.baseball, "Machine-parsed, each season", null],
    ["What-A-Burger #1", "whataburger", D.whataburger, "Machine-parsed", null],
  ];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  return list.filter(([, , d]) => d?.generated).map(([name, win, d, schedule, maxDays, href]) => {
    const [y, m, dd] = d.generated.slice(0, 10).split("-").map(Number); // the date, also when a file stamps the time too (KTV does)
    const date = new Date(y, m - 1, dd);
    const age = Math.round((today - date) / DAY_MS);
    return { name, win, href: href || `#${win}`, date, age, schedule, cadence: maxDays == null ? "manual" : maxDays <= 2 ? "daily" : "weekly",
      status: maxDays == null ? "manual" : age <= maxDays ? "fresh" : "stale" };
  });
}

export const ago = (age) => (age <= 0 ? "Today" : age === 1 ? "Yesterday" : `${age} days ago`);
export const fmtDate = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

/** Sources grouped by publisher, largest group first. */
export function byPublisher(sources) {
  const groups = new Map();
  for (const s of Object.values(sources)) {
    const key = s.publisher.startsWith("Census Reporter") ? "U.S. Census Bureau" : s.publisher;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

/** "99 Web pages", "1 Web page": a format name counted, plural when it should be. The odd ones are named here; the
 *  rest get a plural from their last word ("News article" → "News articles", "Image (PNG)" → "Images (PNG)"). */
const PLURAL = { "Map tiles": "Map tile services", RSS: "RSS feeds", "ArcGIS REST": "ArcGIS REST services", GTFS: "GTFS feeds",
  "GTFS-realtime": "GTFS-realtime feeds", TopoJSON: "TopoJSON files", JSON: "JSON files", XML: "XML files", "Python (GitHub)": "Python scripts (GitHub)",
  "GeoJSON (Overpass)": "GeoJSON files (Overpass)", iCalendar: "iCalendar feeds", "Live audio": "Live audio streams", "Personal communication": "Personal communications" };
const pluralWord = (w) => w === "Data" ? w : /^(Geo|Topo)?JSON$|^XML$/.test(w) ? `${w} files` : /^[A-Z]{2,5}$/.test(w) ? `${w}s` : /(s|x|ch|sh)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
export function fmtCount(format, n) {
  if (n === 1) return `${n} ${format === "Map tiles" ? "Map tile service" : format}`;
  if (PLURAL[format]) return `${n} ${PLURAL[format]}`;
  const [, head, tail = ""] = format.match(/^(.*?)( \(.*\))?$/); // "SVG (Wikimedia Commons)": the plural goes before the brackets
  const words = head.split(" ");
  return `${n} ${[...words.slice(0, -1), pluralWord(words.at(-1))].join(" ")}${tail}`;
}

export function formatCounts(sources) {
  const c = new Map();
  for (const s of Object.values(sources)) c.set(s.format, (c.get(s.format) || 0) + 1);
  return [...c].sort((a, b) => b[1] - a[1]);
}

const statusLabel = { fresh: "Up to date", stale: "Due for refresh", manual: "Machine-parsed snapshot" };
export const statusDot = (st) => h("span", { class: `fresh-dot ${st}`, "aria-hidden": "true" });


export function renderAbout(D) {
  const { budget } = D;
  const sources = budget.sources;
  const nSources = Object.keys(sources).length;
  const fresh = datasets(D);
  const body = document.getElementById("about-body");


  // Works Cited (Dec. 26, 2026: About the Data as "an useful Works Cited page, which people could download"): the
  // sheet etl/build_workscited.py writes beside the site, loaded when the window opens (639 citations in three styles
  // are too many to carry in every page), its controls from sheet.js
  const sheetWrap = h("div", { class: "wc-wrap" }, h("p", { class: "about-sub" }, "Loading the list…"));
  fetch("/works-cited/sheet.html").then((r) => (r.ok ? r.text() : Promise.reject(r.status))).then((t) => {
    sheetWrap.innerHTML = t; initSheet(sheetWrap.querySelector(".wc"));
  }).catch(() => sheetWrap.replaceChildren(h("p", { class: "about-sub" }, "The list didn't load. ", h("a", { href: "/works-cited/" }, "Open Works Cited ↗"))));

  // "Things to know" became the sheet's Notes, footnotes on the sources they're about (Dec. 26, 2026)

  // the site itself, in the Goldilocks style (Dec. 26, 2026: "this probably needs to be put in a modern cluster"):
  // a lead-in and six glance tiles, two full rows, in place of the old row of numbers and the cards at the bottom
  // (first above the list, since Dec. 28 after it)
  const watched = fresh.filter((f) => f.status !== "manual"), readToday = watched.filter((f) => f.age <= 0).length;
  const toFresh = () => { location.hash = "freshness"; };
  const site = part({ id: "wc-site", name: "About this site", color: "#5c6bc0", big: nSources.toLocaleString(), label: "official sources behind every number here",
    lede: "Free, citizen-run and open source. Every number links to where it came from, and the whole list is above.",
    tiles: [
      { el: gTile({ opens: "about", icon: "news", color: "#b0304f", title: "In the news", big: "Salisbury Post", viz: VIZ.page(new Date("2026-12-03T12:00")),
        label: "“Citizen-run Kannapolis site makes city data accessible,” Dec. 3, 2026" },
        "https://www.salisburypost.com/2026/12/03/citizen-run-kannapolis-site-makes-city-data-accessible/", "Read the Salisbury Post story") },
      { el: gTile({ opens: "about", icon: "mail", color: "#d64b3a", title: "Spot a problem?", big: "Tell us",
        label: "every chart has a “Show data” table, and budget figures link to their PDF page",
        action: { href: MAIL, label: "Email a correction" } }, MAIL, "Email a correction") },
      { el: gTile({ opens: "about", icon: "gauge", color: "#11a0c4", title: "How fresh", big: `${readToday} read today`,
        viz: VIZ.harvest(watched.map((f) => ({ status: f.age <= 0 ? "today" : f.status }))), label: "when each data set was last read" }, toFresh, "How Fresh Is the Data") },
      { el: gTile({ opens: "about", icon: "about", color: "#2e9e5b", title: "Privacy", big: "No ads", label: "no accounts either; what the site collects, and what it doesn't" },
        "/privacy/", "Privacy") },
      { el: gTile({ opens: "about", icon: "people", color: "#9c5cd4", title: "About you?", big: "Ask us",
        label: "something about you, your family or your business, corrected or taken down" }, "/privacy/#corrections", "Corrections and removal") },
      { el: gTile({ opens: "about", icon: "grid", color: "#d9a400", title: "Open source", big: "GPL-3.0", label: "the code is free to use, change and share with its copyright notice and license kept; every source still belongs to its publisher" },
        REPO, "The site's code on GitHub") },
    ] });

  // the site cluster at the bottom, after the list (Dec. 28, 2026: "I need this cluster moved to bottom of Works Cited page")
  body.replaceChildren(
    h("h3", { class: "about-h", id: "works-cited" }, "Works Cited"),
    h("p", { class: "about-sub" }, "Every source behind the numbers, names and pictures on this site. Pick a style, find one, copy it or download them all. ",
      h("a", { href: "/works-cited/", target: "_blank", rel: "noopener" }, "Open as its own page ↗")),
    sheetWrap, site);
}

/** How Fresh Is the Data (Dec. 26, 2026: "How fresh is the data needs to break out of the works cited page as it's
 *  own tile that these three update related tiles link to"): every data set, when it was last read and how often,
 *  overdue first; Today's harvest, Heartbeat and Data radar open it. */
export function renderFreshness(D) {
  const fresh = datasets(D), body = document.getElementById("freshness-body");
  const order = { stale: 0, fresh: 1, manual: 2 };
  const sorted = [...fresh].sort((a, b) => order[a.status] - order[b.status] || a.age - b.age);
  const per = (c) => fresh.filter((f) => f.cadence === c).length, stale = fresh.filter((f) => f.status === "stale").length;
  const today = fresh.filter((f) => f.status !== "manual" && f.age <= 0).length;
  const stat = (value, label, extra) => h("div", { class: "tile about-stat" }, h("div", { class: "value" }, value), h("div", { class: "label" }, label), extra ? h("div", { class: "context" }, extra) : null);
  body.replaceChildren(
    h("div", { class: "tiles about-stats" },
      stat(String(today), "Read today", `of ${fresh.length} data sets`),
      stat(String(per("daily")), "Read every day", `${per("weekly")} weekly, ${per("manual")} by hand`),
      stat(String(stale), "Overdue", stale ? "listed first, in red" : "everything on schedule")),
    h("div", { class: "card table-wrap" }, h("table", { class: "fresh-table" },
      h("thead", {}, h("tr", {}, ["Data", "Last updated", "Schedule", "Status"].map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, sorted.map((f) => h("tr", {},
        h("td", {}, h("a", { href: f.href }, f.name)),
        h("td", {}, `${fmtDate(f.date)} `, h("span", { class: "muted" }, `(${ago(f.age).toLowerCase()})`)),
        h("td", {}, f.schedule),
        h("td", {}, statusDot(f.status), statusLabel[f.status])))))),
    h("p", { class: "about-sub" }, "Where each one comes from: ", h("a", { href: "#about" }, "Works Cited"), "."));
}
