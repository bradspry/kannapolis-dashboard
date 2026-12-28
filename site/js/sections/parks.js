// Parks & Recreation for residents: find a park by what you want to do, reserve a shelter,
// sign up for programs, greenways, seasonal attractions, rules and ways to get involved.
// "Nearest park" uses the device's location only on the device; it is never sent anywhere.
import { h, fill } from "../ui.js";
import { makeMap, maplibregl } from "../maps.js";
import { openWindow } from "../os.js";
import { greenwayCluster } from "./trails.js";
import { part, gTile, repack } from "../goldilocks.js";
import { VIZ } from "./clustertiles.js";
import { miniMap, satFrame } from "../minimap.js";

const tel = (n) => `tel:${n.replace(/[^0-9]/g, "")}`;
const directions = (p) => (p.lat ? `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`
  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.address}, Kannapolis, NC`)}`);
const ext = (url) => (/^(mailto|tel):/.test(url) ? {} : { target: "_blank", rel: "noopener" });
const arrow = (url) => (/^(mailto|tel):/.test(url) ? "" : " ↗");

function miles(a, b) {
  const R = 3958.8, r = (d) => (d * Math.PI) / 180;
  const x = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const localISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shortDate = (iso) => new Date(`${iso}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
/** Tonight's hours from {"sun-thu": …, "fri-sat": …}. */
const hoursFor = (hours, d) => (hours ? ([5, 6].includes(d.getDay()) ? hours["fri-sat"] : hours["sun-thu"]) : null);

/** Tonight's weather closure, if the City has closed the Celebration of Lights for weather (parks.json weather_closed). */
export const weatherClosed = (x, now = new Date()) => (x?.weather_closed || []).find((c) => c.date === localISO(now)) || null;

/** Seasonal attractions can have several seasons (e.g. summer, then the Celebration of Lights). */
export function seasonStatus(s, now = new Date()) {
  const d = localISO(now);
  const cur = s.seasons.find((x) => x.start <= d && d <= x.end);
  if (cur) {
    if ((cur.closed || []).includes(d)) return { open: false, label: "Closed today (holiday)", season: cur };
    const wx = weatherClosed(cur, now);
    if (wx) return { open: false, label: `Closed tonight (${wx.why})`, season: cur };
    const hrs = hoursFor(cur.hours, now);
    return { open: true, label: hrs ? `Open tonight ${hrs}` : "Open this season", season: cur };
  }
  const next = s.seasons.filter((x) => x.start > d).sort((a, b) => a.start.localeCompare(b.start))[0];
  if (next) return { open: false, label: `Next opens ${shortDate(next.start)}`, season: next };
  return { open: false, label: "Closed for the season", season: s.seasons.at(-1) };
}

/** The holiday event: shown from show_from through the end date. */
export function holidayStatus(hol, now = new Date()) {
  const d = localISO(now);
  if (!hol || d < hol.show_from || d > hol.end) return null;
  if (d < hol.start) return { live: false, label: `Starts ${shortDate(hol.start)}` };
  if (hol.closed.includes(d)) return { live: true, open: false, label: "Closed today (holiday)" };
  const wx = weatherClosed(hol, now);
  if (wx) return { live: true, open: false, weather: wx, label: `Closed tonight (${wx.why})` };
  return { live: true, open: true, label: `Open tonight ${hoursFor(hol.hours, now)}` };
}

/** Winterland Express tonight: reserve online (Sun–Thu), walk-up only (Fri–Sat, week before Christmas), or closed.
 *  Before the season it says when it starts; outside the holiday window it returns null. */
export function trainStatus(hol, now = new Date()) {
  const t = hol?.train, d = localISO(now);
  if (!t || d < hol.show_from || d > hol.end) return null;
  if (d < hol.start) return { reserve: true, short: `Reserve now (Sun–Thu) · starts ${shortDate(hol.start)}`, label: `Rides start ${shortDate(hol.start)}. Reserve Sunday–Thursday seats now.` };
  if (hol.closed.includes(d)) return { reserve: false, closed: true, short: "No train tonight (park closed)", label: "No train tonight: the park is closed." };
  const wx = weatherClosed(hol, now);
  if (wx) return { reserve: false, closed: true, short: `No train tonight (${wx.why})`, label: `No train tonight: the park is closed for ${wx.why}.${wx.note ? ` ${wx.note}` : ""}` };
  const w = t.walkup_only;
  if (w && w.start <= d && d <= w.end) return { reserve: false, short: "Walk-up only tonight", label: `Walk-up only tonight (${w.why}): first come, first served. Buy tickets at the carousel or park building.` };
  if (!t.reserve_days.includes(now.getDay())) return { reserve: false, short: "Walk-up only tonight (Fri–Sat)", label: "Walk-up only tonight: Fridays and Saturdays are first come, first served. Buy tickets at the carousel or park building." };
  return { reserve: true, short: "Reserve seats for tonight", label: "Reservations tonight (Sunday–Thursday). Walk-up tickets too if seats remain." };
}

export function trainButton(hol, { compact = false } = {}) {
  const label = compact ? `${hol.tickets.label} (Sun–Thu)` : hol.tickets.label;
  return h("a", { class: `btn-primary pk-train-btn${compact ? " compact" : ""}`, href: hol.tickets.url, target: "_blank", rel: "noopener" }, `🚂 ${label} ↗`);
}

export const upcomingHolidayEvents = (hol, now = new Date()) => (hol?.events || []).filter((e) => e.date >= localISO(now));

/** Primary actions: reserve a shelter, sign up for programs. */
export function parkButtons(pr, { compact = false, primaryOnly = false } = {}) {
  return h("div", { class: `ub-pay${compact ? " compact" : ""}${primaryOnly ? " single" : ""}` },
    h("a", { class: "ub-btn primary", href: pr.actions.reserve, target: "_blank", rel: "noopener" },
      h("span", { "aria-hidden": "true" }, "⛺"), h("span", {}, h("b", {}, "Reserve a shelter"), compact ? null : h("small", {}, "Half-day online; full-day by phone"))),
    primaryOnly ? null : h("a", { class: "ub-btn", href: pr.actions.register, target: "_blank", rel: "noopener" },
      h("span", { "aria-hidden": "true" }, "⚽"), h("span", {}, h("b", {}, "Sign up"), h("small", {}, compact ? "Sports & programs" : "Youth sports, classes & camps"))));
}

const deco = (e, cls = "pk-deco") => h("span", { class: cls, "aria-hidden": "true" }, e);
/** A little holiday emoji for each Christmas event, by what it is. */
const eventEmoji = (e) => [[/santa/i, "🎅"], [/parade/i, "🥁"], [/grinch/i, "💚"], [/polar express/i, "🚂"], [/\belf\b/i, "🧝"],
  [/carol/i, "🕯️"], [/tree lighting|fireworks/i, "🎆"], [/show|concert|singing/i, "🎶"], [/movie|matinee/i, "🍿"]].find(([re]) => re.test(e.title))?.[1] || "✨";

/** Gently falling snow over a holiday card or tile: decorative, can't be clicked, and skipped
 *  entirely when the device asks for reduced motion (see CSS). Flakes are spread out evenly
 *  with a little randomness so they never clump. */
export function snowfall(count = 26, { big = false } = {}) {
  const flakes = Array.from({ length: count }, (_, i) => {
    // Small round flakes (Parks), or big six-pointed ones that turn slowly as they fall (Christmas Parade).
    const size = big ? 11 + Math.random() * 13 : 2 + Math.random() * 4; // 11–24 px, or 2–6 px
    const dur = (big ? 9 : 7) + Math.random() * 7;      // seconds to fall
    const flake = h("i", { class: `s${1 + Math.floor(Math.random() * 3)}`, style: { // s1–s3: how far it sways (style.css)
      left: `${((i + Math.random()) / count) * 100}%`,
      ...(big ? { fontSize: `${size.toFixed(0)}px`, rotate: `${Math.round(Math.random() * 60)}deg` } : { width: `${size}px`, height: `${size}px` }),
      opacity: (0.45 + Math.random() * 0.5).toFixed(2),
      animationDuration: `${dur.toFixed(1)}s, ${(2.5 + Math.random() * 2.5).toFixed(1)}s`,
      animationDelay: `${(-Math.random() * dur).toFixed(1)}s, ${(-Math.random() * 4).toFixed(1)}s`, // negative: already falling on load
    } });
    if (big) flake.textContent = "❄❅❆"[i % 3];
    return flake;
  });
  return h("div", { class: `pk-snow${big ? " big" : ""}`, "aria-hidden": "true" }, flakes);
}

const fmtT = (t) => { if (!t) return ""; const [hh, mm] = t.split(":").map(Number); return new Date(2000, 0, 1, hh, mm).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }); };

export const allTags = (pr) => [...new Set(pr.parks.flatMap((p) => p.tags))];

let tagFilter = null;


// ---- The window, Goldilocks (Dec. 26, 2026: "let's go ahead and work on goldilocking the Parks and Rec window
// next"): each section a part, a lead-in with one big fact and a row of glance tiles, one picture, a few words and at
// most one button each; the details stay a tap away (a park's tile opens its spot on the map, with all the City says).

const GREEN = "#2f9e57";
/** "5:30–9 p.m." -> [1050, 1260] minutes, for the day bar (both p.m. when only the end says so). */
const spanOf = (t) => {
  const m = String(t || "").match(/(\d{1,2})(?::(\d\d))?\s*(a\.m\.|p\.m\.)?\s*[–-]\s*(\d{1,2})(?::(\d\d))?\s*(a\.m\.|p\.m\.)/);
  if (!m) return null;
  const pm2 = m[6] === "p.m.", pm1 = m[3] ? m[3] === "p.m." : pm2;
  const mins = (hh, mm, pm) => ((+hh % 12) + (pm ? 12 : 0)) * 60 + (+mm || 0);
  return [mins(m[1], m[2], pm1), mins(m[4], m[5], pm2)];
};
const nowMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
const dateOf = (iso) => new Date(`${iso}T12:00`);
const longDate = (iso) => dateOf(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** A park's tile picture: where it is, the city faintly, the greenways in thin gray, the park a bold dot. */
function parkSpot(p, boundaries, trails) {
  if (!p.lat || !boundaries) return VIZ.dots(p.tags.length, "dot"); // no spot on the map: a dot for each thing it has
  const lines = (trails?.segments || []).filter((s) => s.open).flatMap((s) => s.paths).map((c) => ({ coords: c, stroke: "currentColor", width: 4, cls: "tt-other" }));
  const el = h("span", { class: "gl-viz gl-locator", "aria-hidden": "true", "data-viz": "locator" });
  // its aerial picture, close in on the park itself (etl/build_sat.py; Dec. 26, 2026: "I love the satellite maps")
  const key = `park:${p.name}`, sat = !!satFrame(key);
  if (sat) el.classList.add("sat");
  el.append(miniMap({ boundaries, lines, sat: key, points: [{ lon: p.lon, lat: p.lat, r: sat ? 14 : 34, fill: GREEN, cls: "tt-pin" }],
    fit: sat ? [[p.lon - 0.0075, p.lat - 0.0034], [p.lon + 0.0075, p.lat + 0.0034]] : [[p.lon - 0.03, p.lat - 0.016], [p.lon + 0.03, p.lat + 0.016]], // the aerial close in: the park itself
    aspect: 0.45, pad: 0.02, label: "", labels: false }));
  return el;
}
/** The amenities a park has, as small chips (the one picked in the filter lit). */
const tagRow = (tags, hit) => h("ul", { class: "tt-am pk-am", "aria-label": "Amenities" }, tags.map((t) => h("li", { class: t === hit ? "hit" : null }, t)));
/** A brick wall, for the engraved bricks you can order. */
const bricks = () => h("span", { class: "gl-viz pk-bricks", "aria-hidden": "true", "data-viz": "bricks" }, Array.from({ length: 21 }, (_, i) => h("i", { class: i === 10 ? "on" : null })));

/** Village Park: the Celebration of Lights while it runs (snow falling on its lead-in), otherwise the carousel, the
 *  train and the splash pad, each with when it's next running. */
function villagePart(pr, now) {
  const hol = pr.holiday, st = holidayStatus(hol, now), d = localISO(now);
  const ride = pr.seasonal.find((s) => /carousel/i.test(s.what)), splash = pr.seasonal.find((s) => /splash/i.test(s.what));
  const seasonTile = (s, icon, title, color) => {
    if (!s) return null;
    const ss = seasonStatus(s, now), next = ss.season, between = !ss.open && (next.start > d || next.end < d);
    // between seasons: "Closed", a "Closed for the season" sign, not a ticket, and when it reopens under it (Dec. 28,
    // 2026: "Closed for season shouldn't show ticket right now, but maybe closed for season sign"; "I didn't mind
    // Closed as the big word. I would like Re-opens and when text below sign").
    // ("you don't need a date. just the month. Reopens Month"): the month of the next season's start, or until the City
    // posts one, the month the last season opened (the splash pad opens Memorial Day weekend, in May)
    const reopens = `Reopens ${dateOf(next.start).toLocaleDateString("en-US", { month: "long" })}`;
    return { el: gTile({ icon, color, title, big: ss.open ? "Open" : "Closed",
      viz: between ? VIZ.hang("Closed", "for the season") : VIZ.ticket(next.price.replace(/ per .*/, "")),
      label: ss.open ? ss.label : between ? reopens : `${ss.label} · ${next.price}`, opens: "parks" }, null, title) };
  };
  if (st) {
    const t = hol.train, ts = trainStatus(hol, now);
    const nights = []; for (let x = dateOf(d > hol.start ? d : hol.start); localISO(x) <= hol.end; x.setDate(x.getDate() + 1)) if (!hol.closed.includes(localISO(x))) nights.push(localISO(x));
    const all = []; for (let x = dateOf(hol.start); localISO(x) <= hol.end; x.setDate(x.getDate() + 1)) if (!hol.closed.includes(localISO(x))) all.push(localISO(x));
    const tonight = hoursFor(hol.hours, now), span = spanOf(tonight), evs = upcomingHolidayEvents(hol, now).slice(0, 3);
    const tiles = [
      { el: gTile({ icon: "train", color: "#c0392b", title: "The train", big: ts?.closed ? "No train" : ts?.reserve ? "Reserve" : "Walk-up",
        viz: VIZ.lights(ts?.closed ? "bad" : ts?.reserve ? "ok" : "warn"), label: ts ? ts.short : "", action: ts?.reserve ? { href: hol.tickets.url, label: "Reserve seats" } : null, opens: "parks" },
        t?.info, `${t?.name}: details on the City's page`) },
      { el: gTile({ icon: "events", color: "#d4a017", title: "Tonight", big: st.open ? tonight : "Closed", viz: span && st.open ? VIZ.day(span, nowMin(now)) : VIZ.lights("bad"),
        label: st.open ? ([5, 6].includes(now.getDay()) ? `Sunday–Thursday until ${hol.hours["sun-thu"].split("–")[1]}` : `Friday and Saturday until ${hol.hours["fri-sat"].split("–")[1]}`) : st.label.replace(/^Closed /, "").replace(/^\((.*)\)$/, "$1"), opens: "parks" }, null, "Tonight's hours") },
      { el: gTile({ icon: "tag", color: "#2e8b57", title: "Free", big: "Free", viz: VIZ.ticket("FREE"), label: "admission, lights and parking; rides $2.50", opens: "parks" }, hol.source, "The Celebration of Lights on the City's page") },
      evs.length ? { el: gTile({ icon: "parade", color: "#8e44ad", title: "Coming up", big: longDate(evs[0].date), viz: VIZ.page(dateOf(evs[0].date)), label: evs[0].title, action: evs[0].url ? { href: evs[0].url, label: evs[0].action || "More" } : null, opens: "parks" }, null, evs[0].title) } : null,
      seasonTile(splash, "waves", "Splash pad", "#1f8fb3"),
    ];
    return part({ id: "pk-village", name: hol.title, color: "#c0392b", big: d < hol.start ? longDate(hol.start) : String(nights.length), unit: d < hol.start ? "" : nights.length === 1 ? "night left" : "nights left",
      label: d < hol.start ? "the Celebration of Lights begins at Village Park" : `of the Celebration of Lights at Village Park, through ${longDate(hol.end)}`,
      lede: hol.summary, more: h("span", { class: "pk-maps" }, hol.maps.map((m) => h("a", { href: m.url, target: "_blank", rel: "noopener" }, `${m.title} ↗`))),
      deco: snowfall(30), tiles, cols: tiles.filter(Boolean).length >= 4 ? 4 : 3 });
  }
  const tiles = [seasonTile(ride, "train", "Carousel & train", "#c0392b"), seasonTile(splash, "waves", "Splash pad", "#1f8fb3")];
  return part({ id: "pk-village", name: "Village Park", color: "#c0392b", big: ride?.seasons[0]?.price.replace(/ per .*/, ""), unit: "", label: "a ride on the carousel or the Rotary Express train",
    lede: "Summer concerts and movies in the county's largest amphitheater, a carousel, a train and a splash pad.", tiles });
}

