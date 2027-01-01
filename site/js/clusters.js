// Clusters (Dec. 22–23, 2026): Home told as a few short stories, picked for the time and day, and every tab a
// cluster of the same name, its page the tab's own chapters (the bridge: "by using a bridge from the current to the
// future"). The default since Dec. 23, 2026 (?clusters=0 brings back the tabs in that browser): index.html sets html.clusters, and main.js
// starts this when it's set. The tab bar and top bar are hidden then; the tab's own address (/city/ …) shows its cluster
// page. ?at=2026-12-26T12:00 previews another time.
//
//   - The site cluster first: the name, the Facebook Group, Feedback, the A–Z letters (the top bar's things).
//   - Full clusters: Today and News always (News third unless a story moves it), plus the three that matter most right now: the lead-in and its tiles in
//     one 4×2 rectangle. The rest compact: pairs, solos and rows, in turn.
//   - A lead-in (name, one big fact, a sentence, "See all →") opens its cluster's page.
import { tileDefList, buildTile, windowList, openWindow, chip, setTab, storyToday, timelyNow, storyRows, defineRelated, LOCAL } from "./os.js";
import { h, pageBackground } from "./ui.js";
import { icon } from "./icons.js";
import { DEFAULT_MEMBERS, TABS, tabFromUrl } from "./tabs.js";
import { shopOpen } from "./sections/shop.js";
import { upcomingEvents, evTitle, fmtTime } from "./sections/events.js";
import { nextTrains, countdown } from "./sections/train.js";
import { SHAPED, VIZ, D, fpFonts, frontPicks, watchViz, capFirst, titleCase } from "./sections/clustertiles.js";
import { closedSign as dmvClosedSign, holidayName as dmvHolidayName } from "./sections/dmv.js";
import { policeGlances, callsFact } from "./sections/police.js";
const dmvMin = (hm) => { const [a, b] = hm.split(":").map(Number); return a * 60 + b; };
const dmvClock = (hm) => { const [a, b] = hm.split(":").map(Number); return `${a % 12 || 12}${b ? `:${String(b).padStart(2, "0")}` : ""} ${a < 12 ? "AM" : "PM"}`; };
import { sunDay, sunAt } from "./sections/sundial.js";
import { trendText, usd } from "./sections/gas.js";
import { status as roadStatus, leadEvent, signsNear, roadLabel, place, subtypeLabel, nearestCamera } from "./sections/incidents.js";
import { serviceStatus } from "./sections/transit.js";
import { pantryStatus } from "./sections/ccm.js";
import { gemLineup } from "./sections/gem.js";
import { albumState, playBtn } from "./sections/marlowe.js";
import { birthdays } from "./sections/ncmhof.js";
import { freshWidgets } from "./pulse.js";
import { frontPage } from "./sections/frontpage.js"; // News's sections, for its lead-in
import { renderIndex } from "./sections/siteindex.js";
import { fmtCount, ago } from "./sections/about.js";
import { trackCluster, trackLetter, trackPageView } from "./analytics.js";
import { fitSoon } from "./fit.js";

const AT = new URLSearchParams(location.search).get("at");
const NOW = () => (AT ? new Date(AT) : new Date());
const clock = (hm) => { const [hh, mm] = hm.split(":").map(Number); return `${hh % 12 || 12}:${String(mm).padStart(2, "0")} ${hh < 12 ? "AM" : "PM"}`; };
const day = (d, o = { weekday: "long", month: "short", day: "numeric" }) => d.toLocaleDateString("en-US", o);
const listOf = (xs) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const DOWNTOWN = ["eatcakes", "spicetea", "ellestique", "falls", "jems", "cardiacs", "lennon", "halfmoon"]; // West Ave and South Main
const AROUND = ["girlgrind", "surcee", "sweetest", "cookcattle", "dixie", "marketplace", "ktownmerch", "oldarmormerch"];
const EAT = ["bonsai", "eatcakes", "girlgrind", "editions", "provisions", "bktea", "southerntea", "gaelicalley", "douglas", "venividivici", "whataburger"];
// a Right now or Coming up item, by its words (the app's own lines, so a lead-in never says something they don't)
const nowLine = (re) => [...document.querySelectorAll(".now-item")].map((b) => b.textContent.trim()).find((t) => re.test(t));
const cdLine = (re) => [...document.querySelectorAll(".cd-item")].map((b) => [b.querySelector(".cd-label")?.textContent, b.querySelector("b")?.textContent]).find(([l]) => re.test(l || ""));
const openNow = (ids) => ids.map(D).filter((s) => s?.hours).filter((s) => { try { return shopOpen(s, NOW()).today; } catch { return false; } });

// ---- the clusters ----
// Names: one short word, the live site's tab names where a tab exists (Dec. 23, 2026: the long names "will be a
//   challenge for returning users"); the ledes keep the friendly phrasing.
// row: the two tiles of its compact form (a medium and a small), when it isn't one of the five full clusters
// duo: or a tall tile and a small one: two such clusters sit side by side, each a 2×2 block (Dec. 23, 2026: "it's
//   okay to use tall tiles. I like them")
// home: the three tiles beside the lead-in, [tile id, size, builder for a new shape, the window it opens];
//   they fill a 4×2 rectangle with the lead-in (tall): a large tile and two small, or a large and a tall, or a tall and two medium
// page: every tile on its page (default sizes), or a tab whose widget list it takes (minus what other clusters claim)
// when: how much the cluster matters at a time and day (0–10); it orders the clusters and picks which are full
/** About This Site, Home's last cluster (draw()): no page of its own; the lead-in and every tile open About the Data. */
// colors (Dec. 24, 2026: "make it prettier colors"): the lead-in a warm peach, each tile in the color of one of the
// site's own clusters (City's indigo, Transit's green, Today's blue, Shop's rose, Entertainment's teal), since this one is about them all
// sources.csv's formats folded into the Works Cited page's seven kinds: keep in step with kind_of in etl/build_workscited.py
const WC_KINDS = [["web", "Web pages"], ["api", "APIs"], ["maps", "Maps & GIS"], ["feeds", "RSS feeds"], ["files", "Data files"],
  ["docs", "Documents"], ["books", "Books & papers"], ["news", "News & posts"], ["media", "Video & audio"], ["code", "Code"], ["pictures", "Pictures & logos"]];
function kindOf(fmt) {
  const f = fmt.toLowerCase(), any = (...p) => p.some((x) => f.startsWith(x)), has = (...p) => p.some((x) => f.includes(x));
  if (any("png", "jpeg", "jpg", "svg", "image", "gif", "webp", "photograph")) return "pictures";
  if (any("pdf", "spreadsheet", "text file", "google doc")) return "docs";
  if (any("book", "journal article", "encyclopedia", "historical directory", "regulatory filing")) return "books";
  if (any("news", "facebook post", "social media post", "social post", "message", "email", "blog post", "personal communication")) return "news";
  if (any("video", "live audio", "audio", "podcast")) return "media";
  if (any("python", "code")) return "code";
  if (has("arcgis", "topojson", "geojson", "wms", "map tiles", "map data")) return "maps";
  if (has("rss", "atom")) return "feeds";
  if (has("api", "json", "web service", "seismic network")) return "api";
  if (any("csv", "xml", "gtfs", "icalendar", "data")) return "files";
  return "web";
}
// News radar (Dec. 26, 2026: "News Radar. And link tile to News page"), in place of Data radar, which told the
// same story as Today's harvest: the front page's stories of the last week, from each newsroom the site watches
function newsRadar() {
  // the front page's last two weeks (stories stay 14 days), a blip for each newsroom's telling of each story
  const day = (d) => Math.floor(new Date(`${d}T12:00`).getTime() / 864e5), today = day(new Date().toLocaleDateString("en-CA"));
  const stories = (D("frontpage")?.stories || []).flatMap((x) => (x.links || []).map((l) => ({ outlet: l.outlet, age: (today - day(x.date)) / 2, kannapolis: !!x.kannapolis })))
    .filter((x) => x.outlet && x.age >= 0 && x.age <= 7);
  if (stories.length < 5) return null;
  const rooms = new Set(stories.map((x) => x.outlet).filter((o) => !/^City of /.test(o))).size, city = stories.some((x) => /^City of /.test(x.outlet));
  return ["gl-about-radar", "s", () => SHAPED.glance({ opens: "frontpage", color: "#c54f6c", icon: "news", title: "Kannapolis News Radar", beside: true,
    viz: VIZ.newsradar(stories), label: `Each dot, a story from ${rooms} newsrooms${city ? " and City Hall" : ""}, Kannapolis stories in the middle` }), "frontpage"];
}

function kindsTile(s, PAL) {
  const n = {}; for (const [f, c] of s.formats) n[kindOf(f)] = (n[kindOf(f)] || 0) + c;
  const rows = WC_KINDS.filter(([k]) => n[k]).map(([k, label]) => ({ k, label, value: n[k] })).sort((a, b) => b.value - a.value);
  const per = (v) => { const p = Math.round((v / s.n) * 100); return p < 1 ? "fewer than 1 in 100" : `${p} of every 100`; };
  const o = { color: "#d0459a", icon: "book", title: "Source Types", big: rows[0].label,
    viz: VIZ.waffle(rows.map((r) => ({ ...r, big: r.label, label: `${r.value.toLocaleString()} sources, ${per(r.value)}` })), PAL), label: `${rows[0].value.toLocaleString()} sources, ${per(rows[0].value)}` };
  return ["gl-about-kinds", "s", () => {
    const el = SHAPED.glance({ opens: "about", ...o });
    // open Works Cited showing the kind that's lit (the sheet keeps its Show choice in localStorage)
    // the tap lands on the tile's open button beside this body, so listen on the tile once it's placed
    const onTap = () => {
      const w = el.querySelector(".gl-waffle"), r = w?.querySelector("i.dim") ? rows[Number(w.dataset.on)] : null;  // not taking turns: all of them
      try { const v = JSON.parse(localStorage.getItem("kdash-wc") || "{}"); localStorage.setItem("kdash-wc", JSON.stringify({ ...v, kind: r ? r.k : "all" })); } catch { /* private mode */ }
    };
    requestAnimationFrame(() => el.parentElement?.addEventListener("click", onTap, true));
    return el;
  }, "about"];
}

const ABOUT = { id: "about", name: "About This Site", color: "#ef8a62", page: ["about"], open: "about", list: () => [],
  stats: () => tileDefList().find((t) => t.id === "about")?.stats?.(),
  big: () => { const s = ABOUT.stats(); return s ? { n: s.n.toLocaleString(), label: "official sources behind every number here" } : null; },
  lede: () => ["Every number on this site links to where it came from. Tap for the whole list."],
  glance: () => {
    const s = ABOUT.stats(); if (!s) return [];
    // the update tiles open How Fresh Is the Data, the others Works Cited (Dec. 26, 2026)
    const tile = (id, o, size = "s") => [id, size, () => SHAPED.glance({ opens: "about", icon: "about", ...o }), o.opens || "about"];
    const PAL = ["#5c6bc0", "#d0459a", "#11a0c4", "#2e9e5b", "#d9a400", "#d64b3a", "#9c5cd4", "#3a7bd5", "#ef8a62", "#7cb342", "#a1887f"];
    const watched = s.fresh.filter((f) => f.status !== "manual"), today = watched.filter((f) => f.age <= 0).length;
    const stale = watched.filter((f) => f.status === "stale").length, per = (c) => s.fresh.filter((f) => f.cadence === c).length;
    // the bibliography page's citations (Dec. 26, 2026, in place of the mosaic): taking turns across publishers so
    // it isn't all City Hall, in a fresh order each day; a title that starts with its publisher's name loses it
    const citations = (pubs) => {
      // no logos (Dec. 26, 2026: "don't cite logos on tile"): a shop's logo or a site's icon isn't a work worth
      // showing; nor a private message or feed, nor an obituary on a playful tile; a title's aside in parentheses ("link
      // from the owner", the pages read) is dropped, and so is a leading publisher's name
      const skip = (x) => { const t = x.title.replace(/\([^)]*\)/g, "");
        return /\blogos?\b|\bicons?\b|favicon|wordmark/i.test(t) || x.format === "Message" || /private|obituary/i.test(x.title); };
      const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const lists = pubs.map(([pub, l]) => l.filter((x) => !skip(x)).map((x) => ({ pub, format: x.format, url: x.url,
        title: x.title.replace(/\s*\([^)]*\)/g, "").replace(new RegExp(`^${esc(pub)}:\\s*`), "").trim().replace(/^[a-z]/, (c) => c.toUpperCase()) })).filter((x) => x.title));
      let seed = Math.floor(Date.now() / 864e5); const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
      lists.forEach((l) => l.sort(() => rnd() - 0.5));
      const out = []; for (let i = 0; out.length < 60 && lists.some((l) => l[i]); i++) lists.forEach((l) => l[i] && out.push(l[i]));
      return out;
    };
    return [
      tile("gl-about-pubs", { hero: true, color: "#5c6bc0", icon: "landmark", title: "Works Cited", big: `${s.pubs.length} publishers`, // tall (Dec. 24, 2026)
        label: "a few of our sources; tap one to read it", viz: VIZ.biblio(citations(s.pubs)) }, "tall"),
      watched.length && tile("gl-about-harvest", { opens: "freshness", color: "#2e9e5b", icon: "leaf", title: "Today's harvest", big: `${today} read today`,
        viz: VIZ.harvest(watched.map((f) => ({ status: f.age <= 0 ? "today" : f.status }))), label: stale ? `${stale} overdue, in red` : `all ${watched.length} on schedule`, tone: stale ? null : "ok" }),
      tile("gl-about-pulse", { opens: "alive", color: "#d64b3a", icon: "heart", title: "Heartbeat", big: "It's Alive!", viz: VIZ.heartbeat(),
        label: "The site rearranges itself every 10 minutes, so what's timely comes first" }),
      // the Works Cited page's seven kinds, all of them in turn (Dec. 26, 2026: "I would like it to cycle through more
      // source types"), folded from the formats as etl/build_workscited.py kind_of does; tapping opens Works Cited showing
      // the kind on screen
      kindsTile(s, PAL),
      newsRadar(),
    ].filter(Boolean);
  } };

