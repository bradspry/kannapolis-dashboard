// The News tab's front page: every news widget's stories laid out like a newspaper's front page, by fixed rules
// (no editor). The stories come merged from etl/build_frontpage.py; this file ranks them for the moment you open the
// page and fills the slots: the lead, three stories under it, an In Brief rail, City Hall, columns and the rest.
//
// How a story ranks (newsworthiness, all from the story's own facts):
//   freshness   1 today, fading by about a third each day (a 2.5-day half-life-ish curve)
//   × reach     +35% for each more kind of source (original reporting, other newsrooms, the City) and +20% for each
//               more newsroom: four TV stations on one crime story is reach, but less than a reporter, a paper and
//               the City all covering it
//   + Kannapolis +1 in the headline or summary, +0.3 named in the story; original reporting +0.25, a picture +0.15
//   + civic      +1 for a change in who leads a government that serves Kannapolis (sworn in, elected chair, appointed,
//               retires: the county, the school boards, the City), +0.3 for its other news (Dec. 9, 2026)
//               (each scaled by freshness)
//   + service   +0.6 for City notices about closures, water, roads, trash or weather in the last three days
//   superseded  a search for someone, once a later story reports the arrest or the find: not shown at all
//   past event  a story announcing an event that has happened (its `event_date` gone by, or 8 PM that day): a tenth of
//               its score, and not shown at all: not in More News or the City Hall box either (Dec. 13, 2026)
//   too old     news more than 14 days old, City releases more than 30 (Dec. 13, 2026)
// The lead is the top story, unless a story with a picture scores at least 60% of it: a front page leads with a picture.
// Columns (Friday Five) go in their own box; City-only announcements in the City Hall box. Kannapolis first (Dec. 5,
// 2026): the lead, the stories under it, In Brief and More News are Kannapolis stories (named in the story, and not
// headlined about another town), or about a government that serves Kannapolis; other towns' stories go in Around Cabarrus.
import { h } from "../ui.js";
import { kannapolisFirst } from "./obits.js";
import { current as currentNotices } from "./notices.js";
import { gradeCard } from "./inspections.js";
import { moonSvg } from "./sky.js";
import { crosswordBox } from "./crossword.js";
import { slideBox } from "./slide.js";
import { quarryBox, QUARRY_FRONT_DAYS } from "./quarry.js";
import { missingBox } from "./missing.js";
import { apDay } from "./police.js";