/** Find a park: what you want to do (chips) and the nearest one (on the device only) in the lead-in, the map, then a
 *  tile for each park; a tap shows it on the map, with everything the City says about it. */
function findPart(pr, boundaries, trails, ctx) {
  const tags = allTags(pr), chips = h("div", { class: "chips pk-chips", role: "group", "aria-label": "What do you want to do?" });
  const near = h("p", { class: "kfd-nearest-out", role: "status", "aria-live": "polite" });
  const findBtn = h("button", { class: "btn-primary pk-find-btn", type: "button" }, "📍 Find my nearest park");
  // a fun fact from what the City says, not a number a tile beside it shows (the acres are on the parks' tiles)
  const golf = pr.parks.map((p) => [p, (p.about.match(/(\d+)-hole disc golf/) || [])[1]]).find(([, n]) => n);
  const tiles = pr.parks.map((p, i) => {
    const el = gTile({ icon: "tree", color: ["#2f9e57", "#3a8f4e", "#4f9e3c", "#2f8a6a"][i % 4], title: p.name.replace(/^Kannapolis Middle School fields$/, "Middle School fields").replace(/^Atrium Health Ballpark$/, "The Ballpark"),
      big: p.size || null, viz: parkSpot(p, boundaries, trails), label: `${p.hours} · ${p.address}`, action: { href: directions(p), label: "Directions" }, opens: "parks" },
    () => ctx.show(p), `${p.name}: show it on the map`, tagRow(p.tags, tagFilter));
    el.dataset.park = p.name;
    return { el, wp: 2 }; // full width on a phone: room for its name and what it has
  });
  const mapTile = h("article", { class: "tile-w tt-gt pk-maptile" }, h("div", { class: "tile-body" }, ctx.mapBox));
  const el = part({ id: "pk-find", name: "Find a park", color: GREEN, big: golf ? golf[1] : null, unit: "holes",
    label: golf ? `of disc golf at ${golf[0].name}` : "", lede: "What do you want to do?", extra: h("div", { class: "pk-lead-tools" }, chips, findBtn, h("span", { class: "tile-meta" }, "Your location stays on your device."), near),
    tiles: [{ el: mapTile, w: 2 }, ...tiles] });
  const grid = el.querySelector(".tt-tiles");
  const draw = () => {
    chips.replaceChildren(...[null, ...tags].map((tg) => h("button", { class: "chip", type: "button", "aria-pressed": String(tagFilter === tg),
      onclick: () => { tagFilter = tg; draw(); } }, tg ?? "All parks")));
    tiles.forEach(({ el: t }) => {
      const p = pr.parks.find((x) => x.name === t.dataset.park);
      t.hidden = !!tagFilter && !p.tags.includes(tagFilter);
      t.querySelectorAll(".pk-am li").forEach((li) => li.classList.toggle("hit", li.textContent === tagFilter));
    });
    repack(grid);
    ctx.dim((p) => !!tagFilter && !p.tags.includes(tagFilter));
  };
  findBtn.addEventListener("click", () => {
    if (!navigator.geolocation) { near.textContent = "Your browser can't share its location."; return; }
    near.textContent = "Finding you…";
    navigator.geolocation.getCurrentPosition((pos) => {
      const me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
      const pool = pr.parks.filter((p) => p.lat && (!tagFilter || p.tags.includes(tagFilter)));
      const best = pool.map((p) => ({ ...p, mi: miles(me, p) })).sort((a, b) => a.mi - b.mi)[0];
      near.replaceChildren(h("b", {}, best.name), `${tagFilter ? ` (has ${tagFilter.toLowerCase()})` : ""} is about ${best.mi.toFixed(1)} miles away. `,
        h("button", { type: "button", class: "link-btn", onclick: () => ctx.show(best) }, "Show it"), " · ", h("a", { href: directions(best), target: "_blank", rel: "noopener" }, "Directions ↗"));
    }, () => { near.textContent = "Location not available. Check that location is allowed for this page."; }, { timeout: 10000, maximumAge: 600000 });
  });
  draw();
  return el;
}

