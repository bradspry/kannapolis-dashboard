// OS-style shell: folder tabs of home-screen tiles, and windows. Each window hosts one widget <section>,
// rendered on first open and again after theme/width changes. Every tab has its own layout: Edit mode
// adds, removes, resizes and reorders that tab's tiles; layouts are saved per browser (per tab), or for
// everyone via "Save as default" (./serve.sh only), which saves all tabs.
// Home shows every widget unless removed (new widgets appear there by themselves); the other tabs show
// only the widgets put on them.
import { nudged } from "./nudge.js";
import { fitSoon } from "./fit.js";
import { h, fixedDates, fixDatesIn, pageBackground } from "./ui.js";
import { shareBar } from "./share.js";
import { trackWidget, trackTab, watchSeen } from "./analytics.js";
import { icon } from "./icons.js";
import { enableDrag, moveBy } from "./drag.js";
import { TABS, defaultMembers, categoryOf, tabById, DEFAULT_PINNED, tabFromUrl } from "./tabs.js";
import { BASE, STORIES, freshWidgets } from "./pulse.js";
import { playBtn } from "./sections/marlowe.js";

const KEY = "kdash-home-layout";          // Home tab: { order: [tile ids], hidden: [tile ids], sizes, spacers }
const keyFor = (t) => (t === "home" ? KEY : `kdash-tab-${t}`); // other tabs: same shape; order = the tab's widgets
const OLD_HIDDEN_KEY = "kdash-hidden-widgets";
let hidden = new Set();
let order = null;                         // full tile order, or null = default
let sizes = {};                           // tile id -> "s" | "m" | "l" | "xl"
let pinned = null;                        // the widget pinned to this tab's top-right corner, if any
let spacers = [];                         // ids of blank-space tiles ("space-…")
export const SIZES = [["s", "Small"], ["m", "Medium"], ["l", "Large"], ["xl", "Extra large"]];
let tab = "home";                         // the open folder tab
let siteDefaults = {};                    // tab id -> layout, from data/manual/home_layout.json
const windows = new Map();   // id -> { title, sub, icon, color, render }
const rendered = new Set();  // windows rendered at the current theme/width
let openId = null, openerTile = null, pushed = false;
let tileDefs = [];           // [{ id, opens, size, build }]
let pulseFn = null;          // () => { tileId: { score, reason } } (pulse.js)
let pagesByTab = {};         // tab id -> () => element: a tab drawn as its own page in Smart mode (News: the front page)
let countdownFn = null;     // () => [{ icon, label, date, opens }]: Home's countdown strip (pulse.js countdowns)
let quietFn = null;          // (tab) => { text, opens } or null: what "Right now" says when nothing is timely (pulse.js quiet)
const OPENS_KEY = "kdash-opens";      // window id -> times this browser opened it ("Right now" favors these)
const modeKey = (t) => `kdash-mode-${t}`; // per tab with a story: "mine" = the saved layout; otherwise Smart (arranged by the moment)
let dialog, winBody, winTitle, winSub, winIcon;

const phone = () => window.matchMedia?.("(max-width: 720px)").matches;
/** The owner's local preview (./serve.sh on localhost or the LAN, or the built file opened directly), the same rule
 *  the Google Analytics snippet uses. Only there: the Edit button and the Smart | Mine switch. The published
 *  site (GitHub Pages) is always Smart. */
export const LOCAL = !location.protocol.startsWith("http") || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|\.local$/.test(location.hostname);
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
function readLocal(t = tab) {
  if (!LOCAL) return null; // published site: everyone sees the site's default layouts (no Edit there to change or reset one)
  try {
    const v = JSON.parse(localStorage.getItem(keyFor(t)) || "null");
    if (v) return v;
    if (t !== "home") return null;
    const old = JSON.parse(localStorage.getItem(OLD_HIDDEN_KEY) || "null"); // earlier versions
    return old ? { order: null, hidden: old } : null;
  } catch { return null; }
}
/** A tab nobody has arranged: its starting widgets (Home: everything). */
const allTileIds = () => (typeof tileDefs === "function" ? tileDefs() : tileDefs).map((d) => d.id);
const builtin = (t) => (t === "home" ? null : { order: defaultMembers(t, allTileIds()), hidden: [], sizes: {}, spacers: [], pinned: DEFAULT_PINNED[t] || null });
const effective = (t) => readLocal(t) || siteDefaults[t] || builtin(t);
const auto = () => tab === "home"; // widgets not in the saved order still show (new ones)
function applyLayout(l) {
  order = l?.order || null; hidden = new Set(l?.hidden || []); sizes = { ...(l?.sizes || {}) };
  spacers = (l?.spacers || []).filter((id) => /^space-[a-z0-9]{1,20}$/.test(id));
  pinned = typeof l?.pinned === "string" ? l.pinned : null;
}
function loadHidden() { applyLayout(effective(tab)); }
function saveHidden() {
  try {
    localStorage.setItem(keyFor(tab), JSON.stringify({ order, hidden: [...hidden], sizes, spacers, pinned }));
    if (tab === "home") localStorage.removeItem(OLD_HIDDEN_KEY);
  } catch { /* private mode: lasts for this visit */ }
}
const isDefaultLayout = () => !readLocal();

/** This tab's tile defs in the saved order. On Home, widgets added since the save go at the bottom. */
function ordered(defs) {
  if (!order) return auto() ? defs.filter((d) => d.home !== false) : [];
  const idx = new Map(order.map((id, i) => [id, i]));
  return [...defs.filter((d) => idx.has(d.id)).sort((a, b) => idx.get(a.id) - idx.get(b.id)),
    ...(auto() ? defs.filter((d) => !idx.has(d.id) && d.home !== false && d.home !== "timely") : [])]; // home: false = added to Home only by hand; "timely" = shown by Smart only while timely
}

/** Take a widget off this tab (Home: hide it, so it doesn't come back as "new"). */
function removeTile(id, name) {
  if (auto()) hidden.add(id);
  else { order = ordered(currentDefs).map((d) => d.id).filter((x) => x !== id); delete sizes[id]; }
  saveHidden();
  renderHome();
  announce(`${name} removed from ${tabById(tab).name}.`);
}

/** Add a widget to the bottom of this tab. */
function restore(id, name) {
  hidden.delete(id);
  order = [...ordered(currentDefs).map((d) => d.id).filter((x) => x !== id), id];
  saveHidden();
  renderHome();
  const el = document.querySelector(`[data-tile="${id}"]`);
  el?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
  announce(`${name} added to the bottom of ${tabById(tab).name}.`);
}
let currentDefs = [];
/** Called after a drag: visible tiles' new order. Hidden tiles keep their slots. */
function commitOrder(visibleIds) {
  const full = ordered(currentDefs).map((d) => d.id);
  const vis = new Set(visibleIds);
  let k = 0;
  order = full.map((id) => (vis.has(id) ? visibleIds[k++] : id));
  saveHidden();
  syncEditBar();
}

export function chip(name, color, ink) {
  const el = h("span", { class: "chip-icon" }, icon(name, 18));
  el.style.setProperty("--chip", color); // custom properties need setProperty
  if (ink) el.style.color = ink; // dark icon on a light chip (school-bus yellow)
  return el;
}

/** Register a window. `render` fills its <section>. */
export function defineWindow(id, def) { windows.set(id, def); }

/** Every registered window, for the Index: [{ id, title, icon, color, ... }]. */
export function windowList() { return [...windows].map(([id, w]) => ({ id, ...w })); }

/** Register the timeliness scorer (pulse.js): () => { tileId: { score, reason } }. */
/** A tab drawn as a page of its own in Smart mode instead of tiles (Mine and Edit still show its tiles). */
export function definePage(tabId, fn) { pagesByTab[tabId] = fn; }
let relatedFn = null; // the cluster a window belongs to, for the footer under a shared window (clusters.js)
export function defineRelated(fn) { relatedFn = fn; }
export function definePulse(fn, quiet = null, countdown = null) { pulseFn = fn; quietFn = quiet; countdownFn = countdown; }
/** { tileId: { score, reason } } for what's timely now (pulse.js), for Clusters' rising and growing tiles. */
export function timelyNow() { try { return pulseFn?.() || {}; } catch { return {}; } }
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
const storied = () => !!pulseFn && !!STORIES[tab]; // this tab has a Smart story (pulse.js STORIES)
// "Mine" (your own saved arrangement) is off for now (Dec. 9, 2026: "no more 'mine' arrangement for now"): every
// tab is Smart, published and local. Edit still shows the saved layout, for "Save as default". To bring it back,
// restore: LOCAL && readJSON(modeKey(tab), null) === "mine", and the Arranged switch below.
const mineMode = () => false;
/** Smart: Home arranged and sized by the moment. Mine: the saved layout. Edit mode always shows Mine. */
const smart = () => storied() && !mineMode() && !document.body.classList.contains("editing");
function setMode(mode) {
  try { mode === "mine" ? localStorage.setItem(modeKey(tab), JSON.stringify("mine")) : localStorage.removeItem(modeKey(tab)); } catch { /* private mode */ }
  renderHome();
  announce(mode === "mine" ? `${tabById(tab).name} shows your own layout.` : `${tabById(tab).name} is arranged for right now.`);
}
function countOpen(id) {
  const o = readJSON(OPENS_KEY, {});
  o[id] = (o[id] || 0) + 1;
  try { localStorage.setItem(OPENS_KEY, JSON.stringify(o)); } catch { /* private mode */ }
}

/** Register home tiles in order. build() returns the tile's inner content. */
export function defineTiles(defs) { tileDefs = defs; }
/** Every widget's tile definition, and one tile built at a size: for Home's clusters (clusters.js) and the layout prototypes. */
export const tileDefList = () => (typeof tileDefs === "function" ? tileDefs() : tileDefs || []).filter(Boolean);
export const buildTile = (t, size) => makeTile(t, size);
/** The current tab's story as the tab draws it (each widget with its chapter, size and timely reason): for the cluster
 *  pages (clusters.js chapterPage), so a page keeps the tab's own sizes, order and shows. Empty before the first draw. */
export const storyRows = () => (currentDefs?.length ? rank(ordered(currentDefs)) : []);