const CLUSTERS = [
  { id: "today", name: "Today", color: "#f0782a", always: 1, // warm orange for the cluster; its lead-in is the sunset gradient in style.css (Dec. 26, 2026: "I want Today lead-in to be a different color"; "what about "sunset" instead?")
    big: () => { const t0 = new Date(NOW()); t0.setHours(0, 0, 0, 0); const n = D("events") ? upcomingEvents(D("events")).filter((e) => +e._next === +t0).length : 0;
      return n ? { n, label: n === 1 ? "thing happening today" : "things happening today" } : null; },
    home: [["weather", "l"], ["eventsTall", "tall", SHAPED.eventsTall, "events"]],
    page: ["weather", "events", "sky", "sundial", "library", "parade"],
    lede: () => {
      const up = D("events") ? upcomingEvents(D("events")) : [];
      const t0 = new Date(NOW()); t0.setHours(0, 0, 0, 0);
      const today = up.filter((e) => +e._next === +t0), at = (e) => `${evTitle(e)}${e.time ? `, ${fmtTime(e.time)}` : ""}`;
      return [today[0] ? `${at(today[0])}.` : up[0] ? `Next up: ${at(up[0])}.` : "", today[1] ? `Also today: ${at(today[1])}.` : ""];
    } },
  { id: "transportation", chapters: "transportation",
    // glance tiles with pictures, the trial (Dec. 23, 2026: "beautiful and possibly gauges and graphs and useful";
    // "yes" to Transit first): each fact and picture from what its window shows. While it has glance(), Home draws
    // these in place of the band below. ({ all }: the six even during a crash, for the page's chapters)
    glance: ({ all = false } = {}) => {
      const now = NOW(), g = D("gas"), tr = D("train"), inc = D("incidents"), t = D("transit"), cm = D("commute");
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const reg = g?.grades?.regular, nc = g?.area?.["North Carolina"]?.average_price, us = g?.area?.["United States"]?.average_price;
      const train = tr ? nextTrains(tr, { n: 1, now })[0] : null, mins = train ? (train.at - now) / 60e3 : 0;
      const road = inc ? roadStatus(inc, now) : null, [roadBig, roadSub] = road ? road.text.split(" · ") : [];
      // a crash or closure on I-85 with a lit sign near it: the Roads tile becomes a hero, the sign itself, saying what
      // NCDOT's sign says (Dec. 23, 2026: "let's explore: The Roads tile becomes a hero")
      const lead = roadAlert(now), sign = lead ? signsNear(lead, inc)[0] : null, cam = lead ? nearestCamera(lead, inc) : null;
      const bus = t?.rider?.hours ? serviceStatus(t.rider.hours, now) : null, hrs = t?.rider?.hours?.[[0, 6].includes(now.getDay()) ? "weekend" : "weekday"];
      const toMin = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
      const dayShort = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const out = cm?.totals, share = out ? out.commute_out / out.residents_working : 0;
      // a crash or full closure: one big Heads up! tile with all of it (what, where, since when, NCDOT's words, the sign,
      // the nearest camera), then gas and the next train; the cluster goes back to its six when it clears (Dec.
      // 23, 2026: "the head's up tile could be bigger, to include all relevant information, including closest camera,
      // then cluster returns to normal after clear")
      const six = [
        reg?.average && g.history?.length > 1 && tile("gl-gas", "gas", { hero: true, icon: "fuel", color: "#c0563a", title: "Fill 'er up", big: `$${(reg.average * 15).toFixed(2)}`,
          viz: VIZ.spark(g.history.map((d) => d.regular)), label: `15 gallons at ${usd(reg.average)}` }),
        reg?.average && nc && tile("gl-gasvs", "gas", { icon: "fuel", color: "#c0563a", title: reg.average < nc ? "Cheaper here" : "Pricier here", big: reg.average < nc ? `Save $${((nc - reg.average) * 15).toFixed(2)}` : `$${((reg.average - nc) * 15).toFixed(2)} more`, label: "a fill-up here vs. NC's average",
          viz: VIZ.bars([{ label: "Here", value: reg.average, text: usd(reg.average), mine: true }, { label: "NC", value: nc, text: usd(nc) }, us ? { label: "U.S.", value: us, text: usd(us) } : null].filter(Boolean)) }),
        train && tile("gl-train", "train", { hero: true, inside: mins < 60 ? `${Math.max(0, Math.round(mins))}m` : train.at.getDate() !== now.getDate() ? "Tmrw" : `${Math.floor(mins / 60)}:${String(Math.round(mins % 60)).padStart(2, "0")}`, icon: "train", color: "#1d4e89", title: "All aboard!", viz: VIZ.ring(1 - mins / 180),
          label: `${train.service} to ${train.to}, ${train.at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` }),
        road && tile("gl-roads", "incidents", { icon: "cone", color: "#e07b24", title: "Roads", viz: VIZ.lights(road.tone), big: road.tone === "unknown" ? "No update" : road.tone === "ok" ? "Smooth sailing" : roadBig, tone: road.tone,
          label: road.tone === "unknown" ? "NCDOT not read lately" : road.tone === "ok" ? `${road.text}, says NCDOT` : roadSub || "Kannapolis area, from NCDOT" }),
        bus && hrs && tile("gl-bus", "rider", { icon: "bus", color: "#041a71", title: "Rider buses", big: bus.running ? `Hop on, ${t.rider.fare || "$2"}` : bus.holiday ? "Holiday" : "Parked",
          viz: bus.holiday ? null : VIZ.day(hrs.map(toMin), now.getHours() * 60 + now.getMinutes()), label: bus.running ? `a ride, ${bus.short.replace(/^Running /, "")}` : bus.short.replace(/^Not running · /, "") }),
        out && tile("gl-commute", "commuting", { icon: "road", color: "#6a5acd", title: "Out the door", big: `${Math.round(share * 10)} in 10`, viz: VIZ.people(Math.round(share * 10)),
          label: `of us work out of town (${out.commute_out.toLocaleString()}); ${out.commute_in.toLocaleString()} come in (Census, ${cm.year})` }),
      ].filter(Boolean);
      // a crash or full closure: one big Heads up! tile with all of it (what, where, since when, NCDOT's words, the sign,
      // the nearest camera), alone beside the lead-in so people can focus; the cluster goes back to its six when it
      // clears (Dec. 23, 2026: "the head's up tile could be bigger, to include all relevant information, including
      // closest camera, then cluster returns to normal after clear"; "in this crash case, people need to focus. Hide fill
      // 'er up and All aboard")
      if (lead && !all && heat(byId.get("transportation"))?.level === "focus") return [["gl-alert", "s", () => SHAPED.roadAlert({ e: lead, inc, sign, cam, now, more: signsNear(lead, inc).length - 1 }), "incidents"]];
      return six;
    },
    // full width on Home (Dec. 23, 2026): the lead-in, the next trains in a tall tile, gas and road incidents
    band: { lead: "tall", tiles: [["gas", "m"], ["trainTall", "tall", SHAPED.trainTall, "train"], ["incidents", "m"]], areas: '"st a b b" "st a c c"' }, // the bridge: the transportation tab's own chapters on its page
    row: [["gas", "m"], ["train", "s"]], name: "Transit", slug: "transportation", color: "var(--icon-3)",
    // during a crash or closure the lead-in leads with it: the road, then DriveNC's own kind of event and where (the owner,
    // Dec. 23, 2026: Transit's lead-in "could lead with the crash instead"); the rest of the time, gas
    big: () => {
      const e = roadAlert();
      if (e) return { n: roadLabel(e), label: [e.full_closure ? "all lanes closed" : subtypeLabel(e).toLowerCase(), place(e) ? `near ${place(e)}` : ""].filter(Boolean).join(", ") };
      const G = D("gas"), g = G?.grades.regular.stations[0]; if (!g) return null;
      // backups, for when a tile beside it already shows the cheapest price (noRepeat): the area's price over the month
      const hi = G.history?.length ? G.history.reduce((a, x) => (x.regular > a.regular ? x : a)) : null, now0 = G.history?.at(-1);
      const fromHigh = hi && now0 && hi.regular - now0.regular >= 0.05 ? { n: `${Math.round((hi.regular - now0.regular) * 100)}¢`, label: `less a gallon than on ${new Date(`${hi.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}, the month's high` } : null;
      return { n: `$${g.price.toFixed(2)}`, label: `cheapest regular, ${g.name}`, alts: [fromHigh].filter(Boolean) };
    },
    home: [["trainTall", "tall", SHAPED.trainTall, "train"], ["gas", "m"], ["incidents", "m"]], page: "transportation",
    // a crash or closure happening now puts Transit right under Today, its Roads tile the sign (Dec. 23, 2026: "I
    // expected to see a crash at the top of the page")
    when: ({ hour, weekend }) => (weekend ? 4 : hour >= 6 && hour < 9 ? 9 : hour >= 15 && hour < 18 ? 8 : 5),
    lede: () => {
      const t = D("train") ? nextTrains(D("train"), { n: 1, now: NOW() })[0] : null;
      return [t ? `Next train: ${clock(t.time)} to ${t.to}.` : "Trains, buses, roads and gas."];
    } },
  { id: "schools", chapters: "schools",
    // glance tiles with pictures (Dec. 23, 2026: "Continue on with glance tile work"): each district's next change
    // (back in class, or the next day off), the year's progress, the school day's hours, the KCS Board's next meeting.
    // A day without students: a weekend, or inside a holiday, break or workday on the district's own calendar.
    glance: () => {
      const now = NOW(), key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const off = (K, d) => { const k = key(d); return d.getDay() === 0 || d.getDay() === 6 || k < K.first_day || k > K.last_day
        || K.events.some((e) => ["holiday", "break", "workday"].includes(e.kind) && k >= e.date && k <= (e.end || e.date)); };
      const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
      const short = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
      const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), wd = (d) => d.toLocaleDateString("en-US", { weekday: "long" });
      const t0 = new Date(now); t0.setHours(12, 0, 0, 0);
      const district = (k, icon) => {
        const K = D(k); if (!K?.events || key(t0) > K.last_day) return null;
        const color = K.color || "#13914a", name = K.id?.toUpperCase?.() || k.toUpperCase();
        if (off(K, t0) && key(t0) >= K.first_day) { // out now: back when, and how much of the time off is gone
          let a = t0; while (off(K, add(a, -1)) && key(add(a, -1)) >= K.first_day) a = add(a, -1);
          let b = t0; while (off(K, b)) b = add(b, 1);
          const left = Math.round((b - t0) / 864e5), all = Math.round((b - a) / 864e5);
          // all three districts alike (Dec. 23, 2026: "KCS looks slightly different than other two. Fix.")
          return { k, name, back: true, o: { icon, color, title: `${name} back in class`, big: `${left} sleep${left === 1 ? "" : "s"}`,
            viz: () => VIZ.ring(1 - left / all), label: `till ${wd(b)}, ${md(b)}` } };
        }
        let b = t0; while (!off(K, b) || [0, 6].includes(b.getDay())) b = add(b, 1); // the next weekday off
        const ev = K.events.find((e) => key(b) >= e.date && key(b) <= (e.end || e.date)), left = Math.round((b - t0) / 864e5);
        return { k, name, o: { icon, color, title: `${name}: next day off`, big: md(b), viz: () => VIZ.ring(1 - Math.min(left, 30) / 30), label: `${wd(b)}: ${ev?.title || "no school"}` } };
      };
      // districts with the same news share one tile (Dec. 27, 2026: "obvious duplication"): "KCS & CCS back in class"
      const districts = () => {
        const groups = [];
        for (const d of [district("kcs", "school"), district("ccs", "school"), district("rss", "school")].filter(Boolean)) {
          const g = groups.find((x) => x[0].o.big === d.o.big && x[0].o.label === d.o.label && x[0].o.title.endsWith(d.o.title.slice(d.name.length)));
          if (g) g.push(d); else groups.push([d]);
        }
        return groups.map((g) => { const names = g.map((d) => d.name), joined = names.length > 2 ? `${names.slice(0, -1).join(", ")} & ${names.at(-1)}` : names.join(" & ");
          const t = tile(`gl-${g[0].k}`, g[0].k, { ...g[0].o, viz: g[0].o.viz(), title: g[0].o.title.replace(g[0].name, joined) }); t.back = g[0].back; return t; });
      };
      const kcs = D("kcs"), board = D("kcsboard");
      const nextIn = (K) => { let b = add(t0, 1); while (off(K, b)) b = add(b, 1); return b; }; // the next day with students
      let done = 0; if (kcs?.first_day) for (let d = new Date(`${kcs.first_day}T12:00`); d < t0; d = add(d, 1)) if (!off(kcs, d)) done++;
      const total = kcs?.student_days;
      // the day's first bell to its last, across every KCS school (Dec. 27, 2026: it showed only the elementary schools'
      // 8:35, and the middle school rings first, at 7:15); McKnight / Head Start is pre-K, left out
      const bells = (kcs?.times || []).filter((x) => /elementary|middle|high/i.test(x.school)).sort((a, b) => a.start.localeCompare(b.start));
      const first = bells[0], last = bells.reduce((m, x) => (!m || x.end > m.end ? x : m), null);
      const grade = (x) => x.school.replace(/ schools?$/i, "").toLowerCase();
      const hm = (x) => { const [a, b] = x.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")}`; }, mins = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
      const meet = board?.meetings?.find((m) => m.date >= key(t0));
      return [
        ...districts(),
        total && done <= total && tile("gl-schoolyear", "kcs", { icon: "events", color: "#13914a", title: "School year", big: Math.abs(done / total - 0.5) < 0.03 ? "Halfway there!" : `${Math.round((done / total) * 100)}% done`,
          viz: VIZ.ticks(done, total), label: `KCS: ${done} of ${total} days, a mark each` }),
        first && tile("gl-bell", "kcs", { icon: "school", color: "#13914a", title: "School bells", big: off(kcs, t0) ? "Silent" : `${hm(first.start)}–${hm(last.end)}`,
          viz: VIZ.day([mins(first.start), mins(last.end)], now.getHours() * 60 + now.getMinutes()),
          label: off(kcs, t0) ? `ring again ${md(nextIn(kcs))} at ${hm(first.start)} (KCS ${grade(first)})` : `KCS: ${bells.map((x) => `${grade(x)} ${hm(x.start)}`).join(", ")}` }),
        meet && tile("gl-kcsboard", "kcsboard", { icon: "gavel", color: "#5c6bc0", title: "KCS Board", viz: VIZ.month(new Date(`${meet.date}T12:00`), now), big: short(new Date(`${meet.date}T12:00`)), label: `${meet.kind}, ${hm(meet.time)} PM` }),
      ].filter(Boolean);
    },
    // full width on Home (Dec. 23, 2026): the lead-in, the KCS calendar in a tall tile, Winter Break large
    band: { lead: "tall", tiles: [["winterbreak", "l"], ["calendarTall", "tall", () => SHAPED.calendarTall("kcs"), "kcs"]], areas: '"st a b b" "st a b b"' }, // the bridge: the schools tab's own chapters on its page
    duo: [["calendarTall", "tall", () => SHAPED.calendarTall("kcs"), "kcs"], ["winterbreak", "s"]], row: [["winterbreak", "m"], ["kcs", "s"]], name: "Schools", slug: "schools", color: "#d9a400", // school-bus yellow (Dec. 24, 2026: "city, transit, schools lead-ins on home are all green")
    big: () => { const t = NOW().toISOString().slice(0, 10), e = D("kcs")?.events?.find((x) => x.date > t);
      return e ? { n: day(new Date(`${e.date}T12:00`), { month: "short", day: "numeric" }), label: `next on the KCS calendar: ${e.title}` } : null; },
    home: [["winterbreak", "l"], ["kcs", "s"], ["ccs", "s"]], page: "schools",
    when: ({ hour, weekend }) => (weekend ? 2 : hour >= 6 && hour < 9 ? 8 : hour >= 14 && hour < 17 ? 6 : 4),
    lede: () => {
      const k = D("kcs"), t = NOW().toISOString().slice(0, 10), e = k?.events?.find((x) => x.date > t);
      return ["Calendars, boards and buses for three school districts."];
    } },
  // Each cluster answers one question a person asks, with its best tiles (Dec. 23, 2026: "make sure clusters contain
  // the best, most logical tiles"): Jobs near Kannapolis first; Utilities the trash, the bill, the water; Food what's open
  // and the health grades; City the Council, its meetings, its notices.
  { id: "city",
    // the trial of glance tiles (Dec. 23, 2026: "try it on one cluster first"): six small tiles, one fact each
    glance: () => {
      const w = D("waste"), u = D("utility"), dr = D("drought"), cm = nextCouncil();
      const t = new Date(NOW()), ymdNow = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
      const leaf = w?.leaf_season && ymdNow >= w.leaf_season.start && ymdNow <= w.leaf_season.end ? w.leaf_season : null;
      const g = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      return [
        w && g("gl-missed", "waste", { icon: "trash", color: "#1f8a8a", title: "Trash left behind?", big: w.missed?.phone || w.phone, label: "Call within 24 hours", action: { href: `tel:${(w.missed?.phone || w.phone).replace(/\D/g, "")}`, label: "Call" } }),
        u && g("gl-bill", "utility", { icon: "bill", color: "#2e7d5b", title: "Your bill", big: "Pay online", label: `or by phone, ${u.phones?.pay_by_phone}`, action: { href: u.portal, label: "Pay" } }),
        ["gl-water", "s", SHAPED.waterGlance, "water"],
        dr?.city && g("gl-drought", "drought", { icon: "gauge", color: "#2a78d6", title: "Water the lawn?", hero: true, viz: VIZ.gauge(Object.keys(dr.levels || {}).length || 5, dr.city.level), big: dr.city.level === 0 ? "Go for it" : dr.city.name, label: `${dr.city.level === 0 ? "no water restrictions, " : ""}since ${new Date(`${dr.city.effective}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` }),
        cm && g("gl-council", "meetings", { icon: "gavel", color: "#5c6bc0", title: "City Council", hero: true, viz: VIZ.page(new Date(cm.start)), label: `Pull up a chair, ${clock(cm.start.slice(11, 16))}` }),
        leaf ? g("gl-leaf", "waste", { icon: "leaf", color: "#b5651d", title: "Loose leaves", viz: VIZ.split(NOW() - new Date(`${leaf.start}T00:00`), new Date(`${leaf.end}T23:59`) - new Date(`${leaf.start}T00:00`)), big: `Through ${new Date(`${leaf.end}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`, label: "Rake 'em to the curb, no bags" })
          : g("gl-bulky", "waste", { icon: "trash", color: "#8a6d3b", title: "Bulky items", big: "Every 2 weeks", label: "At the curb" }),
      ].filter(Boolean);
    },
    big: () => {
      const w = D("waste"); if (!w) return null;
      const t = new Date(NOW()); t.setHours(0, 0, 0, 0); const day = (d) => new Date(`${d}T12:00`), soon = (d) => day(d) >= t && day(d) - t < 14 * 864e5;
      const next = [...(w.delay_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: pickups run a day late`]),
        ...(w.yard_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: no yard-waste pickup`])].sort()[0];
      if (next) return { n: day(next[0]).toLocaleDateString("en-US", { month: "short", day: "numeric" }), label: next[1] };
      // not the missed-pickup phone: the Trash Left Behind? tile beside it shows that number (Dec. 27, 2026: "4444 number
      // appears twice prominently"). After Christmas, the trees (the City's own words); otherwise how much the curb takes
      const m = t.getMonth(), trees = w.christmas_trees && ((m === 11 && t.getDate() >= 26) || m === 0);
      if (trees) return { n: "Curbside", label: "Christmas trees, decorations off, on your yard-waste day" };
      return w.services?.length ? { n: w.services.length, label: "kinds of pickup at the curb: garbage, recycling, yard waste and more" } : null;
    },
    duo: [["pickupsTall", "tall", SHAPED.pickupsTall, "waste"], ["utility", "s"]], row: [["waste", "m"], ["utility", "s"]], name: "City", slug: "city", color: "#5c6bc0", // indigo (Dec. 24, 2026: every cluster its own color, set B)
    home: [["waste", "l"], ["utility", "s"], ["water", "s"]], page: "city", chapters: "city", // the City tab, whole (Dec. 23, 2026: Utilities renamed City, then the two City clusters merged)
    when: ({ hour, weekend }) => { const m = nextCouncil(); return Math.max(m && new Date(m.start) - NOW() < 2 * 864e5 ? 9 : 3, nowLine(/pickup|trash|recycl/i) ? 8 : weekend ? 2 : hour < 10 ? 5 : 3); },
    lede: () => ["Trash, water and your bill, the Council, and who to call."] },
  { id: "food", chapters: "food", // the bridge: the food tab's own chapters on its page
    // glance tiles with pictures (Dec. 23, 2026): the lead-in has what's open; these the health grades, and food
    // help (CCM's pantry by its own status, closings honored; the pantries in Kannapolis; what CCM did last year)
    glance: () => {
      const now = NOW(), ins = D("inspections"), ccm = D("ccm"), food = D("food");
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const last = (ins?.places || []).filter((p) => p.inspections?.length).map((p) => ({ p, i: p.inspections[0] }));
      const A = last.filter((x) => x.i.score >= 90).length, avg = last.length ? last.reduce((n, x) => n + x.i.score, 0) / last.length : 0;
      const hist = Array.from({ length: 11 }, (_, k) => last.filter((x) => Math.floor(x.i.score) === 90 + k).length);
      const newest = [...last].sort((a, b) => b.i.date.localeCompare(a.i.date))[0];
      const ps = ccm?.crisis_center ? pantryStatus(ccm, now) : null, mins = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
      const todayHours = ccm?.crisis_center?.hours.filter((r) => r.days.includes(now.getDay())).map((r) => [mins(r.open), mins(r.close)]) || [];
      const fed = ccm?.stats?.find((x) => /people fed/.test(x.label)), pop = D("census")?.geographies?.Kannapolis?.population;
      // after a closing, the first day with hours and no posted closing, by its date ("opens Mon, Jan 4")
      const reopen = () => { for (let i = 1; i <= 30; i++) { const d = new Date(now); d.setDate(d.getDate() + i);
        const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (ccm.crisis_center.hours.some((r) => r.days.includes(d.getDay())) && !(ccm.closings || []).some((c) => c.start <= k && k <= c.end))
          return `opens ${d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}`; } return "see the window"; };
      return [
        last.length && tile("gl-grades", "inspections", { icon: "clipboard", color: "#4d8a6d", title: "Restaurant A's", hero: true, inside: `${A}`, viz: VIZ.ring(A / last.length),
          label: `of ${last.length} places to eat got an A` }),
        last.length && tile("gl-scores", "inspections", { icon: "clipboard", color: "#4d8a6d", title: "Kitchen scores", hero: true, big: avg.toFixed(1), viz: VIZ.cols(hist),
          label: "restaurant average" }),
        newest && tile("gl-inspected", "inspections", { icon: "clipboard", color: "#4d8a6d", title: newest.i.score === 100 ? "Perfect 100!" : "Just inspected", big: `${newest.i.score % 1 ? newest.i.score.toFixed(1) : newest.i.score}`,
          viz: VIZ.ring(newest.i.score / 100), label: `${newest.p.name}'s kitchen, ${new Date(`${newest.i.date}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}` }),
        ps && tile("gl-pantry", "ccm", { icon: "basket", color: "#b5651d", title: "CCM food pantry", big: ps.closing ? "Closed" : todayHours.length ? "Open today" : "Closed today", // posted hours (Dec. 24, 2026), never "open now"
          viz: VIZ.day(ps.closing ? [] : todayHours, now.getHours() * 60 + now.getMinutes()), label: ps.closing ? `${ps.closing.reason}; ${reopen()}` : ps.label }),
        food?.kannapolis?.length && tile("gl-pantries", "food", { icon: "basket", color: "#b5651d", title: "Food help", viz: VIZ.dots(food.kannapolis.length), big: `${food.kannapolis.length} places`, label: "in Kannapolis: pantries, meals, WIC, SNAP" }),
        fed && tile("gl-ccmfed", "ccm", { icon: "heart", color: "#b5651d", title: "Fed by CCM", big: fed.value,
          viz: pop ? VIZ.bars([{ label: "Fed", value: Number(fed.value.replace(/[^0-9]/g, "")), text: fed.value, mine: true }, { label: "Town", value: pop, text: pop.toLocaleString() }]) : null, label: pop && Number(fed.value.replace(/[^0-9]/g, "")) > pop ? `people CCM fed in a year: more than live in Kannapolis (${pop.toLocaleString()})` : `people fed in ${ccm.impact?.year || "a year"}` }),
      ].filter(Boolean).sort((x, y) => (x[0] === "gl-pantry" && !!ps?.closing) - (y[0] === "gl-pantry" && !!ps?.closing)); // a closed pantry (an empty day bar) goes last (Dec. 28, 2026: "oddly not right for this cluster")
    },
    // Help folded in (Dec. 23, 2026: "Fold Help cluster tiles into Food cluster"): where to eat and where to get
    // food help, side by side; Homeless Students went to Schools' page, Paratransit to Transit's (their tabs')
    duo: [["eatNowTall", "tall", () => SHAPED.openNowTall(EAT, "Open now", "cup", "#d9822b"), "page:food"], ["food", "s"]],
    row: [["inspections", "m"], ["food", "s"]], name: "Food & Drink", slug: "food", color: "#d64b3a", // tomato red, apart from Schools' yellow (Dec. 24, 2026)
    // a count, never "open now" (Dec. 24, 2026: "I don't want to be wrong when [a] shop is open/closed")
    big: () => { const n = EAT.filter(D).length; return { n, label: "local places to eat" }; },
    home: [["eatNowTall", "tall", () => SHAPED.openNowTall(EAT, "Open now", "cup", "#d9822b"), "page:food"], ["inspections", "m"], ["food", "m"]], page: "food",
    extra: ["ccm"],
    when: ({ hour, weekend }) => (weekend ? 8 : hour >= 11 && hour < 14 ? 9 : hour >= 17 && hour < 20 ? 7 : 3),
    lede: () => { const o = openNow(EAT); return ["Where to eat, and where to get food help."]; } },
  { id: "shopping", // full width on Home (Dec. 23, 2026: "on home, Shop cluster should be full width"): the lead-in
    // and three shops, each a tall tile
    // the shows stay (Dec. 23, 2026: "I love dixie cleaners animation ... surcee candle is another"): Dixie's conveyor
    // and Surcee's candle as their own tiles, and a tall shop beside them, Ellestique and Spice & Tea taking turns by day
    band: { lead: "tall", get tiles() { const day = Math.floor(NOW().getTime() / 864e5), tall = ["ellestique", "spicetea"][day % 2];
        return [["dixie", "m"], ["surcee", "s"], [tall, "tall", () => SHAPED.shopTall(tall), tall], ["falls", "s"]]; }, areas: '"st b b c" "st a d c"' },
    duo: [["shopsNowTall", "tall", () => SHAPED.openNowTall([...DOWNTOWN, ...AROUND], "Open now", "bag", "#c2185b"), "page:shopping"], ["surcee", "s"]], row: [["surcee", "m"], ["ellestique", "s"]], name: "Shop", slug: "shopping", color: "#d0459a", page: "shopping", chapters: "shopping", // the Shopping tab's own chapters (Dec. 23, 2026)
    big: () => { const n = [...DOWNTOWN, ...AROUND].filter(D).length, d = DOWNTOWN.filter(D).length; return { n, label: `local shops, ${d} of them Downtown` }; },
    home: [["surcee", "tall", () => SHAPED.shopTall("surcee"), "surcee"], ["ellestique", "tall", () => SHAPED.shopTall("ellestique"), "ellestique"],
      ["spicetea", "tall", () => SHAPED.shopTall("spicetea"), "spicetea"]],
    when: ({ hour, weekend }) => (weekend ? 9 : hour >= 10 && hour < 18 ? 5 : 2),
    // a fact, not "open now" (Dec. 24, 2026: "I don't necessarily like the 'open now' thing, but I like big facts")
    lede: () => { const n = [...DOWNTOWN, ...AROUND].filter(D).length, d = DOWNTOWN.filter(D).length;
      return [n ? `${n} local shops, ${d} of them Downtown, on West Avenue, Main and around town.` : "On West Avenue, Main and around town."]; } },
  { id: "jobs", chapters: "jobs", // the bridge: the jobs tab's own chapters on its page
    // glance tiles with pictures (Dec. 23, 2026: "Transit looks amazing! Continue on with glance tile work"); the
    // lead-in has the total, so these: what's new, in which fields, where most, part-time, the jobless rate, KANDEX
    glance: () => {
      const now = NOW(), j = D("jobs"), u = D("unemployment"), st = D("stocks");
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens: opens.replace(/^page:/, ""), color: "#3a8f6a", ...o }), opens];
      const emps = (j?.employers || []).filter((e) => e.jobs?.length), all = emps.flatMap((e) => e.jobs);
      const day0 = new Date(now); day0.setHours(12, 0, 0, 0);
      const dayKey = (k) => { const d = new Date(day0); d.setDate(d.getDate() - k); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
      const perDay = Array.from({ length: 14 }, (_, i) => all.filter((x) => x.first_seen === dayKey(13 - i)).length);
      const week = perDay.slice(7).reduce((a, b) => a + b, 0);
      const bySector = Object.entries(emps.reduce((m, e) => ((m[e.sector] = (m[e.sector] || 0) + e.jobs.length), m), {})).sort((a, b) => b[1] - a[1]);
      const sectorName = (k) => j.sectors[k]?.label || k, top = [...emps].sort((a, b) => b.jobs.length - a.jobs.length);
      const pt = all.filter((x) => x.part_time).length, eve = all.filter((x) => x.evening).length;
      const kan = u?.areas?.find((a) => a.id === "kannapolis"), last = (n) => u?.areas?.find((a) => a.name === n)?.rates.at(-1)?.rate;
      const monthName = (m) => new Date(`${m}-15T12:00`).toLocaleDateString("en-US", { month: "short" });
      const pct = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(1)}%`;
      return [
        all.length && tile("gl-jobsnew", "page:jobs", { hero: true, icon: "briefcase", title: "Fresh jobs", big: `${week} new`, viz: VIZ.cols(perDay), label: `this week, about ${Math.round(week / 7)} a day` }),
        bySector.length && tile("gl-jobsfield", "page:jobs", { icon: "briefcase", title: "By field", big: `${bySector[0][1].toLocaleString()} in ${sectorName(bySector[0][0]).toLowerCase()}`,
          viz: VIZ.bars(bySector.slice(0, 3).map(([k, n], i) => ({ label: sectorName(k), value: n, text: n.toLocaleString(), mine: i === 0 })), { stack: true }) }),
        top.length && tile("gl-jobsmost", `job-${top[0].slug}`, { icon: "briefcase", title: "Hiring the most", big: top[0].jobs.length.toLocaleString(), label: `jobs open at ${top[0].name}`,
          viz: VIZ.split(top[0].jobs.length, all.length) }),
        all.length && tile("gl-jobspt", "page:jobs", { icon: "briefcase", title: "Part-time", big: `${pt.toLocaleString()} gigs`, viz: VIZ.split(pt, all.length),
          label: `of ${all.length.toLocaleString()}; ${eve.toLocaleString()} on evenings` }),
        kan?.rates?.length > 1 && tile("gl-unemp", "unemployment", { icon: "chart", color: "#3f7cc4", title: "Jobless rate", big: `${kan.rates.at(-1).rate}%`, tone: kan.rates.at(-1).rate < last("United States") ? "ok" : null,
          viz: VIZ.spark(kan.rates.slice(-24).map((r) => r.rate)), label: `${kan.rates.at(-1).rate < last("United States") ? "beats the U.S." : "vs. the U.S."} (${last("United States")}%); NC ${last("North Carolina")}%, ${monthName(kan.rates.at(-1).month)}` }),
        st?.index?.length > 1 && tile("gl-kandex", "stocks", { hero: true, icon: "growth", color: "#2e8b57", title: "KANDEX", big: `$${Math.round((st.index.at(-1) / st.baseline) * 1000).toLocaleString()}`,
          viz: VIZ.spark(st.index), label: "$1,000 that rode KANDEX since Jan. 2" }),
      ].filter(Boolean);
    },
    duo: [["jobsTall", "tall", SHAPED.jobsTall, "jobs"], ["job-atrium", "s"]], row: [["job-kcs", "m"], ["job-atrium", "s"]], name: "Jobs", slug: "jobs", color: "#9c5cd4", page: "jobs",
    big: () => { const e = (D("jobs")?.employers || []).filter((x) => x.jobs?.length); return { n: e.reduce((n, x) => n + x.jobs.length, 0).toLocaleString(), label: `openings at the ${e.length} employers we follow` }; },
    home: [["job-kcs", "l"], ["jobsTall", "tall", SHAPED.jobsTall, "jobs"]],
    when: ({ hour, weekend, dow }) => (dow === 3 ? 9 : weekend ? 2 : hour < 12 ? 6 : 4), // Wednesdays: Work Wednesday
    lede: () => ["Checked every day, from each employer's own job board."] },
  { id: "news", // the front page in a tile, and the News page the live site's newspaper (Dec. 23, 2026: "my live site news
    // tab is a beautiful newspaper layout. I want to keep that. maybe we need a new news widget"). Missing joined it (the owner,
    // Dec. 23, 2026: "I don't understand the Missing cluster, which also contains news"): the newspaper has its own Have You
    // Seen Them? box, so the faces sit beside the front page, in Missing's old place near the top, all day
    always: 2, name: "News", slug: "news", color: "#b0304f", // burgundy (Dec. 24, 2026: "one could see the solid burgundy background a little better"), deeper than Shop's rose
    duo: [["frontTall", "tall", () => SHAPED.frontTile("tall"), "frontpage"], ["obits", "s"]], row: [["frontM", "m", () => SHAPED.frontTile("m"), "frontpage"], ["compass", "s"]],
    home: [["frontL", "l", () => SHAPED.frontTile("l"), "frontpage"], ["missingTall", "tall"]],
    big: () => { const f = frontPicks(); return f.count ? { n: f.count, label: `stories from ${f.outlets} local newsrooms` } : null; }, // the newspaper's own ears
    // its sections, as today's newspaper has them (drawn out of sight, read from its own headings; Dec. 23, 2026: "you
    // could mention the various sections within news"); the Missing tile beside it asks "Have you seen them?" itself
    lede: () => (newsSections().length ? [] : ["Today's front page, arranged automatically from local newsrooms."]),
    list: () => newsSections() },
  { id: "fun",
    // glance tiles, the fun ones (Dec. 23, 2026: "think fun"; "more fun now. the target audience is always every day
    // citizens"): movie night at the Gem, the hometown album countdown, a Hall of Famer's birthday, the newest K-Town Connection, KTV,
    // pickleball. Each from its widget's own data.
    glance: () => {
      const now = NOW(), t0 = new Date(now); t0.setHours(0, 0, 0, 0);
      const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
      const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), wd = (d) => d.toLocaleDateString("en-US", { weekday: "long" });
      const sleeps = (n) => `${n} sleep${n === 1 ? "" : "s"}`;
      const gem = D("gem"), M = D("marlowe"), N = D("ncmhof"), ktv = D("ktv"), pb = D("pickleball"), tr = D("trails");
      let film = null; try { film = gem ? gemLineup(gem).now : null; } catch { /* the window has it */ }
      const adult = gem?.prices?.find((p) => /adult/i.test(p.who))?.price, kid = gem?.prices?.find((p) => /kid/i.test(p.who))?.price;
      const al = M?.album?.date ? albumState(M.album, now) : null;
      let bd = null; try { bd = N?.inductees ? birthdays(N, now)[0] : null; } catch { /* the window has it */ }
      const kt = D("ktown")?.episodes?.[0], eps = (D("ktown")?.episodes || []).slice(0, 8).reverse(); // the last eight, oldest first: views of each
      return [
        // Greenways & Trails (Dec. 26, 2026): the Thread Trail open in the city, beside what's planned in it; first in
        // its first week (pulse.js NEW_WIDGETS), so the animated tiles that take spots from the end leave it on Home
        tr?.miles && freshWidgets(now).has("trails") && tile("gl-trails", "trails", { icon: "trail", color: tr.color || "#3a8f4e", title: "Take a walk", viz: VIZ.split(tr.miles.open_city, tr.miles.open_city + tr.miles.planned_city),
          big: `${tr.miles.open_city} miles`, label: `of greenway on the Carolina Thread Trail, ${tr.miles.planned_city} more planned in the city` }),
        film && tile("gl-gem", "gem", { icon: "film", color: "#b83b5e", title: "Movie night", viz: adult ? VIZ.ticket(adult) : null, big: film.title,
          label: [adult, kid && `kids ${kid}`].filter(Boolean).join(", ") + ", at the Gem" }),
        al && !al.out && tile("gl-album", "marlowe", { hero: true, inside: String(al.days), icon: "guitar", color: "#b5651d", title: "Kameron's new album",
          viz: VIZ.ring(1 - Math.min(al.days, 60) / 60), label: `${al.days === 1 ? "sleep" : "sleeps"} till ${wd(new Date(`${M.album.date}T12:00`))}, ${md(new Date(`${M.album.date}T12:00`))}` }),
        bd && bd.days <= 31 && tile("gl-bday", "ncmhof", { icon: "cake", color: "#a0522d", title: bd.days === 0 ? "Happy birthday!" : "Birthday in the Hall", viz: VIZ.life(+bd.born.slice(0, 4), bd.died ? +String(bd.died).slice(0, 4) : null, 1900, now.getFullYear()),
          // a ▶ beside the name when Apple has a preview of their song (Dec. 24, 2026: "if an apple music preview is
          // available, place play button beside name")
          big: bd.song?.preview ? h("span", { class: "gl-bd-name" }, bd.name, playBtn({ ...bd.song, title: `${bd.song.title.replace(/ \(Remastered\)$/, "")}, by ${bd.name}` })) : bd.name,
          label: `${bd.days === 0 ? "today" : bd.days === 1 ? "tomorrow" : `${wd(bd.on)}, ${md(bd.on)}`}${bd.died ? `, would be ${bd.years}` : `, turns ${bd.years}`}` }),
        kt && tile("gl-ktown", "ktown", { icon: "mic", color: "#7b2cbf", title: "Press play", big: `Episode ${kt.ep}`, viz: VIZ.cols(eps.map((e) => e.video?.views || 0)),
          label: `${kt.title.split(" | ")[0]}${kt.video?.views ? `: ${kt.video.views.toLocaleString()} views` : ""}` }),
        ktv?.channels?.length && tile("gl-ktv", "ktv", { icon: "tv", color: "#1b2f9e", title: "Grab the remote", viz: VIZ.keys(ktv.channels.length), big: `${ktv.channels.length} channels`,
          label: "of hometown TV: Earnhardt, K-Town, Swap 'N Shop…" }),
        pb && tile("gl-pickle", "pickleball", { icon: "paddle", color: pb.color || "#2e7d5b", title: "Pickleball", hero: true, viz: VIZ.dots(+pb.courts || 10, "court"), big: `${pb.courts || 10} courts`, label: "indoors, so rain can't stop you" }),
        // Greenways & Trails after its first week: last, a spot the animated tiles may take
        tr?.miles && !freshWidgets(now).has("trails") && tile("gl-trails", "trails", { icon: "trail", color: tr.color || "#3a8f4e", title: "Take a walk", viz: VIZ.split(tr.miles.open_city, tr.miles.open_city + tr.miles.planned_city),
          big: `${tr.miles.open_city} miles`, label: `of greenway on the Carolina Thread Trail, ${tr.miles.planned_city} more planned in the city` }),
      ].filter(Boolean);
    },
     // the Entertainment tab, whole (Dec. 23, 2026: "for today, my thinking is Entertainment tab to
    // Entertainment cluster"): its chapters on its page as the tab has them; Hometown folded back in
    band: { lead: "tall", tiles: [["ktv", "l"], ["funTall", "tall", SHAPED.funTall, "page:fun"]], areas: '"st b b a" "st b b a"' }, // tall, large, tall
    duo: [["funTall", "tall", SHAPED.funTall, "page:fun"], ["baseball", "s"]], row: [["parks", "m"], ["baseball", "s"]], name: "Entertainment", slug: "entertainment", color: "#11a0c4", // teal blue, apart from Today's blue
    big: () => { const c = cdLine(/Ballers|opener/i); const m = c?.[1]?.match(/(\d+)\s*(\w+)/); return m ? { n: m[1], unit: m[2], label: `to the ${c[0]}` } : null; },
    home: [["ktv", "l"], ["funTall", "tall", SHAPED.funTall, "page:fun"]],
    page: "fun", chapters: "fun",
    when: ({ hour, weekend }) => (hour >= 17 ? 9 : weekend ? 8 : hour >= 15 ? 5 : 2),
    lede: () => ["KTV, shows, hometown music, games and getting out."] },
];
const byId = new Map(CLUSTERS.map((c) => [c.id, c]));

function nextCouncil() {
  const now = NOW();
  return (D("meetings")?.meetings || []).filter((x) => x.category === "City Council" && !x.canceled && new Date(x.start) > now).sort((a, b) => a.start.localeCompare(b.start))[0];
}

/** Every tile on a cluster's page: its own list, or its tab's (less what clusters with their own lists claim). */
function pageTiles(c, defs) {
  let ids;
  if (Array.isArray(c.page)) ids = c.page;
  else {
    const claimed = new Set(CLUSTERS.filter((x) => Array.isArray(x.page) && x !== c).flatMap((x) => x.page));
    ids = (DEFAULT_MEMBERS[c.page] || []).filter((id) => !claimed.has(id) || c.page === "shopping");
    if (c.page === "jobs") ids = [...[...defs.keys()].filter((id) => id.startsWith("job-")), ...ids];
  }
  ids = [...ids, ...(c.extra || [])];
  return [...new Set(ids)].filter((id) => defs.has(id));
}

/** The clusters in order for now: the two always-there ones in their places, the rest by how much they matter. */
/** The newspaper's sections today, in its order: its own section headings, from a copy drawn out of sight. */
let newsSecs = null;
/** What's inside a cluster's page: its tab's chapters as they are today (pulse.js STORIES, via os.js), those with a
 *  widget the site has, a leading chapter first (Dec. 23, 2026: "the news lead-in shows what's inside; I think that
 *  is an effective strategy for lead-ins"). */
function inside(c) {
  try {
    const now = NOW(), day = now.toLocaleDateString("en-CA"), have = new Set(windowList().map((w) => w.id));
    const leads = (ch) => ch.leads === true || (ch.leads?.from && day >= ch.leads.from && day <= ch.leads.to);
    const chs = storyToday(c.page, now).filter((ch) => ch.ids?.some((id) => have.has(id)) && !/^About This Site$/.test(ch.name));
    return [...new Set([...chs.filter(leads), ...chs.filter((ch) => !leads(ch))].map((ch) => ch.name))];
  } catch { return []; }
}

function newsSections() {
  if (newsSecs) return newsSecs;
  try {
    const data = new Proxy({}, { get: (_, k) => (typeof k === "string" ? D(k) : undefined) });
    const page = frontPage(data, { open: () => {} });
    const skip = /Have You Seen Them/i; // beside it already, in its own tile
    const found = [...new Set([...page.querySelectorAll(".fp-section")].map((e) => e.textContent.trim()).filter((t) => t && !skip.test(t)))];
    const ORDER = ["In Brief", "More News", "From City Hall", "Around Cabarrus", "Columns", "Obituaries", "Public Notices", "Restaurant Grades"]; // a reader's order: news first, then the rest as drawn
    newsSecs = [...ORDER.filter((t) => found.includes(t)), ...found.filter((t) => !ORDER.includes(t))];
    newsSecs = newsSecs.map((t) => t.replace(/^Tonight's /, ""));
  } catch { newsSecs = []; }
  return newsSecs;
}

/** Each day's theme (Dec. 7, 2026, in the tabs' Home; brought to the clusters Dec. 27, 2026: "speak to the Marketing
 *  Monday, Work Wednesday; the each day features. show in the animation"): the day's clusters go right under Today, in
 *  this order, above the clock's picks; anything timely still outranks them. Friday: Friday Fill-Up in the morning,
 *  Friday Night Out from noon. The weekend: Sights & Sounds, Eat & Drink, then Shop Local, as the tabs' Home has it. */
export function dayTheme(dow, hour) {
  const WEEKEND = { name: "the weekend", say: "Sights & Sounds, Eat & Drink, Shop Local", ids: ["fun", "food", "shopping"] };
  return [WEEKEND, { name: "Marketing Monday", say: "local shops and places to eat", ids: ["shopping", "food"] },
    { name: "Town Hall Tuesday", say: "your City government", ids: ["city"] }, { name: "Work Wednesday", say: "who's hiring", ids: ["jobs"] },
    { name: "Getting Around Thursday", say: "commutes, trains, buses, gas and roads", ids: ["transportation"] },
    hour < 12 ? { name: "Friday Fill-Up", say: "the cheapest gas for the weekend", ids: ["transportation"] } : { name: "Friday Night Out", say: "movies, shows, games and dinner Downtown", ids: ["fun", "food"] },
    WEEKEND][dow];
}
const clockRank = (c, ctx) => { const t = dayTheme(ctx.dow, ctx.hour), k = t?.ids.indexOf(c.id) ?? -1; return k >= 0 ? 20 - k : c.when?.(ctx) ?? 0; };

function ordered() {
  const n = NOW(), ctx = { hour: n.getHours(), dow: n.getDay(), weekend: n.getDay() === 0 || n.getDay() === 6 };
  const rank = (c) => { const ht = heat(c); return ht ? 100 + ht.score : clockRank(c, ctx); }; // something timely outranks the day and the hour
  const news = byId.get("news"), newsHot = !!heat(news); // News in its third place, unless a story moves it (heat)
  const ranked = CLUSTERS.filter((c) => !c.always || (c === news && newsHot)).map((c) => [c, rank(c)]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  // something urgent (a crash or closure: when 11) goes first, above Today (Dec. 23, 2026: "I expected to see a
  // crash at the top of the page")
  // what takes focus goes above Today, what's growing right under it, then News and the rest by the hour
  const focus = ranked.filter((c) => heat(c)?.level === "focus"), grow = ranked.filter((c) => heat(c)?.level === "grow"), calm = ranked.filter((c) => !heat(c));
  if (focus.length || grow.length) { const k = Math.max(0, 2 - grow.length + (newsHot ? 1 : 0));
    return { full: [...focus, byId.get("today"), ...grow, newsHot ? null : news, ...calm.slice(0, k)].filter(Boolean), rest: calm.slice(k) }; }
  return { full: [byId.get("today"), ranked[0], byId.get("news"), ranked[1], ranked[2]].filter(Boolean), rest: ranked.slice(3) };
}

/** For the The Site Is Alive window (sections/alive.js; Dec. 27, 2026: "a citizen friendly explanation of
 *  how, when, and why the site can rearrange itself"): the real rules, not a picture of them. orderAt: every Home
 *  cluster on a quiet day at a given hour (Today, the top one, News, then the rest), by each cluster's own clock;
 *  now: Home's order this minute; rising: the most timely widgets right now and their reasons. */
export function explainHome() {
  const pick = (c) => c && { id: c.id, name: c.name, color: c.color };
  const orderAt = (dow, hour, clockOnly = false) => { // clockOnly: the hours alone, without the day's theme (the window's hour strips)
    const ctx = { hour, dow, weekend: dow === 0 || dow === 6 };
    const plain = { ...ctx, dow: ctx.weekend ? dow : 2 }; // clockOnly: a plain weekday, so Jobs' own Work Wednesday doesn't count either
    const ranked = CLUSTERS.filter((c) => !c.always && c.when).map((c) => [c, clockOnly ? c.when(plain) : clockRank(c, ctx)]).sort((a, b) => b[1] - a[1]).map(([c]) => c);
    return [byId.get("today"), ranked[0], byId.get("news"), ...ranked.slice(1)].filter(Boolean).map(pick); // every Home cluster, in order
  };
  const now = () => { try { return ordered().full.map(pick); } catch { return []; } };
  const rising = (n = 6) => { const T = timelyNow(); let have = new Map(); try { have = new Map(windowList().map((w) => [w.id, w.title])); } catch { /* none */ }
    return Object.entries(T).filter(([id, r]) => r?.score > 0 && have.has(id)).sort((a, b) => b[1].score - a[1].score).slice(0, n)
      .map(([id, r]) => ({ id, title: have.get(id), score: r.score, reason: r.reason })); };
  return { orderAt, now, rising, FOCUS, GROW, dayTheme };
}

/** Rising, growing, taking focus (Dec. 23, 2026: "I want other tiles and clusters to work the same way. Rising,
 *  increasing size, gaining temporary focus"): a cluster's most timely widget right now, by the site's own timely
 *  scores (pulse.js, the ones behind Right now). Urgent (a crash, a weather warning, the Council meeting live) takes the
 *  cluster over and puts it above Today; 70 and up otherwise (Council meeting day, a holiday trash delay, a big event
 *  today) moves the cluster up under Today and doubles that widget's tile. Below 70, nothing changes. When it passes, so does the focus. */
const FOCUS = 90, GROW = 70;
let heatCache = null;
// Worked out for every cluster at once, so a widget grows in only one: never one Today already shows (its events, the
// weather, the sky), and otherwise the first cluster whose page holds it
function heat(c) {
  if (!heatCache || heatCache.at !== NOW().getTime()) {
    const T = timelyNow(), by = new Map(), claimed = new Set(byId.get("today")?.page || []);
    let have = new Set(); try { have = new Set(windowList().map((w) => w.id)); } catch { /* none */ }
    const hot = Object.entries(T).filter(([id, r]) => r?.score >= GROW && have.has(id) && !claimed.has(id)).sort((a, b) => b[1].score - a[1].score);
    for (const cl of CLUSTERS) {
      // News too (Dec. 27, 2026: "News should be able to rise as much as it wants"): third only on a quiet day
      const pg = cl.page || (cl.id === "news" ? "news" : null);
      if (!pg || cl.always === 1) continue;
      let ids; try { ids = new Set(storyToday(pg, NOW()).flatMap((ch) => ch.ids || [])); } catch { continue; }
      const pick = hot.find(([id]) => ids.has(id) && !claimed.has(id));
      if (!pick) continue;
      const best = { id: pick[0], score: pick[1].score, reason: pick[1].reason };
      // taking focus is for safety and the moment itself: what the rules mark urgent (a weather watch or warning, the
      // Council meeting live) and NCDOT's crash or full closure (a partial closure can last weeks). Anything else
      // timely, however high (a holiday trash delay scores 92), grows.
      best.level = best.score >= FOCUS && (pick[1].urgent || (best.id === "incidents" && roadAlert())) ? "focus" : "grow";
      claimed.add(best.id); by.set(cl.id, best);
    }
    heatCache = { at: NOW().getTime(), by };
  }
  return c ? heatCache.by.get(c.id) || null : null;
}

/** A crash or full closure around Kannapolis right now (NCDOT), or null: what puts Transit at the top. A partial
 *  closure or roadwork can last weeks, so it doesn't. */
function roadAlert(now = NOW()) {
  const inc = D("incidents"); if (!inc || roadStatus(inc, now).tone !== "bad") return null;
  const e = leadEvent(inc, now);
  return e && (e.kind === "incident" || (e.full_closure && e.kind !== "roadwork")) ? e : null;
}

// ---- no obvious repeats (Dec. 27, 2026: "be cognizant of obvious duplication in clusters and defend against it") ----
// A lead-in's big fact never shows what a tile beside it already shows (the City lead-in's 704-920-4444 beside Trash
// Left Behind?). A distinctive number (a phone, a price, a percent, a time, a number in the thousands) repeats if it's
// anywhere in a neighbor's text; a small count only if a neighbor says it with the same word ("over 200 vendors"
// beside "200+ vendors"), so "10 parks" isn't caught by "5–10 PM"; words, if they're a neighbor's own big line. Then the
// fact's backups (its alts, from the same data) are tried in turn, and with none left the big fact comes off: the
// lead-in keeps its name, its sentence and its way in. Two tiles with the same big line are flagged in the local
// preview's console, to be fixed at the source.
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const bigLine = (el) => (el?.querySelector(".gl-big, .cl-big b")?.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
const withAlts = (el, big) => { if (el && big?.alts?.length) el._alts = big.alts; return el; };
function repeatsIn(n, label, text, bigs) {
  const nums = (String(n).match(/[$]?\d[\d,.:\-–]*\d[%¢]?|\d[%¢]?/g) || []);
  if (!nums.length) return bigs.includes(String(n).replace(/\s+/g, " ").trim().toLowerCase());
  const word = (String(label).match(/[A-Za-z]{3,}/) || [""])[0].slice(0, 4);
  return nums.some((x) => {
    const distinctive = /[$%:,¢\-–.]/.test(x) || x.replace(/\D/g, "").length >= 4;
    if (distinctive) return new RegExp(`(^|[^\\d])${esc(x)}(?![\\d])`).test(text);
    return word && new RegExp(`(^|[^\\d])${esc(x)}\\+?\\s+${esc(word)}`, "i").test(text);
  });
}
function noRepeat(grid, where = "") {
  const lead = grid.querySelector(":scope > .cl-story-tile, :scope > .cl-chapter-lead");
  const others = [...grid.children].filter((el) => el !== lead);
  const text = others.map((el) => el.textContent).join(" ").replace(/\s+/g, " "), bigs = others.map(bigLine).filter(Boolean);
  const big = lead?.querySelector(".cl-big"), b = big?.querySelector("b"), lab = big?.querySelector(".cl-big-label");
  if (big && b && repeatsIn(b.textContent, lab?.textContent || "", text, bigs)) {
    const was = b.textContent, alt = (big._alts || []).find((a) => !repeatsIn(a.n, a.label, text, bigs));
    if (alt) { b.textContent = titleCase(String(alt.n)); if (lab) lab.textContent = capFirst(alt.label); big.querySelector(".cl-big-unit")?.remove(); }
    else { big.remove(); lead.classList.add("cl-big-dropped"); }
    if (LOCAL) console.warn(`[clusters] ${where}: the lead-in's "${was}" repeats a tile beside it: ${alt ? `"${alt.n}" instead` : "dropped"}`);
  }
  if (LOCAL) { const seen = new Set(); others.forEach((el) => { const k = bigLine(el); if (k.length > 2 && seen.has(k)) console.warn(`[clusters] ${where}: two tiles both say "${k}"`); seen.add(k); }); }
  return grid;
}

// ---- tiles ----
// A lead-in carries the cluster's one big fact (a number from the data) or a picture already on the site (Dec. 23,
// 2026: lead-ins that earn their space), then a sentence, then the way into its page.
// Every lead-in alike (Dec. 23, 2026: "the Shop and Food lead-ins have images and aren't like the other info related
// lead-ins. I want them all to be consistent, ultimately leading people to the larger pages"): its name, one big fact, a
// sentence, "See all →". No pictures.
function leadIn(c, size) {
  const list = c.list ? c.list() : c.page ? inside(c) : [];
  const lines = list.length ? [] : c.lede().filter(Boolean), big = c.big?.(), pics = c.pic?.();
  // the story that moved News up, said in its lead-in (its tiles are the front page, which keeps its own order)
  const why = c.id === "news" ? heat(c) : null, whyEl = why ? h("p", { class: "cl-lede cl-lede-hot" }, why.reason) : null;
  const bigEl = big ? withAlts(h("div", { class: "cl-big" }, h("b", {}, titleCase(String(big.n))), big.unit ? h("span", { class: "cl-big-unit" }, titleCase(big.unit)) : null, h("span", { class: "cl-big-label" }, capFirst(big.label))), big) : null;
  const picEl = pics?.length ? h("div", { class: `cl-pics n${Math.min(pics.length, 4)}` }, pics.slice(0, 4).map((p) => h("img", { src: /^(https?:|\/)/.test(p.src) ? p.src : `/${p.src}`, alt: p.alt || "", loading: "lazy" }))) : null;
  const kicker = h("h2", { class: "cl-kicker" }, c.name), more = h("p", { class: "cl-more" }, "See all →"); // every lead-in the same way into its page (Dec. 23, 2026)
  const body = size === "s"
      ? h("div", { class: "tile-body cl-story" }, kicker, whyEl || picEl || bigEl || (lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null), more)
      : h("div", { class: "tile-body cl-story" }, kicker, whyEl, picEl, bigEl, lines[0] ? h("p", { class: "cl-lede" }, lines[0]) : null,
        list.length ? [h("div", { class: "mini-head cl-list-head" }, "Inside"), h("ul", { class: "cl-list" }, list.map((t) => h("li", {}, t)))] : null, picEl || bigEl ? null : lines.slice(1).map((l) => h("p", { class: "cl-sub" }, l)), more);
  // opens "cluster-<id>": no window by that name (the tap goes to the page), but its showings count as the lead-in's
  const el = buildTile({ id: `story-${c.id}`, opens: `cluster-${c.id}`, label: c.name, build: () => body }, size);
  if (!el) return null;
  el.querySelector(".tile-open")?.setAttribute("aria-label", `Open the ${c.name} page`);
  el.classList.add("cl-story-tile");
  if (picEl) el.classList.add("cl-has-pic");
  el.style.setProperty("--cl", c.color);
  // the lead-in opens its cluster's page (before the tile's own button sees the tap)
  el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); trackCluster(c.id, "lead-in"); if (c.open) openWindow(c.open); else go(c.id); } }, true);
  return el;
}

// ---- varied arrangements (Dec. 23, 2026: the clusters all looked the same) ----
// On a desktop each cluster takes one of a few arrangements, in turn, so the page has a rhythm: the lead-in on the left,
// on the right, or across the top; compact rows the same. An arrangement that doesn't fit a cluster's tiles is skipped.
// Areas: "st" the lead-in, "a" the first tile, "b" and "c" the next ones.
// The lead-in can sit anywhere in its cluster (Dec. 23, 2026: "it's okay for the Lead-in tile to be located anywhere in
// the cluster, adding visual variety"): first column, second, third, last, across the top or along the bottom.
const FULL = {
  left: { lead: "tall", fits: { "l,s,s": ["st a a b", "st a a c"], "l,tall": ["st a a b", "st a a b"], "tall,m,m": ["st a b b", "st a c c"] } },
  mid: { lead: "tall", fits: { "l,s,s": ["a a st b", "a a st c"], "l,tall": ["a a st b", "a a st b"], "tall,m,m": ["a st b b", "a st c c"] } },
  right: { lead: "tall", fits: { "l,s,s": ["a a b st", "a a c st"], "l,tall": ["b a a st", "b a a st"], "tall,m,m": ["b b a st", "c c a st"] } },
  bottom: { lead: "m", fits: { "l,s,s": ["a a b c", "a a st st"] } },
  second: { lead: "tall", fits: { "l,s,s": ["b st a a", "c st a a"], "l,tall": ["b st a a", "b st a a"], "tall,m,m": ["b b st a", "c c st a"] } },
  top: { lead: "m", fits: { "l,s,s": ["st st a a", "b c a a"] } },
};
const FULL_ORDER = ["left", "mid", "bottom", "right", "second", "top"];
const COMPACT = {
  c1: { lead: "s", fits: { "m,s": ["st a a b"] } },
  c3: { lead: "m", fits: { "m,s": ["st st a a"] }, drop: 1 }, // the lead-in wide, beside the medium tile only
  c2: { lead: "s", fits: { "m,s": ["b a a st"] } },
};
function arrange(tiles, kinds, turn, order, prev) {
  const sig = tiles.map((t) => t[1]).join(",");
  const fits = order.map((_, k) => order[(turn + k) % order.length]).filter((name) => kinds[name].fits[sig]);
  const name = fits.find((n) => n !== prev) || fits[0]; // never the same arrangement twice in a row
  if (!name) return { lead: "tall", areas: null, tiles };
  const a = kinds[name];
  return { name, lead: a.lead, areas: a.fits[sig], tiles: a.drop ? tiles.slice(0, tiles.length - a.drop) : tiles };
}

function tileFor([id, size, build, opens], defs) {
  if (id === "missingTall") { // the Missing widget at its large size (three people), stacked in a tall tile
    const el = defs.has("missing") ? buildTile(defs.get("missing"), "l") : null;
    if (el) { el.classList.replace("size-l", "size-tall"); el.classList.add("cl-mp-tall"); }
    return el;
  }
  if (opens?.startsWith("page:")) { // a list of places (each row opens its own): the tile opens its cluster's page
    const to = opens.slice(5), name = byId.get(to)?.name || to;
    const el = buildTile({ id, opens: `cluster-${to}`, label: name, build }, size);
    if (el) {
      el.querySelector(".tile-open")?.setAttribute("aria-label", `Open the ${name} page`);
      el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); trackCluster(to, "list"); go(to); } }, true);
    }
    return el;
  }
  if (opens === "frontpage") { // the front page tile opens the News page (its headlines open their stories)
    const el = buildTile({ id, opens: "cluster-news", label: "Front page", build }, size);
    if (el) {
      el.querySelector(".tile-open")?.setAttribute("aria-label", "Open the News page: today's front page");
      el.addEventListener("click", (e) => { if (e.target.closest(".tile-open")) { e.stopPropagation(); e.preventDefault(); trackCluster("news", "front-page"); go("news"); } }, true);
    }
    return el;
  }
  if (build) { const el = buildTile({ id, opens, label: defs.get(opens)?.label, build }, size); if (el) el.dataset.tile = opens; return el; }
  return defs.has(id) ? buildTile(defs.get(id), size) : null;
}