/** The prize deadline still ahead in Loop the Loop's challenge, with how far through its quarter today is; none once
 *  the year's last has passed (the City posts each year's challenge on its page). */
export function loopDeadline(L, now = new Date()) {
  const today = localISO(now), ds = L?.deadlines || [], i = ds.findIndex((d) => d.date >= today);
  if (i < 0) return null;
  const start = i ? dateOf(ds[i - 1].date) : new Date(dateOf(ds[i].date).getFullYear(), 0, 1), end = dateOf(ds[i].date);
  return { ...ds[i], frac: (now - start) / (end - start), days: Math.round((end - dateOf(today)) / 864e5) };
}

/** Loop the Loop (Dec. 28, 2026): the City's walking program, a mile a day logged for prizes each quarter, on the
 *  marked loops Downtown and at the schools or anywhere in the city. Only from the City's page, flyer and maps. */
function loopPart(pr, now) {
  const L = pr.loop; if (!L) return null;
  const next = loopDeadline(L, now), n = (x) => x.toLocaleString("en-US");
  const when = next && (next.days === 0 ? "today" : next.days === 1 ? "tomorrow" : `in ${next.days} days`);
  const tiles = [
    { el: gTile({ icon: "trophy", color: "#e8892b", title: "Next prizes", big: next ? n(next.steps) : "New year",
      viz: next ? VIZ.ring(next.frac) : null, label: next ? `steps since Jan 1, by ${longDate(next.date)} (${when})` : `the City posts each year's challenge on its page`,
      action: { href: L.page, label: "The rules" }, opens: "parks" }, L.page, "Loop the Loop prizes"), w: 1 },
    { el: gTile({ icon: "people", color: "#d6336c", title: "Free to join", big: `${L.app} app`, viz: VIZ.steps(4, 0),
      label: `register, then join ${next ? `"${L.challenge}"` : "this year's challenge"} and track your miles`, action: { href: L.register, label: "Register" }, opens: "parks" }, L.register, "Register for Loop the Loop") },
    { el: gTile({ icon: "trail", color: "#2c3e8f", title: "Downtown loops", big: `${L.downtown_loops.length} loops`, viz: VIZ.steps(L.downtown_loops.length, L.downtown_loops.length - 1),
      label: `${L.downtown_loops[0]} to ${L.downtown_loops.at(-1)}, by color, with signs and sidewalk markers; new at Afton Ridge`, action: { href: L.downtown_map, label: "The map" }, opens: "parks" }, L.downtown_map, "Downtown loops map") },
    { el: gTile({ icon: "school", color: "#3a8f4e", title: "School loops", big: `${L.schools.length} schools`, viz: VIZ.dots(L.schools.length, "dot"),
      label: `${L.school_lengths}, parking where each starts`, action: { href: L.school_map, label: "The maps" }, opens: "parks" }, L.school_map, "School loop maps") },
    { el: gTile({ icon: "heart", color: "#8e6c3a", title: "Bring the dog", big: "+2", viz: null,
      label: `your email with "+2" signs up your dog; pets earn prizes too (please scoop)`, action: { href: L.register, label: "Register" }, opens: "parks" }, L.register, "Register your dog") },
  ];
  return part({ id: "pk-loop", name: "Loop the Loop", color: "#e8892b", big: "1 mile", unit: "a day", label: "the goal: walk, run or bike, log it, win prizes each quarter",
    lede: "Anywhere in the city counts, not just the marked loops. Prizes are picked up at City Hall.",
    more: h("a", { href: L.page, target: "_blank", rel: "noopener" }, "Loop the Loop at kannapolisnc.gov ↗"), tiles, cols: 3 });
}