// ---------- home screen ----------
export function renderHome() {
  if (document.body.classList.contains("card-mode")) return; // a share-card picture: only the one widget (cardMode)
  const home = document.getElementById("home");
  const tray = document.getElementById("hidden-tray");
  const tiles = [];
  currentDefs = [...(typeof tileDefs === "function" ? tileDefs() : tileDefs),
    ...spacers.map((id) => ({ id, spacer: true, size: "s", label: "Blank space", build: () => h("span", { class: "spacer-label" }, "Blank space") }))];
  const defs = ordered(currentDefs);
  const homeSizes = tab === "home" ? {} : (effective("home")?.sizes || {}); // a widget new to a tab starts at its Home size
  const okSize = (s) => SIZES.some(([k]) => k === s);
  const ranked = rank(defs);
  const why = new Map(ranked.filter((r) => r.reason).map((r) => [r.t.id, r.reason]));
  const page = smart() && pagesByTab[tab];
  home.classList.toggle("page-mode", !!page);
  if (page) {
    let el = null;
    try { el = page(); } catch (e) { console.warn("page", e); }
    if (el) tiles.push(el);
  } else if (smart()) {
    // Smart: every widget placed and sized by how much it matters right now.
    // Smart: the story, chapter by chapter, each its own grid with a heading.
    let cur = null;
    for (const r of ranked) {
      if (!cur || cur.ch.index !== r.chapter.index) {
        const top = ranked.filter((x) => x.chapter.index === r.chapter.index && x.reason && x.timely >= 30).sort((a, b) => b.timely - a.timely)[0];
        const grid = h("div", { class: "home-grid chapter-grid" });
        const cat = categoryOf(ranked.find((x) => x.chapter.index === r.chapter.index && !x.t.spacer)?.t.id || "");
        tiles.push(h("section", { class: "chapter", "aria-label": r.chapter.name },
          h("header", { class: "chapter-head" }, h("span", { class: `chapter-dot ear-${cat}`, "aria-hidden": "true" }),
            h("h2", { class: "chapter-name" }, r.chapter.name), top // a timely reason opens its widget, like the Right now items; otherwise the chapter's blurb
              ? h("button", { type: "button", class: "chapter-lede linked", onclick: () => openWindow(top.t.opens, document.querySelector(`[data-tile="${top.t.id}"]`)) }, top.reason)
              : h("span", { class: "chapter-lede" }, r.chapter.blurb),
            r.chapter.left && r.chapter.tab && r.chapter.tab !== tab ? h("button", { type: "button", class: "chapter-more", onclick: () => { setTab(r.chapter.tab); window.scrollTo({ top: 0 }); } }, `More in ${tabById(r.chapter.tab).name} ›`) : null), grid));
        cur = { ch: r.chapter, grid };
      }
      const tile = makeTile(r.t, r.size, r.reason, r.joined, r.fresh); // a widget that came along with a timely chapter is lit like the rest
      if (tile) cur.grid.append(tile);
    }
  } else {
    const fresh = freshWidgets(); // the "New" tab on the saved layout too (shown in Edit now that "Mine" is off)
    for (const t of defs) {
      if (hidden.has(t.id)) continue;
      let size = okSize(sizes[t.id]) ? sizes[t.id] : okSize(homeSizes[t.id]) ? homeSizes[t.id] : (t.size || "s");
      if (size === "xl" && phone()) size = "l"; // a phone grid is only 2 tiles wide
      const tile = makeTile(t, size, why.get(t.id), false, fresh.has(t.id));
      if (tile) tiles.push(tile);
    }
  }
  const editing = document.body.classList.contains("editing");
  if (!tiles.length) {
    tiles.push(h("div", { class: "tab-empty" }, h("b", {}, `Nothing in ${tabById(tab).name} yet.`), " ",
      editing ? "Add widgets from the list below." : h("span", {}, "Tap ", h("b", {}, "Edit"), " to add any widget to this tab.")));
  }
  // A pinned widget goes first, and CSS holds it in the top-right corner (.pinned); the rest flow around it.
  const pi = smart() ? -1 : tiles.findIndex((el) => el.classList?.contains("pinned"));
  if (pi > 0) tiles.unshift(...tiles.splice(pi, 1));
  home.replaceChildren(...tiles);
  fitSoon(home); // long lists drop rows from the end rather than run out the bottom (fit.js)
  home.classList.toggle("smart", smart());
  renderBrief(ranked);
  // "Add a widget": every widget not on this tab, grouped by subject.
  const shown = new Set(defs.filter((t) => !hidden.has(t.id)).map((t) => t.id));
  const off = currentDefs.filter((t) => !t.spacer && !shown.has(t.id));
  tray.hidden = !off.length || !editing;
  syncEditBar();
  const nameOf = (t) => t.label || windows.get(t.opens)?.title || t.id;
  const groups = TABS.map((g) => ({ g, list: off.filter((t) => categoryOf(t.id) === g.id) })).filter((x) => x.list.length);
  tray.replaceChildren(
    h("div", { class: "tray-label" }, `Add a widget to ${tabById(tab).name}`),
    ...groups.map(({ g, list }) => h("div", { class: "tray-group" },
      h("span", { class: `tray-group-name ear-${g.id}` }, g.id === "home" ? "General" : g.name),
      ...list.sort((a, b) => nameOf(a).localeCompare(nameOf(b))).map((t) => h("button", { class: "tray-chip", type: "button",
        onclick: () => restore(t.id, nameOf(t)) }, icon("plus", 14), nameOf(t))))));
}

/** Widgets off screen get .offscreen, which pauses their animations (style.css): no frames spent on what nobody sees.
 *  Their images also load lazily and decode off the main thread. */
const offscreenIO = typeof IntersectionObserver === "function"
  ? new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("offscreen", !e.isIntersecting)), { rootMargin: "120px 0px" }) : null;
function watchOffscreen(tile) {
  offscreenIO?.observe(tile);
  tile.querySelectorAll("img").forEach((img) => { if (!img.hasAttribute("decoding")) img.decoding = "async"; });
  return tile;
}

/** One tile: the widget's content plus its open button and Edit-mode controls. Null if it has nothing to show. */
function makeTile(t, size, note = null, lit = false, isNew = false) {
  let content;
  try { content = t.build(size); } catch (e) { console.error(`tile ${t.id}`, e); return null; }
  if (!content) return null;
  const w = windows.get(t.opens);
  const name = t.label || w?.title || t.id;
  const isPinned = pinned === t.id;
  const tile = h("article", { class: `tile-w size-${size}${t.kind ? ` kind-${t.kind}` : ""}${t.spacer ? " spacer" : ""}${isPinned ? " pinned" : ""}${note || lit ? " timely" : ""}`, "data-tile": t.id, "data-opens": t.opens, "data-size": size },
    t.spacer ? null : h("button", { class: "tile-open", type: "button", "aria-haspopup": "dialog", title: note || null,
      "aria-label": `Open ${w?.title || t.opens}${t.label ? `: ${t.label}` : ""}${note ? `. Right now: ${note}` : ""}`,
      onclick: (e) => openWindow(t.opens, e.currentTarget.closest(".tile-w")) }),
    // the colored tab; in a widget's first week (pulse.js NEW_WIDGETS) it grows to read "New" (Dec. 9, 2026)
    t.spacer ? null : h("span", { class: `tile-ear ear-${categoryOf(t.id)}${isNew ? " ear-new" : ""}`, "aria-hidden": "true" }, isNew ? "New" : null),
    content,
    h("button", { class: "tile-top", type: "button", title: "Move to top", "aria-label": `Move the ${t.label || w?.title} widget to the top`,
      onclick: (e) => {
        const el = e.currentTarget.closest(".tile-w");
        if (el === el.parentElement.firstElementChild) { announce(`${t.label || w?.title} is already at the top.`); return; }
        moveBy(el, -999, (ids) => {
          commitOrder(ids);
          announce(`${t.label || w?.title} moved to the top.`);
          window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
        });
      } }, icon("toTop", 16)),
    t.spacer ? null : h("button", { class: "tile-pin", type: "button", "aria-pressed": String(isPinned),
      title: isPinned ? "Unpin" : "Pin to the top-right corner",
      "aria-label": isPinned ? `Unpin the ${name} widget` : `Pin the ${name} widget to the top-right corner of ${tabById(tab).name}`,
      onclick: () => togglePin(t.id, name) }, icon("pin", 16)),
    h("button", { class: "tile-grip", type: "button", "aria-label": `Move the ${t.label || w?.title} widget. Use arrow keys, or drag.`,
      onkeydown: (e) => {
        const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
        if (!step) return;
        e.preventDefault();
        moveBy(e.currentTarget.closest(".tile-w"), step, (ids, pos) => {
          commitOrder(ids);
          announce(`${t.label || w?.title} moved to position ${pos} of ${ids.length}`);
        });
      } }, icon("grip", 16)),
    h("div", { class: "size-picker", role: "group", "aria-label": `Size of the ${name} widget` },
      SIZES.map(([k, label]) => h("button", { type: "button", class: `size-opt opt-${k}`, "aria-pressed": String(k === size), title: label,
        "aria-label": `${label}`, onclick: () => setSize(t.id, k, name) }, k.toUpperCase()))),
    h("button", { class: "tile-remove", type: "button", "aria-label": t.spacer ? "Delete this blank space" : `Remove the ${name} widget from ${tabById(tab).name}`,
      onclick: () => (t.spacer ? removeSpacer(t.id) : removeTile(t.id, name)) }, icon("minus", 14)));
  for (const [k, v] of Object.entries(t.vars || {})) tile.style.setProperty(k, v); // e.g. an employer's --brand color
  if (!t.spacer) watchSeen(tile, { id: t.opens, tab, size, timely: !!(note || lit) }); // a showing, to measure opens against
  return watchOffscreen(tile);
}

/** Home's widgets ranked for this moment. Score = timely (pulse.js rules) + everyday usefulness (BASE) + a
 *  little for widgets this browser opens often + a little for an early place in the saved layout. A widget
 *  taken off Home only comes back for something timely. Chapters, sizes and placement: story(). Returns [{ t, score, size, reason, chapter }]. */