// Right now and Coming up as two tiles side by side (Dec. 23, 2026). Their items are the app's own (moved from the
// bars it draws, so each still opens what it opened there); the bars are hidden.
function nowLists() {
  const pick = (sel) => document.querySelector(`#now ${sel}`) || document.querySelector(`.cl-today ${sel}`); // a redraw reuses the lists already moved
  return { now: pick(".now-items"), cd: pick(".cd-items") };
}

// Today: Right now is its lead-in, Coming up joins it (Dec. 23, 2026: "It seems Right Now tile and Today cluster are
// related").
/** Today's sky, three glance tiles (Dec. 23, 2026: "do all three and let me see"): the sun's day as an arc, the
 *  moon as it looks tonight, the space station's next pass across the sky. Sun times are worked out here (sundial.js,
 *  for the real sundial's spot downtown); the moon and the passes are the Sky widget's (sky.json, read each day). */
function skyTiles() {
  const now = NOW(), sky = D("sky"), S = D("sundial"), out = [];
  const t = (d) => d.toLocaleTimeString("en-US", { timeZone: "America/New_York", hour: "numeric", minute: "2-digit" });
  const hm = (x) => { const [a, b] = x.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")} ${a < 12 ? "AM" : "PM"}`; };
  if (S?.lat) {
    const lat = +S.lat, lon = +S.lon, day = sunDay(now, lat, lon);
    if (day.rise && day.set) {
      const len = day.set - day.rise, pts = Array.from({ length: 25 }, (_, i) => [i / 24, sunAt(new Date(+day.rise + (len * i) / 24), lat, lon).alt]);
      const after = now > day.set, tomorrow = after ? sunDay(new Date(+now + 864e5), lat, lon) : null;
      const light = `${Math.floor(len / 36e5)} hr ${Math.round((len % 36e5) / 6e4)} min of daylight`;
      out.push(["gl-sun", "sundial", { icon: "sundial", color: "#e0a020", title: after ? "Sunrise" : now < day.rise ? "Sunrise" : "Sunset",
        big: t(after ? tomorrow.rise : now < day.rise ? day.rise : day.set), viz: VIZ.sun(pts, (now - day.rise) / len, sunAt(now, lat, lon).alt),
        label: after ? "tomorrow morning" : now < day.rise ? light : `${sky?.date === now.toLocaleDateString("en-CA") && sky.dark ? `dark by ${hm(sky.dark)}; ` : ""}${light}` }]);
    }
  }
  if (sky?.moon && sky.date === now.toLocaleDateString("en-CA"))
    out.push(["gl-moon", "sky", { icon: "moon", color: "#8a9bd6", title: "Tonight's moon", hero: true, big: sky.moon.phase, viz: VIZ.moon(sky.moon.phase, sky.moon.lit),
      label: `${sky.moon.lit} lit${sky.moon.rise ? `, rises ${hm(sky.moon.rise)}` : ""}` }]);
  const pass = (sky?.passes || []).find((p) => new Date(p.start) > now);
  if (pass?.track?.length > 1) {
    const at = new Date(pass.start);
    out.push(["gl-iss", "sky", { icon: "ufo", color: "#4f8fd6", title: "Wave at the space station", viz: VIZ.dome(pass.track),
      big: `${at.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" })} ${t(at)}`,
      label: `${pass.minutes} min overhead, from the ${pass.from}` }]);
  }
  return out;
}

function todaySection(c, defs) {
  const { now, cd } = nowLists();
  // built like every other lead-in (Dec. 23, 2026: "the today tile, should look like other lead-in tiles"): the cluster's
  // tint, the color bar over its name, the lede (the date), its Right now lines in place of a big fact, "See all →"
  const lead = h("article", { class: "tile-w size-l cl-story-tile cl-today-lead", style: `--a:st; --cl:${c.color}` },
    h("span", { class: "cl-tube", "aria-hidden": "true" }), // its neon tube, which flickers on like a real sign (style.css)
    h("div", { class: "tile-body cl-story" },
      h("h2", { class: "cl-kicker" }, c.name),
      h("p", { class: "cl-lede" }, day(NOW(), { weekday: "long", month: "long", day: "numeric" })),
      now ? h("div", { class: "cl-today-now" }, h("div", { class: "mini-head" }, "Right now"), now) : null,
      h("button", { type: "button", class: "cl-more", onclick: () => { trackCluster(c.id, "see-all"); go(c.id); } }, "See all →")));
  const coming = cd ? h("article", { class: "tile-w size-s now-tile nt-cd", style: "--a:c" },
    h("div", { class: "tile-body" }, h("div", { class: "now-tile-head" }, h("span", { class: "now-tile-dot", "aria-hidden": "true" }), h("h2", {}, "Coming up")), cd)) : null;
  const w = tileFor(["weather", "s"], defs), ev = tileFor(["eventsTall", "tall", SHAPED.eventsTall, "events"], defs);
  if (w) w.style.setProperty("--a", "a"); if (ev) ev.style.setProperty("--a", "b");
  // the sky row with whatever it has tonight (the moon only on its own date), stretched to fill: no blank spots
  const sky = skyTiles().map(([id, opens, o]) => tileFor([id, "s", () => SHAPED.glance({ opens, ...o }), opens], defs)).filter(Boolean);
  const skyRow = ["d e f", "d d e", "d d d"][3 - sky.length] || "";
  sky.forEach((el, i) => { el.style.setProperty("--a", "def"[i]); el.classList.toggle("cl-wide-phone", sky.length % 2 === 1 && i === sky.length - 1); });
  const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-today-grid${sky.length ? " cl-today-sky" : ""}` }, lead, w, coming, ev, sky.length ? sky : null);
  // mixed sizes (Dec. 23, 2026: "change up the today tile sizes"), two rows like every other full cluster (".. the today
  // cluster seems twice as tall as other clusters"): Today large, the weather and Coming up small, the events tall
  // and if the weather, Coming up or the events are missing today, a neighbor takes their space
  const A = w ? "a" : coming ? "c" : "st", C = coming ? "c" : w ? "a" : "st";
  let rows = [`st st ${A} b`, `st st ${C} b`, ...(sky.length ? [`${skyRow} b`] : [])];
  if (!ev) rows = rows.map((r) => r.replace(/ (\S+) b$/, " $1 $1"));
  grid.style.setProperty("--areas", rows.map((r) => `"${r}"`).join(" "));
  return h("section", { class: "cl cl-today", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
}

// The top bar's things as a cluster of their own, first on the page (Dec. 23, 2026: "let's experiment with taking the
// things from the top bar and making them into a cluster"): the name and its dial, the A–Z Index, the Facebook Group and
// Feedback, each a small tile; the theme switch rides in the name's tile. The bar itself is hidden. Each tile works the
// bar's own button (the Index keeps its analytics, the theme its label).
/** Open the Index at a letter (the window's own "open at" for a link to one part of a window), or at the next letter that
 *  has entries (the Index has none under I, X or Y today). */
function indexAt(L) {
  trackLetter(L);
  openWindow("index", null, { via: "topbar", at: `ix-${L}` });
  if (document.getElementById(`ix-${L}`)) return;
  const next = [...document.querySelectorAll(".ix-letter")].map((e) => e.id.slice(3)).find((x) => x > L && x !== "#");
  if (next) openWindow("index", null, { via: "topbar", push: false, at: `ix-${next}` });
}

function siteSection() {
  // which letters have entries: the Index drawn once, out of sight, as its window draws it (Dec. 23, 2026: "just like
  // index window, letters in the tile should be disabled/dimmed if no entries exist for the letter")
  if (!document.querySelector(".ix-letter")) { try { renderIndex(); } catch { /* the Index draws when opened */ } }
  const lettered = new Set([...document.querySelectorAll(".ix-letter")].map((e) => e.id.slice(3)));
  const has = (L) => !lettered.size || lettered.has(L);
  const bar = (id) => document.getElementById(id);
  const mark = document.querySelector(".topbar .brand-mark")?.cloneNode(true);
  // the light/dark switch back, an icon alone (Dec. 24, 2026: "bring back dark/light theme switching button, but it
  // should be an icon, no text"): a sun in the dark theme (tap for light), a moon in the light one; CSS shows the right one
  const themeName = () => `Switch to ${document.documentElement.dataset.theme === "light" ? "dark" : "light"} theme`;
  const svgIcon = (cls, inner) => { const w = document.createElement("span"); w.className = cls; w.setAttribute("aria-hidden", "true");
    w.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`; return w; };
  const themeBtn = h("button", { type: "button", class: "st-theme-btn", "aria-label": themeName(), title: themeName(),
      onclick: (e) => { bar("theme-toggle")?.click(); e.currentTarget.setAttribute("aria-label", themeName()); e.currentTarget.title = themeName(); } },
    svgIcon("st-sun", '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>'),
    svgIcon("st-moon", '<path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/>'));
  const tile = (cls, kids, attrs = {}) => h(attrs.href ? "a" : "button", { class: `tile-w size-s st-tile ${cls}`, ...(attrs.href ? {} : { type: "button" }), ...attrs }, kids);
  const fb = bar("group-btn"), fbIcon = fb?.querySelector("svg")?.cloneNode(true);
  return h("section", { class: "cl cl-site", id: "cl-site", "aria-label": "Kannapolis Talk", style: "--cl:var(--accent)" },
    h("div", { class: "home-grid cl-grid cl-site-grid" },
      h("div", { class: "tile-w size-s st-tile st-brand cl-story-tile" },
        h("div", { class: "st-brand-row" }, mark, h("div", {}, h("h1", { class: "st-name" }, "Kannapolis Talk"), h("p", { class: "st-sub" }, "Civic Dashboard")),
          // the Facebook Group inside the logo tile, right of the name (Dec. 23, 2026)
          // the three buttons as one group, which drops under the name when the tile is too narrow for one line
          h("span", { class: "st-actions" },
          h("a", { class: "st-fb-btn", href: fb?.href || "https://www.facebook.com/groups/ktalk", target: "_blank", rel: "noopener", "aria-label": "Kannapolis Talk Facebook Group (opens Facebook)", title: "Kannapolis Talk Facebook Group" },
            fbIcon, h("span", {}, "Group")),
          // Feedback a button too, right of the Facebook Group (Dec. 23, 2026)
          // (main.js fills in its email on click: the page, and the widget if one is open)
          h("a", { class: "st-fd-btn", href: bar("feedback-btn")?.href || "#", "aria-label": "Feedback (email)", title: "Feedback: email an idea or a fix" }, h("span", { "aria-hidden": "true" }, "📬"), h("span", {}, "Feedback")), themeBtn))),
// the A–Z Index tile: every letter, each opening the Index at its letter (Dec. 23, 2026: "A-Z index tile should
      // contain the clickable letters of the index"); a letter with no entries goes to the next one that has some
      h("div", { class: "tile-w size-s st-tile st-index" },
        h("nav", { class: "st-abc", "aria-label": "A–Z Index: jump to a letter" }, [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((L) => has(L)
          ? h("button", { type: "button", "aria-label": `Index: ${L}`, onclick: () => indexAt(L) }, L)
          : h("span", { "aria-hidden": "true" }, L))))));
}

function draw() {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  let root = document.getElementById("stories");
  if (!root) document.getElementById("home").after(root = h("div", { id: "stories", "aria-label": "Widgets, in groups" }));
  const { full, rest } = ordered();
  let fullTurn = 0, compactTurn = 0, prevFull = null, prevCompact = null;
  const liveShown = new Set(); // each animated tile once on the page
  const glanceSection = (c) => {
    const ht = heat(c);
    let list = c.glance();
    // the fun animations stay (Dec. 23, 2026: "not losing our fun widget and window animations ... I love dixie
    // cleaners animation ... surcee candle is another"): a widget with its own animated tile shows that real tile, never
    // a glance tile in its place; up to three a cluster, taking turns day by day when there are more
    const mine = new Set(pageTiles(c, defs)), day = Math.floor(NOW().getTime() / 864e5);
    let live = LIVE_TILES.filter((id) => defs.has(id) && !liveShown.has(id) && (mine.has(id) || list.some((t) => t[3] === id)) && id !== ht?.id);
    // beside a grown tile there's room for two small ones: they go to the cluster's own tiles, not an extra animated one
    // squeezed in (Dec. 28, 2026: Southern Tea cut off beside Restaurant Grades); it takes its turn on calmer days
    if (ht) live = live.filter((id) => list.some((t) => t[3] === id));
    if (live.length > 3) live = Array.from({ length: 3 }, (_, i) => live[(day + i) % live.length]);
    // at most two of the wide ones (one a row), the others wait their turn
    let wides = 0; live = live.filter((id) => !(LIVE_SIZE[id] === "m") || ++wides <= 2);
    live.forEach((id) => liveShown.add(id));
    const real = (id) => [id, LIVE_SIZE[id] || "s", null, id];
    list = list.map((t) => live.includes(t[3]) ? real(t[3]) : t);
    const extra = live.filter((id) => !list.some((t) => t[0] === id));
    for (const id of extra) {
      // take the spot of a glance tile from the end (never the grown tile, never another animated one)
      const i = list.map((t, k) => k).reverse().find((k) => !LIVE_TILES.includes(list[k][0]) && list[k][3] !== ht?.id);
      if (list.length < 6) list.push(real(id)); else if (i != null) list[i] = real(id);
    }
    // the Winter Break tile already says when each district is back (Dec. 27, 2026: "back in 9 days" beside "9 sleeps"),
    // so with it in the cluster the Back in Class tiles step aside
    if (ht?.id === "winterbreak" || list.some((t) => t[0] === "winterbreak")) list = list.filter((t) => !t.back);
    if (ht && !(ht.level === "focus" && list.length === 1)) { // (a crash: Transit's glance() already gave its one big tile)
      const own = defs.get(ht.id), big = own ? buildTile(own, "l") : null;
      if (big) {
        big.classList.add("cl-hot-tile");
        big.prepend(h("span", { class: "cl-hot-tag" }, "Right now"));
        list = ht.level === "focus" ? [[ht.id, "l", null, ht.id, big]] : [[ht.id, "l", null, ht.id, big], ...list.filter((t) => t[3] !== ht.id && t[0] !== `gl-${ht.id}`).slice(0, 3)]; // a spare, for one the no-repeat guard drops
      }
    }
    const built = list.slice(0, 6).map((t) => { const el = t[4] || tileFor(t, defs); if (el && LIVE_TILES.includes(t[0]) && !t[2]) el.dataset.live = "1"; return el; }).filter(Boolean);
    const st = leadIn(c, "tall"); if (st) st.style.setProperty("--a", "st");
    // the lead-in turns left, right, middle from cluster to cluster (Dec. 28, 2026: "it's okay for the lead-in to appear
    // in the middle of a cluster too, for added visual variety")
    const turn = fullTurn++ % 3, packed = pack(built, { leadRight: turn === 1, leadMid: turn === 2 }), els = packed.kept;
    const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-glance-grid${els.length === 1 ? " cl-glance-alert" : ""}${built.some((el) => el.classList.contains("cl-hot-tile")) && els.length > 1 ? " cl-glance-grow" : ""}` }, st, els);
    grid.style.setProperty("--areas", packed.areas); noRepeat(grid, c.id);
    return h("section", { class: `cl cl-glance${ht ? ` cl-hot cl-${ht.level}` : ""}`, id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  const section = (c, compact) => {
    const tiles = compact ? c.row : c.home;
    const lay = compact ? arrange(tiles, COMPACT, compactTurn++, ["c1", "c3", "c2"], prevCompact) : arrange(tiles, FULL, fullTurn++, FULL_ORDER, prevFull);
    if (compact) prevCompact = lay.name; else prevFull = lay.name;
    const names = ["a", "b", "c"];
    const els = lay.tiles.map((t, i) => { const el = tileFor(t, defs); if (el) el.style.setProperty("--a", names[i]); return el; }).filter(Boolean);
    const st = leadIn(c, lay.lead);
    if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: `home-grid cl-grid${lay.areas ? " cl-fixed" : ""}` }, st, els);
    if (lay.areas) grid.style.setProperty("--areas", lay.areas.map((r) => `"${r}"`).join(" ")); noRepeat(grid, c.id);
    return h("section", { class: `cl${compact ? " cl-compact" : ""}`, id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  // The compact clusters (Dec. 23, 2026: the side-by-side clusters were "like mirror images. and these sections follow
  // each other, making it look repetitive"): bands take turns among three forms, never the same twice running:
  //   pair  two clusters side by side, built differently: one a "tall half" (lead-in, small tile, tall tile), the other a
  //         "medium half" (a medium tile across one row, the lead-in and a small tile on the other)
  //   solo  one cluster, two rows: lead-in, small tile, tall tile and its large tile
  //   rows  two one-row clusters, stacked
  const blockEl = (c, kind, els, areas) => {
    const st = leadIn(c, "s");
    if (st) st.style.setProperty("--a", "st");
    const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-${kind}-grid` }, st, els);
    grid.style.setProperty("--areas", areas); noRepeat(grid, c.id);
    return h("section", { class: `cl cl-compact cl-duo cl-${kind}`, id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  const place = (list) => list.map(([t, n]) => { if (!t) return null; const el = tileFor(t, defs); if (el) el.style.setProperty("--a", n); return el; }).filter(Boolean);
  let tallTurn = 0, medTurn = 0, soloTurn = 0, pairTurn = 0;
  const tallHalf = (c) => { const [tall, small] = c.duo;
    return blockEl(c, "tallhalf", place([[tall, "a"], [small, "b"]]), ['"st a" "b a"', '"b a" "st a"', '"a st" "a b"', '"a b" "a st"'][tallTurn++ % 4]); };
  const medHalf = (c) => { const [m, small] = c.row;
    return blockEl(c, "medhalf", place([[m, "a"], [small, "b"]]), ['"a a" "st b"', '"st b" "a a"', '"a a" "b st"', '"b st" "a a"'][medTurn++ % 4]); };
  const soloSection = (c) => {
    const [tall] = c.duo, notTall = ([id, , b]) => id !== tall[3] && id !== tall[0] && !b; // a widget the tall tile isn't already
    const big = c.home.find((t) => t[1] === "l" && notTall(t)) || c.home.find(notTall);
    const shown = new Set([big?.[0], tall[3], tall[0]]);
    const small = [c.duo[1], ...c.home.filter(([, z]) => z === "s"), [c.row[1][0], "s"]].find((t) => t && !shown.has(t[0])) || null; // never one the block already shows
    return blockEl(c, "solo", place([[tall, "a"], [big && [big[0], "l", big[2], big[3]], "b"], [small, "c"]]),
      ['"st a b b" "c a b b"', '"b b a st" "b b a c"', '"c a b b" "st a b b"', '"b b st a" "b b c a"'][soloTurn++ % 4]);
  };
  // a cluster with a band of its own (Entertainment: tall, large, tall; Shop: three tall shops), full width
  const bandSection = (c) => {
    const st = leadIn(c, c.band.lead);
    if (st) st.style.setProperty("--a", "st");
    const els = place(c.band.tiles.map((t, i) => [t, ["b", "a", "c", "d"][i]]));
    els.forEach((el) => el.classList.toggle("cl-wide-phone", el.classList.contains("size-m") || el.classList.contains("size-l")));
    const grid = h("div", { class: "home-grid cl-grid cl-fixed cl-band-grid" }, st, els);
    grid.style.setProperty("--areas", c.band.areas); noRepeat(grid, c.id);
    return h("section", { class: "cl cl-compact cl-band", id: `cl-${c.id}`, "aria-label": c.name, style: `--cl:${c.color}` }, grid);
  };
  const canSolo = (c) => c.duo && !c.band && !c.glance && c.home.some(([id, , b]) => id !== c.duo[0][3] && !b);
  const compactEls = [];
  const queue = [...rest];
  const FORMS = ["pair", "solo", "rows"];
  let form = 0, last = null;
  while (queue.length) {
    if (queue[0].glance) { compactEls.push(glanceSection(queue.shift())); last = "glance"; continue; }
    if (queue[0].band) { compactEls.push(bandSection(queue.shift())); last = "band"; continue; } // a band of its own, full width
    let f = FORMS[form++ % FORMS.length];
    if (f === last) f = FORMS[form++ % FORMS.length];
    if (queue.length === 1) f = canSolo(queue[0]) && last !== "solo" ? "solo" : "row1"; // the last one: never a second solo running
    if (f === "solo") {
      const i = queue.findIndex(canSolo);
      if (i < 0) f = "rows"; else { compactEls.push(soloSection(queue.splice(i, 1)[0])); last = f; continue; }
    }
    if (f === "pair") {
      const i = queue.findIndex((c) => c.duo && !c.band && !c.glance); // the tall half needs a tall tile
      const j = queue.findIndex((c, k) => k !== i && !c.band && !c.glance);
      if (i >= 0 && j >= 0) {
        const [t, m] = [queue[i], queue[j]];
        queue.splice(Math.max(i, j), 1); queue.splice(Math.min(i, j), 1);
        const halves = [tallHalf(t), medHalf(m)];
        if (pairTurn++ % 2) halves.reverse(); // the tall half on the left, then on the right
        compactEls.push(h("div", { class: "cl-pair" }, halves)); last = f; continue;
      }
      f = "rows";
    }
    // rows (or the one left over without a tall tile): one-row clusters, stacked; never the one with a band of its own
    const take = [];
    for (let k = 0; k < queue.length && take.length < (f === "row1" ? 1 : 2); k++) if (!queue[k].band && !queue[k].glance) take.push(queue[k]);
    if (!take.length) { queue.push(queue.shift()); continue; }
    take.forEach((c) => queue.splice(queue.indexOf(c), 1));
    compactEls.push(...take.map((c) => section(c, true))); last = "rows";
  }
  const fullEls = full.map((c) => (c.id === "today" ? todaySection(c, defs) : c.glance ? glanceSection(c) : c.band ? bandSection(c) : section(c, false)));
  // About the Data closes Home, as its "About This Site" chapter did before clusters (Dec. 24, 2026: "missing
  // widgets: About The Data on bottom of home"): the widget's own tile, full width
  // (Dec. 24, 2026: "bring About The Data tile on home up to our modern design standards"): a cluster like the others, a
  // lead-in with its big fact and glance tiles with pictures, each opening the About the Data window
  const aboutEl = defs.get("about")?.stats ? glanceSection(ABOUT) : null;
  root.replaceChildren(siteSection(), ...fullEls, ...compactEls, ...(aboutEl ? [aboutEl] : []));
  watchViz(root); // the glance pictures come in as they scroll into view
}

// ---- cluster pages ----
// No navigation bar (Dec. 23, 2026: "No bar at all"): Home scrolls, and a lead-in is the door to its cluster's page,
// at its tab's own address (/city/, /food/ …; Today, with no tab of its own, at /?page=today).
const pathOf = (c) => (c.slug ? `/${c.slug}/` : `/?page=${c.id}`);
const pageNow = () => {
  const q = new URLSearchParams(location.search).get("page");
  if (q && byId.has(q)) return q;
  const t = tabFromUrl();
  return t && t !== "home" && byId.has(t) ? t : null;
};
const START_HOME = !pageNow(); // opened on Home (its Right now and Coming up are Home's)
let homeY = 0, entered = false;
// A cluster with a tab of its own opens as that tab, drawn by the site as it always is (Dec. 23, 2026: the mobile
// pass found the pages drawn here twice as long on phones as the tabs, which carry their own phone layouts): its
// chapters, sizes and Right now, at its address, counted as a tab view. Today, with no tab, is drawn here.
const isTab = (id) => TABS.some((t) => t.id === id && id !== "home");
function go(page) {
  if (page && !pageNow()) { homeY = scrollY; entered = true; }
  if (!page && !START_HOME && !entered) { location.assign("/"); return; } // opened on a tab's page: Home fresh, with its own Right now
  if (page && isTab(page)) setTab(page); // the tab, its address pushed by the site
  else { if (!page) setTab("home", { push: false }); history.pushState(null, "", page ? pathOf(byId.get(page)) : "/"); }
  route({ fresh: true });
}
const back = () => (entered ? history.back() : go(null)); // came from Home: back to it, where you were

const homeButton = (c) => h("button", { class: "pg-back", type: "button", onclick: back, style: neon(c.id === "fun" ? "entertainment" : c.id), "aria-label": "Back to Home" },
  h("span", { class: "pg-back-arrow", "aria-hidden": "true" }, "←"), icon("home", 18), h("span", {}, "Home"));
function pageHead(c, extra = null) {
  // a big pill that stays at the top while the page scrolls, in the page's neon colors (Dec. 26, 2026: "maybe the
  // Home link at the top of pages needs to be more prominent somehow")
  return [homeButton(c),
    h("h1", { class: "pg-title", style: `--cl:${c.color}` }, c.name),
    ...c.lede().filter(Boolean).map((l, i) => h("p", { class: i ? "pg-sub" : "pg-lede" }, l)), extra];
}

/** Today's page: its widgets at their usual sizes (every other cluster's page is its tab). */
function clusterPage(c) {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  const ids = pageTiles(c, defs);
  return h("div", { class: "cl-page", style: `--cl:${c.color}` }, pageHead(c),
    h("div", { class: "home-grid pg-grid" }, ids.map((id) => buildTile(defs.get(id), defs.get(id).size || "m")).filter(Boolean)));
}

/** No blank spots, ever (Dec. 23, 2026: "you should have enough types of tiles now to never have blank spots. you
 *  can modify tiles at will to ensure no blank spots"): a cluster's areas worked out from the tiles it actually has, three
 *  columns by two rows beside the lead-in. A block (a tall tile, one column; a grown or Heads up! tile, two) runs both
 *  rows; the small tiles share what's left, row by row, and stretch when there are fewer of them than spaces (a lone one
 *  takes both rows); with no small tiles the block takes it all. Phones: an odd small one out takes the full width.
 *  Returns the areas and the tiles that fit. */
function pack(els, { leadRight = false, leadMid = false, at = 0 } = {}) {
  const cols = 3, isBlock = (el) => el.classList.contains("cl-hot-tile") || (el.dataset.live === "1" && el.classList.contains("size-l")) || !!el.querySelector(".gl-alert") || (el.classList.contains("size-tall") && !el.classList.contains("cl-story-tile"));
  const block = els.find(isBlock) || null, smalls = els.filter((el) => el !== block);
  let w = block ? (block.classList.contains("size-tall") && !block.classList.contains("cl-hot-tile") ? 1 : 2) : 0;
  // a medium tile (an animated widget's own, two wide: Dixie's belt, the paddles) takes two spaces in a row
  const wide = (el) => el.classList.contains("size-m") && el.dataset.live === "1";
  const fit = (f) => {
    const rows = [[], []], room = [f, f];
    for (const el of smalls.filter(wide)) { if (f < 2) break; const r = room[0] >= room[1] ? 0 : 1; if (room[r] >= 2) { rows[r].push(el); room[r] -= 2; } }
    // when not all fit, the animated ones keep their places first
    const S = smalls.filter((el) => !wide(el)).sort((a, b) => (b.dataset.live === "1") - (a.dataset.live === "1") || smalls.indexOf(a) - smalls.indexOf(b)), n0 = Math.min(room[0], Math.ceil(S.length * (room[0] / Math.max(1, room[0] + room[1])))), n1 = Math.min(room[1], S.length - n0);
    const extra0 = Math.min(room[0] - n0, S.length - n0 - n1);
    rows[0].push(...S.slice(0, n0 + Math.max(0, extra0))); rows[1].push(...S.slice(n0 + Math.max(0, extra0), n0 + Math.max(0, extra0) + n1));
    return rows.map((r) => r.sort((a, b) => smalls.indexOf(a) - smalls.indexOf(b)));
  };
  let rows = fit(cols - w);
  if (block && !rows[0].length && !rows[1].length) w = cols;
  if (!block && !rows[0].length && !rows[1].length) return { areas: '"st st st st"', kept: [] };
  const f = cols - w;
  if (w === cols) rows = [[], []];
  const full = (r) => r.length && r.reduce((n, el) => n + (wide(el) ? 2 : 1), 0) === f;
  let pos = block ? Math.max(0, Math.min(at, cols - w)) : 0;
  if (block && w < cols && (!(full(rows[0]) && full(rows[1])) || smalls.some(wide))) pos = leadRight ? cols - w : 0; // a stretched tile can't reach across the block
  const kept = [...rows[0], ...rows[1]], name = (el) => `s${kept.indexOf(el)}`;
  // each row's tiles share its spaces; leftover goes to the small ones first
  const cellsOf = (r) => { if (!r.length) return null;
    const wd = r.map((el) => (wide(el) ? 2 : 1)); let left = f - wd.reduce((a, b) => a + b, 0);
    for (let k = 0; left > 0; k++) { const order = r.map((el, i) => i).sort((a, b) => wd[a] - wd[b]); wd[order[k % r.length]]++; left--; }
    return r.flatMap((el, i) => Array(wd[i]).fill(name(el))); };
  const r0 = cellsOf(rows[0]) || cellsOf(rows[1]) || [], r1 = cellsOf(rows[1]) || r0; // a row with nothing: the other's run down
  const place = (free) => { const cells = [...free]; if (block) cells.splice(pos, 0, ...Array(w).fill("t")); return cells; };
  // in the middle: between two columns where no tile runs across, in both rows (else at its side)
  const c0 = place(r0), c1 = place(r1);
  let mid = -1; if (leadMid) for (const k of [1, 2]) if (c0[k - 1] !== c0[k] && c1[k - 1] !== c1[k]) { mid = k; break; }
  const row = (cells) => (mid > 0 ? [...cells.slice(0, mid), "st", ...cells.slice(mid)] : leadRight ? [...cells, "st"] : ["st", ...cells]).join(" ");
  if (block) block.style.setProperty("--a", "t");
  const ns = kept.filter((el) => !wide(el));
  kept.forEach((el) => { el.style.setProperty("--a", name(el)); el.classList.toggle("cl-wide-phone", wide(el) || (ns.length % 2 === 1 && el === ns[ns.length - 1])); });
  return { areas: `"${row(c0)}" "${row(c1)}"`, kept: [block, ...kept].filter(Boolean) };
}

// ---- pages in the new language: the Transit pilot ----
// Dec. 23, 2026: "how in the world we can apply our new home page design language and philosophy to other pages"
// → "Pilot one page: Transit". The same pattern one zoom level down: the page is its chapters (pulse.js STORIES, the
// tab's own), each a cluster with a lead-in and glance tiles; something timely moves its chapter to the top and grows
// (a crash: Heads up! takes the chapter). Windows are a tap away, as on Home.
// widgets whose own tile is a little show (bowling pins, paddles, the cleaners' conveyor, the skater, snowballs, the
// lava lamp, guitar strings, tea, the candle, flags): kept as themselves in clusters (glanceSection)
// The full list, from a census of every tab (Dec. 23, 2026; "find them all so we don't lose them"); window shows
// (the teacher's apple in KCS's Give card, KTV's own set) live in their windows, which clusters never change.
const LIVE_TILES = ["dmv", "roadready", "dixie", "surcee", "foxfire", "pickleball", "skateland", "clinton", "marlowe", "winterbreak", "southerntea", "cookcattle", "falls", "parks", "job-statejobs", "job-federal", "job-va"];
// the size where each one's show plays (the rest play small)
const LIVE_SIZE = { dmv: "m", roadready: "m", dixie: "m", pickleball: "m", skateland: "m", foxfire: "m", winterbreak: "l", surcee: "m", cookcattle: "m", falls: "m", parks: "m", southerntea: "tall" };
const PILOT = new Set(["transportation"]);
// each chapter its own green from Transit's family (Dec. 23, 2026: "the green color is Transportation. on the
// Transportation page, make other complementary green colors for the other lead ins"): Driving keeps Transit's own
const CH_COLOR = { driving: "var(--icon-3)", bus: "#13a0a0", far: "#4f9e3c", commuting: "#8c9a2c", learn: "#2f9e44", dmv: "#1f4e8c" };
function transitChapters() {
  const now = NOW(), t = D("transit"), fl = D("flights"), cm = D("commute"), rd = D("roads"), g = D("gas"), tr = D("train");
  const tile = (id, opens, o) => [id, "s", () => SHAPED.glance({ opens, ...o }), opens];
  const six = new Map(byId.get("transportation").glance({ all: true }).map((x) => [x[0], x]));
  const clock = (hm) => { const [a, b] = hm.split(":").map(Number); return `${a % 12 || 12}${b ? `:${String(b).padStart(2, "0")}` : ""} ${a < 12 ? "AM" : "PM"}`; };
  const toMin = (x) => { const [a, b] = x.split(":").map(Number); return a * 60 + b; };
  const nowMin = now.getHours() * 60 + now.getMinutes(), today = now.toLocaleDateString("en-CA");
  const md = (d) => new Date(`${d}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // Driving
  const streets = rd?.miles ? tile("gl-streets", "roads", { icon: "road", color: "#6b7280", title: "Pothole?", big: rd.dept?.phone || "704-920-4444",
    viz: VIZ.bars([{ label: "City", value: rd.miles.city, text: `${Math.round(rd.miles.city)} mi`, mine: true }, { label: "NCDOT", value: rd.miles.state, text: `${Math.round(rd.miles.state)} mi` }]),
    label: "City streets vs. NCDOT's", action: { href: `tel:${(rd.dept?.phone || "704-920-4444").replace(/\D/g, "")}`, label: "Call" } }) : null;
  // Buses & Shuttles
  const here = (t?.routes || []).filter((r) => r.kannapolis_stops > 0).sort((a, b) => b.kannapolis_stops - a.kannapolis_stops);
  const pt = t?.paratransit, wk = [0, 6].includes(now.getDay()) ? "weekend" : "weekday";
  const para = pt ? tile("gl-para", "paratransit", { icon: "accessible", color: pt.color, title: "Door to door", big: `${pt.fare} a ride`,
    viz: pt.reservation_hours?.[wk] ? VIZ.day(pt.reservation_hours[wk].map(toMin), nowMin) : null,
    label: "book a ride during these hours", action: { href: `tel:${pt.phones.reservations.replace(/\D/g, "")}`, label: "Book" } }) : null;
  const sh = t?.shuttle, inSeason = sh && today >= sh.season[0] && today <= sh.season[1];
  const shuttle = sh ? tile("gl-shuttle", "shuttle", { icon: "shuttle", color: sh.color, title: sh.name.replace(/^West Avenue /, "Downtown "),
    big: inSeason ? (sh.days.includes(now.getDay()) && nowMin >= toMin(sh.hours[0]) && nowMin < toMin(sh.hours[1]) ? "Riding now, free" : "Free rides") : "Season's over",
    viz: inSeason ? VIZ.day(sh.hours.map(toMin), nowMin) : VIZ.ticket(sh.fare),
    label: inSeason ? `${sh.days_text}, every ${sh.every_minutes} min, ${clock(sh.hours[0])}–${clock(sh.hours[1])}` : `${sh.nicknames.join(" & ")} ran ${sh.days_text.toLowerCase()}, ${md(sh.season[0])}–${md(sh.season[1])}` }) : null;
  // Trains & Planes
  const fls = fl?.flights || [], by = {};
  for (const f of fls) by[f.airline] = (by[f.airline] || 0) + 1;
  const air = (n) => fl?.airlines?.[n]?.short || n;
  const nonstop = fls.length ? tile("gl-flights", "flights", { icon: "plane", color: fl.airport.color, title: "Fly from Concord", big: `${fls.length} nonstops`,
    viz: VIZ.bars(Object.entries(by).sort((a, b) => b[1] - a[1]).map(([n, k], i) => ({ label: air(n), value: k, text: String(k), mine: i === 0 }))),
    label: `${fls.filter((f) => f.new).length ? `${fls.filter((f) => f.new).length} new since ${fls.find((f) => f.new).since}; ` : ""}a short drive from home` }) : null;
  const far = fls.length ? [...fls].sort((a, b) => b.miles - a.miles)[0] : null;
  const farthest = far ? tile("gl-farthest", "flights", { icon: "plane", color: fl.airport.color, title: "Farthest you can fly", big: far.name,
    viz: VIZ.cols([...fls].sort((a, b) => a.miles - b.miles).map((f) => f.miles)), label: `${far.miles.toLocaleString()} miles nonstop on ${air(far.airline)}` }) : null;
  const pk = fl?.airport?.parking;
  const parking = pk ? tile("gl-parking", "flights", { icon: "plane", color: fl.airport.color, title: "Airport parking", big: pk.rate.replace(/ per day$/, " a day"),
    viz: VIZ.ticket(pk.rate.replace(/ per day$/, "")), label: `get there ${fl.airport.arrive_hours} hours early; under an hour parks free` }) : null;
  // Commuting
  const to = cm?.out || [], from = cm?.in || [], tot = cm?.totals;
  const comeIn = tot ? tile("gl-comein", "commuting", { icon: "road", color: "#6a5acd", title: "Who comes in", big: tot.commute_in.toLocaleString(),
    viz: VIZ.bars(from.slice(0, 3).map((x, i) => ({ label: x.name.replace(/^Elsewhere in /, "").replace(/ County$/, " Co."), value: x.workers, text: x.workers.toLocaleString(), mine: i === 0 }))),
    label: `drive or ride in to work here; most from ${from[0]?.name}` }) : null;
  const stay = tot ? tile("gl-stay", "commuting", { icon: "pin", color: "#6a5acd", title: "Live here, work here", big: tot.live_and_work.toLocaleString(),
    viz: VIZ.split(tot.live_and_work, tot.residents_working), label: `of ${tot.residents_working.toLocaleString()} working residents, about 1 in ${Math.round(tot.residents_working / tot.live_and_work)}` }) : null;
  const next = tr ? nextTrains(tr, { n: 1, now })[0] : null;
  // tall tiles: lists with room (Dec. 23, 2026: "mix in some new tall tiles")
  const tall = (id, opens, o) => [id, "tall", () => SHAPED.listTall({ opens, ...o }), opens];
  const stations = g?.grades?.regular?.stations || [];
  const gasTall = stations.length ? tall("gl-stations", "gas", { icon: "fuel", color: "#c0563a", title: "Cheapest gas now",
    rows: stations.slice(0, 7).map((x, i) => ({ l: x.name, sub: x.address, v: `$${x.price.toFixed(2)}`, mine: i === 0 })), label: "regular, around Kannapolis (GasBuddy)" }) : null;
  const maxStops = Math.max(1, ...here.map((r) => r.kannapolis_stops));
  const routesTall = here.length ? tall("gl-routes", "rider", { icon: "bus", color: "#041a71", title: "Bus routes here",
    rows: here.map((r) => ({ dot: r.color, l: r.name.replace(/ Route$/, ""), sub: `to ${r.far_end}`, v: `${r.kannapolis_stops} stops`, bar: r.kannapolis_stops / maxStops })),
    label: `stops in Kannapolis; a bus about every ${Math.min(...here.map((r) => r.every.weekday))} min on weekdays` }) : null;
  const maxOut = Math.max(1, ...to.slice(0, 6).map((x) => x.workers));
  const workTall = to.length ? tall("gl-workwhere", "commuting", { icon: "road", color: "#6a5acd", title: "Where we work",
    rows: to.slice(0, 6).map((x, i) => ({ l: x.name.replace(/^Elsewhere in /, ""), sub: x.county !== x.name ? x.county : "", v: x.workers.toLocaleString(), bar: x.workers / maxOut, mine: i === 0 })),
    label: `residents who head out to work, by town (Census, ${cm.year})` }) : null;
  const trainTall = tr ? ["trainTall", "tall", SHAPED.trainTall, "train"] : null;
  // Rider's next day off: its holidays, by the calendar
  const hol = (name, y) => { const nth = (m, wd, k) => { const d = new Date(y, m, 1); d.setDate(1 + ((wd - d.getDay() + 7) % 7) + 7 * (k - 1)); return d; };
    const last = (m, wd) => { const d = new Date(y, m + 1, 0); d.setDate(d.getDate() - ((d.getDay() - wd + 7) % 7)); return d; };
    return { "New Year's Day": new Date(y, 0, 1), "Memorial Day": last(4, 1), "July 4th": new Date(y, 6, 4), "Labor Day": nth(8, 1, 1), "Thanksgiving Day": nth(10, 4, 4), "Christmas Day": new Date(y, 11, 25) }[name]; };
  const t0 = new Date(now); t0.setHours(0, 0, 0, 0);
  const offs = (t?.rider?.holidays || []).flatMap((n) => [hol(n, now.getFullYear()), hol(n, now.getFullYear() + 1)].filter(Boolean).map((d) => ({ n, d }))).filter((x) => x.d >= t0).sort((a, b) => a.d - b.d);
  const dayOff = offs[0] ? tile("gl-busoff", "rider", { icon: "bus", color: "#041a71", title: "Buses take off", hero: true, viz: VIZ.page(offs[0].d),
    label: `${offs[0].n}${Math.round((offs[0].d - t0) / 864e5) === 0 ? ": no buses today" : `, in ${Math.round((offs[0].d - t0) / 864e5)} day${Math.round((offs[0].d - t0) / 864e5) === 1 ? "" : "s"}: no buses`}` }) : null;
  const jobsHere = tot ? tile("gl-jobshere", "commuting", { icon: "briefcase", color: "#6a5acd", title: "Jobs in town", big: tot.jobs_here.toLocaleString(),
    viz: VIZ.split(tot.commute_in, tot.jobs_here), label: `${Math.round((tot.commute_in / tot.jobs_here) * 100)}% go to people who live elsewhere` }) : null;
  // Learning to Drive (Road Ready, Dec. 27, 2026): the school's own tile with its little car, beside its next class and
  // North Carolina's four steps to a license
  const rr = D("roadready");
  // the big text names each step as it lights (Dec. 27, 2026: "the step tile big text should change with each step
  // saying what each step is"): NCDMV's names, in time with the bars (style.css, .gl-cycle); read aloud as one line
  const licenseCycle = () => h("span", { class: "gl-cycle" }, h("span", { class: "visually-hidden" }, "4 steps: driver ed, a learner permit, a limited provisional license, a full provisional license"),
    ["Driver Ed", "Learner Permit", "Provisional", "Full Provisional", "4 Steps"].map((t, i) => h("span", { class: i === 4 ? "gl-cy-still" : `gl-cy gl-cy${i + 1}`, "aria-hidden": "true" }, t)));
  // no class date or price here: the school's own tile beside it has both (Dec. 27, 2026: "a bit of redundant
  // side-by-side data"); the 14½ is the lead-in's fact
  const rr60 = rr?.steps ? tile("gl-rr60", "roadready", { icon: "steering", color: rr.color, title: "Practice", big: "60 hours", viz: VIZ.clocks(60),
    label: "Of logged driving before Level 2: five times around the clock" }) : null;
  const rrSteps = rr?.steps ? tile("gl-rrsteps", "roadready", { icon: "steering", color: "#3a7d44", title: "Getting licensed", big: licenseCycle(),
    viz: (() => { const v = VIZ.steps(rr.steps.length, rr.steps.length - 1); v.classList.add("gl-seq"); return v; })(), // each step lights in turn ("should animate")
    label: "Driver ed, a permit, then two licenses" }) : null;
  // The DMV (NCDMV, Dec. 27, 2026): its own tile beside yesterday's wait at the Concord license office (a weekday's
  // reading only) and NCDMV's Online Services; the lead-in's fact is how far the license office is
  const dm = D("dmv"), dmLic = dm?.offices?.find((o) => o.kind === "license" && o.city === "Concord"), dmW = dmLic?.waits;
  const dmY = dmW && ["Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].includes(dmW.day) && Number.isFinite(dmW.yesterday)
    ? tile("gl-dmvwait", "dmv", { icon: "idcard", color: "#1f4e8c", title: "Yesterday's wait", big: `${dmW.yesterday} min`, viz: VIZ.ring(Math.min(1, dmW.yesterday / 30)),
      label: "On average at the Concord license office" }) : null;
  const dmOnline = dm?.online?.length ? tile("gl-dmvonline", "dmv", { icon: "people", color: "#2a6fb0", title: "Skip the line", big: String(dm.online.length), viz: VIZ.queue(),
    label: "Online Services from NCDMV" }) : null;
  // the next State Holiday closing within three weeks, on the window's swinging sign; else the license office's hours
  const dmNext = dm && (dm.holidays || []).find((d) => d >= new Date().toLocaleDateString("en-CA"));
  const dmSoon = dmNext && (new Date(`${dmNext}T12:00`) - new Date()) / 864e5 < 21;
  const dmClose = dmSoon ? tile("gl-dmvclose", "dmv", { icon: "events", color: "#c8102e", title: "Next closing", hero: true,
    big: new Date(`${dmNext}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }), viz: dmvClosedSign(),
    label: dmvHolidayName(dmNext) || "A State Holiday" }) : null;
  const dmHours = dmLic?.hours?.[0] ? tile("gl-dmvhours", "dmv", { icon: "gauge", color: "#1f4e8c", title: "License office", big: `${dmvClock(dmLic.hours[0].open)}–${dmvClock(dmLic.hours[0].close)}`,
    viz: VIZ.hours([dmvMin(dmLic.hours[0].open), dmvMin(dmLic.hours[0].close)]), label: "Weekdays in Concord; closed State Holidays" }) : null;
  return {
    dmv: dm && dmLic ? { big: { n: `${dmLic.miles} miles`, label: "to the nearest license office, in Concord" }, tiles: [["dmv", "l"], dmOnline, dmY || dmClose || dmHours] } : null,
    learn: rr ? { big: { n: "14½", label: "the age a North Carolina teen can start driver ed" }, tiles: [["roadready", "l"], rrSteps, rr60] } : null,
    // Driving's fact: a crash's road during one, else the cheapest gas (Transit's own lead-in fact)
    // each: a tall tile first, then four small; the tall one's place varies chapter to chapter (areas, in pilotPage)
    driving: { big: byId.get("transportation").big?.() || null, tiles: [gasTall, six.get("gl-gas"), six.get("gl-gasvs"), six.get("gl-roads"), streets] },
    bus: { big: t?.rider ? { n: t.rider.fare, label: "a Rider bus ride, one free transfer" } : null, tiles: [routesTall, six.get("gl-bus"), para, shuttle, dayOff] },
    far: { big: next ? { n: next.at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }), label: `next train, ${next.service} to ${next.to}`,
      alts: D("train")?.trains?.length ? [{ n: D("train").trains.length, label: "trains stop in Kannapolis every day, to Charlotte, Raleigh and New York" }] : [] } : null, tiles: [trainTall, six.get("gl-train"), nonstop, farthest, parking] },
    commuting: { big: tot ? { n: tot.residents_working.toLocaleString(), label: `of us have jobs (Census, ${cm.year})`,
      alts: [cm.out?.[0] && { n: cm.out[0].workers.toLocaleString(), label: `of us work in ${cm.out[0].name}, the most anywhere (Census, ${cm.year})` },
        { n: tot.commute_out.toLocaleString(), label: `of us leave town for work (Census, ${cm.year})` },
        cm.out_to_sc && { n: cm.out_to_sc.toLocaleString(), label: `of us cross into South Carolina for work (Census, ${cm.year})` }].filter(Boolean) } : null, tiles: [workTall, six.get("gl-commute"), comeIn, stay, jobsHere] },
  };
}