/** Sports & programs: the cost in the lead-in, a tile for each way in. */
function sportsPart(pr) {
  const P = (re) => pr.programs.find((x) => re.test(x.title));
  const cost = (P(/paying/)?.text || "").match(/\$(\d+) for residents \(\$(\d+)/);
  const t = (x, o) => x ? { el: gTile({ ...o, action: { href: x.url, label: o.act || x.action }, opens: "parks" }, null, x.title) } : null;
  const tiles = [
    t(P(/sign up/i), { icon: "trophy", color: "#2f9e57", title: "Play ball!", big: "Sign up", viz: VIZ.people(10, 10), label: "soccer, baseball and softball, basketball, flag football, classes and camps", act: "Register" }),
    t(P(/paying/i), { icon: "dollar", color: "#3a8f4e", title: "Help paying", big: null, viz: cost ? VIZ.split(+cost[1], +cost[2]) : null, label: "scholarships for youth sports fees", act: "The policy" }),
    t(P(/weather/i), { icon: "weather", color: "#1f8fb3", title: "Rained out?", big: pr.weather_hotline, viz: VIZ.lights("warn"), label: "after 4 p.m. weekdays, 8 a.m. Saturdays", act: "Call" }),
    t(P(/coach/i), { icon: "people", color: "#d4a017", title: "Coach a team", big: "18+", viz: VIZ.people(1, 10), label: "apply and pass a background check", act: "Apply" }),
    t(P(/tennis/i), { icon: "trophy", color: "#2e8b57", title: "Tennis & pickleball", big: "8 weeks", viz: VIZ.dots(4, "court"), label: "clinics for youth and adults at Bakers Creek Park", act: "Clinics" }),
    t(P(/5K/i), { icon: "flag", color: "#c0392b", title: "Run Kannapolis", big: "8 races", viz: VIZ.steps(8, 7), label: "5K runs and walks a year, most with a one-mile fun run", act: "The races" }),
  ];
  return part({ id: "pk-sports", name: "Sports & programs", color: "#3a8f4e", big: cost ? `$${cost[1]}` : null, unit: "", label: cost ? `for most youth sports if you live in the city ($${cost[2]} if not)` : "",
    lede: "Register online or at the Parks office.", tiles });
}

/** Reserve & rent: shelters, the Park Building, fields, events. */
function rentPart(pr) {
  const R = (re) => pr.rent.find((x) => re.test(x.title));
  const shelterParks = pr.parks.filter((p) => p.shelters || p.tags.includes("Picnic shelter")).length;
  const t = (x, o) => x ? { el: gTile({ ...o, action: { href: x.url, label: o.act || x.action }, opens: "parks" }, null, x.title) } : null;
  const tiles = [
    t(R(/shelter/i), { icon: "tent", color: "#2f9e57", title: "Picnic shelters", big: "Half-day", viz: VIZ.day([[480, 840]], 0), label: "online; a full day by phone or email", act: "Reserve" }),
    t(R(/building/i), { icon: "landmark", color: "#8e6c3a", title: "Park Building", big: "100 seats", viz: VIZ.people(10, 10), label: "receptions, reunions, showers, meetings", act: "Ask for it" }),
    t(R(/field/i), { icon: "baseball", color: "#3a8f4e", title: "Athletic fields", big: "Rent one", viz: VIZ.dots(6, "court"), label: "for games or practice, by phone or email", act: "Email" }),
    t(R(/event/i), { icon: "events", color: "#c0392b", title: "Host an event", big: "Apply", viz: VIZ.dots(5, "dot"), label: "in a park or Downtown", act: "Apply" }),
  ];
  return part({ id: "pk-rent", name: "Reserve & rent", color: "#8e6c3a", big: shelterParks, unit: "parks", label: "with picnic shelters to reserve",
    lede: "Book online, or call the Parks office.", more: h("a", { href: pr.actions.reserve_help, target: "_blank", rel: "noopener" }, "How to reserve online (PDF) ↗"), tiles, cols: 4 });
}

/** Good to know: the rules in brief, and ways to help. */
function knowPart(pr) {
  const I = (re) => pr.involved.find((x) => re.test(x.title));
  const vet = pr.parks.find((p) => /^Veterans Park/.test(p.name)), names = (vet?.about.match(/more than ([\d,]+) people/) || [])[1];
  const t = (x, o) => x ? { el: gTile({ ...o, action: { href: x.url, label: o.act }, opens: "parks" }, null, x.title) } : null;
  const rules = h("ul", { class: "pk-rulelist" }, pr.rules.map((r) => h("li", {}, r)));
  const tiles = [
    { el: gTile({ icon: "clipboard", color: "#5a6b7a", title: "Park rules", big: null, viz: null, label: "", action: { href: pr.rules_link, label: "All rules" }, opens: "parks" }, null, "Park rules", rules), w: 2 },
    t(I(/^Volunteer$/), { icon: "heart", color: "#c0392b", title: "Volunteer", big: "Sign up", viz: VIZ.people(4, 10), label: "help at events and in the parks", act: "Volunteer" }),
    t(I(/Veterans Park brick/), { icon: "flag", color: "#2c3e8f", title: "Veterans brick", big: names ? `${names}+` : "Bricks", viz: bricks(), label: names ? "names on the Ring of Honor" : "engraved", act: "Order a brick" }),
    t(I(/Earnhardt/), { icon: "trophy", color: "#c0392b", title: "Earnhardt brick", big: "9-foot", viz: bricks(), label: "bronze statue on Main Street", act: "Order a brick" }),
    t(I(/vendor/i), { icon: "guitar", color: "#8e44ad", title: "Vendors & bands", big: "Suggest", viz: VIZ.steps(5, 4), label: "be an event vendor or suggest a band", act: "Tell the City" }),
  ];
  return part({ id: "pk-know", name: "Good to know", color: "#5a6b7a", big: "6 ft", unit: "", label: "the longest leash for a pet in a city park",
    lede: "Clean up after them, and no pets at concerts or movies.", more: I(/calendar/i) ? h("a", { href: I(/calendar/i).url, target: "_blank", rel: "noopener" }, `${I(/calendar/i).title} ↗`) : null, tiles });
}

/** The director, his portrait and how to reach him (Dec. 26, 2026: "I want to see Gary Mills photo and info in
 *  his tile"): the portrait and direct line from Who Runs the City (the City's Executive Team page), the Parks and
 *  Recreation Commission he staffs from the City's boards list. A tap opens Who Runs the City. */
function directorTile(pr, org, boards) {
  const d = pr.director, me = (org?.people || []).find((p) => p.name === d.name) || {};
  const board = (boards?.boards || []).find((b) => (b.staff || "").includes(d.name));
  const first = d.name.split(" ")[0];
  const body = h("div", { class: "tile-body pk-dir" },
    h("div", { class: "pk-dir-top" },
      me.photo ? h("img", { class: "pk-dir-face", src: me.photo, alt: `${d.name}`, width: 96, height: 96, loading: "lazy", decoding: "async" }) : null,
      h("div", {}, h("small", {}, "Director"), h("b", {}, d.name), h("span", {}, "Parks & Recreation"))),
    h("ul", { class: "pk-dir-info" },
      h("li", {}, h("span", { "aria-hidden": "true" }, "📞"), h("a", { href: tel(me.phone || d.phone) }, me.phone || d.phone), me.phone && me.phone !== pr.phone ? h("small", {}, " direct") : null),
      h("li", {}, h("span", { "aria-hidden": "true" }, "✉️"), h("a", { href: `mailto:${d.email}` }, d.email)),
      board ? h("li", {}, h("span", { "aria-hidden": "true" }, "🏛️"), `Staff for the ${board.name}${board.size ? ` (${board.size.toLowerCase()})` : ""}`) : null),
    h("a", { class: "gl-act", href: `mailto:${d.email}` }, `Email ${first}`));
  const open = org ? h("button", { class: "tile-open", type: "button", "aria-label": "Open Who Runs the City", onclick: () => openWindow("org") }) : null;
  return { el: h("article", { class: "tile-w size-s tt-gt" }, open, body) };
}

/** Contact: the office, the hotline, the director. */
function contactPart(pr, org, boards) {
  const tiles = [
    { el: gTile({ icon: "pin", color: "#2f9e57", title: "Parks office", big: pr.phone, viz: VIZ.day([[480, 1020]], nowMin()), label: `${pr.office_hours}: reservations and payments`, action: { href: tel(pr.phone), label: "Call" }, opens: "parks" }, null, "Parks office") },
    { el: gTile({ icon: "mail", color: "#3a8f4e", title: "Email", big: "Write", viz: VIZ.steps(3, 2), label: pr.email, action: { href: `mailto:${pr.email}`, label: "Email Parks" }, opens: "parks" }, null, "Email Parks") },
    directorTile(pr, org, boards),
  ];
  return part({ id: "pk-contact", name: "Parks office", color: "#2f9e57", big: "CAPRA", unit: "", label: "nationally accredited by the Commission for Accreditation of Park and Recreation Agencies",
    lede: "Reservations and registration payments at City Hall or Village Park.", tiles });
}

export function renderParks(pr, trails = null, boundaries = null, org = null, boards = null) {
  const root = document.getElementById("parks-body"), now = new Date();
  const mapBox = h("div", { class: "map kfd-map", id: "pk-map", role: "region", "aria-roledescription": "map", "aria-label": "Map of Kannapolis parks" });
  const pts = pr.parks.filter((p) => p.lat);
  let map = null, markers = [];
  const popup = (p) => `<b>${p.name}</b><br><small>${p.address} · ${p.hours}</small><p style="margin:.4em 0 0">${p.about}</p>`
    + [p.shelters && `<a href="${pr.actions.reserve}" target="_blank" rel="noopener">Reserve a shelter ↗</a>`, p.map && `<a href="${p.map}" target="_blank" rel="noopener">${p.shelters ? "Shelter map" : "Map"} ↗</a>`,
      p.link && `<a href="${p.link}" target="_blank" rel="noopener">${p.link_label || "More"} ↗</a>`].filter(Boolean).map((x) => `<p style="margin:.3em 0 0">${x}</p>`).join("");
  const ctx = {
    mapBox,
    show: (p) => { mapBox.scrollIntoView({ behavior: "smooth", block: "center" }); const m = markers.find((x) => x.getElement().title === p.name);
      if (map && m) { map.flyTo({ center: [p.lon, p.lat], zoom: 14.5 }); markers.forEach((x) => x.getPopup().isOpen() && x.togglePopup()); m.togglePopup(); } },
    dim: (f) => markers.forEach((m) => m.getElement().classList.toggle("dim", f(pr.parks.find((p) => p.name === m.getElement().title)))),
  };
  fill(root,
    villagePart(pr, now),
    findPart(pr, boundaries, trails, ctx),
    // the greenways as tiles, in Greenways & Trails' style, its lead-in opening that window (Dec. 26, 2026); the plain
    // cards stay when the trails data is missing
    greenwayCluster(trails, boundaries, pr.greenways) || [h("h3", { class: "about-h" }, "Greenways: walk & bike"),
      h("div", { class: "ub-ways" }, pr.greenways.map((g) => h("div", { class: "card ub-way" },
        h("b", {}, g.name), h("span", { class: "pk-size" }, g.length), h("p", {}, g.route), h("p", {}, h("b", {}, "Parking: "), g.parking))))],
    h("p", { class: "pk-inline-links" }, pr.greenway_links.map((l) => h("a", { href: l.url, target: "_blank", rel: "noopener" }, `${l.title} ↗`))),
    loopPart(pr, now),
    sportsPart(pr),
    rentPart(pr),
    knowPart(pr),
    contactPart(pr, org, boards));
  if (!pts.length) return;
  const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
  makeMap(mapBox, { bounds: [[Math.min(...lons) - 0.012, Math.min(...lats) - 0.01], [Math.max(...lons) + 0.012, Math.max(...lats) + 0.01]] }).then((m) => {
    map = m;
    markers = pts.map((p) => new maplibregl.Marker({ element: h("div", { class: "pk-marker", title: p.name }, "🌳") })
      .setLngLat([p.lon, p.lat]).setPopup(new maplibregl.Popup({ offset: 14, maxWidth: "300px" }).setHTML(popup(p))).addTo(m));
    ctx.dim((p) => !!tagFilter && !p.tags.includes(tagFilter));
  });
}