function rank(defs) {
  if (!storied()) return [];
  let timely = {};
  try { timely = pulseFn() || {}; } catch (e) { console.warn("pulse", e); }
  const opens = readJSON(OPENS_KEY, {});
  const saved = ordered(currentDefs).map((d) => d.id), at = new Map(saved.map((id, i) => [id, i]));
  // Home: every widget (new ones too). Other tabs: the tab's own widgets plus every widget in its story.
  const inStory = new Set(STORIES[tab].flatMap((c) => c.ids));
  // home: false never joins Home on its own; home: "timely" (job widgets) joins only while it's timely (new openings this week).
  const everyJob = tab === "home" && storyToday("home").some((c) => c.allJobs); // Work Wednesday: every employer may compete for its slots
  // The day's theme (Town Hall Tuesday, Getting Around Thursday, Friday Night Out...) brings its own widgets to Home,
  // even ones Home doesn't usually carry (Dec. 7, 2026).
  const themed = tab === "home" ? new Set(storyToday("home").filter((c) => c.leads === true).flatMap((c) => c.ids)) : new Set();
  // A chapter's `guest`: one widget from its list that Home doesn't usually carry, a different one each day (Getting
  // Around: Rider, the airport, City roads...). It joins like a theme's widgets do.
  if (tab === "home") {
    // A `rotate` chapter's widgets all take turns, even ones not in Home's saved layout (3 Jems), but not ones the
    // site keeps off Home
    for (const c of storyToday("home").filter((c) => c.rotate)) c.ids.forEach((id) => { if (!(siteDefaults.home?.hidden || []).includes(id)) themed.add(id); });
    const dayNo = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 1)) / 864e5);
    for (const c of storyToday("home").filter((c) => c.guest)) {
      const away = c.ids.filter((id) => (siteDefaults.home?.hidden || []).includes(id) && currentDefs.some((t) => t.id === id));
      for (let k = 0; k < Math.min(c.guest, away.length); k++) themed.add(away[(dayNo + k) % away.length]);
    }
  }
  // New widgets (pulse.js NEW_WIDGETS) join Home for their first week, like a theme's, in their own chapter
  // (the "New" tab shows on every tab; only Home brings a new widget in on its own: Dec. 9, 2026)
  const fresh = freshWidgets();
  if (tab === "home") for (const id of fresh) themed.add(id); // even over the site's "not on Home" list, as a theme does; a visitor's own hiding still wins
  const onHome = (t) => (t.home === "timely" ? everyJob || (timely[t.id]?.score || 0) >= 30 : t.home !== false);
  const pool = currentDefs.filter((t) => !t.spacer && (tab === "home" ? onHome(t) || at.has(t.id) || themed.has(t.id) : at.has(t.id) || inStory.has(t.id)));
  const list = pool.map((t) => {
    const p = timely[t.id], n = opens[t.opens] || 0;
    const used = n ? Math.min(22, 7 * Math.log2(1 + n)) : 0;
    const place = at.has(t.id) ? 10 * (1 - at.get(t.id) / Math.max(1, saved.length)) : 0;
    // the theme overrides the site's default "not on Home" list, but not a widget the visitor hid themselves
    const theme = themed.has(t.id), siteHidden = theme && (siteDefaults.home?.hidden || []).includes(t.id);
    const off = tab === "home" ? (hidden.has(t.id) && !siteHidden) || (!at.has(t.id) && !(everyJob && t.home === "timely") && !theme && !(p?.help && p.score >= 30)) : false; // Work Wednesday: every employer competes; `help` (food help today) joins Home when it has something to say
    const isNew = fresh.has(t.id);
    const reason = p?.score >= 30 ? p.reason : isNew ? "New on Kannapolis Talk" : used >= 14 ? "You open this often" : null;
    // a new widget leans toward a bigger slot (+15), not enough to lead the page on its own
    return { t, reason, timely: p?.score || 0, xlNow: !!p?.xl, urgent: !!p?.urgent, night: !!p?.night, own: !!p?.own, help: !!p?.help, play: p?.score >= 30 ? p.play || null : null, fresh: isNew, off, score: (p?.score || 0) + (BASE[t.id] ?? 10) + used + place + (isNew ? 15 : 0) };
  }).filter((r) => !r.off || r.timely >= 50).sort((a, b) => b.score - a.score);
  // Blank spaces you put on Home become deliberate pauses in the Smart layout too.
  return story(list, currentDefs.filter((t) => t.spacer).map((t) => ({ t, size: "s", reason: null, timely: 0 })));
}

const PHI = (1 + Math.sqrt(5)) / 2;
/** Band templates for a 4-column grid. Each fills whole rows (no holes): sizes in left-hand order, and the
 *  order to place them when the band's big tile goes on the right. */
const BANDS = {
  X: { sizes: ["xl"], right: [0] },
  B1: { sizes: ["l", "l"], right: [0, 1] },                  // opening spread
  B2: { sizes: ["l", "m", "s", "s"], right: [1, 0, 2, 3] },  // the golden band: one of each step, plus a pair
  B3: { sizes: ["l", "m", "m"], right: [1, 0, 2] },
  B4: { sizes: ["l", "s", "s", "s", "s"], right: [1, 2, 0, 3, 4] },
  R1: { sizes: ["m", "m"], right: [0, 1] },
  R2: { sizes: ["m", "s", "s"], right: [1, 2, 0] },
  M1: { sizes: ["m"], right: [0] },
};
const WEIGHT = { xl: 4, l: 3, m: 2, s: 1 };
/** Bands for a chapter of n widgets: one large feature (golden proportions: about 1 large : 1.6 medium : 2.6
 *  small), then rows. The lead chapter opens with two large tiles side by side. */
function bandsFor(n, lead) {
  const out = [];
  const rows = (k) => { while (k > 0) { if (k === 1) { out.push("M1"); k = 0; } else if (k === 2 || k === 4) { out.push("R1"); k -= 2; } else { out.push("R2"); k -= 3; } } };
  if (lead && n >= 2 && n !== 3) { out.push("B1"); rows(n - 2); return out; } // three: one feature + two mediums (below), no half-empty row
  while (n > 0) {
    if (n <= 2) { out.push(n === 1 ? "M1" : "R1"); n = 0; }
    else if (n === 3) { out.push("B3"); n = 0; }
    else if (n === 5) { out.push("B4"); n = 0; }
    else if (n === 6) { out.push("B2", "R1"); n = 0; }
    else if (n === 7) { out.push("B2", "R2"); n = 0; }
    else { out.push("B2"); n -= 4; }
  }
  return out;
}
/** Bands for a chapter that shows no small tiles (`noSmall`, e.g. Shopping): two large side by side, then rows of
 *  mediums; three is one large and two mediums. Different sizes, every tile with room for its content. */
/** Rows of medium and small tiles only, no large ones (a chapter's `noLarge`): a medium and two smalls per row, a pair
 *  of mediums or one medium to finish. */
function bandsRows(n) {
  const out = [];
  while (n > 0) { if (n === 1) { out.push("M1"); n = 0; } else if (n === 2 || n === 4) { out.push("R1"); n -= 2; } else { out.push("R2"); n -= 3; } }
  return out;
}

function bandsNoSmall(n) {
  if (n <= 1) return n ? ["M1"] : [];
  if (n === 3) return ["B3"];
  // Two large, then (for an odd count) one large beside two mediums so no tile sits alone, then pairs of mediums.
  const out = ["B1"];
  let k = n - 2;
  if (k % 2) { out.push("B3"); k -= 3; }
  for (; k > 0; k -= 2) out.push("R1");
  return out;
}
/** A tab as a story: widgets grouped into the tab's chapters (pulse.js STORIES), the chapter with the most timely widget
 *  first and the rest in story order. Within a chapter the best-scored widgets take the biggest slots, and big
 *  tiles alternate left and right from band to band. A chapter with one widget shows it full width. Blank spaces
 *  become pauses at chapter ends, spread by the golden ratio (k·φ mod 1). Phones: a full-width medium or two
 *  per chapter, then pairs of smalls. Each item gets .size and .chapter. */
/** A chapter's widgets for today. `when`: only the widgets at least that timely, and none on a quiet day (`whole`:
 *  true, or a list of ids, brings the rest of that group along with a timely one). `cap`: at most that many, the
 *  timely ones first, then by score (`rotate`: the rest take turns, a new order each day). The pinned widget always
 *  stays, and so do a chapter's `always` widgets. Notes how many were left out (`left`) for the chapter's "More in <tab> ›". */
function trim(c, items, day) {
  const keep = (r) => r.t.id === pinned || r.timely >= c.when || r.fresh; // a new widget shows even on a quiet day
  let out = items;
  if (c.when != null) {
    const hot = items.filter(keep);
    const group = c.whole === true ? items.map((r) => r.t.id) : c.whole || [];
    const along = hot.some((r) => group.includes(r.t.id)) ? items.filter((r) => group.includes(r.t.id)) : [];
    // `joins`: widgets that come along whenever the chapter shows at all (Jobs & Economy's Unemployment).
    const joins = hot.length ? items.filter((r) => c.joins?.includes(r.t.id)) : [];
    out = items.filter((r) => hot.includes(r) || along.includes(r) || joins.includes(r)).map((r) => (joins.includes(r) ? { ...r, joined: true } : r));
  }
  // `speaksFor` ({ id: [ids] }): while that widget shows, it stands in for those (Schools: Winter Break for the three calendars)
  const spoken = Object.entries(c.speaksFor || {}).filter(([id]) => out.some((r) => r.t.id === id)).flatMap(([, ids]) => ids);
  if (spoken.length) { items = items.filter((r) => !spoken.includes(r.t.id)); out = out.filter((r) => !spoken.includes(r.t.id)); }
  if (c.cap && out.length > c.cap) {
    // A fresh shuffle each day: FNV-1a over the widget and the date, then mixed, so the order really changes day to day
    // (summing the date first barely moved it: the same few won most days; Dec. 8, 2026).
    const hash = (id) => { let x = 0x811c9dc5; for (const ch of `${id}|${day}`) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
      x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return (x ^ (x >>> 16)) >>> 0; };
    const timely = out.filter((r) => r.timely >= 30 || r.fresh || r.t.id === pinned || c.always?.includes(r.t.id)).sort((a, b) => b.score - a.score); // `always`: never rotated out (Home's Surcee Scents)
    const rest = out.filter((r) => !timely.includes(r)).sort((a, b) => (c.rotate ? hash(a.t.id) - hash(b.t.id) : b.score - a.score));
    const first = [...timely.filter((r) => r.fresh), ...timely.filter((r) => !r.fresh)]; // a new widget is never the one cut (Dec. 9, 2026)
    const kept = new Set([...first, ...rest].slice(0, c.strictCap ? c.cap : Math.max(c.cap, timely.length))); // strictCap: even timely ones past the cap wait their turn
    out = out.filter((r) => kept.has(r));
  }
  out.left = items.length - out.length;
  const shown = new Set(out.map((r) => r.t.id));
  const fill = (r) => { const i = c.fill?.indexOf(r.t.id) ?? -1; return i < 0 ? 99 : i; }; // a chapter's `fill`: its first choices for the hole
  out.spare = items.filter((r) => !shown.has(r.t.id) && !r.t.spacer).sort((a, b) => fill(a) - fill(b) || b.score - a.score); // to fill a hole (layout below)
  return out;
}

