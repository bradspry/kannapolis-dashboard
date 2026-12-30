// Dashboard tabs (manila folders). Any widget can go on any tab; these are only the starting
// sets for a tab nobody has arranged yet. Home starts with every widget (data/manual/home_layout.json).
// `slug`: each tab's own page, kannapolistalk.com/<slug>/ (Dec. 8, 2026: a page per tab, for search engines and
// sharing; etl/build_site.py writes them). Home is the site's front page.
export const TABS = [
  { id: "home", name: "Home", slug: "" },
  { id: "city", name: "City", slug: "city" },
  { id: "news", name: "News", slug: "news", noNow: true }, // no "Right now" bar: the stories themselves are the news
  { id: "schools", name: "Schools", slug: "schools" },
  { id: "food", name: "Food & Drink", short: "Food", slug: "food" },
  { id: "fun", name: "Entertainment", short: "Fun", slug: "entertainment" },
  { id: "jobs", name: "Jobs", slug: "jobs" },
  { id: "transportation", name: "Transportation", short: "Transit", slug: "transportation" },
  { id: "shopping", name: "Shopping", short: "Shop", slug: "shopping" },
];

/** The tab a page address names: "/city/" -> "city", an old "?tab=city" link too; null for the front page. */
export function tabFromUrl(loc = location) {
  const q = new URLSearchParams(loc.search).get("tab");
  if (q && TABS.some((t) => t.id === q)) return q;
  const slug = loc.pathname.split("/").filter(Boolean)[0] || "";
  return TABS.find((t) => t.slug && t.slug === slug)?.id || null;
}

/** Widgets pinned to a tab's top-right corner until someone unpins them (one per tab). */
export const DEFAULT_PINNED = { jobs: "school-bus", food: "southerntea", shopping: "surcee" };

export const DEFAULT_MEMBERS = {
  city: ["waste", "utility", "drought", "water", "stormwater", "police", "fire", "missing", "news", "notices", "councilmeeting", "meetings", "council", "commissioners", "rowan", "cabarrus-legislators", "rowan-legislators", "us-house", "us-senate", "org",
    "people", "food", "ccm", "homeless", "budget", "debt-service", "growth", "g-tax-rate", "g-debt-policy", "g-debt-limit", "land", "g-owners", "about", "roads",
    // Also City-run (City of Kannapolis publishes their data): its events, parks, theaters, shuttle and jobs.
    "events", "parade", "parks", "sundial", "gem", "swanee", "shuttle", "job-city"],
  schools: ["winterbreak", "districts", "kcs", "ccs", "rss", "rccc", "kcsboard", "ccsboard", "rssboard", "homeless", "school-bus", "job-kcs", "job-ccs", "job-rss"], // the district calendar, its students, and work in the schools
  news: ["compass", "alerts", "missing", "quarry", "news", "notices", "obits", "sky", "crossword", "slide"], // local reporting first, then the City's own announcements
  food: ["bktea", "girlgrind", "venividivici", "whataburger", "bonsai", "provisions", "eatcakes", "southerntea", "made", "gaelicalley", "douglas", "editions", "cookcattle", "spicetea", "inspections", "ccm", "food"], // Food Resources last: food help (also on City, Community)
  fun: ["weather", "gem", "swanee", "oldarmor", "baseball", "parks", "trails", "sundial", "events", "parade", "romanda", "marlowe", "clinton", "joedavis", "ncmhof", "ktv", "ktown", "editions", "library", "putthaus", "pickleball", "foxfire", "skateland"],
  jobs: ["school-bus", "unemployment", "stocks"], // plus every employer widget (job-*): see defaultMembers
  shopping: ["ellestique", "jems", "lennon", "sweetest", "halfmoon", "cardiacs", "cookcattle", "spicetea", "editions", "provisions", "bktea", "girlgrind", "eatcakes", "ktownmerch", "oldarmormerch", "marketplace", "pickers", "surcee", "falls", "dixie"],
  transportation: ["weather", "parade-roads", "incidents", "rider", "train", "flights", "paratransit", "shuttle", "gas", "roads", "dmv", "roadready", "commuting"],
};

/** A tab's starting widgets, given every widget id. Jobs starts with all the employer widgets. */
export function defaultMembers(tab, ids) {
  return [...(DEFAULT_MEMBERS[tab] || []), ...(tab === "jobs" ? ids.filter((id) => id.startsWith("job-")) : [])];
}

/** The subject a widget belongs to (its folder-tab color and its group in "Add a widget"), ignoring Weather's
 *  spot on every tab. City is checked last: the City-run venues, parks, events and shuttle it also carries keep
 *  their own subjects (Entertainment, Transportation). */
export function categoryOf(id) {
  if (id === "weather") return "home";
  if (id.startsWith("job-")) return "jobs";
  if (id === "cookcattle" || id === "spicetea") return "shopping"; // shops first, also on Food & Drink
  for (const tab of ["fun", "transportation", "jobs", "schools", "food", "shopping", "city", "news"]) if (DEFAULT_MEMBERS[tab].includes(id)) return tab;
  return "home";
}

export const tabById = (id) => TABS.find((t) => t.id === id) || TABS[0];