const DAY = 864e5;
const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d; };
const at = (s) => new Date(`${s}T12:00`);
const ageOf = (s, now) => Math.max(0, Math.round((now - at(s)) / DAY));
const longDate = (d) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
const shortDate = (s) => at(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const MAX_AGE = 14; // two weeks (Dec. 13, 2026: "make sure the news page stories aren't too old"; was 21)

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const eventPast = (s, clock = new Date()) => !!s.event_date && (s.event_date < isoDay(clock) || (s.event_date === isoDay(clock) && clock.getHours() >= 20));
export function rankStories(stories, now = today()) {
  const clock = new Date();
  return stories.map((s) => {
    const age = ageOf(s.updated, now), fresh = Math.exp(-age / 2.5), n = s.links.length;
    const k = s.kinds.includes.bind(s.kinds);
    const score = fresh * (1 + 0.35 * (s.kinds.length - 1) + 0.2 * (n - 1)) + fresh * ((s.here === 2 ? 1 : s.here === 1 ? 0.3 : s.here == null && s.kannapolis ? 0.5 : 0) + (s.civic === 2 ? 1 : s.civic === 1 ? 0.3 : 0) + (k("reporting") ? 0.25 : 0) + (s.image ? 0.15 : 0))
      + (s.service && age <= 3 ? 0.6 : 0);
    const past = eventPast(s, clock);
    return { ...s, age, past, score: past ? score * 0.1 : score, cityOnly: s.kinds.length === 1 && k("city") };
  }).filter((s) => s.pinned || s.age <= MAX_AGE || (s.cityOnly && s.age <= 30)).sort((a, b) => b.score - a.score); // City releases: the box keeps its newest few
}

/** Who published it: "By Chris Miller · The Cabarrus Compass", or "WCNC · WSOC-TV · WBTV", each linked. */
const credit = (s, cls = "fp-credit", { date = false } = {}) => h("p", { class: cls },
  date ? [h("time", { datetime: s.updated }, shortDate(s.updated)), " · "] : null,
  s.byline ? h("span", { class: "fp-by" }, `By ${s.byline} · `) : null,
  ...s.links.flatMap((l, i) => [i ? " · " : null, ext(l.url, l.outlet)]));
const kicker = (s) => (s.topic ? h("div", { class: "fp-kicker" }, s.topic) : null);
const head = (s, tag, cls) => h(tag, { class: cls }, ext(s.links[0].url, s.title));
const when = (s) => h("time", { class: "fp-date", datetime: s.updated }, shortDate(s.updated));
/** A story's picture, cropped around the faces in it: `focus` is where the build found them ([x%, y%] of the picture,
 *  OpenCV's face detector, etl/common.py face_focus). The crop is worked out from the picture's and the box's sizes so
 *  the faces sit a little above the middle of the box, with headroom (object-position alone would put a face 17% down
 *  the photo 17% down the box: forehead against the edge). With no faces found, toward the top: news pictures are
 *  mostly people, and in a tall portrait the face is near the top. */
const FACE_Y = 0.42; // where the faces' center lands in the box, from its top
const placed = new WeakSet();
const frameIO = typeof ResizeObserver === "function" ? new ResizeObserver((es) => es.forEach((e) => frame(e.target))) : null;
function frame(img) {
  const [fx, fy] = (img.dataset.focus || "").split(",").map(Number), w = img.naturalWidth, hgt = img.naturalHeight;
  const bw = img.clientWidth, bh = img.clientHeight;
  if (!w || !bw || !bh) return;
  if (Number.isNaN(fy)) { const r = hgt / w; img.style.objectPosition = `50% ${r > 1.15 ? 12 : r > 0.9 ? 20 : 22}%`; return; }
  const sc = Math.max(bw / w, bh / hgt), over = [w * sc - bw, hgt * sc - bh];
  const pos = (f, size, box, extra, at) => (extra <= 0.5 ? 50 : Math.min(100, Math.max(0, ((f / 100) * size * sc - at * box) / extra * 100)));
  img.style.objectPosition = `${pos(fx, w, bw, over[0], 0.5).toFixed(1)}% ${pos(fy, hgt, bh, over[1], FACE_Y).toFixed(1)}%`;
}
export function facePic(src, focus = null) {
  const img = h("img", { src, alt: "", loading: "lazy", class: "face-crop", "data-focus": focus ? focus.join(",") : "" });
  img.addEventListener("load", () => { frame(img); if (frameIO && !placed.has(img)) { placed.add(img); frameIO.observe(img); } }, { once: true });
  return img;
}
// two newsrooms' pictures of one story (two people named, as in a story of two appointments): side by side, each linked to its own story
// a photo link says its story, for screen readers (it was read as just "link"; the accessibility audit, Dec. 27, 2026)
const named = (a, s) => { a.setAttribute("aria-label", `Photo: ${s.title}`); return a; };
// each picture credited to its newsroom, as a paper does (Dec. 30, 2026: "is there a photo caption?": the newsrooms' feeds
// give none, so a credit at least says where the picture came from: "via", since a newsroom may run a picture
// someone else took)
const photoCredit = (s) => {
  const a = s.image_from || s.links[0].outlet, b = s.image2 ? s.image2_from || a : null;
  return h("p", { class: "fp-photocredit" }, !b ? `Photo via ${a}` : b === a ? `Photos via ${a}` : `Photos via ${a} (left) and ${b} (right)`);
};
const pic = (s, cls) => (!s.image ? null : h("figure", { class: "fp-figure" }, s.image2
  ? h("div", { class: `fp-pic fp-pic-pair ${cls || ""}` }, named(ext(s.links[0].url, facePic(s.image, s.focus)), s), named(ext(s.image2_url || s.links[0].url, facePic(s.image2, s.focus2)), s))
  : named(ext(s.links[0].url, facePic(s.image, s.focus), `fp-pic ${cls || ""}`), s), photoCredit(s)));

export function frontPage(D, { open }) {
  const now = today();
  const all = rankStories(D.frontpage?.stories || [], now);
  // (a search that has ended, superseded by the story of the arrest or the find, isn't shown: build_frontpage.py)
  const news = all.filter((s) => !s.column && !s.cityOnly && s.age <= MAX_AGE && !s.superseded_by && !s.pinned);
  // Pinned stories (Dec. 15, 2026): first in In Brief with a pushpin, whatever their age, until he unpins them
  const pinned = all.filter((s) => s.pinned);
  // Local: about Kannapolis, or about a government that serves it (the county, the school boards; Dec. 9, 2026)
  const local = (s) => s.here == null ? true : (s.here >= 1 && !s.elsewhere) || s.civic >= 1; // data from before `here`: as before
  const main = news.filter((s) => local(s) && !s.past), around = news.filter((s) => !local(s)).sort((a, b) => a.age - b.age).slice(0, 6);
  const top = main[0];
  const lead = (top && !top.image && main.find((s) => s.image && s.score >= top.score * 0.6)) || top;
  const rest = main.filter((s) => s !== lead);
  // Under the lead: the next three, pictures first among near-equals; then the rail of briefs.
  // One per section (Public Safety, Holidays...): no two crime stories side by side, such as an arrest and the search
  // before it with the same mugshot; the next story moves up. Stories without a section don't count.
  // One exception: a change in who leads a government that serves Kannapolis (civic 2, from a newsroom, not a City-only
  // release the lead may already tell) can sit under the lead even in the lead's section: once (Dec. 9, 2026).
  const seenTopics = new Set([lead?.topic].filter(Boolean));
  let civicPass = 1;
  const second = rest.slice(0, 10).filter((s) => !s.topic || (s.civic === 2 && !s.cityOnly && civicPass-- > 0) || !seenTopics.has(s.topic) && seenTopics.add(s.topic))
    .slice(0, 6).sort((a, b) => (b.image ? 1 : 0) - (a.image ? 1 : 0) || b.score - a.score).slice(0, 3);
  const after = rest.filter((s) => !second.includes(s));
  // In Brief: a band of four across the page under the lead (Dec. 22, 2026: "In Brief on News tab is way longer
  // than other columns, making a huge space. make In Brief an horizontal element"), pins first; More News the next 12.
  const briefs = [...pinned, ...after].slice(0, 4), more = after.filter((s) => !briefs.includes(s)).slice(0, 12); // the rail always shows four, pins among them; // an event that has happened isn't news any more (Dec. 13, 2026)
  // From City Hall: the City's four newest releases (older ones too, so the box stays full), service notices first.
  const city = all.filter((s) => s.cityOnly && !s.past).sort((a, b) => (b.service && b.age <= 3) - (a.service && a.age <= 3) || a.age - b.age).slice(0, 4);
  // each columnist's newest only (Dec. 22, 2026: "only show newest Plemmons column"), two columnists at most
  const columns = all.filter((s) => s.column).sort((a, b) => a.age - b.age)
    .filter((s, i, arr) => arr.findIndex((x) => (x.column.columnist || x.column.name) === (s.column.columnist || s.column.name)) === i).slice(0, 2);
  const outlets = new Set(all.flatMap((s) => s.links.map((l) => l.outlet)));
  const sectionLink = (label, id) => h("button", { type: "button", class: "fp-section-link", onclick: () => open(id) }, label, " ›");

  const masthead = h("header", { class: "fp-mast" },
    h("div", { class: "fp-ears" }, h("span", {}, "Local news from local newsrooms"), h("span", {}, `${all.length} stories · ${outlets.size} newsrooms`)),
    h("h1", { class: "fp-nameplate" }, "Kannapolis Talk"),
    new Date().getDay() === 0 ? h("div", { class: "fp-edition" }, "Sunday Edition") : null, // Dec. 7, 2026
    h("div", { class: "fp-dateline" }, h("span", {}, "Kannapolis, N.C."), h("span", {}, longDate(new Date())), h("span", {}, "Arranged automatically")));

  const leadEl = lead ? h("article", { class: "fp-lead" },
    kicker(lead), head(lead, "h2", "fp-h1"),
    lead.image ? pic(lead, "big") : null,
    lead.dek ? h("p", { class: "fp-dek" }, lead.dek) : null,
    credit(lead), h("p", { class: "fp-more" }, when(lead), " · ", ext(lead.links[0].url, "Read the story ›"))) : null;

  // the Crossword at the top of the right column (Dec. 15, 2026), In Brief under it
  const puzzleEl = D.crossword?.puzzles?.length ? crosswordBox(D.crossword, () => open("crossword")) : null;
  // our own story (the Kannapolis Quarry) above it for its first week
  const quarryEl = D.quarry?.published && ageOf(D.quarry.published, now) < QUARRY_FRONT_DAYS ? quarryBox(D.quarry, () => open("quarry")) : null;
  const missingEl = missingBox(D.missing, () => open("missing")); // the photos first, whenever NCMEC lists a child from our towns
  const rail = h("aside", { class: "fp-rail" }, missingEl, quarryEl, puzzleEl);
  const briefsEl = briefs.length ? h("section", { class: "fp-briefband" },
    h("div", { class: "fp-bandhead" }, h("h3", { class: "fp-section" }, "In Brief"), sectionLink("Local TV & papers", "alerts")),
    h("ol", { class: "fp-briefs", role: "list" }, briefs.map((s) => h("li", { "data-id": s.id, class: s.pinned ? "fp-pinned" : null },
      s.pinned ? h("span", { class: "fp-pin", role: "img", "aria-label": "Pinned", title: "Pinned: this story stays on the front page" }, "📌") : null,
      kicker(s), head(s, "h4", "fp-h4"), credit(s, "fp-credit small", { date: true }))))) : null;

  const secondEl = h("div", { class: "fp-second" }, second.map((s) => h("article", { class: "fp-story" },
    kicker(s), pic(s), head(s, "h3", "fp-h2"), s.dek ? h("p", { class: "fp-dek small" }, s.dek) : null, credit(s, "fp-credit small"), when(s))));

  const cityEl = city.length ? h("section", { class: "fp-box" }, h("h3", { class: "fp-section" }, "From City Hall"),
    h("ul", { class: "fp-list", role: "list" }, city.map((s) => h("li", {}, head(s, "h4", "fp-h4"), h("span", { class: "fp-credit small" }, shortDate(s.updated))))),
    sectionLink("All City news", "news")) : null;
  const colEl = columns.length ? h("section", { class: "fp-box" }, h("h3", { class: "fp-section" }, "Columns"),
    h("ul", { class: "fp-list", role: "list" }, columns.map((s) => h("li", { class: s.column?.photo ? "fp-col" : "" },
      s.column?.photo ? h("img", { class: "fp-mug", src: s.column.photo, alt: s.column.columnist, loading: "lazy" }) : null,
      h("div", {}, s.column?.columnist ? h("div", { class: "fp-kicker" }, `${s.column.name} · ${s.column.columnist}`) : null,
        head(s, "h4", "fp-h4"), s.dek ? h("p", { class: "fp-dek small" }, s.dek) : null,
        credit(s.column?.columnist ? { ...s, byline: s.column.columnist } : s, "fp-credit small", { date: true }))))),
    sectionLink("The Cabarrus Compass", "compass")) : null;
  // Public Notices: hearings on upcoming agendas and the City's open bids (City Notices widget), soonest first.
  const nt = D.notices ? currentNotices(D.notices) : { hearings: [], open: [] };
  const ntDay = (s) => at(s.slice(0, 10)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const noticeItems = [...nt.hearings.map((x) => ({ t: x.start, el: h("li", {}, h("div", { class: "fp-kicker" }, x.kind), ext(x.url, x.title, "fp-h4 fp-notice"),
      h("p", { class: "fp-credit small" }, `${ntDay(x.start)} · ${x.board}`)) })),
    ...nt.open.map((b) => ({ t: b.due || "9", el: h("li", {}, h("div", { class: "fp-kicker" }, "Bid"), b.document ? ext(b.document.url, b.title, "fp-h4 fp-notice") : h("span", { class: "fp-h4" }, b.title),
      h("p", { class: "fp-credit small" }, `Bid ${b.number} · due ${b.due ? ntDay(b.due) : b.due_text}`)) }))].sort((a, b) => a.t.localeCompare(b.t)).slice(0, 5);
  const noticesEl = noticeItems.length ? h("section", { class: "fp-box" }, h("h3", { class: "fp-section" }, "Public Notices"),
    h("ul", { class: "fp-list", role: "list" }, noticeItems.map((i) => i.el)), sectionLink("All City notices", "notices")) : null;
  // The Crossword (Dec. 15, 2026: the Kannapolis Crossword on the News tab): the newest puzzle's grid as it stands, how far along
  // the Slide Puzzle (Dec. 15, 2026: "want it on News"), under Public Notices
  const slideEl = D.slide?.puzzles?.length ? slideBox(D.slide, () => open("slide")) : null;
  // Restaurant Grades: the five newest inspections (grade card, name, date), from the Restaurant Grades widget
  const insp = (D.inspections?.places || []).slice(0, 5);
  const gradesEl = insp.length ? h("section", { class: "fp-box" }, h("h3", { class: "fp-section" }, "Restaurant Grades"),
    h("ul", { class: "fp-list fp-grades", role: "list" }, insp.map((p) => h("li", {}, gradeCard(p.inspections[0], "sm"),
      h("div", {}, h("span", { class: "fp-h4" }, p.name), h("p", { class: "fp-credit small" }, `${p.kind} · ${shortDate(p.inspections[0].date)}`))))),
    sectionLink("All Kannapolis grades", "inspections")) : null;
  // Police Arrests (Dec. 31, 2026: "Change the POLICE DISPATCH CALLS column on News to Police Arrests"; it was Dec. 30's
  // "newspaper-esque column version" of Most Dispatch Calls): the last 7 days' arrests by kind of charge as agate with dot
  // leaders, counts only, as in the Police window's Arrests part; a band across the page under Obituaries (Dec. 30, 2026:
  // as a fifth box, under Restaurant Grades or Columns, it left "a lot of white space"). One arrest can carry several kinds.
  const pdays = (D.arrests?.days || []).slice(-7);
  const psum = {};
  for (const d of pdays) for (const [g, n] of Object.entries(d.groups)) if (g !== "Other") psum[g] = (psum[g] || 0) + n;
  const pkinds = Object.entries(psum).sort((a, b) => b[1] - a[1]), ptotal = pdays.reduce((a, d) => a + d.total, 0);
  const pspan = pdays.length > 1 ? `${apDay(pdays[0].date)}–${pdays[0].date.slice(0, 7) === pdays.at(-1).date.slice(0, 7) ? Number(pdays.at(-1).date.slice(8)) : apDay(pdays.at(-1).date)}` : pdays.length ? apDay(pdays[0].date) : "";
  const policeEl = pkinds.length ? h("section", { class: "fp-morebox fp-police" }, h("h3", { class: "fp-section" }, "Police Arrests"),
    h("div", { class: "fp-police-row" },
      h("div", { class: "fp-police-head" }, h("p", { class: "fp-h4" }, `${pkinds[0][0]} led ${ptotal} arrests`),
        h("p", { class: "fp-credit small" }, `${pspan}, by kind of charge; one arrest can carry several. From the arrests the department posts. An arrest is a charge, not a conviction.`),
        sectionLink("Kannapolis Police", "police")),
      h("ul", { class: "fp-agate", role: "list", "aria-label": `Police arrests by kind of charge, ${pspan}` },
        pkinds.slice(0, 8).map(([g, n]) => h("li", {}, h("span", {}, g), h("b", {}, String(n))))))) : null;
  // Around Cabarrus: the county's and other towns' stories, newest first (headline, who, when)
  // (at the bottom, under More News, across the page: Kannapolis first; Dec. 6, 2026)
  const aroundEl = around.length ? h("section", { class: "fp-morebox fp-aroundbox" }, h("h3", { class: "fp-section" }, "Around Cabarrus"),
    h("ul", { class: "fp-cols", role: "list" }, around.map((s) => h("li", {}, head(s, "h4", "fp-h4"), credit(s, "fp-credit small", { date: true }))))) : null;
  // Obituaries: a band across the page, the five newest side by side (photo, name, age, town), from the Obituaries widget
  const ob = kannapolisFirst(D.obits?.obits || []).slice(0, 5); // Kannapolis people first (Dec. 9, 2026)
  const obitEl = ob.length ? h("section", { class: "fp-morebox fp-obits" }, h("h3", { class: "fp-section" }, "Obituaries"),
    h("ul", { class: "fp-obit-row", role: "list" }, ob.map((o) => h("li", {},
      o.thumb || o.photo ? h("img", { class: "fp-obit-face", src: o.thumb || o.photo, alt: "", loading: "lazy" }) : h("span", { class: "fp-obit-face", "aria-hidden": "true" }),
      h("div", {}, ext(o.url, o.name, "fp-h4"),
        h("p", { class: "fp-credit small" }, [o.age != null ? String(o.age) : null, o.town, `died ${shortDate(o.died)}`].filter(Boolean).join(" · ")))))),
    sectionLink("Obituaries and services", "obits")) : null;
  // Tonight's Night Sky: a band above Around Cabarrus (Dec. 6, 2026): the moon and clouds, the planets, the next Space
  // Station pass and a meteor shower's peak, from the Tonight's Night Sky widget
  const sky = D.sky;
  const hm = (x) => { if (!x) return ""; const [H, M] = x.split(":").map(Number); return `${H % 12 || 12}:${String(M).padStart(2, "0")} ${H < 12 ? "AM" : "PM"}`; };
  const pass = sky?.passes?.[0], meteor = sky?.meteors?.[0];
  const skyCol = (kicker, title, line) => h("li", {}, h("div", { class: "fp-kicker" }, kicker), h("span", { class: "fp-h4" }, title), line ? h("p", { class: "fp-credit small" }, line) : null);
  const skyEl = sky?.moon ? h("section", { class: "fp-morebox fp-sky" }, h("h3", { class: "fp-section" }, "Tonight's Night Sky"),
    h("ul", { class: "fp-sky-row", role: "list" },
      h("li", { class: "fp-sky-moon" }, moonSvg(sky.moon.phase, sky.moon.lit, 54),
        h("div", {}, h("div", { class: "fp-kicker" }, "The moon"), h("span", { class: "fp-h4" }, `${sky.moon.phase}, ${sky.moon.lit} lit`),
          h("p", { class: "fp-credit small" }, [sky.dark ? `Dark by ${hm(sky.dark)}` : null, sky.clouds ? `${sky.clouds.label.toLowerCase()} tonight` : null].filter(Boolean).join(" · ")))),
      sky.aurora ? skyCol("Aurora possible", `Strong storm forecast (Kp ${sky.aurora.kp})`, "Look low in the north after dark") : null,
      meteor ? skyCol("Meteor shower", `${meteor.name} peak ${meteor.peak_label}`, meteor.moon ? `Moon ${meteor.moon} lit` : null) : null,
      pass ? skyCol("Space Station", new Date(pass.start).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
        `${pass.minutes} min, ${pass.from} to ${pass.to}, ${pass.max}° high`) : null,
      sky.evening_planets?.length || sky.morning_planets?.length ? skyCol("Planets", [sky.evening_planets?.length ? `Evening: ${sky.evening_planets.map((p) => p.name).join(", ")}` : null,
        sky.morning_planets?.length ? `Before dawn: ${sky.morning_planets.map((p) => p.name).join(", ")}` : null].filter(Boolean).join(" · ")) : null),
    sectionLink("Tonight's Night Sky", "sky")) : null;
  const moreEl = more.length ? h("section", { class: "fp-morebox" }, h("h3", { class: "fp-section" }, "More News"),
    h("ul", { class: "fp-cols", role: "list" }, more.map((s) => h("li", { "data-id": s.id }, head(s, "h4", "fp-h4"), credit(s, "fp-credit small", { date: true }))))) : null;

  const mainEl = h("div", { class: "fp-main" }, leadEl, secondEl);
  const page = h("div", { class: "fp" },
    masthead,
    h("div", { class: "fp-top" }, mainEl, rail),
    briefsEl,
    h("div", { class: "fp-boxes" }, cityEl, noticesEl || slideEl ? h("div", { class: "fp-stack" }, noticesEl, slideEl) : null, colEl, gradesEl),
    obitEl,
    policeEl,
    moreEl,
    skyEl,
    aroundEl,
    h("p", { class: "fp-note" }, "Headlines, summaries and pictures are the newsrooms' own; each links to the full story. ",
      "This page arranges itself, with no editor: Kannapolis stories fill the front, ranked by how recent they are, how much they're about Kannapolis, how many newsrooms covered them, original reporting and pictures, with City notices about closures, water and roads moved up; the county's and other towns' stories are in Around Cabarrus. ",
      "The same story from several newsrooms is shown once, crediting each."));
  return page;
}