/** A tab's chapters as they are today: a chapter's `during` ({ from, to, ...changes }) swaps in another name, blurb or
 *  widget list for those dates; its `weekday` ({ 3: { ...changes } }) does the same on that day of the week (Home's
 *  Marketing Monday, Work Wednesday, and the weekend's Sights & Sounds, Eat & Drink, Shop Local). */
export function storyToday(tab, now = new Date()) { // exported for Clusters' lead-ins (what's inside each page)
  const day = now.toLocaleDateString("en-CA");
  return STORIES[tab].map((c) => {
    const on = c.during && day >= c.during.from && day <= c.during.to, wd = c.weekday?.[now.getDay()];
    if (c.dated) return { ...c, ...(c.dated(now) || { ids: [] }) }; // a chapter that depends on the day's data (Home's Parade Tomorrow); empty otherwise
    const d = on ? { ...c, ...c.during } : c;
    return wd && !(on && wd.notDuring) ? { ...d, ...wd } : d; // `notDuring`: the dated change wins (Cyber Monday over Marketing Monday)
  })
    .map((c, i) => [c, c.weekend ?? 100 + i]).sort((a, b) => a[1] - b[1]).map(([c]) => c); // `weekend` chapters (Saturday and Sunday) open the story, in that order
}

function story(list, blanks = []) {
  // A chapter's `during` ({ from, to, ...changes }) swaps in another name, blurb or widget list for those dates.
  const day = new Date().toLocaleDateString("en-CA");
  const chapters = storyToday(tab);
  // `claims`: that chapter takes its widgets from the chapters they usually sit in (Parade Tomorrow takes the parade from Sights & Sounds)
  const chOf = new Map([...chapters.filter((c) => !c.claims), ...chapters.filter((c) => c.claims)].flatMap((c) => c.ids.map((id) => [id, c])));
  const more = { id: "more", name: "More", blurb: "Everything else", ids: [], ...(tab === "home" ? { name: "Also Today", blurb: "", when: 30 } : {}) }, work = chapters.find((c) => c.id === "work") || more;
  const groups = new Map();
  // `nightOnly` (Tonight's Night Sky): in the daytime its widget goes to Also Today instead
  for (const r of list) { let c = chOf.get(r.t.id) || (r.t.id.startsWith("job-") ? work : more); if (c.nightOnly && !r.night) c = more; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(r); }
  const pos = (c) => (c === more ? chapters.length : chapters.indexOf(c));
  let chs = [...groups.entries()].map(([c, items]) => ({ c, items: trim(c, items, day) })).filter((ch) => ch.items.length).sort((a, b) => pos(a.c) - pos(b.c));
  // Timely-only chapters down to one widget each (City Hall's meetings, Safety's police) share one "Also Today"
  // chapter, side by side, where the first of them was, rather than each running alone across the page.
  const lone = chs.filter((ch) => ch.c.when != null && (ch.items.length === 1 || ch.c === more) && !ch.items.some((r) => r.night || r.own || ch.c.xl?.includes(r.t.id))); // the night sky, a council meeting day and an extra-large widget (Schools' Winter Break, alone in its chapter: Dec. 16, 2026) stand alone
  if (lone.length > 1) {
    const items = lone.flatMap((ch) => ch.items);
    const today = { c: { id: "today", name: "Also Today", blurb: "", ids: [], noSmall: true }, items: Object.assign(items, { left: 0 }) };
    const at = chs.indexOf(lone[0]);
    chs = chs.filter((ch) => !lone.includes(ch));
    chs.splice(at, 0, today);
  }
  // A chapter with a `leads` window (Home's shops over the holiday shopping weekend) opens the tab while it's on.
  const today = new Date().toLocaleDateString("en-CA");
  // An `event` chapter (Parade Tomorrow) opens above the day's theme, which follows it, and above the night sky.
  const event = chs.find((ch) => ch.c.event);
  const on = (ch) => !ch.c.event && ch.c.leads && (ch.c.leads === true || (today >= ch.c.leads.from && today <= ch.c.leads.to));
  // `top` with its `leads` dates (Home's Schools on the last day before winter break) outranks the day's theme
  // (Friday Night Out), and Friday Fill-Up doesn't go above it in the morning.
  const dated = chs.find((ch) => ch.c.top && on(ch));
  const featured = dated || chs.find(on);
  // A `stays` chapter keeps its place even when it's timely (City's Downtown & Parks: those widgets lead other tabs).
  // Anything urgent (a tornado watch, a council meeting live now) outranks a featured chapter.
  const urgent = chs.find((ch) => ch.items.some((r) => r.urgent));
  const night = chs.find((ch) => ch.items.some((r) => r.night)); // Tonight's Night Sky, sunset to dawn (pulse.js sky)
  const lead = urgent || event || night || featured || chs.filter((ch) => !ch.c.last && !ch.c.stays).reduce((best, ch) => (!best || ch.items[0].score > best.items[0].score ? ch : best), null);
  chs = lead ? [lead, ...chs.filter((ch) => ch !== lead)] : chs;
  // A chapter with `rises` (Home's News) moves up to just under the lead while one of its widgets is that timely.
  const rising = chs.filter((ch) => ch !== lead && ch.c.rises && !ch.c.stays && Math.max(...ch.items.map((r) => r.timely || 0)) >= ch.c.rises);
  if (rising.length) chs = [...chs.slice(0, lead ? 1 : 0), ...rising, ...chs.filter((ch) => ch !== lead && !rising.includes(ch))];
  if (featured && lead && lead !== featured) chs = [lead, featured, ...chs.filter((ch) => ch !== lead && ch !== featured)]; // the day's theme right under the night sky (or an urgent one), ahead of breaking news
  // A chapter with an `own` widget (City Council on meeting day): right under the lead, ahead of the day's theme
  const own = chs.find((ch) => ch !== lead && ch.items.some((r) => r.own));
  if (own && lead) chs = [lead, own, ...chs.filter((ch) => ch !== lead && ch !== own)];
  // `second`: a chapter that follows the day's theme (Friday Fill-Up under Friday Night Out)
  const second = chs.find((ch) => ch.c.second);
  // (`morning`: before noon it goes above the theme instead: Friday Fill-Up leads Friday mornings, Dec. 7, 2026)
  if (second) {
    const rest = chs.filter((ch) => ch !== second), anchor = rest.indexOf(featured || lead);
    const at = second.c.morning && new Date().getHours() < 12 && featured && !dated && anchor >= 0 ? anchor : anchor + 1;
    chs = [...rest.slice(0, at), second, ...rest.slice(at)];
  }
  chs = [...chs.filter((ch) => !ch.c.last), ...chs.filter((ch) => ch.c.last)]; // a `last` chapter (About This Site) closes the page
  // A chapter with a single widget keeps its heading; the widget takes the full width (below).
  // The tab's pinned widget (Jobs: School Bus Drivers) stays top-right: it joins the lead chapter, in a medium slot.
  const pinCh = chs.find((ch) => ch.items.some((r) => r.t.id === pinned));
  if (pinCh && chs.length) {
    const pin = pinCh.items.splice(pinCh.items.findIndex((r) => r.t.id === pinned), 1)[0];
    if (!pinCh.items.length) chs.splice(chs.indexOf(pinCh), 1);
    chs[0].items.push({ ...pin, pin: true, score: Infinity });
  }
  if (!phone()) blanks.forEach((b, k) => chs[Math.floor((((k + 1) * PHI) % 1) * chs.length)]?.items.push({ ...b, score: -1 }));
  const out = [];
  let right = false;
  chs.forEach((ch, ci) => {
    // a new widget (pulse.js NEW_WIDGETS) goes first in its chapter, in the biggest slot, on every tab (Dec. 9, 2026)
    const big = new Set(ch.c.big || []), small = new Set(ch.c.small || []), isBig = (r) => (r.fresh && !ch.c.fixed ? 2 : big.has(r.t.id) ? 1 : small.has(r.t.id) ? -1 : 0);
    const order = (r) => { const i = ch.c.ids.indexOf(r.t.id); return i < 0 ? 999 : i; };
    // `big` widgets first (the large slots), `small` ones last (the smallest); a `fixed` chapter keeps its own order (County, State, Federal: Cabarrus left, Rowan right),
    // a new widget too (Hometown Music: Kameron, George, then Joe; Dec. 24, 2026: "make joe last tile after kam and george")
    let items = ch.items.sort((a, b) => isBig(b) - isBig(a) || (ch.c.fixed ? order(a) - order(b) : 0) || b.score - a.score);
    const chapter = { ...ch.c, index: ci, left: ch.items.left || 0 };
    // A widget whose news is happening now (pulse.js `xl`: a crash on I-85) opens its chapter full width (large on a phone)
    const now1 = items.filter((r) => r.xlNow && !r.t.spacer);
    if (now1.length) { now1.forEach((r) => out.push({ ...r, size: phone() ? "l" : "xl", chapter })); items = items.filter((r) => !now1.includes(r)); if (!items.length) return; }
    if (phone()) {
      // `phoneTall` as a list (Home's Sights & Sounds): just those get two rows, for their animations; the rest are sized as if alone
      const tall = Array.isArray(ch.c.phoneTall) ? ch.c.phoneTall : null;
      if (tall) { items.filter((r) => tall.includes(r.t.id)).forEach((r) => out.push({ ...r, size: "l", chapter })); items = items.filter((r) => !tall.includes(r.t.id)); }
      const n = items.filter((r) => !r.t.spacer).length, big = n <= 2 ? n : n % 2 ? 1 : 2;
      // a `phoneTall` chapter's `big` widgets are lists of people: on a phone each gets two rows (large) to show them all
      items.filter((r) => !r.t.spacer).forEach((r, i) => out.push({ ...r, size: ch.c.phoneTall && !tall && isBig(r) > 0 ? "l" : i < big ? "m" : "s", chapter }));
      return;
    }
    // `allLarge`: every widget large, side by side in pairs; an odd one out (the first) runs full width on top
    const pinned1 = items.find((r) => r.pin);
    if (ch.c.allLarge && pinned1) { // with the tab's pinned widget: it's large too, top-right beside the first; an odd one out runs full width at the end
      const others = items.filter((r) => !r.t.spacer && r !== pinned1), real = [others[0], pinned1, ...others.slice(1)].filter(Boolean);
      real.forEach((r, i) => out.push({ ...r, size: real.length % 2 && i === real.length - 1 ? "xl" : "l", chapter })); return;
    }
    if (ch.c.allLarge) { const real = items.filter((r) => !r.t.spacer); real.forEach((r, i) => out.push({ ...r, size: real.length % 2 && i === 0 ? "xl" : "l", chapter })); return; }
    const wide = new Set(ch.c.xl || []);
    if (items.length && (items.every((r) => wide.has(r.t.id)) || items.filter((r) => !r.t.spacer).length === 1)) { items.forEach((r) => out.push({ ...r, size: phone() ? "m" : "xl", chapter })); return; }
    // Some of the chapter's widgets are `xl` (City Services: City Roads): each takes the full width after the others.
    const wides = items.filter((r) => wide.has(r.t.id));
    items = items.filter((r) => !wide.has(r.t.id));
    if (ch.c.xlFirst) { wides.forEach((r) => out.push({ ...r, size: "xl", chapter })); wides.length = 0; } // `xlFirst`: the full-width ones open the chapter (Schools: Winter Break)
    const hero = ci === 0 && items[0].timely >= 95 && !ch.c.noHero && !pinned1; // noHero: no full-width lead (Work Wednesday: more, smaller tiles)
    const bands = (k, lead) => (ch.c.noLarge ? bandsRows(k) : ch.c.noSmall ? bandsNoSmall(k) : bandsFor(k, lead)); // noLarge: medium and small only (Work Wednesday)
    const plan = () => {
      let nm = [...(hero ? ["X"] : []), ...bands(items.length - (hero ? 1 : 0), ci === 0 && !hero)];
      const larges = nm.reduce((n, x) => n + BANDS[x].sizes.filter((y) => y === "l").length, 0);
      if (larges < items.filter((r) => isBig(r) > 0).length && items.length - (hero ? 1 : 0) >= 2) // room for every `big` widget: open with two large
        nm = [...(hero ? ["X"] : []), "B1", ...bands(items.length - (hero ? 1 : 0) - 2, false)];
      return nm;
    };
    let names = plan();
    // A lone medium closing the chapter leaves half a row empty (Dec. 11, 2026: Schools' three calendars, a hole
    // at the bottom right): one of the chapter's widgets left out today joins it, in the empty half.
    if (names.length > 1 && names.at(-1) === "M1" && ch.items.spare?.length) {
      items.push(ch.items.spare[0]);
      chapter.left = Math.max(0, chapter.left - 1);
      names = plan();
    }
    // The pin takes a medium slot, or a large one when the tab's layout sizes it large (Shopping's Surcee Scents); top-right, so its band opens
    const pinSize = pinned1 && sizes[pinned1.t.id] === "l" ? "l" : "m";
    if (pinned1) { const i = names.findIndex((nm) => BANDS[nm].sizes.includes(pinSize)); if (i > 0) names.unshift(...names.splice(i, 1)); }
    const slots = names.flatMap((nm, b) => BANDS[nm].sizes.map((size, k) => ({ b, k, size })));
    const pinItem = items.find((r) => r.pin), pinSlot = pinItem && (slots.find((x) => x.size === pinSize) || slots.find((x) => x.size === "m") || slots.at(-1));
    if (pinSlot) pinSlot.r = pinItem;
    const rest = items.filter((r) => !r.pin);
    slots.filter((x) => x !== pinSlot).sort((x, y) => WEIGHT[y.size] - WEIGHT[x.size]).forEach((slot, i) => { slot.r = rest[i]; });
    names.forEach((nm, b) => {
      const band = slots.filter((x) => x.b === b);
      const order = right ? BANDS[nm].right : band.map((_, k) => k);
      order.forEach((k) => out.push({ ...band[k].r, size: band[k].size, chapter }));
      if (BANDS[nm].sizes.includes("l")) right = !right;
    });
    wides.forEach((r) => out.push({ ...r, size: "xl", chapter }));
  });
  return out;
}

