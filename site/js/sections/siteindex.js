// The Index: every widget on the site in alphabetical order under big letter headings, like the index at the back of a
// book (Dec. 20, 2026: "maybe the site should have a classic, book-style table of contents"; "the point is for
// mobile users to use quickly"; "I would like it to be in alphabetical order with big letter headings, A, B, C, etc.";
// "yes, an Index"). Built from the windows the site registers, so a new widget appears on its own. A strip of letters
// at the top jumps to each one; a tap on a name opens that widget.
import { h, fill, CARD } from "../ui.js";
import { chip, windowList, openWindow, closeWindow, setTab } from "../os.js";
import { tabById, categoryOf } from "../tabs.js";

/** Sorting and lettering ignore a leading "The" and anything that isn't a letter or digit. */
const key = (t) => t.replace(/^the\s+/i, "").replace(/^[^A-Za-z0-9]+/, "");
const letterOf = (t) => { const c = key(t)[0]?.toUpperCase() || "#"; return /[A-Z]/.test(c) ? c : "#"; };
const ABC = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ", "#"];

/** The Index's tile: a few big letters, like the thumb tabs on a dictionary. */
export function indexTile(size, head) {
  const n = windowList().filter((w) => w.id !== "index").length;
  return h("div", { class: "tile-body ix-tile" }, head("book", "#8a6d3b", "Index"),
    h("div", { class: "ix-tile-abc", "aria-hidden": "true" }, (CARD ? [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"] : [..."ABCDEFG"].slice(0, size === "s" ? 4 : 7)).map((L) => h("b", {}, L))),
    h("p", { class: "tile-meta" }, `All ${n} widgets, A to Z`));
}

/** Everyday words a visitor might look for, each pointing to the widgets that cover it, filed under its letter like the
 *  subject entries in a book's index (Dec. 20, 2026: "maybe a sprinkling of terms needed like Water, which links
 *  to water widget"). Each pointer checked against what the widget actually shows. */
const TERMS = { // word: [where it goes (a widget, or "tab:<id>" when several widgets share the word), its own icon and color]
  "Emergency alerts": [["weather"], "weather", "#b3122a"], "Tornado warning": [["weather"], "weather", "#b3122a"],
  "Shelter in place": [["weather"], "weather", "#b3122a"],
  "Severe weather": [["weather"], "weather", "#b3122a"],
  "Airport": [["flights"], "plane", "#3a7bd5"], "Antiques": [["tab:shopping"], "tag", "#9a6b3f"], "Bakery": [["eatcakes"], "cake", "#d46a8c"],
  "Utility bill": [["utility"], "bill", "#4a8f6a"], "Books": [["library"], "book", "#8a6d3b"],
  "Boutiques": [["tab:shopping"], "dress", "#c05f9a"], "Bowling": [["foxfire"], "bowling", "#c0563a"],
  "Bus": [["tab:transportation"], "bus", "#d9a400"], "Candles": [["tab:shopping"], "candle", "#c98a3e"],
  "Christmas": [["parade"], "tree", "#2e8b57"], "Coffee": [["tab:food"], "mug", "#7a5236"], "Congress": [["tab:city"], "landmark", "#3d5a99"],
  "Construction": [["development"], "cone", "#e07b24"], "Flooding": [["stormwater"], "waves", "#2a7fb8"], "Garbage": [["waste"], "trash", "#4c8a5c"],
  "Golf, mini": [["putthaus"], "flag", "#3f9b5a"], "Health inspections": [["inspections"], "clipboard", "#4d8a6d"], "Jewelry": [["falls"], "gem", "#7b5cc4"],
  "Laundry": [["dixie"], "shirt", "#4f8fc0"], "Mayor": [["council"], "gavel", "#7a5a3a"], // Dec. 21, 2026: the words a title buries behind a place name
  "Driving school": [["roadready"], "steering", "#2f9e44"], "Driver's ed": [["roadready"], "steering", "#2f9e44"], "Learner permit": [["roadready"], "steering", "#2f9e44"],
  "Driver's license": [["dmv", "roadready"], "idcard", "#1f4e8c"], "Road test": [["roadready"], "steering", "#2f9e44"], "Driving lessons": [["roadready"], "steering", "#2f9e44"], "DMV": [["dmv"], "idcard", "#1f4e8c"], "Tag office": [["dmv"], "idcard", "#1f4e8c"], "License plate": [["dmv"], "idcard", "#1f4e8c"], "Car registration": [["dmv"], "idcard", "#1f4e8c"], "Vehicle title": [["dmv"], "idcard", "#1f4e8c"],
  "Loop the Loop": [["parks"], "trail", "#e8892b"], "Walking prizes": [["parks"], "trophy", "#e8892b"], "Steps challenge": [["parks"], "trophy", "#e8892b"],
  "Be Well app": [["parks"], "people", "#d6336c"],
  "Pickleball": [["pickleball"], "paddle", "#2e8b57"], "Quarry": [["quarry"], "quake", "#8a5a2b"], "Crossword": [["crossword"], "crossword", "#5b4a8a"],
  "Puzzles": [["slide"], "puzzle", "#5b4a8a"], "Sundial": [["sundial"], "sundial", "#b08a4a"], "Library": [["library"], "library", "#8a6d3b"],
  "Drought": [["drought"], "drop", "#2f7fb8"], "Police": [["police"], "police", "#2453a4"], "Fire department": [["fire"], "fire", "#c0392b"],
  "Hall of Fame": [["ncmhof"], "guitar", "#a0522d"], "Rock music": [["joedavis"], "guitar", "#b4472b"], "Heavy metal": [["joedavis"], "guitar", "#b4472b"], "Dry cleaning": [["dixie"], "hanger", "#1d7a3c"],
  "Missing": [["missing"], "search", "#2f6db5"], "Missing persons": [["missing"], "search", "#2f6db5"], "Missing children": [["missing"], "search", "#2f6db5"], "Amber Alert": [["missing"], "search", "#2f6db5"], "Movies": [["gem"], "film", "#b23a48"], "Music": [["tab:fun"], "guitar", "#a0522d"],
  "Property tax": [["budget"], "dollar", "#3f8f5a"], "Recycling": [["waste"], "leaf", "#3a9a4a"],
  "Restaurants": [["tab:food"], "utensils", "#c8553d"], "Roller skating": [["skateland"], "skate", "#8a4fd0"], "Sewer": [["water"], "drop", "#2c7fa8"],
  "Taxes": [["budget"], "dollar", "#3f8f5a"], "Tea": [["tab:food"], "cup", "#6a9a5b"], "TV": [["ktv"], "tv", "#1b2f9e"],
  "Things to do": [["events"], "events", "#d9544d"], "Trash": [["waste"], "trash", "#4c8a5c"], "Water": [["water"], "drop", "#2c7fa8"], "Cyberattack": [["water"], "drop", "#2c7fa8"], "Data breach": [["water"], "drop", "#2c7fa8"], "CSG": [["water"], "drop", "#2c7fa8"],
  "Wine": [["douglas"], "wine", "#7d2a43"], "Zoning": [["land"], "land", "#7a8a3a"],
  // Dec. 23, 2026: the clusters' short names, and their Today page (only with clusters on: no tab has it)
  "Transit": [["tab:transportation"], "bus", "#d9a400"], "Shop": [["tab:shopping"], "bag", "#c05f9a"],
  "Transportation": [["tab:transportation"], "bus", "#d9a400"], "Shopping": [["tab:shopping"], "bag", "#c05f9a"], // the pages' full names too (Dec. 27, 2026: "Transportation is not in the site A-Z index")
  "Today": [["page:today"], "weather", "#e0a020"],
  // Greenways & Trails (Dec. 26, 2026)
  "Greenways": [["trails"], "trail", "#3a8f4e"], "Carolina Thread Trail": [["trails"], "trail", "#3a8f4e"], "Thread Trail": [["trails"], "trail", "#3a8f4e"],
  "Hiking": [["trails"], "trail", "#3a8f4e"], "Walking trails": [["trails"], "trail", "#3a8f4e"], "Nature preserves": [["trails"], "leaf", "#3a8f4e"], "Biking": [["trails"], "trail", "#3a8f4e"],
  // every page by its own name (Dec. 24, 2026: "News does not appear in the Index!"): a page isn't a widget, so the
  // Index only had the ones a word already pointed to (Transit, Shop, Today); the colors are the pages' own
  "News": [["tab:news"], "news", "#b0304f"], "City": [["tab:city"], "landmark", "#5c6bc0"], "Schools": [["tab:schools"], "school", "#d9a400"],
  "Food & Drink": [["tab:food"], "utensils", "#d64b3a"], "Entertainment": [["tab:fun"], "film", "#11a0c4"], "Jobs": [["tab:jobs"], "briefcase", "#9c5cd4"],
  "Local news": [["tab:news"], "news", "#b0304f"],
  "News radar": [["tab:news"], "news", "#b0304f"], "Newsrooms": [["tab:news"], "news", "#b0304f"],  // the About This Site radar (Dec. 26, 2026)
  // The Site Is Alive (Dec. 27, 2026): why the page moves
  "Rearranging": [["alive"], "heart", "#d64b3a"], "Site Is Alive": [["alive"], "heart", "#d64b3a"], "Day themes": [["alive"], "heart", "#d64b3a"], "Marketing Monday": [["alive"], "heart", "#d64b3a"], "Town Hall Tuesday": [["alive"], "heart", "#d64b3a"], "Work Wednesday": [["alive"], "heart", "#d64b3a"], "Getting Around Thursday": [["alive"], "heart", "#d64b3a"], "Friday Night Out": [["alive"], "heart", "#d64b3a"], "Why Home changes": [["alive"], "heart", "#d64b3a"], "Right Now": [["alive"], "heart", "#d64b3a"],
  "Heartbeat": [["alive"], "heart", "#d64b3a"], "Emergency banner": [["alive", "weather"], "heart", "#c8102e"], "How often data updates": [["freshness"], "heart", "#d64b3a"],
  // the Accessibility page (Dec. 27, 2026) and Privacy, plain pages of their own
  "Accessibility": [["url:/accessibility/"], "accessible", "#2a6fb0"], "Readability": [["url:/accessibility/"], "accessible", "#2a6fb0"], "Plain language": [["url:/accessibility/"], "accessible", "#2a6fb0"], "Screen reader": [["url:/accessibility/"], "accessible", "#2a6fb0"],
  "ADA (website)": [["url:/accessibility/"], "accessible", "#2a6fb0"], "Privacy": [["url:/privacy/"], "about", "#52514e"], "Cookies": [["url:/privacy/"], "about", "#52514e"],
  // Works Cited (Dec. 26, 2026): the words a student or researcher looks for
  "Works Cited": [["about"], "book", "#5c6bc0"], "Bibliography": [["about"], "book", "#5c6bc0"], "Citations": [["about"], "book", "#5c6bc0"],
  "Sources": [["about"], "book", "#5c6bc0"], "MLA, APA, Chicago": [["about"], "book", "#5c6bc0"],
  "Data freshness": [["freshness"], "gauge", "#11a0c4"], "Last updated": [["freshness"], "gauge", "#11a0c4"], "Overdue data": [["freshness"], "gauge", "#11a0c4"],
};
/** With clusters on (html.clusters) the tabs are pages: "Food & Drink page", the cluster's own short names
 *  (Transit, Shop), and a tap goes through clusters.js ("cl-go"), which puts the page's heading over it. */
const clusters = () => document.documentElement.classList.contains("clusters");
const PAGE_NAMES = { transportation: "Transit", shopping: "Shop" };
const URL_PAGES = { "/accessibility/": "Accessibility page", "/privacy/": "Privacy page" };
const pageName = (t) => PAGE_NAMES[t.id] || t.name;

export function renderIndex() {
  const body = document.getElementById("index-body");
  const wins = windowList().filter((w) => w.id !== "index" && document.getElementById(w.id)), byId = new Map(wins.map((w) => [w.id, w]));
  /** A word's destination: a widget, or a whole tab ("tab:food"), named on the right as "Food & Drink tab". */
  const dest = (id) => {
    if (id.startsWith("url:")) return { id, href: id.slice(4), title: URL_PAGES[id.slice(4)] || "Page" }; // a plain page of its own (Accessibility, Privacy)
    if (id === "page:today") return clusters() ? { id, href: "/?page=today", title: "Today page" } : null;
    if (!id.startsWith("tab:")) return byId.get(id);
    const t = tabById(id.slice(4));
    return t && { id, tab: t.id, href: `/${t.slug ? `${t.slug}/` : ""}`, title: clusters() ? `${pageName(t)} page` : `${t.name} tab` };
  };
  const terms = Object.entries(TERMS).map(([title, [ids, icon, color]]) => ({ term: true, title, icon, color, see: ids.map(dest).filter(Boolean) })).filter((t) => t.see.length);
  const list = [...wins, ...terms].sort((a, b) => key(a.title).localeCompare(key(b.title), "en", { sensitivity: "base" }));
  const open = (id) => (e) => {
    if (id.startsWith("url:")) return; // an ordinary link: the browser goes there
    e.preventDefault();
    if (!/^(tab|page):/.test(id)) return openWindow(id, null, { via: "index" });
    closeWindow({ animate: false, pop: false });
    if (clusters()) document.dispatchEvent(new CustomEvent("cl-go", { detail: id.slice(id.indexOf(":") + 1) }));
    else setTab(id.slice(4));
    window.scrollTo(0, 0);
  };
  const groups = new Map();
  for (const w of list) { const L = letterOf(w.title); if (!groups.has(L)) groups.set(L, []); groups.get(L).push(w); }
  /** Scroll the window's own body so the letter lands just under the sticky strip. */
  // Old iPhones (the owner's SE, Dec. 26, 2026: "the A–Z letters don't always jump to their letter"): a tap while the list is
  // still gliding only stops the glide and never becomes a click, so the jump also goes on a still touch's end; scrollTop
  // rather than scrollBy({…}), which older Safari doesn't take; the page itself when no box inside scrolls.
  const jump = (L) => {
    const el = document.getElementById(`ix-${L}`), strip = el?.closest(".ix")?.querySelector(".ix-strip");
    let box = el?.parentElement; while (box && box !== document.body && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement;
    if (!el) return;
    if (!box || box === document.body || box === document.documentElement) box = document.scrollingElement || document.documentElement;
    box.style.scrollBehavior = "auto";
    box.scrollTop += el.getBoundingClientRect().top - (strip ? strip.getBoundingClientRect().bottom : 0) - 4;
  };
  let touch = null, touched = 0;
  const go = (L) => ({
    onclick: (e) => { e.preventDefault(); if (Date.now() - touched > 600) jump(L); },
    ontouchstart: (e) => { const t = e.touches[0]; touch = { x: t.clientX, y: t.clientY }; },
    ontouchend: (e) => {
      const t = e.changedTouches[0];
      if (touch && Math.abs(t.clientX - touch.x) < 10 && Math.abs(t.clientY - touch.y) < 10) { touched = Date.now(); jump(L); }
      touch = null;
    },
  });
  fill(body, h("div", { class: "ix" },
    h("nav", { class: "ix-strip", "aria-label": "Jump to a letter" }, ABC.filter((L) => L !== "#" || groups.has("#")).map((L) =>
      groups.has(L) ? h("button", { type: "button", ...go(L), "aria-label": `Jump to ${L === "#" ? "numbers" : L}` }, L) : h("span", { "aria-hidden": "true" }, L))),
    h("p", { class: "tile-meta ix-count" }, `${wins.length} widgets, A to Z, and ${terms.length} everyday words that point to them.`),
    ...ABC.filter((L) => groups.has(L)).map((L) => [L, groups.get(L)]).map(([L, ws]) => h("div", { class: "ix-letter", id: `ix-${L}` },
      h("h3", { class: "ix-big" }, L),
      h("ul", { class: "ix-list", role: "list" }, ws.flatMap((w) => w.term
        ? w.see.map((x) => h("li", {}, // a word goes straight to its widget, one line for each (the widget's name on the right)
            h("a", { href: x.href || `#${x.id}`, class: "ix-item ix-term", onclick: open(x.id) },
              chip(w.icon, w.color), h("span", { class: "ix-name ix-term-name" }, w.title),
              h("span", { class: "ix-dots", "aria-hidden": "true" }), h("span", { class: "ix-tab ix-to" }, x.title))))
        : h("li", {},
        h("a", { href: `#${w.id}`, class: "ix-item", onclick: open(w.id) },
          chip(w.icon, w.color, w.ink),
          h("span", { class: "ix-name" }, w.title),
          h("span", { class: "ix-dots", "aria-hidden": "true" }),
          h("span", { class: "ix-tab" }, ((t) => !t ? "" : clusters() ? pageName(t) : t.short || t.name)(tabById(categoryOf(w.id))))))))))));
}