function pilotPage(c) {
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  const parts = transitChapters(), T = timelyNow();
  let chs = []; try { chs = storyToday(c.page, NOW()); } catch { /* none */ }
  const crash = roadAlert();
  const sections = chs.filter((ch) => parts[ch.id]).map((ch, ci) => {
    const part = parts[ch.id];
    // its most timely widget (70 and up), as on Home
    const hotId = (ch.ids || []).filter((id) => T[id]?.score >= GROW && defs.has(id)).sort((a, b) => T[b].score - T[a].score)[0];
    const focus = ch.id === "driving" && crash;
    let tiles = part.tiles.filter(Boolean).map((t) => { const el = tileFor(t, defs); if (el && LIVE_TILES.includes(t[0]) && !t[2]) el.dataset.live = "1"; return el; }).filter(Boolean);
    let mode = "calm";
    if (focus) { // a crash: Heads up! takes the chapter
      const inc = D("incidents"), cam = nearestCamera(crash, inc), near = signsNear(crash, inc);
      const el = tileFor(["gl-alert", "s", () => SHAPED.roadAlert({ e: crash, inc, sign: near[0], cam, now: NOW(), more: near.length - 1 }), "incidents"], defs);
      tiles = el ? [el] : tiles; mode = "focus";
    } else if (hotId) { // grows: the widget's own tile, two by two, Right now
      const big = buildTile(defs.get(hotId), "l");
      if (big) { big.classList.add("cl-hot-tile"); big.prepend(h("span", { class: "cl-hot-tag" }, "Right now")); tiles = [big, ...tiles.filter((el) => el.dataset.opens !== hotId && !el.classList.contains("size-tall"))].slice(0, 3); mode = "grow"; }
    }

    const lead = h("article", { class: "tile-w size-tall cl-story-tile cl-chapter-lead", style: `--a:st; ${neon("transportation", ci)}` },
      h("div", { class: "tile-body cl-story" }, h("h2", { class: "cl-kicker" }, ch.name),
        part.big ? withAlts(h("div", { class: "cl-big" }, h("b", {}, titleCase(String(part.big.n))), h("span", { class: "cl-big-label" }, capFirst(part.big.label))), part.big) : null,
        h("p", { class: "cl-lede" }, ch.blurb)));
    // no "Inside" list on a page's chapters: its tiles sit right beside it (Dec. 24, 2026: "on subpages, the
    // "inside" portion of lead-ins is redundant"); Home's lead-ins keep theirs, the page's chapters
    return { ch, mode, score: focus ? 1000 : hotId ? T[hotId].score : 0, el: (turn) => {
      // four columns like Home: the lead-in and a tall tile, each two rows, and four small; where the tall one sits
      // turns chapter to chapter (beside the lead-in, in the middle, at the far side) so no two read alike; pack() makes
      // sure nothing's left blank whatever tiles a chapter has today
      const leadRight = turn % 3 === 1, leadMid = turn % 3 === 2, at = [0, 2, 1, 1][turn % 4];
      const packed = pack(tiles, { leadRight, leadMid, at });
      const grid = h("div", { class: `home-grid cl-grid cl-fixed cl-chapter-grid cl-ch-${mode}` }, lead, packed.kept);
      grid.style.setProperty("--areas", packed.areas); noRepeat(grid, ch.id);
      return h("section", { class: `cl cl-glance cl-chapter${mode !== "calm" ? ` cl-hot cl-${mode}` : ""}`, id: `ch-${ch.id}`, "aria-label": ch.name, style: `--cl:${CH_COLOR[ch.id] || c.color}` }, grid);
    } };
  });
  // something timely leads the page; otherwise the tab's own order
  const ordered = [...sections.filter((x) => x.score).sort((a, b) => b.score - a.score), ...sections.filter((x) => !x.score)];
  return h("div", { class: "cl-page cl-pilot", style: `--cl:${c.color}` }, pageHead(c), ordered.map((x, i) => x.el(i)));
}