let homeKey = "";
let nowItems = [];            // what Right now lists, kept for the "More in Kannapolis" footer (moreFooter)
let fromLink = false;         // this visit began at a shared link or bookmark (#widget)
const keyOf = (ranked) => (smart() ? "S" : "M") + ranked.map((r) => `${r.t.id}:${r.size}:${r.reason || ""}`).join("|");
/** Re-render Home when the moment has moved on (a new reason, or a new order in Smart). */
export function refreshNow() {
  if (!storied() || document.body.classList.contains("is-dragging") || document.body.classList.contains("editing")) return;
  // not while a council meeting plays live on Home: a redraw would restart the stream (councilmeeting.js livePlayer)
  if ([...document.querySelectorAll(".cm-live-player")].some((p) => p.isConnected && p.closest("#home") && +p.dataset.end > Date.now())) return;
  if (keyOf(rank(ordered(currentDefs))) !== homeKey) renderHome();
}

/** The briefing above Home: today's reasons in one line (each opens its widget), and Smart | Mine. */
function renderBrief(ranked) {
  homeKey = keyOf(ranked);
  const box = document.getElementById("now");
  if (!box) return;
  const show = storied() && !tabById(tab).noNow && !document.body.classList.contains("editing");
  box.hidden = !show;
  if (!show) { box.replaceChildren(); return; }
  let items = ranked.filter((r) => r.timely >= 30 && r.reason).sort((a, b) => b.urgent - a.urgent || b.timely - a.timely); // urgent first (a storm warning), then most timely, whatever its chapter
  // Hiring news shares one line outside the Jobs tab (Dec. 2, 2026: Work Wednesday mustn't fill Right now):
  // "Work Wednesday: 33 new openings at 5 employers this week", opening the Jobs tab, where the jobs is.
  const jobs = items.filter((r) => r.t.id.startsWith("job-"));
  if (tab !== "jobs" && jobs.length > 1) {
    const n = jobs.reduce((a, r) => a + (+(r.reason.match(/^(\d+) new/) || [])[1] || 0), 0), wed = new Date().getDay() === 3;
    const one = { ...jobs[0], goTab: "jobs", reason: `${wed ? "Work Wednesday: " : ""}${n ? `${n} new openings` : "New openings"} at ${jobs.length} employers this week` };
    items = items.filter((r) => !jobs.includes(r) || r === jobs[0]).map((r) => (r === jobs[0] ? one : r));
  }
  // Food help keeps a place (Dec. 8, 2026): the day's roundup or a pantry open now isn't crowded out by the day's events.
  // Up to two on a computer (a pantry open now and the day's roundup), one on a phone.
  const cap = phone() ? 3 : 5, helps = items.filter((r) => r.help).slice(0, phone() ? 1 : 2);
  const rest = items.filter((r) => !helps.includes(r)).slice(0, cap - helps.length);
  items = items.filter((r) => rest.includes(r) || helps.includes(r));
  nowItems = items;
  const hr = new Date().getHours(), part = hr < 5 ? "tonight" : hr < 12 ? "this morning" : hr < 17 ? "this afternoon" : "this evening";
  const seg = (mode, label) => h("button", { type: "button", class: "now-seg", "aria-pressed": String((mode === "mine") === mineMode()),
    onclick: () => setMode(mode) }, label);
  box.replaceChildren(
    h("div", { class: "now-bar" },
      h("h2", { class: "now-title" }, "Right now"),
      items.length ? h("ul", { class: "now-items", role: "list" }, items.map((r) => h("li", {},
        h("button", { type: "button", class: "now-item", onclick: () => (r.goTab ? setTab(r.goTab) : openWindow(r.t.opens, document.querySelector(`[data-tile="${r.t.id}"]`))) },
          h("span", { class: `now-dot ear-${categoryOf(r.t.id)}${r.t.id === "weather" && r.timely >= 95 ? " alert" : ""}`, "aria-hidden": "true" }), r.reason),
        r.play ? playBtn(r.play) : null))) // a ▶ beside it (an inductee's birthday: their song), outside the button
        : (() => { // a quiet moment: the tab's own suggestion if it has one (Shopping: what's for dinner), else the usual line
          let q = null;
          try { q = quietFn?.(tab); } catch (e) { console.warn("quiet", e); }
          return q && windows.has(q.opens)
            ? h("ul", { class: "now-items", role: "list" }, h("li", {}, h("button", { type: "button", class: "now-item", onclick: () => openWindow(q.opens, document.querySelector(`[data-tile="${q.opens}"]`)) },
              h("span", { class: `now-dot ear-${categoryOf(q.opens)}`, "aria-hidden": "true" }), q.text)))
            : h("p", { class: "now-quiet" }, `Nothing out of the ordinary ${part}.`);
        })(),
      tab === "jobs" ? rssLink() : null,
      null), // the Arranged: Smart | Mine switch, off for now (mineMode above)
    ...(tab === "home" ? [countdownStrip()].filter(Boolean) : [])); // replaceChildren would print a null as "null"
}

/** Home's countdown strip under Right now: "🎄 Christmas Parade 5 days", soonest first (Dec. 7, 2026). */
function countdownStrip() {
  let list = [];
  try { list = countdownFn?.() || []; } catch (e) { console.warn("countdowns", e); }
  if (!list.length) return null;
  const now = new Date(), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const left = (iso) => Math.round((new Date(`${iso}T00:00`) - day0) / 864e5);
  const chip = (c) => {
    const n = left(c.date), when = n === 0 ? "Today" : n === 1 ? "Tomorrow" : `${n} days`;
    const body = [h("span", { "aria-hidden": "true" }, c.icon), h("span", { class: "cd-label" }, c.label), h("b", {}, when)];
    return h("li", {}, c.opens && windows.has(c.opens)
      ? h("button", { type: "button", class: "cd-item", onclick: () => openWindow(c.opens, document.querySelector(`[data-tile="${c.opens}"]`)) }, body)
      : h("span", { class: "cd-item" }, body));
  };
  return h("div", { class: "cd-bar" }, h("h2", { class: "cd-title" }, "Coming up"),
    h("ul", { class: "cd-items", role: "list" }, list.slice(0, 7).map(chip)));
}

