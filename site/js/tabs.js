// Dashboard tabs (manila folders). Any widget can go on any tab; these are only the starting
// sets for a tab nobody has arranged yet. Home starts with every widget (data/manual/home_layout.json).
export const TABS = [
  { id: "home", name: "Home" },
  { id: "city", name: "City" },
  { id: "news", name: "News", noNow: true }, // no "Right now" bar: the stories themselves are the news
  { id: "schools", name: "Schools" },
  { id: "food", name: "Food & Drink", short: "Food" },
  { id: "fun", name: "Entertainment", short: "Fun" },
  { id: "jobs", name: "Jobs" },
  { id: "transportation", name: "Transportation", short: "Transit" },
  { id: "shopping", name: "Shopping", short: "Shop" },
];

/** Widgets pinned to a tab's top-right corner until someone unpins them (one per tab). */
export const DEFAULT_PINNED = { jobs: "school-bus", food: "southerntea", shopping: "surcee" };

export const DEFAULT_MEMBERS = {
  city: ["waste", "utility", "drought", "water", "stormwater", "police", "fire", "news", "notices", "councilmeeting", "meetings", "council", "commissioners", "rowan", "cabarrus-legislators", "rowan-legislators", "us-house", "us-senate", "org",
    "people", "food", "ccm", "homeless", "budget", "debt-service", "growth", "g-tax-rate", "g-debt-policy", "g-debt-limit", "land", "g-owners", "about", "roads",
    // Also City-run (City of Kannapolis publishes their data): its events, parks, theaters, shuttle and jobs.
    "events", "parade", "parks", "gem", "swanee", "shuttle", "job-city"],
  schools: ["districts", "kcs", "ccs", "rss", "kcsboard", "ccsboard", "rssboard", "homeless", "school-bus", "job-kcs", "job-ccs", "job-rss"], // the district calendar, its students, and work in the schools
  news: ["compass", "alerts", "news", "notices", "obits", "sky"], // local reporting first, then the City's own announcements
  food: ["bktea", "girlgrind", "venividivici", "whataburger", "provisions", "southerntea", "made", "gaelicalley", "editions", "cookcattle", "spicetea", "inspections", "ccm", "food"], // Food Resources last: food help (also on City, Community)
  fun: ["weather", "gem", "swanee", "baseball", "parks", "events", "parade", "ktown", "editions", "library", "putthaus", "foxfire", "skateland"],
  jobs: ["school-bus", "unemployment", "stocks"], // plus every employer widget (job-*): see defaultMembers
  shopping: ["ellestique", "jems", "lennon", "sweetest", "halfmoon", "cardiacs", "cookcattle", "spicetea", "editions", "provisions", "bktea", "girlgrind", "ktownmerch", "oldarmormerch", "marketplace", "pickers", "surcee", "falls"],
  transportation: ["weather", "incidents", "rider", "train", "flights", "paratransit", "shuttle", "gas", "roads", "commuting"],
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