// ---- every page in the language (Dec. 24, 2026: "it's time to apply our design language and philosophy to other
// pages") ----
// The hybrid (Dec. 23: "a beautiful hybrid place between the old creativity and the new"): each chapter of a tab becomes
// a cluster, a lead-in (its name, its blurb, what's inside) beside the tab's own tiles at the tab's own sizes, so every
// picture and show stays; packed with no blank spots; each chapter a shade of its page's color; a timely widget grows
// ("Right now") and brings its chapter to the top. News keeps its front page. ?pages=0 shows the tabs as they were.
const NEW_PAGES = new URLSearchParams(location.search).get("pages") !== "0";
const newPage = (c) => NEW_PAGES && c && isTab(c.id) && c.id !== "news" && !PILOT.has(c.id);

/** A shade of a color from its own family: the hue turned a little each way, the same strength (the color philosophy). */
function shade(hex, i) {
  if (!i || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let hue = !d ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  hue *= 60;
  // yellow sits in a narrow band between orange and green, so Schools' yellow turns only a little and its shades differ in
  // lightness instead: no drifting into Transit's green or Food's orange (Dec. 24, 2026)
  const yellow = ((hue % 360) + 360) % 360 >= 38 && ((hue % 360) + 360) % 360 <= 75;
  hue += [0, 20, -20, 38, -38, 54, -54, 70][i % 8] * (yellow ? 0.18 : 1);
  const lit = yellow ? l * 100 + [0, -9, 5, -15, 8, -5, 2, -12][i % 8] : l * 100;
  return `hsl(${((hue % 360) + 360) % 360} ${Math.round(s * 100)}% ${Math.round(lit)}%)`;
}

// ---- neon night (Dec. 26, 2026: "I dub this look a "neon night theme""; "update lead-in colors on pages to match
// their new home lead-in colors"): each cluster's bright pair, as on Home (style.css has the same pairs for Home's
// lead-ins); a page's chapters turn it a shade each, like their --cl, and lighten it until black type reads 4.5:1 ----
const NEON = { today: ["#ffc46b", "#ff7a95"], shopping: ["#f562a4", "#d63584"], news: ["#f0566e", "#c54f6c"],
  entertainment: ["#22b8e0", "#0b7fb5"], fun: ["#22b8e0", "#0b7fb5"], food: ["#ff8a65", "#e8433a"],
  transportation: ["#2fc275", "#0f8a5c"], city: ["#7aa2ff", "#5c6ee3"], schools: ["#ffd54a", "#f0a500"],
  jobs: ["#c08bff", "#8f59e7"], about: ["#2ec4a6", "#0d8c7c"] };
const rgbOf = (c) => { // "#rrggbb" or "hsl(h s% l%)" to [r, g, b] 0–255
  if (c[0] === "#") { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  const [hh, ss, ll] = c.match(/[\d.]+/g).map(Number), S = ss / 100, L = ll / 100;
  const k = (n) => (n + hh / 30) % 12, a = S * Math.min(L, 1 - L);
  return [0, 8, 4].map((n) => Math.round(255 * (L - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))));
};
const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
  .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
const readable = (c) => { // lightened toward white until black on it is 4.5:1 (4.7, a little to spare)
  let rgb = rgbOf(c);
  for (let t = 0; (lum(rgb) + 0.05) / 0.05 < 4.7 && t < 1; t += 0.02) rgb = rgbOf(c).map((v) => Math.round(v + (255 - v) * t));
  return `rgb(${rgb.join(" ")})`;
};
/** The neon pair for a cluster's chapter i, as CSS custom properties. */
const neon = (id, i = 0) => { const p = NEON[id]; return p ? `--l1:${readable(shade(p[0], i))}; --l2:${readable(shade(p[1], i))}` : ""; };

/** Areas for a chapter: the lead-in two rows tall at one side, then each tile at its own size (small 1×1, medium 2×1,
 *  large 2×2, tall 1×2, extra large the full width or beside the lead-in), first fit in four columns; any space left
 *  is taken by a neighbor stretching into it, so nothing's blank. */
function packChapter(els, { leadRight = false, leadMid = false } = {}) {
  const C = 4;
  const dim = (el) => { const z = (el.className.match(/size-(\w+)/) || [])[1];
    return z === "xl" ? [[4, 2], [3, 2]] : z === "l" ? [[2, 2]] : z === "m" ? [[2, 1]] : z === "tall" ? (el.dataset.rows === "3" ? [[1, 3]] : [[1, 2]]) : [[1, 1]]; };
  const attempt = (order, lw = 1, mid = leadMid, lh = 2) => {
    const cells = [], at = (r, c) => (cells[r] || [])[c];
    const set = (r, c, v) => { while (cells.length <= r) cells.push(Array(C).fill(null)); cells[r][c] = v; };
    const free = (r, c, w, hh) => { for (let y = r; y < r + hh; y++) for (let x = c; x < c + w; x++) if (x >= C || at(y, x)) return false; return true; };
    const put = (name, r, c, w, hh) => { for (let y = r; y < r + hh; y++) for (let x = c; x < c + w; x++) set(y, x, name); };
    put("st", 0, mid ? 1 : leadRight ? C - lw : 0, lw, lh); // middle: from the second column of four; three rows when that fills a gap
    const kept = [];
    for (const el of order) {
      // the earliest place any of its shapes fits (an extra large one beside the lead-in rather than below it)
      let best = null;
      for (const [w, hh] of dim(el)) for (let r = 0; r < 40 && !(best && r > best.r); r++) for (let c = 0; c <= C - w; c++)
        if (free(r, c, w, hh)) { if (!best || r < best.r || (r === best.r && c < best.c)) best = { r, c, w, hh }; break; }
      if (best) { put(`t${els.indexOf(el)}`, best.r, best.c, best.w, best.hh); kept.push(el); }
    }
    // stretch neighbors into any holes (left, right, above, below); the lead-in only grows down
    const span = (name) => { let r0 = 1e9, r1 = -1, c0 = 1e9, c1 = -1; cells.forEach((row, y) => row.forEach((v, x) => { if (v === name) { r0 = Math.min(r0, y); r1 = Math.max(r1, y); c0 = Math.min(c0, x); c1 = Math.max(c1, x); } })); return { r0, r1, c0, c1 }; };
    let holes = 0, stretch = 0;
    for (let guard = 0; guard < 200; guard++) {
      let hole = null; cells.forEach((row, y) => row.forEach((v, x) => { if (!v && !hole) hole = [y, x]; }));
      if (!hole) break;
      const [y, x] = hole; let grown = false;
      const tries = [[y, x - 1, "h"], [y, x + 1, "h"], [y - 1, x, "v"], [y + 1, x, "v"]].map(([yy, xx, dir]) => [at(yy, xx), dir]).filter(([n, dir]) => n && n !== "." && !(n === "st" && dir === "h"));
      for (const [n, dir] of tries) { const sp = span(n);
        if (dir === "h" && y >= sp.r0 && y <= sp.r1 && Array.from({ length: sp.r1 - sp.r0 + 1 }, (_, k) => !at(sp.r0 + k, x)).every(Boolean)) { for (let k = sp.r0; k <= sp.r1; k++) set(k, x, n); stretch += sp.r1 - sp.r0 + 1; grown = true; break; }
        if (dir === "v" && x >= sp.c0 && x <= sp.c1 && Array.from({ length: sp.c1 - sp.c0 + 1 }, (_, k) => !at(y, sp.c0 + k)).every(Boolean)) { for (let k = sp.c0; k <= sp.c1; k++) set(y, k, n); if (n !== "st") stretch += sp.c1 - sp.c0 + 1; grown = true; break; } }
      if (!grown) { set(y, x, "."); holes++; }
    }
    return { cells, kept, holes, cost: holes * 1000 + stretch + (lw - 1) * 1.5 + (lh - 2) * 0.5 }; // a stretched tile grows its pictures; a wide lead-in costs a little too
  };
  // the tab's order first; if that leaves a gap, other orders (biggest first, then each tile moved to the front), the
  // first with none
  const area = (el) => dim(el)[0][0] * dim(el)[0][1];
  const orders = [els, [...els].sort((a, b) => area(b) - area(a)), ...els.map((el, i) => [el, ...els.filter((_, k) => k !== i)]), [...els].reverse()];
  // and the lead-in two columns wide, when that saves stretching tiles (a chapter of large tiles)
  let best = null;
  // in the middle only when that leaves nothing blank; else at its side
  for (const m of leadMid ? [true, false] : [false]) { for (const lw of [1, 2]) for (const lh of els.some((el) => el.dataset.rows === "3") ? [2, 3] : [2]) for (const o of orders) { const a = attempt(o, lw, m, lh); if (!best || a.cost < best.cost) best = a; if (!a.cost) break; } if (best && !best.holes) break; }
  best.kept.forEach((el) => el.style.setProperty("--a", `t${els.indexOf(el)}`));
  return { areas: best.cells.map((row) => `"${row.join(" ")}"`).join(" "), kept: best.kept };
}

/** Big facts for the lead-ins (Dec. 24, 2026: "I don't necessarily like the 'open now' thing, but I like big facts"):
 *  the numbers Home's glance tiles already show, by the widget each opens (a number, never an "open now"). */
function glanceFacts() {
  const out = {};
  for (const c of CLUSTERS) {
    if (!c.glance) continue;
    let list = []; try { list = c.glance() || []; } catch { /* none today */ }
    for (const t of list) {
      if (!t?.[2] || !t[3] || out[t[3]]) continue;
      let el = null; try { el = t[2](); } catch { continue; }
      const n = el?.querySelector?.(".gl-big")?.textContent?.trim(), label = el?.querySelector?.(".gl-label")?.textContent?.trim();
      if (n && label && /\d/.test(n) && !/open now/i.test(label) && !/^\d{3}-\d{3}-\d{4}$/.test(n) && n.length <= 14 && label.length <= 70) out[t[3]] = { n, label };
    }
  }
  return out;
}

/** Big facts of the chapters' own, where no glance tile has one (by "ch:<page>:<chapter name>" or a widget id). */
function chapterFacts() {
  const out = {}, add = (key, f) => { try { const v = f(); if (v && v.n != null) out[key] = v; } catch { /* no data today */ } };
  const n = (x) => Number(x).toLocaleString();
  // City (fire.json facts, council.json, budget.json headline, census.json ACS, parks.json, the county boards, NCGA, Congress)
  add("ch:city:Public Safety", () => { const f = D("fire")?.facts; return f?.stations ? { n: f.stations, label: `fire stations, ${f.per_shift} on duty each shift` } : null; });
  add("ch:city:Police", () => callsFact(D("policecalls")));
  add("ch:city:City Hall", () => { const m = D("council")?.members; return m?.length ? { n: m.length, label: "seats on City Council, the Mayor's included" } : null; });
  // A lead-in's big fact never repeats the number of a tile beside it (Dec. 24, 2026: "these 105s / 183's are too
  // close together"): the chapter's own fact instead, from the same data
  add("ch:city:Budget & Taxes", () => { const b = D("budget")?.headline, pop = D("census")?.geographies?.Kannapolis?.population;
    return b?.total_budget_fy2027 && pop ? { n: `$${n(Math.round(b.total_budget_fy2027 / pop))}`, label: `of the City's fiscal 2027 budget for each resident: $${(b.total_budget_fy2027 / 1e6).toFixed(1)}M, all funds, for ${n(pop)} people (Census)` } : null; });
  add("ch:schools:School Boards", () => { const bs = [["Kannapolis City", "kcsboard"], ["Cabarrus County", "ccsboard"], ["Rowan-Salisbury", "rssboard"]].map(([nm, k]) => [nm, D(k)?.members?.length || 0]);
    return bs.every(([, m]) => m) ? { n: bs.reduce((a, [, m]) => a + m, 0), label: `members on the three school boards: ${bs.map(([nm, m]) => `${nm} ${m}`).join(", ")}` } : null; });
  add("ch:food:Restaurant Grades", () => { const p = D("inspections")?.places?.length; return p ? { n: p, label: "places with inspection grades in Kannapolis" } : null; });
  add("ch:jobs:Job Market", () => { const u = D("unemployment"), c = u?.counts; if (!c?.employed) return null;
    const mo = new Date(`${u.latest}-15T12:00`).toLocaleDateString("en-US", { month: "long" });
    return { n: n(c.employed), label: `Kannapolis residents working in ${mo}${u.preliminary ? " (preliminary)" : ""}, Bureau of Labor Statistics` }; });
  add("ch:jobs:KANDEX", () => { const c = [...(D("stocks")?.companies || [])].filter((x) => typeof x.start_pct === "number").sort((a, b) => b.start_pct - a.start_pct)[0];
    return c ? { n: `${c.start_pct >= 0 ? "+" : "−"}${Math.round(Math.abs(c.start_pct))}%`, label: `${c.name}, the best of KANDEX's ten since Jan. 2` } : null; });
  add("ch:city:People & Growth", () => { const k = D("census")?.geographies?.Kannapolis; return k?.population ? { n: n(k.population), label: `people live in Kannapolis (Census, ${D("census").years.replace("-", "–")})` } : null; });
  add("ch:city:Downtown & Parks", () => { const p = D("parks")?.parks; return p?.length ? { n: p.length, label: "city parks and fields, from Bakers Creek to Lentz" } : null; });
  add("ch:city:County", () => { const a = D("commissioners")?.members?.length, b = D("rowan")?.members?.length; return a && b ? { n: a + b, label: `county commissioners: ${a} in Cabarrus, ${b} in Rowan` } : null; });
  add("ch:city:State", () => { const m = D("legislators")?.members; return m ? { n: Object.keys(m).length, label: `state legislators for Kannapolis, ${D("legislators").session} session` } : null; });
  add("ch:city:Federal", () => { const f = D("federal"); return f ? { n: f.representatives.length + f.senators.length, label: `in Congress for Kannapolis: ${f.representatives.length} in the House, ${f.senators.length} in the Senate` } : null; });
  // Schools
  // Interesting lead-ins, not a count of the tiles beside them (Dec. 24, 2026: "I don't like some of the simpler page
  // lead-ins that simply count the number of widgets in the cluster. I want lead-in's to be interesting"): each from the
  // place's or chapter's own data, so it changes when the data does
  add("ch:schools:Which District?", () => { const d = D("school_districts")?.districts, top = d && [...d].sort((a, b) => b.city_pct - a.city_pct)[0], kcs = d?.find((x) => /Kannapolis/.test(x.name));
    if (!top || !kcs) return null;
    return top === kcs ? { n: `${kcs.city_pct}%`, label: `of Kannapolis is in Kannapolis City Schools' district` }
      : { n: `${top.city_pct}%`, label: `of Kannapolis is in ${top.name}' district, more than Kannapolis City Schools' ${kcs.city_pct}%`.replace("Schools'", "Schools'"),
          alts: [{ n: d.length, label: "school districts share Kannapolis, which sits in two counties" }] }; });
  // the three districts together, so the lead-in isn't the widget's own 105 beside it (Dec. 24, 2026: "put total number
  // of area homeless students on lead-in fact instead"); only when all three report the same school year
  add("ch:schools:Students", () => {
    const ds = D("homeless")?.districts || [], ys = ds.map((d) => d.years?.at(-1)).filter(Boolean);
    if (ys.length === 3 && ys.every((y) => y.year === ys[0].year && y.students != null))
      return { n: n(ys.reduce((a, y) => a + y.students, 0)), label: `students counted as homeless in Kannapolis City, Cabarrus County and Rowan-Salisbury schools, ${ys[0].year}` };
    const k = ds[0], y = k?.years?.at(-1); return y ? { n: n(y.students), label: `students in ${k.name} counted as homeless, ${y.year}` } : null;
  });
  add("ch:schools:Higher Education", () => { const f = D("rccc")?.prospect?.facts?.find((x) => x.label === "degrees"); return f ? { n: f.n, label: `degrees at Rowan-Cabarrus, ${f.more}` } : null; });
  add("ch:schools:Winter Break", () => { // the longest break of the three, weekends counted, around Christmas
    const NAMES = { kcs: "Kannapolis City", ccs: "Cabarrus County", rss: "Rowan-Salisbury" };
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`, step = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return x; };
    const off = (K, d) => { const k = key(d); return d.getDay() === 0 || d.getDay() === 6 || K.events.some((e) => ["holiday", "break", "workday"].includes(e.kind) && k >= e.date && k <= (e.end || e.date)); };
    const t = NOW(), xmas = new Date(t.getMonth() === 0 ? t.getFullYear() - 1 : t.getFullYear(), 11, 25, 12);
    const spans = Object.keys(NAMES).map((id) => { const K = D(id); if (!K?.events || !off(K, xmas)) return null;
      let a = xmas, b = xmas; while (off(K, step(a, -1))) a = step(a, -1); while (off(K, step(b, 1))) b = step(b, 1); return { id, days: Math.round((b - a) / 864e5) + 1 }; }).filter(Boolean);
    if (spans.length < 2) return null;
    const max = Math.max(...spans.map((x) => x.days)), long = spans.filter((x) => x.days === max), rest = spans.filter((x) => x.days !== max);
    if (!rest.length) return { n: `${max} days`, label: "of winter break in all three districts, weekends counted" };
    const join = (a) => (a.length < 3 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
    return { n: `${max} days`, label: `${join(long.map((x) => NAMES[x.id]))}' winter break, the longest, weekends counted; ${rest.map((x) => `${NAMES[x.id]} ${x.days}`).join(", ")}`.replace("Rowan-Salisbury'", "Rowan-Salisbury's").replace("Kannapolis City'", "Kannapolis City's").replace("Cabarrus County'", "Cabarrus County's") }; });
  // the calendars' own news, in place of the borrowed "13 sleeps" (Dec. 24, 2026: "I don't like the 13 sleeps here"):
  // on a break, the day students return and who returns when; in the school year, the next day off and who has it
  add("ch:schools:School Calendars", () => {
    const NAMES = { kcs: "Kannapolis City", ccs: "Cabarrus County", rss: "Rowan-Salisbury" };
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const step = (d, k) => { const x = new Date(d); x.setDate(x.getDate() + k); return x; };
    const t0 = NOW(); t0.setHours(12, 0, 0, 0);
    const off = (K, d) => { const k = key(d); return d.getDay() === 0 || d.getDay() === 6 || k < K.first_day || k > K.last_day
      || K.events.some((e) => ["holiday", "break", "workday"].includes(e.kind) && k >= e.date && k <= (e.end || e.date)); };
    const all = Object.keys(NAMES).map((id) => ({ id, K: D(id) })).filter((x) => x.K?.events);
    const list = all.filter((x) => key(t0) >= x.K.first_day && key(t0) <= x.K.last_day);
    if (!list.length) return all.length && all.every((x) => key(t0) > x.K.last_day) ? { n: "School's Out", label: "for the summer, in all three districts" } : null;
    const md = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), wd = (d) => d.toLocaleDateString("en-US", { weekday: "long" });
    const join = (a) => (a.length < 3 ? a.join(" and ") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
    const group = (rows) => { const by = new Map(); for (const r of rows) { const k = key(r.d); by.set(k, [...(by.get(k) || []), r]); } return [...by.values()].sort((a, b) => a[0].d - b[0].d); };
    const out = list.filter((x) => off(x.K, t0) && ![0, 6].includes(t0.getDay()) || x.K.events.some((e) => ["holiday", "break"].includes(e.kind) && key(t0) >= e.date && key(t0) <= (e.end || e.date)));
    if (out.length) { // on a break: back in class; all three out, "School's Out" (Dec. 24, 2026)
      const g = group(out.map((x) => { let b = step(t0, 1); while (off(x.K, b)) b = step(b, 1); return { ...x, d: b }; }));
      const first = g[0][0].d;
      return { n: out.length === Object.keys(NAMES).length ? "School's Out" : md(first), label: `back in class: ${g.map((rows, i) => `${join(rows.map((r) => NAMES[r.id]))} ${i ? `${wd(rows[0].d)}, ${md(rows[0].d)}` : wd(rows[0].d)}`).join("; ")}` };
    }
    const g = group(list.map((x) => { let b = step(t0, 1); while (!off(x.K, b) || [0, 6].includes(b.getDay())) b = step(b, 1); const e = x.K.events.find((ev) => key(b) >= ev.date && key(b) <= (ev.end || ev.date)); return { ...x, d: b, why: e?.title, kind: e?.kind }; }));
    const rows = g[0];
    // past a district's last day is summer, not a day off: the last day of school instead
    if (rows.every((r) => key(r.d) > r.K.last_day)) { const last = new Date(`${rows[0].K.last_day}T12:00`);
      return { n: md(last), label: `last day of school, ${wd(last)}: ${join(rows.filter((r) => r.K.last_day === rows[0].K.last_day).map((r) => NAMES[r.id]))}` }; }
    // a reason only when it's true for every district named: one title, or the same holiday (MLK Day by three names);
    // Mar 8, 2027 is KCS's Spring Intersession, CCS's Spring Break and RSS's teacher workdays, so no reason then
    const why = rows.every((r) => r.why && r.why === rows[0].why) || rows.every((r) => r.kind === "holiday") ? rows[0].why : null;
    return { n: md(rows[0].d), label: `next day off, ${wd(rows[0].d)}: ${join(rows.map((r) => NAMES[r.id]))}${why ? ` (${why})` : ""}` };
  });
  // Entertainment
  add("ch:fun:Shows & Events", () => { const e = D("events") ? upcomingEvents(D("events")).length : 0; return e ? { n: e, label: "events coming up around town" } : null; });
  add("ch:fun:KTV", () => { const k = D("ktv")?.channels?.length; return k ? { n: `${k} channels`, label: "of hometown TV: Earnhardt, K-Town, Swap 'N Shop…" } : null; }); // its own, not a borrowed number: the KTV tile's guide only lists the channels
  add("ch:fun:Kannapolis Lens", () => { const r = D("romanda"); return r?.galleries?.length ? { n: r.galleries.length, label: `photo galleries from ${r.full_name}` } : null; });
  add("ch:fun:Hometown Music", () => { const b = D("clinton")?.born; if (!b) return null; const born = new Date(`${b}T12:00`), t = NOW();
    const yrs = t.getFullYear() - born.getFullYear() - (t < new Date(t.getFullYear(), born.getMonth(), born.getDate()) ? 1 : 0);
    const al = D("marlowe")?.album, ald = al?.date && new Date(`${al.date}T12:00`);
    return { n: `${yrs} years`, label: `since George Clinton, the Godfather of Funk, was born in Kannapolis${ald && ald > t ? `; Kameron Marlowe's new album lands ${ald.toLocaleDateString("en-US", { month: "short", day: "numeric" })}` : ""}` }; });
  add("ch:fun:NC Music Hall of Fame", () => { const i = D("ncmhof")?.inductees || [], y = Math.max(...i.map((x) => x.year || 0)), cls = i.filter((x) => x.year === y).map((x) => x.name);
    return cls.length ? { n: cls.length, label: `new inductees, the class of ${y}: ${cls.length > 1 ? `${cls.slice(0, -1).join(", ")} and ${cls.at(-1)}` : cls[0]}` } : null; });
  add("ch:fun:Listen", () => { const e = D("ktown")?.episodes?.[0]?.ep; return e ? { n: e, label: "episodes of K-Town Connection and counting, all things Kannapolis" } : null; });
  add("ch:fun:Literary Pursuits", () => { const m = D("editions")?.story?.match(/built in the (early )?(\d{4})s/); return m ? { n: `${m[2]}s`, label: `the mill house Editions fills with books, coffee and yarn: textiles back in the home of Cannon Mills` } : null; });
  // Food (how many of each kind the chapter holds) and Shop
  add("ch:shopping:Kannapolis Antiquing", () => { const mk = D("marketplace"), m = mk?.tagline?.match(/Over (\d+) vendors/), hr = mk?.hours?.[0];
    const daily = hr?.days?.length === 7 ? { n: "Every day", label: `Marketplace on Main's posted hours: ${clock(hr.open)} to ${clock(hr.close)}` } : null; // a backup (noRepeat)
    return m ? { n: `${m[1]}+`, label: "vendors under one roof at Marketplace on Main", alts: [daily].filter(Boolean) } : daily; });
  add("ch:shopping:Fashion", () => { const a = D("jems")?.about, m = a?.match(/three sisters, ([^,]+), ([^ ]+) and ([^,]+), who opened their dream boutique in (\w+ \d{4})/);
    return m ? { n: "3 sisters", label: `${m[1]}, ${m[2]} and ${m[3]} opened 3 Jems on West Avenue in ${m[4]}` } : null; });
  add("ch:shopping:Local Merch", () => D("oldarmormerch")?.about?.includes("repping some awesome swag") ? { n: "Swag", label: "\u201crepping some awesome swag\u201d: Old Armor's brewery shirts and hats, K-Town Connection's hoodies and mugs" } : null);
  add("ch:shopping:Around the Area", () => { const t = D("cookcattle")?.tagline, m = t?.match(/(\d+)(?:st|nd|rd|th)-generation, ([\d,]+)-acre family farm \(est\. (\d{4})\)/);
    return m ? { n: m[3], label: `Cook Cattle Farm's start, ${m[1]} generations ago, on ${m[2]} acres` } : null; });
  add("ch:shopping:Downtown Kannapolis", () => { const f = D("falls"), g = f?.tile_line?.match(/(\w+) generations/)?.[1];
    return g ? { n: `${{ two: 2, three: 3, four: 4, five: 5 }[g] || g} generations`, label: "of Falls jewelers, back Downtown on West Avenue where the family started" } : null; });
  // Food
  add("ch:food:Eat", () => { const m = D("provisions")?.tagline?.match(/more than (\d+) local vendors/); return m ? { n: `${m[1]}+`, label: "local vendors on the shelves at Provisions on Main, beside a Boar's Head deli" } : null; });
  add("ch:food:Coffee & Tea", () => /hundreds of fizzy flavor combinations/i.test(D("girlgrind")?.about || "") ? { n: "Hundreds", label: "of fizzy soda flavor combinations at Girl Grind; bubble tea, coffee and a cozy cafe besides" } : null);
  add("ch:food:Winery, Brewery & Pub", () => { const m = D("made")?.makers?.[0]?.about?.match(/dedicate (\d+) unique brews to/); return m ? { n: m[1], label: "brews a year that Old Armor's combat veterans dedicate to charities" } : null; });
  add("ch:food:From the Farm & Pantry", () => { const m = D("spicetea")?.tagline?.match(/more than (\d+) handcrafted seasonings/); return m ? { n: `${m[1]}+`, label: `seasonings hand-mixed every day at the Spice & Tea Exchange, and a farm that dates to ${D("cookcattle")?.tagline?.match(/est\. (\d{4})/)?.[1] || "the 1800s"}` } : null; });
  add("ch:fun:Games & Getting Out", () => { const m = D("skateland")?.about?.match(/(\d+)-foot wood rotunda floor, open since (\d{4})/); return m ? { n: `${m[1]} feet`, label: `of wood floor at Skateland, rolling since ${m[2]}` } : null; });
  // Jobs: openings by sector, as the Jobs window counts them
  const SECT = { Schools: ["schools"], "Public Service": ["government"], "Health Care": ["health"], "Colleges & Universities": ["colleges"], Industry: ["manufacturing", "distribution", "construction"], "Retail & More": ["retail", "sports", "other"] };
  for (const [name, list] of Object.entries(SECT)) add(`ch:jobs:${name}`, () => {
    const e = (D("jobs")?.employers || []).filter((x) => list.includes(x.sector)), k = (x) => (typeof x.jobs === "number" ? x.jobs : x.jobs?.length || 0), t = e.reduce((a, x) => a + k(x), 0);
    const hiring = e.filter((x) => k(x)).length;
    // the schools: all three districts together, not one district's number beside its own tile (Dec. 24, 2026: "these
    // 183's are too close to each other")
    if (t && name === "Schools") return { n: n(t), label: `openings at ${e.map((x) => x.name).join(", ").replace(/, ([^,]*)$/, " and $1")}` };
    return t ? { n: n(t), label: hiring === e.length ? `openings at the ${e.length} employers we follow` : `openings at ${hiring} of the ${e.length} employers we follow` } : null; });
  if (out["ch:jobs:Schools"]) out["ch:schools:Work in the Schools"] = out["ch:jobs:Schools"]; // the same chapter on the Schools page
  return out;
}

function chapterPage(c) {
  const T = timelyNow(), FACTS = { ...glanceFacts(), ...chapterFacts() };
  let rows = []; try { rows = storyRows(); } catch (e) { console.warn("story", e); }
  const groups = [];
  for (const r of rows) {
    if (r.t.spacer || /^About This Site$/.test(r.chapter.name)) continue;
    let g = groups.find((x) => x.ch.index === r.chapter.index);
    if (!g) groups.push(g = { ch: r.chapter, rows: [] });
    g.rows.push(r);
  }
  const sections = groups.map((g, gi) => {
    const hot = g.rows.filter((r) => (T[r.t.id]?.score || 0) >= GROW).sort((a, b) => T[b.t.id].score - T[a.t.id].score)[0];
    const els = g.rows.map((r) => {
      // a chapter's `tall` widgets (pulse.js: Shows & Events' Upcoming Events) take one column, two rows or more, on the page
      const grow = hot && r === hot, size = grow && ["s", "m"].includes(r.size) ? "l" : !grow && g.ch.tall?.includes(r.t.id) && !matchMedia("(max-width: 720px)").matches ? "tall" : r.size;
      const el = buildTile(r.t, size); if (!el) return null;
      if (size === "tall" && g.ch.tall?.includes(r.t.id)) el.dataset.rows = "3"; // the full height of its chapter
      if (grow) { el.classList.add("cl-hot-tile"); el.prepend(h("span", { class: "cl-hot-tag" }, "Right now")); }
      return el;
    }).filter(Boolean);
    if (hot) { const i = els.findIndex((el) => el.classList.contains("cl-hot-tile")); if (i > 0) els.unshift(...els.splice(i, 1)); }
    // the Police chapter: the Police window's glance tiles beside the widget's own (Dec. 29, 2026), each opening the window
    if (c.id === "city" && g.ch.id === "police" && D("police")) {
      els.length = 0; // in place of the widget's older tile: the chapter is all glance tiles, as on Home
      for (const o of policeGlances(D("police"), D("policecalls"))) {
        const el = buildTile({ id: o.id, opens: "police", label: "Kannapolis Police", build: () => SHAPED.glance({ opens: "police", ...o }) }, "s");
        if (el && o.tall) el.classList.replace("size-s", "size-tall"); // two rows high
        if (el) els.push(el);
      }
    }
    const color = shade(c.color, gi);
    // the chapter's big fact: its own, or the first of its widgets' (in the tab's order)
    const COUNT = { "Coffee & Tea": "coffee and tea spots", Eat: "places to eat", "Winery, Brewery & Pub": "places for a glass: a winery, a brewery and a pub", "From the Farm & Pantry": "farm and pantry shops", "Downtown Kannapolis": "local businesses Downtown", "Around the Area": "local businesses around the area" };
    const PLACE = (r) => !["southerntea", "inspections", "sundial"].includes(r.t.id); // a video series or the sundial isn't a place to go
    COUNT["Games & Getting Out"] = "places to get out and play around town"; // not the pickleball tile's 10 courts (Dec. 24, 2026)
    // a widget's own number only when no tile beside the lead-in shows it: the lead-in never repeats its neighbors (the owner,
    // Dec. 24, 2026: the 105s, the 183s, KANDEX's $1,144, the 10 courts); a count of the chapter's places comes first
    const tileText = els.map((el) => el.textContent).join(" "), num = (f) => String(f.n).match(/[\d][\d,]*/)?.[0];
    const repeats = (f) => { const t = num(f); return t && new RegExp(`(^|[^\\d,])${t.replace(/,/g, ",?")}(?![\\d,])`).test(tileText); };
    const fact = FACTS[`ch:${c.id}:${g.ch.name}`] || (COUNT[g.ch.name] ? { n: g.rows.filter(PLACE).length, label: COUNT[g.ch.name] } : null)
      || g.rows.map((r) => FACTS[r.t.opens] || FACTS[r.t.id]).find((f) => f && !repeats(f));
    const lead = h("article", { class: "tile-w size-tall cl-story-tile cl-chapter-lead", style: neon(c.id, gi) },
      h("div", { class: "tile-body cl-story" }, h("h2", { class: "cl-kicker" }, g.ch.name),
        fact ? withAlts(h("div", { class: "cl-big" }, h("b", {}, titleCase(String(fact.n))), h("span", { class: "cl-big-label" }, capFirst(fact.label))), fact) : null,
        hot ? h("p", { class: "cl-lede cl-lede-hot" }, T[hot.t.id].reason) : null,
        g.ch.blurb ? h("p", { class: "cl-lede" }, g.ch.blurb) : null)); // no "Inside": its tiles are beside it (Dec. 24, 2026)
    lead.style.setProperty("--a", "st");
    // a chapter whose tiles all open one window: its lead-in opens it too (Dec. 30, 2026: "the police lead-in tile is not
    // clickable to the police window")
    const one = [...new Set(els.map((el) => el.dataset.opens))];
    if (one.length === 1 && one[0] && windowList().some((w) => w.id === one[0])) {
      const title = windowList().find((w) => w.id === one[0]).title;
      lead.dataset.opens = one[0];
      lead.prepend(h("button", { class: "tile-open", type: "button", "aria-haspopup": "dialog", "aria-label": `Open ${title}`,
        onclick: (e) => openWindow(one[0], e.currentTarget.closest(".tile-w")) }));
    }
    return { hot: hot ? T[hot.t.id].score : 0, el: (turn) => {
      const packed = packChapter(els, { leadRight: turn % 3 === 1, leadMid: turn % 3 === 2 });
      const grid = h("div", { class: "home-grid cl-grid cl-fixed cl-chapter-grid cl-page-grid" }, lead, packed.kept);
      grid.style.setProperty("--areas", packed.areas); noRepeat(grid, g.ch.id || gi);
      return h("section", { class: `cl cl-glance cl-chapter${hot ? " cl-hot cl-grow" : ""}`, id: `ch-${g.ch.id || gi}`, "aria-label": g.ch.name, style: `--cl:${color}` }, grid);
    } };
  });
  const ordered = [...sections.filter((x) => x.hot).sort((a, b) => b.hot - a.hot), ...sections.filter((x) => !x.hot)];
  return h("div", { class: "cl-page cl-pilot cl-newpage", style: `--cl:${c.color}` }, pageHead(c), ordered.map((x, i) => x.el(i)));
}

function route({ fresh = false } = {}) {
  const c = byId.get(pageNow());
  const root = document.getElementById("stories");
  let pg = document.getElementById("cl-pagewrap"), head = document.getElementById("cl-tabhead");
  if (pg) { pg.hidden = true; pg.replaceChildren(); }
  if (head) head.remove();
  document.body.classList.remove("cl-on-page", "cl-on-tab", "cl-on-pilot");
  if (c && newPage(c) && storyRows().length) { // every other page in the language: the tab's chapters as clusters (the tab counts its own view)
    if (!pg) root.after(pg = h("div", { id: "cl-pagewrap" }));
    pg.replaceChildren(chapterPage(c));
    root.hidden = true; pg.hidden = false;
    fitSoon(pg); // long lists drop rows from the end rather than run out the bottom, as on the tabs
    document.body.classList.add("cl-on-page", "cl-on-pilot");
    document.title = `${c.name} | Kannapolis Talk`;
    if (fresh) window.scrollTo(0, 0);
    watchViz(pg);
  } else if (c && PILOT.has(c.id)) { // the page in the new language (the Transit pilot), in place of the tab
    if (!pg) root.after(pg = h("div", { id: "cl-pagewrap" }));
    pg.replaceChildren(pilotPage(c));
    root.hidden = true; pg.hidden = false;
    document.body.classList.add("cl-on-page", "cl-on-pilot");
    document.title = `${c.name} | Kannapolis Talk`;
    if (fresh) window.scrollTo(0, 0);
    watchViz(pg);
  } else if (c && isTab(c.id)) { // the tab, under its cluster's heading
    // News: the Home link alone over its front page (Dec. 24, 2026: "on the news page remove the line and the news text
    // at top, leaving only home back link"); the newspaper's own masthead names it
    document.getElementById("now")?.before(h("div", { id: "cl-tabhead", class: "cl-page", style: `--cl:${c.color}` },
      c.id === "news" ? homeButton(c) : pageHead(c)));
    root.hidden = true;
    document.body.classList.add("cl-on-page", "cl-on-tab");
    document.title = `${c.name} | Kannapolis Talk`;
    if (fresh) window.scrollTo(0, 0);
  } else if (c) { // Today
    if (fresh) trackPageView(c.name);
    if (!pg) root.after(pg = h("div", { id: "cl-pagewrap" }));
    pg.replaceChildren(clusterPage(c));
    root.hidden = true; pg.hidden = false;
    document.body.classList.add("cl-on-page");
    document.title = `${c.name} | Kannapolis Talk`;
    window.scrollTo(0, 0);
  } else {
    root.hidden = false;
    document.title = "Kannapolis Talk · Kannapolis, NC Civic Dashboard";
    if (!fresh) window.scrollTo(0, homeY);
  }
}

/** Clusters on: Home's stories, the page the address names, and a fresh Home every ten minutes. */
/** The page's background (Dec. 24, 2026: "I miss my site towel and sheet design backgrounds"): the Christmas towel
 *  from Dec. 1 to Jan. 6, the Cannon Mills sheet otherwise; ?bg=towel / ?bg=sheet / ?bg=none to compare. */
function setBackground() {
  const bg = pageBackground(); // ui.js: the escher trees, the New Year's bursts through Jan. 3, 2027, then January's snowmen; ?bg= to compare
  if (bg === "none") delete document.documentElement.dataset.bg; else document.documentElement.dataset.bg = bg;
}

export function startClusters() {
  setBackground();
  if (START_HOME) draw();
  else document.getElementById("home").after(h("div", { id: "stories", hidden: true })); // drawn when Home loads
  addEventListener("popstate", () => route());
  document.addEventListener("cl-go", (e) => { if (byId.has(e.detail)) go(e.detail); }); // the A–Z Index's words for a page
  route();
  setInterval(() => { if (!pageNow() && START_HOME) draw(); }, 10 * 60e3);
}

// the cluster a window belongs to, for the footer under a window opened from a shared link (os.js moreFooter): the first
// whose page holds it, Today last (it borrows from the others). Set as this loads: a shared window opens before
// startClusters runs.
defineRelated((id) => {
  if (!document.documentElement.classList.contains("clusters")) return null;
  const defs = new Map(tileDefList().map((t) => [t.id, t]));
  // a widget on more than one page belongs where it's listed most prominently: the Gem near the top of Entertainment's,
  // not at the end of City's "also City-run" (Dec. 27, 2026: "I see City things at the bottom of Gem preview")
  const where = (x) => { if (!x.page) return null; const ids = pageTiles(x, defs), i = ids.indexOf(id); return i < 0 ? null : { x, ids, at: i / ids.length }; };
  const pick = (list) => list.map(where).filter(Boolean).sort((a, b) => a.at - b.at)[0];
  // Upcoming Events lives on Today's page, but its neighbors are the shows and things to do (Dec. 27, 2026: "Events
  // showing Today things is odd. How about entertainment events?")
  const HOME_OF = { events: "fun" };
  if (HOME_OF[id] && byId.get(HOME_OF[id])) { const x = byId.get(HOME_OF[id]); return { name: x.name, color: x.color, ids: [id, ...pageTiles(x, defs)], go: () => go(x.id) }; }
  const best = pick(CLUSTERS.filter((x) => !x.always)) || pick(CLUSTERS.filter((x) => x.always));
  return best ? { name: best.x.name, color: best.x.color, ids: best.ids, go: () => go(best.x.id) } : null;
});