/** The Jobs tab's feed (dist/jobs.rss, etl/build_site.py), with the old-fashioned orange RSS icon (Dec. 6, 2026). */
function rssLink() {
  const a = h("a", { class: "rss-link", href: "jobs.rss", title: "Every job on this tab, as an RSS feed", "aria-label": "Jobs RSS feed" });
  a.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true"><rect width="16" height="16" rx="3" fill="#f78422"/>'
    + '<circle cx="4.2" cy="11.8" r="1.6" fill="#fff"/><path d="M2.6 7.2a6.2 6.2 0 0 1 6.2 6.2" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/>'
    + '<path d="M2.6 3.2a10.2 10.2 0 0 1 10.2 10.2" fill="none" stroke="#fff" stroke-width="1.9" stroke-linecap="round"/></svg><span>Jobs Feed</span>';
  return a;
}

function togglePin(id, name) {
  if (!order) order = ordered(currentDefs).map((d) => d.id); // Home's automatic layout becomes a saved one
  pinned = pinned === id ? null : id;
  saveHidden();
  renderHome();
  announce(pinned ? `${name} is pinned to the top-right corner of ${tabById(tab).name}.` : `${name} is unpinned.`);
}

// ---------- folder tabs ----------
/** A tab's own address (Dec. 8, 2026): /city/, /food/ …; the front page for the default tab, Home (an old
 *  /?tab=home link still opens Home). */
export function tabPath(id) {
  if (id === defaultTab()) return "/";
  if (id === "home") return "/?tab=home";
  return `/${tabById(id).slug}/`;
}

function renderTabs() {
  const nav = document.getElementById("folder-tabs");
  if (!nav) return;
  // Real links (search engines follow them; a middle-click opens the tab in a new browser tab); a plain click switches here.
  nav.replaceChildren(...TABS.map((t) => h("a", { class: `folder-tab ear-${t.id}`, href: tabPath(t.id), role: "tab", id: `tab-${t.id}`,
    "aria-selected": String(t.id === tab), "aria-controls": "folder", tabindex: t.id === tab ? "0" : "-1",
    onclick: (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return; e.preventDefault(); setTab(t.id); },
    onkeydown: (e) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const i = (TABS.findIndex((x) => x.id === tab) + step + TABS.length) % TABS.length;
      setTab(TABS[i].id);
      document.getElementById(`tab-${TABS[i].id}`)?.focus();
    } },
  t.short ? [h("span", { class: "tab-long" }, t.name), h("span", { class: "tab-short", "aria-hidden": "true" }, t.short)] : t.name)));
  const folder = document.getElementById("folder");
  folder.className = `folder folder-${tab}`;
  folder.setAttribute("aria-labelledby", `tab-${tab}`);
}

/** The tab a plain visit opens: Home, every day (Dec. 13, 2026: not News on Sundays any more; News still calls
 *  itself the Sunday Edition that day). */
export const defaultTab = () => "home";

/** The address for a tab, keeping any other query (?nc=…) and the open window (#gas). */
function tabUrl(id) {
  const u = new URL(tabPath(id), location.origin);
  for (const [k, v] of new URLSearchParams(location.search)) if (k !== "tab") u.searchParams.set(k, v);
  return u.pathname + u.search + location.hash;
}

/** Open a folder tab. The URL carries it (?tab=city) so a tab can be shared or bookmarked. */
export function setTab(id, { push = true } = {}) {
  if (!TABS.some((t) => t.id === id)) id = "home";
  if (id === tab && document.getElementById("folder")?.classList.contains(`folder-${id}`)) return;
  tab = id;
  loadHidden();
  renderTabs();
  renderHome();
  if (push) history.pushState({ tab: id }, "", tabUrl(id));
  trackTab(id, tabById(id).name);
  announce("");
}

/** Blank space: an invisible, resizable tile for shaping the layout (Edit mode only). */
function addSpacer() {
  const id = `space-${Date.now().toString(36)}`;
  spacers.push(id);
  if (order) order.push(id);
  saveHidden();
  renderHome();
  const el = document.querySelector(`[data-tile="${id}"]`);
  el?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
  el?.querySelector(".tile-grip")?.focus({ preventScroll: true });
  announce("Blank space added at the end. Drag it where you want a gap.");
}
function removeSpacer(id) {
  spacers = spacers.filter((s) => s !== id);
  delete sizes[id];
  if (order) order = order.filter((x) => x !== id);
  saveHidden();
  renderHome();
  announce("Blank space deleted.");
}

