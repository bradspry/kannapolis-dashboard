// About the data: official sources (grouped by publisher), data freshness, and caveats.
// Shared helpers feed both the window and the home tile.
import { h } from "../ui.js";

export const REPO = "https://github.com/bradspry/kannapolis-dashboard";
const CONTACT = "bradspry@gmail.com";
const DAY_MS = 86400000;

/** Each dataset, when it was last fetched, and how often it should refresh. */
export function datasets(D) {
  const DAILY = "Daily", WEEKLY = "Weekly", firstJob = D.jobs?.employers?.[0]?.slug;
  const list = [
    ["Weather", "weather", D.weatherMeta, "Live in your browser; backup copy daily", 2],
    ["Public meetings", "meetings", D.meetings, DAILY, 2],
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
    ["Skateland sessions & prices", "skateland", D.skateland, DAILY, 2],
    ["Foxfire Lanes hours & prices", "foxfire", D.foxfire, DAILY, 2],
    ["B&K Tea Cafe menu", "bktea", D.bktea, "Machine-parsed", null],
    ["Putthaus rates & hours", "putthaus", D.putthaus, "Machine-parsed", null],
    ["Girl Grind menu & monthly drinks", "girlgrind", D.girlgrind, "Machine-parsed", null],
    ["K-Town Connection episodes", "ktown", D.ktown, DAILY, 2],
    ["Library events", "library", D.library, DAILY, 2],
    ["NC By Train schedule", "train", D.train, DAILY, 2],
    ["Drought conditions", "drought", D.drought, DAILY, 2],
    ["Lake levels & stream flow", "water", D.water, DAILY, 2],
    ["Gas prices", "gas", D.gas, DAILY, 2],
    ["KANDEX stock prices", "stocks", D.stocks, "Daily (last market close)", 4],
    ["Rider bus schedule", "rider", D.transit, "Weekly; live buses in your browser", 9],
    ["Flights", "flights", D.flights, WEEKLY, 9],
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
    const [y, m, dd] = d.generated.split("-").map(Number);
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

let fmtFilter = "All";

export function renderAbout(D) {
  const { budget } = D;
  const sources = budget.sources;
  const nSources = Object.keys(sources).length;
  const cited = ["general_fund_by_function", "general_fund_revenue", "funds_fy2027", "tax_rate_history", "debt_history", "debt_service_fy2027"]
    .reduce((s, k) => s + (budget[k]?.length || 0), 0);
  const fresh = datasets(D);
  const newest = fresh.reduce((a, b) => (b.date > a.date ? b : a), fresh[0]);
  const body = document.getElementById("about-body");

  const stat = (value, label, extra) => h("div", { class: "tile about-stat" }, h("div", { class: "value" }, value), h("div", { class: "label" }, label), extra ? h("div", { class: "context" }, extra) : null);

  // Sources, filterable by format
  const groupsWrap = h("div", { class: "src-groups" });
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Filter sources by format" });
  const drawSources = () => {
    chips.replaceChildren(...[["All", nSources], ...formatCounts(sources)].map(([f, n]) =>
      h("button", { class: "chip", type: "button", "aria-pressed": String(fmtFilter === f), onclick: () => { fmtFilter = f; drawSources(); } }, f === "All" ? `All ${n}` : fmtCount(f, n))));
    groupsWrap.replaceChildren(...byPublisher(sources).map(([pub, list]) => {
      const shown = list.filter((s) => fmtFilter === "All" || s.format === fmtFilter);
      if (!shown.length) return null;
      return h("section", { class: "src-group card" },
        h("h4", {}, pub, h("span", { class: "src-count" }, shown.length)),
        h("ul", { role: "list" }, shown.map((s) => h("li", {},
          h("span", { class: `fmt fmt-${s.format.toLowerCase().replace(/[^a-z]+/g, "-")}` }, s.format),
          h("div", {},
            h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title),
            h("p", {}, s.used_for))))));
    }).filter(Boolean));
  };
  drawSources();

  const caveats = [
    ["Two counties", "Kannapolis sits in both Cabarrus and Rowan counties. Property, growth and zoning cover the Cabarrus part only; Census and budget figures cover the whole city."],
    ["Survey estimates", "Census figures are five-year American Community Survey estimates and carry margins of error."],
    ["Nominal dollars", "Dollar amounts are not adjusted for inflation."],
    ["Adopted, not actual", "Budget figures are adopted budgets, not year-end spending."],
    ...budget.notes.filter((n) => !/^Budget figures are adopted/.test(n)).map((n) => ["Budget note", n]),
  ];

  body.replaceChildren(
    h("div", { class: "tiles about-stats" },
      stat(String(nSources), "Official sources", `${formatCounts(sources).map(([f, n]) => fmtCount(f, n)).slice(0, 3).join(" · ")}`),
      stat(String(cited), "Machine-parsed figures", "each linked to its PDF page"),
      stat(newest ? ago(newest.age) : "—", "Last data refresh", newest ? fmtDate(newest.date) : ""),
      stat("GPL-3.0", "Open source", h("a", { href: REPO, target: "_blank", rel: "noopener" }, "View the code ↗"))),

    h("h3", { class: "about-h" }, "Official sources"),
    h("p", { class: "about-sub" }, "Every number on this dashboard comes from these public documents and data services."),
    chips, groupsWrap,

    h("h3", { class: "about-h" }, "How fresh is the data"),
    h("div", { class: "card table-wrap" }, h("table", { class: "fresh-table" },
      h("thead", {}, h("tr", {}, ["Data", "Last updated", "Schedule", "Status"].map((c) => h("th", { scope: "col" }, c)))),
      h("tbody", {}, fresh.map((f) => h("tr", {},
        h("td", {}, h("a", { href: f.href }, f.name)),
        h("td", {}, `${fmtDate(f.date)} `, h("span", { class: "muted" }, `(${ago(f.age).toLowerCase()})`)),
        h("td", {}, f.schedule),
        h("td", {}, statusDot(f.status), statusLabel[f.status])))))),

    h("h3", { class: "about-h" }, "Things to know"),
    h("div", { class: "caveats" }, caveats.map(([t, txt]) => h("div", { class: "caveat card" }, h("b", {}, t), h("p", {}, txt)))),

    h("div", { class: "card about-cta" },
      h("div", {}, h("b", {}, "Spot a problem?"),
        h("p", {}, "Every chart has a “Show data” table, and budget figures link to the exact PDF page they came from. If something looks wrong, email ", h("a", { href: `mailto:${CONTACT}` }, CONTACT), ".")),
      h("a", { class: "btn-primary", href: `mailto:${CONTACT}?subject=${encodeURIComponent("Kannapolis Talk dashboard: data problem")}&body=${encodeURIComponent("What looks wrong (widget, number, and where you saw it):\n\n")}` }, "Email a correction")),
  );
}