/** Change a tile's size; other tiles glide to their new places. */
function setSize(id, size, name) {
  const home = document.getElementById("home");
  const first = new Map([...home.children].map((el) => [el.dataset.tile, el.getBoundingClientRect()]));
  sizes[id] = size;
  saveHidden();
  renderHome();
  const label = SIZES.find(([k]) => k === size)[1];
  announce(`${name} is now ${label.toLowerCase()}.`);
  const tile = home.querySelector(`[data-tile="${id}"]`);
  tile?.querySelector(`.opt-${size}`)?.focus({ preventScroll: true });
  if (reducedMotion()) return;
  for (const el of home.children) {
    const a = first.get(el.dataset.tile), b = el.getBoundingClientRect();
    if (!a) continue;
    if (el === tile) {
      el.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`, transformOrigin: "top left", opacity: .6 },
        { transform: "none", transformOrigin: "top left", opacity: 1 }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
    } else if (a.left !== b.left || a.top !== b.top) {
      el.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: "none" }], { duration: 280, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
  }
}

// ---------- windows ----------
let sourceRegistry = {};
/** The official source registry (data/manual/sources.csv); each entry lists the widgets it feeds. */
export function setSources(sources) { sourceRegistry = sources || {}; }

/** Every window ends with a "Sources" line built from the registry, so nothing goes uncited. */
function sourcesFooter(id) {
  const list = Object.values(sourceRegistry).filter((s) => (s.widgets || []).includes(id));
  if (!list.length) return null;
  return h("p", { class: "sources-foot" }, h("b", {}, "Sources: "),
    ...list.flatMap((s, i) => [h("a", { href: s.url, target: "_blank", rel: "noopener" }, s.title),
      ` (${s.publisher}${s.format ? `, ${s.format}` : ""})`, i < list.length - 1 ? " · " : ""]),
    " · ", h("a", { href: "#about" }, "All sources"));
}

function renderWindow(id) {
  const w = windows.get(id);
  try { w.render(); } catch (e) {
    console.error(`Failed to render ${id}:`, e);
    document.getElementById(id)?.prepend(h("p", { class: "error" }, "Part of this widget couldn't be displayed."));
  }
  const section = document.getElementById(id);
  section?.querySelector(":scope > .sources-foot")?.remove();
  const foot = sourcesFooter(id);
  if (foot) section?.append(foot);
  rendered.add(id);
}

function zoom(fromEl, reverse) {
  const panel = dialog.querySelector(".win-panel");
  if (!fromEl || reducedMotion() || !panel.animate) return Promise.resolve();
  const a = fromEl.getBoundingClientRect(), b = panel.getBoundingClientRect();
  if (!a.width || !b.width) return Promise.resolve();
  const from = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})`;
  const frames = [{ transform: from, opacity: 0.4, borderRadius: "28px" }, { transform: "none", opacity: 1 }];
  const anim = panel.animate(reverse ? frames.reverse() : frames,
    { duration: reverse ? 220 : 340, easing: "cubic-bezier(.2,.8,.2,1)", fill: "both" });
  return anim.finished.then(() => anim.cancel()).catch(() => {});
}

// A full-screen window's header and sources fade away after 3 seconds without activity, like a video player's
// controls. Once hidden, changing channels doesn't bring them back (Dec 21): a mouse has to keep moving for 5
// seconds, or a click or tap in the black around the set, or the page scrolls (to the sources). Esc still leaves.
let idleT = 0, runStart = 0, lastMove = 0;
const idle = () => dialog.classList.contains("win-idle");
function fullWake() {
  clearTimeout(idleT); dialog.classList.remove("win-idle");
  const share = dialog.querySelector(".win-share");
  if (share && !share.hidden) { share.style.top = `${dialog.querySelector(".win-bar").offsetHeight}px`; return; } // the share options stay up while open
  if (dialog.open && dialog.classList.contains("win-full")) idleT = setTimeout(() => dialog.classList.add("win-idle"), 3000);
}
function fullMove(e) {
  if (!idle()) return fullWake();
  if (e.pointerType !== "mouse") return;
  const now = performance.now();
  if (now - lastMove > 400) runStart = now; // a pause starts the count over
  lastMove = now;
  if (now - runStart >= 5000) fullWake();
}
function fullDown(e) {
  if (!idle()) return fullWake();
  if (!e.target.closest(".kv-set, button, a, iframe")) fullWake(); // a click or tap in the black around the TV and its box (Dec 21)
}

export function openWindow(id, fromTile, { push = true, via = fromTile ? "tile" : "link", at = null } = {}) {
  const w = windows.get(id);
  const section = document.getElementById(id);
  if (!w || !section) return;
  if (openId && openId !== id) closeWindow({ animate: false, pop: false });
  openId = id;
  openerTile = fromTile || null;
  countOpen(id);
  trackWidget(id, w.title, { via: via === "tile" && nudged(fromTile) ? "nudge" : via, tab }); // "nudge": opened just after its tile hopped (nudge.js)
  winTitle.textContent = w.title;
  dialog.querySelector(".win-share").hidden = true;
  dialog.querySelector(".win-share-btn").setAttribute("aria-expanded", "false");
  winSub.textContent = w.sub || "";
  const ic = chip(w.icon, w.color);
  if (w.ink) ic.style.color = w.ink; // icon color on a light chip (e.g. a yellow brand color)
  winIcon.replaceChildren(ic);
  if (via === "url") fromLink = true;
  const more = moreFooter(id);
  winBody.replaceChildren(...[section, more].filter(Boolean));
  winBody.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
  // `full` (KTV): the window fills the screen; opened from its tile, the browser's full screen too (needs the tap;
  // iPhones don't offer it to pages, so there it's the edge-to-edge window)
  dialog.classList.toggle("win-full", !!w.full);
  if (w.full && via === "tile" && !document.fullscreenElement) dialog.requestFullscreen?.({ navigationUI: "hide" }).catch(() => {});
  fullWake();
  dialog.append(document.getElementById("tooltip")); // the modal's top layer would cover a page-level tooltip
  document.documentElement.classList.add("win-open");
  document.documentElement.classList.toggle("win-full-open", !!w.full); // the page behind a full-screen window stops drawing (style.css)
  if (!rendered.has(id)) renderWindow(id);
  toTop(at); // `at`: open at that part of the window instead (a link to one chart in it)
  zoom(openerTile, false);
  if (push) {
    history.pushState({ win: id }, "", `${location.pathname}${location.search}#${id}`); // a full address: the page's base is the site root
    pushed = true;
  }
}

/** Under a window, for a visit that began at a shared link or bookmark (Dec. 16, 2026): what else is timely,
 *  from Right now, and a way to the whole site. In the site's first three weeks 63% of widget opens came from shared
 *  links and only 12% of visitors came back: someone who opened the Parade from Facebook saw the Parade and left.
 *  Opens from here are sent with via "more", so the reports can tell whether it works. */
function moreFooter(id) {
  if (!fromLink || !storied()) return null;
  const items = nowItems.filter((r) => r.t.opens !== id && (r.goTab || windows.has(r.t.opens))).slice(0, 3);
  // out of the windows altogether (the close button steps back, which can reopen the window before this one)
  const leave = () => { closeWindow({ pop: false }); pushed = false; history.replaceState(null, "", location.pathname + location.search); };
  const go = (r) => {
    if (r.goTab) { leave(); setTab(r.goTab); return; }
    openWindow(r.t.opens, null, { via: "more" });
  };
  // in the window's own cluster (Dec. 27, 2026: "it needs to be more context and cluster related"): what's timely
  // there first, in Right now's words, then the cluster's other widgets, and a way to its page
  let rel = null; try { rel = relatedFn?.(id) || null; } catch { /* none */ }
  if (rel) {
    const mine = new Set(rel.ids), timely = nowItems.filter((r) => r.t.opens !== id && !r.goTab && mine.has(r.t.opens) && windows.has(r.t.opens));
    const shown = new Set(timely.map((r) => r.t.opens));
    const SITE = new Set(["about", "freshness", "index", "privacy"]); // about the site, not the city (Dec. 27, 2026: "Why is works cited in list?")
    // a job listing's window has its employer's name (KCS's jobs are "Kannapolis City Schools", like KCS's calendar): say
    // so, and no name twice or the window's own (Dec. 27, 2026: "the kcs window shows KCS again in suggestions")
    const named = (w) => { const t = windows.get(w).title; return w.startsWith("job-") && rel.name !== "Jobs" && !/^jobs?\b/i.test(t) && !/drivers?$/i.test(t) ? `Jobs at ${t}` : t; };
    const seenName = new Set([windows.get(id)?.title]);
    let others = rel.ids.filter((w) => w !== id && !shown.has(w) && !SITE.has(w) && windows.has(w)).map((w) => ({ id: w, title: named(w) }))
      .filter((o) => !seenName.has(o.title) && seenName.add(o.title));
    const turn = others.length ? Math.floor(Date.now() / 864e5) % others.length : 0; // each widget its turn, day by day
    others = [...others.slice(turn), ...others.slice(0, turn)];
    const list = [...timely.map((r) => ({ id: r.t.opens, text: r.reason, hot: true })), ...others.map((o) => ({ id: o.id, text: o.title }))].slice(0, matchMedia("(max-width: 440px)").matches ? 6 : 9); // a few more when there are (Dec. 27, 2026)
    return h("aside", { class: "win-more win-more-rel", "aria-label": `More in ${rel.name}`, style: `--rc:${rel.color}` },
      h("h2", { class: "win-more-title" }, `More in ${rel.name}`),
      list.length ? h("ul", { class: "now-items", role: "list" }, list.map((x) => h("li", {},
        h("button", { type: "button", class: `now-item${x.hot ? " hot" : ""}`, onclick: () => openWindow(x.id, null, { via: "more" }) },
          h("span", { class: `now-dot ear-${categoryOf(x.id)}`, "aria-hidden": "true" }), x.text)))) : null,
      h("div", { class: "win-more-btns" }, // side by side (Dec. 27, 2026)
        h("button", { type: "button", class: "win-more-all", onclick: () => { leave(); rel.go(); } }, `See all of ${rel.name} →`),
        h("button", { type: "button", class: "win-more-home", onclick: () => { leave(); if (tab !== "home") setTab("home"); } }, "Everything on Kannapolis Talk →")));
  }
  return h("aside", { class: "win-more", "aria-label": "More in Kannapolis" },
    h("h2", { class: "win-more-title" }, items.length ? "More in Kannapolis right now" : "There's more on Kannapolis Talk"),
    items.length ? h("ul", { class: "now-items", role: "list" }, items.map((r) => h("li", {},
      h("button", { type: "button", class: "now-item", onclick: () => go(r) },
        h("span", { class: `now-dot ear-${categoryOf(r.t.id)}`, "aria-hidden": "true" }), r.reason)))) : null,
    h("button", { type: "button", class: "win-more-all", onclick: () => { leave(); if (tab !== "home") setTab("home"); } },
      "See everything on Kannapolis Talk →"));
}

/** A window always opens at its top. Phones (Safari especially) can land lower: focus jumping to a link inside,
 *  or images and maps loading after the first draw. Focus the close button without scrolling, and put the body
 *  back at the top over the next moments, until the reader touches or scrolls it. */
let topTimers = [];
function toTop(at = null) {
  const body = winBody, panel = dialog.querySelector(".win-panel");
  topTimers.forEach(clearTimeout); topTimers = [];
  if (at) {
    dialog.querySelector(".win-close")?.focus({ preventScroll: true });
    topTimers = [0, 300, 700].map((ms) => setTimeout(() => document.getElementById(at)?.scrollIntoView({ block: "start" }), ms));
    return;
  }
  let touched = false;
  const stop = () => { touched = true; };
  for (const ev of ["touchstart", "wheel", "keydown", "pointerdown"]) body.addEventListener(ev, stop, { once: true, passive: true });
  const reset = () => { if (touched || openId === null) return; body.scrollTop = 0; if (panel) panel.scrollTop = 0; dialog.scrollTop = 0; };
  dialog.querySelector(".win-close")?.focus({ preventScroll: true });
  reset();
  requestAnimationFrame(() => { reset(); requestAnimationFrame(reset); });
  topTimers = [150, 400, 900, 1600].map((ms) => setTimeout(reset, ms));
}

/** Closing a window stops anything playing in it: the window only moves out of sight, so an embedded YouTube player
 *  (council and commissioners meetings, K-Town) or an audio player would keep going. Audio and video pause; embedded
 *  players are removed and the window redraws on its next open, back at the thumbnail. */
function stopMedia(id) {
  const sec = document.getElementById(id);
  if (!sec) return;
  sec.querySelectorAll("audio, video").forEach((m) => { try { m.pause(); } catch { /* not started */ } });
  const frames = sec.querySelectorAll("iframe");
  if (frames.length) { frames.forEach((f) => f.remove()); rendered.delete(id); }
}

export function closeWindow({ animate = true, pop = true } = {}) {
  if (!openId) return;
  const id = openId;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  clearTimeout(idleT); dialog.classList.remove("win-idle");
  document.documentElement.classList.remove("win-full-open"); // the page shows again before the zoom-out
  dialog.dispatchEvent(new Event("closing")); // before the zoom-out: a player lifted above the window (councilmeeting.js) goes home now
  stopMedia(id);
  const finish = () => {
    if (openId !== id) return; // reopened meanwhile
    dialog.close();
    document.body.append(document.getElementById("tooltip"));
    document.getElementById("store").append(document.getElementById(id));
    document.documentElement.classList.remove("win-open");
    openId = null;
    openerTile?.querySelector(".tile-open")?.focus({ preventScroll: true });
  };
  if (pop) {
    if (pushed) { pushed = false; history.back(); } else history.replaceState(null, "", location.pathname + location.search);
  }
  animate ? zoom(openerTile, true).then(finish) : finish();
}

/** New data for one window: redraw it if open, otherwise on next open. */
export function refreshWindow(id) {
  rendered.delete(id);
  if (openId === id) renderWindow(id);
}

/** Theme or width changed: redraw the home screen and the open window; others redraw on next open. */
export function invalidate() {
  rendered.clear();
  renderHome();
  if (openId) renderWindow(openId);
}

// ---------- edit bar ----------
const announce = (msg) => { const el = document.getElementById("edit-status"); if (el) el.textContent = msg; };
let canSaveDefault = false;
function syncEditBar() {
  const bar = document.getElementById("edit-bar");
  if (!bar) return;
  bar.hidden = !document.body.classList.contains("editing");
  document.getElementById("reset-layout").disabled = isDefaultLayout();
  document.getElementById("reset-layout").textContent = `Reset ${tabById(tab).name}`;
  document.getElementById("save-default").hidden = !canSaveDefault;
  document.getElementById("edit-local-note").hidden = canSaveDefault;
}
async function detectSaving() {
  if (!location.protocol.startsWith("http") || !LOCAL) return; // saving is the local preview's (serve.py); the live site has no /api
  try {
    const r = await fetch("/api/layout", { cache: "no-store" });
    canSaveDefault = r.ok && (await r.json()).ok === true;
  } catch { canSaveDefault = false; }
  syncEditBar();
}
async function saveDefault() {
  // Every tab: this one as it is now; the others as this browser has them (or their current default).
  const norm = (l) => ({ order: l?.order || [], hidden: l?.hidden || [], sizes: l?.sizes || {}, spacers: l?.spacers || [], ...(l?.pinned ? { pinned: l.pinned } : {}) });
  const tabs = Object.fromEntries(TABS.map((t) => [t.id, t.id === tab
    ? norm({ order: ordered(currentDefs).map((d) => d.id), hidden: [...hidden], sizes, spacers, pinned })
    : norm(effective(t.id))]));
  announce("Saving…");
  try {
    const r = await fetch("/api/layout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tabs }) });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
    siteDefaults = tabs;
    try { for (const t of TABS) localStorage.removeItem(keyFor(t.id)); } catch { /* ignore */ }
    announce("Saved. These tabs are now the default for everyone (data/manual/home_layout.json).");
  } catch (e) {
    announce(`Couldn't save: ${e.message}`);
  }
  syncEditBar();
}

export function initOS({ defaultLayout = null } = {}) {
  // home_layout.json: { tabs: { home: {...}, city: {...}, ... } }, or (before tabs) just Home's layout.
  siteDefaults = defaultLayout?.tabs || (defaultLayout ? { home: defaultLayout } : {});
  const wanted = tabFromUrl();
  tab = wanted || defaultTab();
  // An old ?tab=city link becomes the tab's own address (/city/), so there's one address per tab.
  if (new URLSearchParams(location.search).has("tab") && tabUrl(tab) !== location.pathname + location.search + location.hash) history.replaceState(null, "", tabUrl(tab));
  // In-page links to a window (#about, #budget): open it here. The page's base is the site root (so photos load on
  // /city/ too), which would otherwise send "#about" on /city/ to the front page.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href^='#']"), id = a?.getAttribute("href").slice(1);
    if (!id || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    if (windows.has(id)) openWindow(id, null, { via: "link" });
    else {
      // the place it points to takes the keyboard focus too, not just the scroll, so "Skip to the page" skips: the
      // next Tab starts inside the page, not back in the top bar (keyboard walk-through, Dec. 28, 2026)
      const t = document.getElementById(id); if (!t) return;
      if (!t.matches("a[href],button,input,select,textarea,[tabindex]")) t.setAttribute("tabindex", "-1");
      t.scrollIntoView(); t.focus({ preventScroll: true });
    }
  });
  loadHidden();
  renderTabs();
  dialog = document.getElementById("window");
  dialog.addEventListener("pointermove", fullMove, { passive: true });
  dialog.addEventListener("pointerdown", fullDown, { passive: true });
  dialog.addEventListener("keydown", () => { if (!idle()) fullWake(); });
  dialog.addEventListener("wheel", fullWake, { passive: true });
  winBody = dialog.querySelector(".win-body");
  // Scrolling to the sources wakes them, but only scrolling someone did: a phone also scrolls the page itself (its
  // toolbar sliding in or out, the page settling when what's on it changes), which kept them from ever hiding
  let lastInput = -1e9;
  const touched = () => { lastInput = performance.now(); };
  ["touchstart", "touchmove", "wheel", "keydown"].forEach((t) => dialog.addEventListener(t, touched, { passive: true, capture: true }));
  winBody.addEventListener("scroll", () => { if (performance.now() - lastInput < 1500) fullWake(); }, { passive: true });
  winTitle = dialog.querySelector(".win-title");
  winSub = dialog.querySelector(".win-sub");
  winIcon = dialog.querySelector(".win-icon");
  dialog.querySelector(".win-close").addEventListener("click", () => closeWindow());
  // Share: every widget has a page with its own Facebook preview, kannapolistalk.com/<id>/ (etl/build_site.py).
  const shareBtn = dialog.querySelector(".win-share-btn"), sharePane = dialog.querySelector(".win-share");
  shareBtn.addEventListener("click", () => {
    const show = sharePane.hidden;
    sharePane.hidden = !show;
    shareBtn.setAttribute("aria-expanded", String(show));
    fullWake(); // full screen: they sit just under the header, which stays put until they're closed
    // a window showing one part with its own page (a crossword puzzle) shares that page: def.sharing() -> { id, title }
    const w = windows.get(openId), s = w?.sharing?.() || { id: openId, title: w?.title };
    if (show) sharePane.replaceChildren(h("span", { class: "share-label" }, `Share ${s.title || "this widget"}`),
      shareBar(s.id, { title: `${s.title} | Kannapolis Talk`, text: s.title }));
  });
  dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeWindow(); });
  // Click on the backdrop (outside the panel) closes.
  dialog.addEventListener("click", (e) => { if (e.target === dialog) closeWindow(); });
  window.addEventListener("popstate", () => {
    const t = tabFromUrl() || defaultTab();
    if (t !== tab) setTab(t, { push: false });
    const id = location.hash.slice(1);
    if (windows.has(id)) { pushed = false; openWindow(id, null, { push: false, via: "history" }); }
    else if (openId) { pushed = false; closeWindow({ pop: false }); }
  });
  const edit = document.getElementById("edit-toggle");
  edit.hidden = !LOCAL; // arranging tabs is for the local preview only
  edit.addEventListener("click", () => {
    const on = document.body.classList.toggle("editing");
    edit.setAttribute("aria-pressed", String(on));
    edit.querySelector(".label").textContent = on ? "Done" : "Edit";
    if (on) announce(storied() && !mineMode() ? `Editing your own layout (Mine). ${tabById(tab).name} goes back to Smart when you're done.` : "");
    renderHome();
  });
  document.getElementById("reset-layout").addEventListener("click", () => {
    try { localStorage.removeItem(keyFor(tab)); if (tab === "home") localStorage.removeItem(OLD_HIDDEN_KEY); } catch { /* ignore */ }
    applyLayout(siteDefaults[tab] || builtin(tab));
    renderHome();
    announce(`${tabById(tab).name} reset to the default.`);
  });
  document.getElementById("save-default").addEventListener("click", saveDefault);
  document.getElementById("add-spacer").addEventListener("click", addSpacer);
  enableDrag(document.getElementById("home"), {
    active: () => document.body.classList.contains("editing"),
    onDrop: (ids) => { commitOrder(ids); announce("Layout saved on this device."); },
  });
  detectSaving();
}

/** Open the window named in the URL (#budget etc.), e.g. from a shared link. */
export function openFromHash() {
  // A widget's own page (/events/, build_site.py WIDGET_PAGES) names its window: open it as a shared link would,
  // at the address a shared link gives (/#events), so closing it leaves Home at /
  const own = document.querySelector('meta[name="kdash-open"]')?.content;
  if (own && windows.has(own) && !location.hash) { history.replaceState(null, "", `/${location.search}#${own}`); }
  let [id, part] = location.hash.slice(1).split("/"); // #crossword/car-town: a window, and which part of it (its def.part)
  // A window that comes and goes: a shared link to it opens its standing neighbor while it's gone (Dec. 18, 2026: the
  // Council Meeting window exists only while an agenda is posted, and most of its opens come from shared links)
  const STAND_IN = { councilmeeting: "council" };
  if (!windows.has(id) && windows.has(STAND_IN[id])) { id = STAND_IN[id]; part = null; }
  if (windows.has(id)) {
    history.replaceState(null, "", location.pathname + location.search);
    if (part) windows.get(id).part?.(decodeURIComponent(part));
    openWindow(id, null, { via: "url" });
  }
}

/** Share cards (etl/build_site.py renders these with headless Chrome for each widget's share page):
 *  ?cards writes the list of windows (id, title, today's reason) into the page as JSON for the build to read;
 *  ?card=<window id> draws a 1200×630 picture: the site's name, the day and the address over the widget's tile at XL.
 *  Returns true when the page is in either mode, so main.js stops there. */
/** The wide card's tile as large as fits its 16:9 frame: the largest zoom, with the agenda in two columns or three,
 *  whichever lets it be larger, at which the tile ends inside the frame. */
function fitWide(grid) {
  const frame = grid.closest(".card-frame"), list = grid.querySelector(".cm-ordered-block .cm-items");
  const room = frame.clientWidth - 80, limit = () => frame.getBoundingClientRect().bottom - 36;
  const fits = (z, cols) => {
    grid.style.zoom = z; grid.style.width = `${room / z}px`;
    if (list) list.style.columnCount = cols;
    return (grid.querySelector(".tile-w")?.getBoundingClientRect().bottom ?? 0) <= limit();
  };
  let best = { z: 1, cols: 2 };
  for (const cols of list ? [2, 3] : [2]) {
    let lo = 1, hi = 3; // zoom between 1× and 3×, to within 0.02
    if (!fits(lo, cols)) continue;
    while (hi - lo > 0.02) { const mid = (lo + hi) / 2; if (fits(mid, cols)) lo = mid; else hi = mid; }
    if (lo > best.z) best = { z: lo, cols };
  }
  fits(best.z, best.cols);
}

export function cardMode() {
  const q = new URLSearchParams(location.search);
  if (!q.has("cards") && !q.has("card")) return false;
  const defs = typeof tileDefs === "function" ? tileDefs() : tileDefs;
  let timely = {};
  try { timely = pulseFn?.() || {}; } catch { /* no reasons */ }
  const tileFor = (id) => defs.find((d) => d.id === id) || defs.find((d) => d.opens === id && !d.spacer);
  if (q.has("cards")) {
    const list = [...windows].map(([id, w]) => {
      const t = tileFor(id), p = t && timely[t.id];
      return { id, title: w.title, tile: t?.id || null, reason: p?.score >= 30 ? fixedDates(p.reason) : null }; // the share page's description
    }).filter((x) => x.tile);
    // a window's own extra share pages (each crossword puzzle): { id "crossword/car-town", title, query for its picture, description }
    for (const [id, w] of windows) for (const s of w.shares || []) if (list.some((x) => x.id === id)) list.push({ ...s, card: id, hash: s.id, tile: id, reason: null });
    document.body.append(h("script", { type: "application/json", id: "cards-meta" }, JSON.stringify(list)));
    return true;
  }
  const id = q.get("card"), t = tileFor(id);
  document.body.classList.add("card-mode");
  // the site's background of the day behind the picture (Dec. 28, 2026: "the background should be the current background")
  { const bg = pageBackground(); if (bg !== "none") document.documentElement.dataset.bg = bg; }
  const tile = t && makeTile(t, "xl");
  const brand = document.querySelector(".topbar .brand")?.cloneNode(true);
  const grid = h("div", { class: "home-grid card-grid" }, tile || h("p", { class: "error" }, `No widget called ${id}.`));
  // ?card=<id>&portrait: the same card, 1080×1350 (4:5, Facebook and Instagram's portrait), for the window's
  // "Share image" download (etl/share_shots.mjs shoots it at twice the pixels).
  // &wide: the same full agenda at 1350×1080, landscape
  document.body.append(h("div", { class: `card-frame${q.has("portrait") || q.has("wide") ? " card-portrait" : ""}${q.has("wide") ? " card-wide" : ""}` },
    h("div", { class: "card-top" }, brand), grid)); // just the name and logo: no date or address pill (Dec. 10, 2026; the post's link shows the address)
  // The picture is kept and reshared for days: "today", "in 13 days" become dates (ui.js fixedDates), here and in
  // whatever the tile draws later (pictures, maps, late data).
  fixDatesIn(grid);
  if (q.has("wide")) { fitWide(grid); document.fonts?.ready.then(() => fitWide(grid)); window.__fitWide = () => fitWide(grid); }
  fitSoon(grid); // fit lists once the card is laid out (fit.js), not only at load
  new MutationObserver(() => fixDatesIn(grid)).observe(grid, { childList: true, subtree: true, characterData: true });
  return true;
}
