// The clusters' own tiles (Dec. 22–23, 2026: tall tiles, glance tiles, the front page in a tile): shapes Home's
// clusters use beside the widgets' own tiles. Each draws from the same data and helpers as its widget's tile and window.
import { chip, openWindow } from "../os.js";
import { h } from "../ui.js";
import { items, shopStatus, shopButton, where, shopLogo, shopOpen } from "./shop.js";
import { nearby, birthdays } from "./ncmhof.js";
import { rankStories, facePic } from "./frontpage.js";
import { qualityBadges, BILLING_INCIDENT } from "./watersewer.js";
import { upcomingEvents, whenLabel, evTitle, fmtTime } from "./events.js";
import { nextTrains, trainRow } from "./train.js";
import { trackGlance } from "../analytics.js";
import { moonSvg } from "./sky.js";
import { ledSign, roadLabel, place, subtypeLabel, timeLabel, cameraLabel } from "./incidents.js";

export const D = (name) => window.KDASH_DATA?.[`${name}.json`] ?? null;
// Tile titles in title case, descriptions with a capital first letter (Dec. 26, 2026: "I would really like tile
// titles on home to be title case, descriptions capitalize first letter"): short words stay small inside a title, words
// that already carry a capital (KCS, NC's, A's) or start with an apostrophe ('er) are left as they are
const SMALL = new Set(["a", "an", "the", "and", "or", "nor", "but", "of", "in", "on", "at", "to", "for", "by", "with", "from", "per", "vs.", "as", "into", "off", "up"]);
export const titleCase = (t) => typeof t !== "string" ? t : t.split(" ").map((w, i, all) => {
  if (!/^[a-z]/.test(w)) return w;
  const bare = w.toLowerCase().replace(/[^a-z.]+$/, "");
  if (i > 0 && i < all.length - 1 && SMALL.has(bare) && !(bare === "up" && i === all.length - 1)) return w;
  return w[0].toUpperCase() + w.slice(1);
}).join(" ");
export const capFirst = (t) => typeof t === "string" ? t.replace(/^(\W*)([a-z])/, (_, p, c) => p + c.toUpperCase()) : t;
export const head = (icon, color, title, extra = null) => h("div", { class: "tile-head" }, chip(icon, color), h("span", { class: "tile-title" }, titleCase(title)), extra);
const src = (p) => (/^(https?:|\/)/.test(p) ? p : `/${p}`);
export const short = (d) => d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

// ---- the new shapes, one builder per widget ----

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hm = (t) => { const [a, b] = t.split(":").map(Number); return `${a % 12 || 12}:${String(b).padStart(2, "0")} ${a < 12 ? "AM" : "PM"}`; };
// a row that opens its own window (the tile's own tap opens the cluster's main one)
const opener = (id, ...kids) => h("button", { type: "button", class: "sx-open", onclick: (ev) => { ev.stopPropagation(); openWindow(id, null); } }, ...kids);

// The News front page's serif faces (main.js loads them the first time the News tab shows)
export const fpFonts = () => { if (!document.getElementById("fp-fonts")) document.head.append(Object.assign(document.createElement("link"), { id: "fp-fonts", rel: "stylesheet",
  href: "https://fonts.googleapis.com/css2?family=Jacquard+12+Charted&family=Libre+Caslon+Text:ital,wght@0,400;0,700;1,400&family=Libre+Caslon+Display&display=swap" })); };
// the front page's own picks, by its rules (frontpage.js): local news, not columns or City-only releases, two weeks at most;
// the lead is the top story unless one with a picture scores at least 60% of it
export function frontPicks() {
  const all = rankStories(D("frontpage")?.stories || []);
  const local = (s) => s.here == null ? true : (s.here >= 1 && !s.elsewhere) || s.civic >= 1;
  const main = all.filter((s) => !s.column && !s.cityOnly && s.age <= 14 && !s.superseded_by && !s.pinned && !s.past && local(s));
  const top = main[0], lead = (top && !top.image && main.find((s) => s.image && s.score >= top.score * 0.6)) || top;
  return { lead, rest: main.filter((s) => s !== lead), count: all.length, outlets: new Set(all.flatMap((s) => s.links.map((l) => l.outlet))).size };
}
const extA = (s, kids) => h("a", { href: s.links[0].url, target: "_blank", rel: "noopener", onclick: (e) => e.stopPropagation() }, kids);

// Glance pictures (Dec. 23, 2026: glance tiles "beautiful and possibly gauges and graphs and useful"). Each is a
// small SVG or a few spans, drawn from numbers the widget's window shows, in the tile's color (--gc), labeled for
// screen readers by the words beside it (the pictures themselves are aria-hidden).
const svgEl = (kind, markup, cls = "") => { const s = h("span", { class: `gl-viz gl-${kind} ${cls}`, "aria-hidden": "true", "data-viz": kind }); s.innerHTML = markup; return s; };
export const VIZ = {
  /** A line of values over time, the last one dotted: [number…] (oldest first). */
  spark(values) {
    const v = values.filter((x) => typeof x === "number"); if (v.length < 2) return null;
    const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1, W = 100, H = 28;
    const pts = v.map((x, i) => [(i / (v.length - 1)) * W, H - 3 - ((x - lo) / span) * (H - 6)]);
    const line = pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "), [ex, ey] = pts.at(-1);
    return svgEl("spark", `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><polygon points="0,${H} ${line} ${W},${H}" class="gl-area"/><polyline points="${line}" class="gl-line" vector-effect="non-scaling-stroke"/></svg><i class="gl-dot" style="left:${ex}%;top:${(ey / H) * 100}%"></i>`);
  },
  /** How near something is: 0 (far) to 1 (now), as a ring filling clockwise. */
  ring(frac) {
    const f = Math.max(0.04, Math.min(1, frac)), r = 16, c = 2 * Math.PI * r;
    return svgEl("ring", `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="${r}" class="gl-track"/><circle cx="20" cy="20" r="${r}" class="gl-fill" stroke-dasharray="${(f * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 20 20)"/></svg>`);
  },
  /** Short bars from zero, ours lit: [{ label, value, text, mine }]. stack: each label and number over its bar (names). */
  bars(rows, { stack = false } = {}) {
    const max = Math.max(...rows.map((r) => r.value)); if (!(max > 0)) return null;
    const el = h("span", { class: `gl-viz gl-bars${stack ? " gl-bars-stack" : ""}`, "aria-hidden": "true", "data-viz": "bars" });
    for (const r of rows) el.append(h("span", { class: `gl-bar${r.mine ? " mine" : ""}` }, h("span", { class: "gl-bar-l" }, r.label),
      h("span", { class: "gl-bar-t" }, h("i", { style: `width:${((r.value / max) * 100).toFixed(1)}%` })), h("span", { class: "gl-bar-v" }, r.text)));
    return el;
  },
  /** Counts side by side, oldest first, the last lit (today): [number…]. */
  cols(values) {
    const max = Math.max(...values, 1);
    return h("span", { class: "gl-viz gl-cols", "aria-hidden": "true", "data-viz": "cols" },
      values.map((v, i) => h("i", { class: i === values.length - 1 ? "now" : null, style: `height:${Math.max(6, (v / max) * 100).toFixed(1)}%` })));
  },
  /** A level on a known scale: n segments, the first `level + 1` lit (level 0 lights the first). */
  steps(n, level) {
    return h("span", { class: "gl-viz gl-steps", "aria-hidden": "true", "data-viz": "steps" }, Array.from({ length: n }, (_, i) => h("i", { class: i <= level ? "on" : null })));
  },
  /** Today as a bar, midnight to midnight: the hours something runs filled, now as a tick. [open, close] in minutes,
   *  or several: [[open, close], …] (none: an empty day). */
  day(span, nowMin) {
    const pc = (m) => `${((m / 1440) * 100).toFixed(1)}%`, spans = Array.isArray(span[0]) ? span : [span];
    return h("span", { class: "gl-viz gl-day", "aria-hidden": "true", "data-viz": "day" },
      spans.map(([o, c]) => h("i", { class: "gl-day-on", style: `left:${pc(o)};width:${pc(c - o)}` })), h("i", { class: "gl-day-now", style: `left:${pc(nowMin)}` }),
      h("span", { class: "gl-day-ticks" }, h("span", {}, "6a"), h("span", {}, "noon"), h("span", {}, "6p")));
  },
  /** A month as a little calendar: its days in a grid, `on` circled, today outlined (City Council, KCS Board). */
  month(on, today = new Date()) {
    const y = on.getFullYear(), m = on.getMonth(), first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    const same = (d) => today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
    return h("span", { class: "gl-viz gl-month", "aria-hidden": "true", "data-viz": "month" },
      h("span", { class: "gl-month-name" }, on.toLocaleDateString("en-US", { month: "short" }).toUpperCase()),
      h("span", { class: "gl-month-grid" }, [..."SMTWTFS"].map((d) => h("b", {}, d)), Array.from({ length: first }, () => h("i", { class: "pad" })),
        Array.from({ length: days }, (_, i) => h("i", { class: i + 1 === on.getDate() ? "on" : same(i + 1) ? "today" : null }))));
  },
  /** A traffic light, lit by tone: "ok" green, "warn" yellow, "bad" red; dark when unknown. */
  lights(tone) {
    return h("span", { class: "gl-viz gl-lights", "aria-hidden": "true", "data-viz": "lights" },
      ["bad", "warn", "ok"].map((t) => h("i", { class: `l-${t}${t === tone ? " on" : ""}` })));
  },
  /** n dots, one for each thing counted (the places, the courts): style "dot" or "court". */
  dots(n, style = "dot") {
    return h("span", { class: `gl-viz gl-dots gl-dots-${style}`, "aria-hidden": "true", "data-viz": "dots" }, Array.from({ length: Math.min(n, 40) }, () => h("i")));
  },
  /** A ticket stub: ADMIT ONE and the price. */
  /** A hanging sign on a nail, like one on a gate: "Closed" and a smaller line under it (a season that's over). */
  hang(word, sub = "") {
    return h("span", { class: "gl-viz gl-hang", "aria-hidden": "true", "data-viz": "hang" },
      Object.assign(h("span", { class: "gl-hang-cord" }), { innerHTML: `<svg viewBox="0 0 60 16"><path d="M8 16 L30 3 L52 16" class="gl-hang-line"/><circle cx="30" cy="3.5" r="3" class="gl-hang-nail"/></svg>` }), h("span", { class: "gl-hang-board" }, h("b", {}, word), sub ? h("small", {}, sub) : null));
  },
  ticket(price) {
    return h("span", { class: "gl-viz gl-ticket", "aria-hidden": "true", "data-viz": "ticket" }, h("span", {}, "ADMIT ONE"), h("b", {}, price));
  },
  /** A life on a timeline from `from` to this year: born to died (or to now, still with us), the years at its ends. */
  life(born, died, from = 1900, to = new Date().getFullYear()) {
    const pc = (y) => `${(((y - from) / (to - from)) * 100).toFixed(1)}%`, end = died || to;
    return h("span", { class: "gl-viz gl-life", "aria-hidden": "true", "data-viz": "life" },
      h("span", { class: "gl-life-track" }, h("i", { class: died ? null : "living", style: `left:${pc(born)};width:calc(${pc(end)} - ${pc(born)})` })),
      h("span", { class: "gl-life-yrs" }, h("span", { style: `left:${pc(born)}` }, String(born)), h("span", { style: `left:${pc(end)}` }, died ? String(died) : "now")));
  },
  /** A remote's buttons, one for each channel, the first lit. */
  keys(n) {
    return h("span", { class: "gl-viz gl-keys", "aria-hidden": "true", "data-viz": "keys" }, Array.from({ length: Math.min(n, 16) }, (_, i) => h("i", { class: i === 0 ? "on" : null })));
  },
  /** The moon as it looks tonight (the Sky widget's own drawing), as a flipbook (Dec. 23, 2026: "making the moon
   *  phase animate using phases (waxing) up to it's current full state"): from new moon it waxes to tonight's phase (or,
   *  on a waning night, to full and back down), each drawing shown in turn over the last, tonight's on top. Standing
   *  still, all are stacked and tonight's shows. */
  moon(phase, lit) {
    const f = Math.max(0, Math.min(100, parseFloat(lit) || 0)), waning = /waning|last quarter|third quarter/i.test(phase);
    const up = (to, n) => Array.from({ length: n }, (_, i) => ["Waxing", (to * i) / n]);
    const frames = waning ? [...up(100, 6), ["Full", 100], ...Array.from({ length: 3 }, (_, i) => ["Waning", 100 - ((100 - f) * (i + 1)) / 4])] : up(f, 8);
    frames.push([phase, f]); // tonight, exactly as the Sky widget draws it
    const s = h("span", { class: "gl-viz gl-moon", "aria-hidden": "true", "data-viz": "moon" });
    frames.forEach(([p, l], i) => { const fr = h("span", { class: "gl-moon-f", style: `--i:${i}` }); fr.append(moonSvg(p, `${l}%`, 52)); s.append(fr); });
    return s;
  },
  /** The sky as a dome seen from below (the horizon the edge, straight up the middle, north at the top): a pass's path,
   *  from [altitude, azimuth] points, an arrow at its end. */
  dome(track) {
    const pt = ([alt, az]) => { const r = (90 - alt) / 90 * 18, a = az * Math.PI / 180; return [20 + r * Math.sin(a), 20 - r * Math.cos(a)]; };
    const pts = track.map(pt), d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" "), [ex, ey] = pts.at(-1);
    return svgEl("dome", `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" class="gl-dome-sky"/><circle cx="20" cy="20" r="9" class="gl-dome-ring"/><text x="20" y="6.5" class="gl-dome-n">N</text><path d="${d}" class="gl-dome-path"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="2" class="gl-dome-iss"/></svg>`);
  },
  /** The sun's day as an arc: its height from sunrise to sunset ([0–1 of the day, altitude] points), the sun where it is now
   *  (or set, under the horizon line). */
  sun(points, nowAt, nowAlt) {
    const W = 60, H = 30, top = Math.max(...points.map((p) => p[1]), 1), x = (f) => f * W, y = (a) => H - 4 - Math.max(a, 0) / top * (H - 8);
    const d = points.map(([f, a], i) => `${i ? "L" : "M"}${x(f).toFixed(1)},${y(a).toFixed(1)}`).join(" ");
    const up = nowAlt > 0, sx = x(Math.min(1, Math.max(0, nowAt))), sy = up ? y(nowAlt) : H - 1;
    return svgEl("sun", `<svg viewBox="0 0 ${W} ${H}"><line x1="0" y1="${H - 4}" x2="${W}" y2="${H - 4}" class="gl-sun-ground"/><path d="${d}" class="gl-sun-arc"/><circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="3.4" class="gl-sun-dot${up ? "" : " down"}"/></svg>`);
  },
  /** A tear-off calendar page: the month on its red band, the day big, the weekday under it. */
  page(d) {
    return h("span", { class: "gl-viz gl-page", "aria-hidden": "true", "data-viz": "page" },
      h("span", { class: "gl-page-mon" }, d.toLocaleDateString("en-US", { month: "short" }).toUpperCase()),
      h("b", { class: "gl-page-day" }, String(d.getDate())), h("span", { class: "gl-page-wd" }, d.toLocaleDateString("en-US", { weekday: "long" })));
  },
  /** A speedometer: a half circle in n steps, the steps up to `level` lit, a needle on it (water restrictions). */
  gauge(n, level) {
    const cx = 50, cy = 50, r = 40, seg = Math.PI / n, gap = 0.05, arc = (i) => {
      const a0 = Math.PI + i * seg + gap / 2, a1 = Math.PI + (i + 1) * seg - gap / 2, p = (a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
      return `<path d="M${p(a0)} A${r},${r} 0 0 1 ${p(a1)}" class="gl-g-seg s${i}${i <= level ? " on" : ""}"/>`;
    };
    const na = Math.PI + (level + 0.5) * seg, nx = cx + (r - 12) * Math.cos(na), ny = cy + (r - 12) * Math.sin(na);
    return svgEl("gauge", `<svg viewBox="0 0 100 56">${Array.from({ length: n }, (_, i) => arc(i)).join("")}<g class="gl-g-needle" style="transform-origin:${cx}px ${cy}px"><line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}"/></g><circle cx="${cx}" cy="${cy}" r="4.5" class="gl-g-hub"/></svg>`);
  },
  /** Hours as clock faces, 12 to a clock (Dec. 27, 2026: "we need a new graphical way to represent time. clocks or
   *  something"): each hour hand sweeps once around and its clock fills, one clock after another (up to 6 clocks). */
  clocks(hours) {
    const n = Math.max(1, Math.min(6, Math.round(hours / 12)));
    return h("span", { class: "gl-viz gl-clocks", "aria-hidden": "true", "data-viz": "clocks" }, Array.from({ length: n }, () => h("i", {}, h("b", { class: "gl-ck-fill" }), h("b", { class: "gl-ck-hand" }), h("b", { class: "gl-ck-hub" }))));
  },
  /** A clock face with the hours something is open shaded like a slice of pie (Dec. 27, 2026: "a clock face
   *  with the available hours shaded like a pie chart"): [open, close] in minutes after midnight; the hour hand sweeps
   *  from opening to closing as the slice fills in. Twelve hours at most (a 12-hour face). */
  hours([open, close]) {
    const deg = (m) => ((m / 60) % 12) * 30, a0 = deg(open), sw = Math.min(360, ((close - open) / 720) * 360);
    return h("span", { class: "gl-viz gl-hours", "aria-hidden": "true", "data-viz": "hours", style: `--a0:${a0}deg;--a1:${a0 + sw}deg;--sw:${sw}deg` },
      h("i", { class: "gl-hr-pie" }), h("i", { class: "gl-hr-ticks" }), ["12", "3", "6", "9"].map((n) => h("b", { class: `gl-hr-n n${n}` }, n)),
      h("i", { class: "gl-hr-hand" }), h("i", { class: "gl-hr-hub" }));
  },
  /** Every day of something as a little mark, the ones done lit (the school year's 175 days). */
  ticks(done, total) {
    return h("span", { class: "gl-viz gl-ticks", "aria-hidden": "true", "data-viz": "ticks" }, Array.from({ length: Math.min(total, 400) }, (_, i) => h("i", { class: i < done ? "on" : null })));
  },
  /** An NCDOT overhead sign with its message, flipping like the real one (the window's own drawing). Read aloud: the
   *  sign keeps its "Sign says: …" label, so this one isn't hidden from screen readers. */
  sign(m) {
    const s = h("span", { class: "gl-viz gl-sign", "data-viz": "sign" }); s.append(ledSign(m)); return s;
  },
  /** Skip the line (Dec. 27, 2026: "this should be focused on skipping the line (of people)"): a line of people
   *  waiting, and you, in color, stepping into a portal at the back and out of one at the front, by the counter
   *  ("maybe a person goes through a portal to the beginning of line"). */
  queue(n = 6) {
    const one = `<svg viewBox="0 0 10 20"><circle cx="5" cy="3.6" r="3.2"/><path d="M1 20 V11 a4 4 0 0 1 8 0 V20 Z"/></svg>`;
    const p = (cls) => { const i = h("i", { class: cls }); i.innerHTML = one; return i; };
    return h("span", { class: "gl-viz gl-queue", "aria-hidden": "true", "data-viz": "queue" },
      // the line throws up its hands once you're at the counter ("have the other people standing in line throw
      // up their hands when after I skip the line")
      h("span", { class: "gl-q-line" }, Array.from({ length: n }, () => { const x = p("gl-q-p"); x.append(h("b", { class: "gl-q-arm l" }), h("b", { class: "gl-q-arm r" })); return x; })),
      h("b", { class: "gl-q-desk" }), h("b", { class: "gl-q-portal a" }, h("i", {})), h("b", { class: "gl-q-portal b" }, h("i", {})),
      h("span", { class: "gl-q-you" }, h("span", { class: "gl-q-hop" }, (() => { const y = p("gl-q-p you"); y.append(h("b", { class: "gl-q-arm l wave" })); return y; })()))); // and you wave back at them
  },
  /** Ten people, `lit` of them in color: "9 in 10". */
  people(lit, of = 10) {
    const one = `<svg viewBox="0 0 10 20"><circle cx="5" cy="3.6" r="3.2"/><path d="M1 20 V11 a4 4 0 0 1 8 0 V20 Z"/></svg>`;
    const el = h("span", { class: "gl-viz gl-people", "aria-hidden": "true", "data-viz": "people" });
    for (let i = 0; i < of; i++) { const p = h("i", { class: i < lit ? "on" : null }); p.innerHTML = one; el.append(p); }
    return el;
  },
  /** A whole split in two: part of total lit. */
  // About This Site's pictures (Dec. 24, 2026: "need something exciting besides simple bar graphs. need interesting
  // visualizations of what is happening"); each moves only by transform and opacity, and holds still for reduced motion
  /** Today's harvest: a dot for each data set, those read today lighting up one after another, overdue ones red:
   *  [{ status: "today" | "fresh" | "stale" }]. */
  harvest(items) {
    const order = { today: 0, fresh: 1, stale: 2 }, list = [...items].sort((a, b) => order[a.status] - order[b.status]);
    return h("span", { class: "gl-viz gl-harvest", "aria-hidden": "true", "data-viz": "harvest" },
      list.map((x, i) => h("i", { class: x.status, style: `--d:${(i * 0.035).toFixed(2)}s` })));
  },
  /** A radar: each data set a blip, today's at the center and older ones farther out (two weeks at the edge), a beam
   *  sweeping round: [age in days]. */
  radar(ages) {
    const R = 46, blips = ages.map((a, i) => { const r = 4 + (Math.min(a, 14) / 14) * (R - 6), t = i * 2.39996;
      return `<circle cx="${(50 + r * Math.cos(t)).toFixed(1)}" cy="${(50 + r * Math.sin(t)).toFixed(1)}" r="${a <= 0 ? 2.6 : 1.9}" class="${a <= 0 ? "b-now" : a > 7 ? "b-old" : "b-mid"}"/>`; }).join("");
    const el = svgEl("radar", `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" class="r-ring"/><circle cx="50" cy="50" r="31" class="r-ring"/><circle cx="50" cy="50" r="16" class="r-ring"/><path d="M50 4V96M4 50H96" class="r-ring"/>${blips}</svg>`);
    el.prepend(h("i", { class: "r-beam" }));
    return el;
  },
  /** News radar (Dec. 26, 2026: "News Radar. And link tile to News page"): each blip a story from the front page's
   *  last two weeks (age in half-days, so 7 is 14 days), each newsroom its own slice of the sweep; Kannapolis stories inside the middle ring, the area's outside
   *  it, the newest nearest the middle; today's Kannapolis ones brightest. stories: [{ outlet, age, kannapolis }] */
  newsradar(stories) {
    const outlets = [...new Set(stories.map((x) => x.outlet))].sort(), n = outlets.length || 1, seen = {};
    const blips = stories.map((x) => {
      const k = outlets.indexOf(x.outlet), j = (seen[x.outlet] = (seen[x.outlet] || 0) + 1);
      const t = ((k + 0.5 + ((j * 0.37) % 0.8) - 0.4) / n) * 2 * Math.PI - Math.PI / 2, f = Math.min(x.age, 7) / 7;
      const r = x.kannapolis ? 5 + f * 22 : 33 + f * 11;
      return `<circle cx="${(50 + r * Math.cos(t)).toFixed(1)}" cy="${(50 + r * Math.sin(t)).toFixed(1)}" r="${x.kannapolis && x.age <= 1 ? 2.6 : 1.9}" class="${x.kannapolis ? (x.age <= 1 ? "b-now" : "b-mid") : "b-old"}"/>`;
    }).join("");
    const el = svgEl("radar", `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" class="r-ring"/><circle cx="50" cy="50" r="30" class="r-ring"/><circle cx="50" cy="50" r="16" class="r-ring"/><path d="M50 4V96M4 50H96" class="r-ring"/>${blips}</svg>`);
    el.prepend(h("i", { class: "r-beam" }));
    return el;
  },
  /** Who we cite: a mosaic of publishers, each tile's area its number of sources, the big ones named: [{ label, value }]. */
  mosaic(rows, colors) {
    const total = rows.reduce((s, r) => s + r.value, 0), el = h("span", { class: "gl-viz gl-mosaic", "aria-hidden": "true", "data-viz": "mosaic" });
    // slice and dice, alternating the cut, the biggest first: simple, and every tile a fair share of the box
    const place = (items, x, y, w, hh, across) => {
      if (!items.length) return;
      if (items.length === 1) { const r = items[0]; el.append(h("i", { style: `left:${x}%;top:${y}%;width:${w}%;height:${hh}%;--c:${r.color};--d:${r.k * 0.06}s`, title: r.label }, h("b", {}, r.label, h("small", {}, String(r.value))))); return; }
      const sum = items.reduce((s, r) => s + r.value, 0), first = items[0], f = first.value / sum;
      if (across) { place([first], x, y, w * f, hh, !across); place(items.slice(1), x + w * f, y, w * (1 - f), hh, !across); }
      else { place([first], x, y, w, hh * f, !across); place(items.slice(1), x, y + hh * f, w, hh * (1 - f), !across); }
    };
    place(rows.map((r, k) => ({ ...r, k, color: colors[k % colors.length] })), 0, 0, 100, 100, true);
    el.dataset.total = total;
    return el;
  },
  /** A works-cited page (Dec. 26, 2026: the mosaic "beautiful, but useless"; "Bibliography page"): a few real
   *  citations from our sources, set like a bibliography, each a link to the document; a new few every 7 seconds, faded
   *  in and out (opacity only, held still for reduced motion). items: [{ pub, title, format, url }] */
  biblio(items, per = 3) {
    const page = h("span", { class: "gl-viz gl-biblio", "data-viz": "biblio" }), list = h("span", { class: "bib-list" });
    const cite = (s) => h("a", { class: "bib-cite", href: s.url, target: "_blank", rel: "noopener", onclick: (e) => e.stopPropagation() },
      `${s.pub}. `, h("i", {}, s.title), `. ${s.format}.`);
    let at = 0;
    const show = () => list.replaceChildren(...Array.from({ length: Math.min(per, items.length) }, (_, k) => cite(items[(at + k) % items.length])));
    show();
    page.append(h("span", { class: "bib-head", "aria-hidden": "true" }, "Works Cited"), list);
    if (items.length > per && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const t = setInterval(() => {
        if (!page.isConnected) { clearInterval(t); return; }
        if (document.hidden || page.matches(":hover, :focus-within")) return; // never swap a citation from under a finger
        list.classList.add("bib-out");
        setTimeout(() => { at = (at + per) % items.length; show(); list.classList.remove("bib-out"); }, 400);
      }, 7000);
    }
    return page;
  },
  /** A heartbeat: a pulse line running across, a beat for each day's reading. */
  heartbeat() {
    // every third beat a much larger one (Dec. 26, 2026); six beats a strip, so the loop stays seamless
    const beat = (x, i) => i % 3 === 2 ? `L${x} 20 L${x + 4} 20 L${x + 7} 0.5 L${x + 10} 39.5 L${x + 13} 8 L${x + 15} 20`
      : `L${x} 20 L${x + 4} 20 L${x + 7} 12 L${x + 10} 27 L${x + 13} 17 L${x + 15} 20`;
    const d = `M0 20 ${[10, 40, 70, 100, 130, 160].map(beat).join(" ")} L200 20`;
    return svgEl("heartbeat", `<span class="hb-run"><svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="${d}"/></svg><svg viewBox="0 0 200 40" preserveAspectRatio="none"><path d="${d}"/></svg></span>`);
  },
  /** A waffle of 100 squares, colored by share: [{ label, value }], the rest gray. */
  waffle(rows, colors) {
    const total = rows.reduce((s, r) => s + r.value, 0), cells = [];
    // exactly 100 squares: each kind its share (largest remainders), and a small one at least its square, taken from the
    // biggest (Dec. 26, 2026: "the cycle says Code, but there are no dots": rounding up made 101, and the cap cut Code's)
    const raw = rows.map((r) => (r.value / total) * 100), n = raw.map((x, k) => (rows[k].value > 0 ? Math.max(1, Math.floor(x)) : 0));
    const order = raw.map((x, k) => k).sort((a, b) => (raw[b] - n[b]) - (raw[a] - n[a]));  // what each is still short of its share
    for (let i = 0, sum = n.reduce((a, b) => a + b, 0); sum < 100 && total > 0; i++, sum++) n[order[i % order.length]]++;
    for (let sum = n.reduce((a, b) => a + b, 0); sum > 100; sum--) n[n.indexOf(Math.max(...n))]--;
    rows.forEach((r, k) => { for (let i = 0; i < n[k]; i++) cells.push(k); });
    while (cells.length < 100) cells.push(-1);
    const el = h("span", { class: "gl-viz gl-waffle", "aria-hidden": "true", "data-viz": "waffle" },
      cells.map((k, i) => h("i", { "data-k": k, style: `--c:${k < 0 ? "rgba(255,255,255,.12)" : colors[k % colors.length]};--d:${(((i % 20) + Math.floor(i / 20)) * 0.02).toFixed(3)}s` })));
    // taking turns (Dec. 24, 2026: "it would be nice if this animated showing the types of sources"): each kind
    // lights in turn, the rest dimmed, and the tile's big line and label say which and how many of every 100; rows with
    // a `big` and `label` of their own. Only while on screen and the page is showing; never for reduced motion.
    if (rows.some((r) => r.big) && typeof IntersectionObserver === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      let k = 0, timer = null;
      const show = () => {
        const body = el.closest(".gl"), big = body?.querySelector(".gl-big"), label = body?.querySelector(".gl-label"), r = rows[k];
        el.dataset.on = String(k);
        el.querySelectorAll("i").forEach((c) => c.classList.toggle("dim", c.dataset.k !== String(k)));
        if (big) big.textContent = r.big;
        if (label) label.textContent = capFirst(r.label);
        body?.style.setProperty("--wc", colors[k % colors.length]);
      };
      const step = () => { if (!el.isConnected) return stop(); if (document.hidden) return; k = (k + 1) % rows.length; show(); };
      const stop = () => { clearInterval(timer); timer = null; };
      new IntersectionObserver(([e]) => {
        if (e.isIntersecting && !timer) { timer = setInterval(step, 2400); }
        else if (!e.isIntersecting && timer) { stop(); k = 0; show(); el.querySelectorAll("i").forEach((c) => c.classList.remove("dim")); }
      }, { threshold: 0.5 }).observe(el);
    }
    return el;
  },
  split(part, total) {
    return h("span", { class: "gl-viz gl-split", "aria-hidden": "true", "data-viz": "split" }, h("i", { style: `width:${((part / total) * 100).toFixed(1)}%` }));
  },
};

/** Glance pictures come in as they scroll into view, each time: a ring turns in, bars and columns grow, a sparkline sweeps out,
 *  the traffic light blinks on (Dec. 23, 2026). Only transform and opacity, so scrolling stays smooth; nothing moves
 *  for someone who has asked for less motion, or where IntersectionObserver isn't there (everything simply shows). */
let vizIO = null;
export function watchViz(root) {
  if (typeof IntersectionObserver !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  document.documentElement.classList.add("gl-anim");
  // plays each time it comes back into view (Dec. 23, 2026: "reset animations when tiles go off screen, then
  // reanimate when they come into view again"): in at a third showing, reset only once wholly off screen (no flicker
  // at the edge)
  vizIO ||= new IntersectionObserver((es) => es.forEach((e) => {
    if (e.intersectionRatio >= 0.35) e.target.classList.add("gl-go");
    else if (!e.isIntersecting) e.target.classList.remove("gl-go");
  }), { threshold: [0, 0.35] });
  // hidden only while watched ("gl-wait"): a picture drawn later (a tile redrawn) just shows, without the motion
  root.querySelectorAll(".gl-viz:not(.gl-go):not(.gl-wait)").forEach((v) => { v.classList.add("gl-wait"); vizIO.observe(v); });
}

export const SHAPED = {
  // a shop as a banner: who and where on the left, six things it sells across
  shopBanner: (id) => {
    const s = D(id);
    if (!s?.arrivals?.length) return null;
    return h("div", { class: "tile-body sx-shop-banner" }, h("div", { class: "sx-side" },
      head(s.icon || "bag", s.color, s.short || s.name),
      h("div", { class: "bb-next-label" }, s.kind), shopStatus(s, { compact: true }), where(s),
      s.owner_photo ? h("p", { class: "sx-owner" }, h("img", { src: src(s.owner_photo), alt: "" }), h("span", {}, s.owner ? `Owned by ${s.owner}` : "Owner")) : null,
      shopButton(s, { compact: true })),
      items(s, 6, { compact: true }));
  },
  // a shop as a tall column: the details, then four things in a 2×2 grid, then its button
  shopTall: (id) => {
    const s = D(id);
    if (!s?.arrivals?.length) return null;
    return h("div", { class: "tile-body sx-shop-tall" }, head(s.icon || "bag", s.color, s.short || s.name, shopLogo(s, "el-logo sx-logo")),
      h("div", { class: "bb-next-label" }, s.kind), shopStatus(s, { compact: true }), where(s),
      items(s, 4, { compact: true }), shopButton(s, { compact: true }));
  },
  // events: a tall column of what's next, seven deep
  eventsTall: () => {
    const ev = D("events"); if (!ev) return null;
    const up = upcomingEvents(ev).slice(0, 7);
    return h("div", { class: "tile-body" }, head("events", "var(--icon-8)", "Upcoming Events"),
      h("ul", { class: "ev-mini-list sx-ev" }, up.map((e) => h("li", { class: "ev-mini" },
        h("span", { class: `ev-chip${e.count > 1 && e._onNow ? " now" : ""}` }, e.count > 1 && e._onNow ? "On now" : short(e._next)),
        h("div", {}, h("div", { class: "ev-mini-title" }, evTitle(e)),
          h("div", { class: "tile-meta" }, [whenLabel(e), fmtTime(e.time)].filter(Boolean).join(" · ")))))));
  },
  // Local Headlines: a column of the latest, six deep
  headlinesTall: () => {
    const a = D("alerts"); if (!a?.stories?.length) return null;
    return h("div", { class: "tile-body" }, head("news", "var(--icon-5)", "Local Headlines"),
      h("ul", { class: "sx-rows sx-hl" }, a.stories.slice(0, 6).map((st) => h("li", {},
        h("span", { class: "tile-meta" }, short(new Date(`${st.date}T12:00`)), " · ", (st.links || []).map((l) => l.outlet).slice(0, 2).join(" · ")),
        h("b", {}, st.title)))));
  },
  // City Council: every face, name and role, in a column
  councilTall: () => {
    const c = D("council"); if (!c?.members?.length) return null;
    return h("div", { class: "tile-body" }, head("council", "var(--icon-1)", "Your City Council"),
      h("ul", { class: "sx-rows sx-faces" }, c.members.map((m) => h("li", {},
        h("img", { src: src(m.photo), alt: "", loading: "lazy" }), h("span", {}, h("b", {}, m.name), h("small", {}, m.role))))));
  },
  // jobs: the employers with the most openings, each opening its own window
  jobsTall: () => {
    const e = (D("jobs")?.employers || []).filter((x) => x.jobs?.length).sort((a, b) => b.jobs.length - a.jobs.length).slice(0, 7);
    if (!e.length) return null;
    return h("div", { class: "tile-body" }, head("briefcase", "var(--icon-7)", "Most openings"),
      h("ul", { class: "sx-rows sx-emp" }, e.map((x) => h("li", {}, h("button", { type: "button", onclick: (ev) => { ev.stopPropagation(); openWindow(`job-${x.slug}`, null); } },
        h("span", {}, x.name), h("b", {}, x.jobs.length))))));
  },
  // a school district's calendar: what's next, six deep
  calendarTall: (id = "kcs") => {
    const k = D(id); if (!k?.events?.length) return null;
    const t = new Date().toISOString().slice(0, 10), next = k.events.filter((e) => e.date >= t).slice(0, 6);
    return h("div", { class: "tile-body" }, head("school", k.color, k.name),
      h("ul", { class: "sx-rows sx-cal" }, next.map((e) => h("li", {}, h("b", {}, short(new Date(`${e.date}T12:00`))), h("span", {}, e.title)))));
  },
  // food help in Kannapolis: the places and their hours
  foodTall: () => {
    const f = D("food"); const k = (f?.kannapolis || []).filter((p) => p.locations?.some((l) => l.hours));
    if (!k.length) return null;
    return h("div", { class: "tile-body" }, head("food", "var(--icon-8)", "Food help in Kannapolis"),
      h("ul", { class: "sx-rows sx-food" }, k.slice(0, 6).map((p) => h("li", {}, h("b", {}, p.name), h("small", {}, p.locations.find((l) => l.hours).hours)))));
  },
  // trash and recycling: what goes out, and the holiday changes in the next two weeks
  pickupsTall: () => {
    const w = D("waste"); if (!w) return null;
    const t = new Date(); t.setHours(0, 0, 0, 0); const soon = (d) => { const x = new Date(`${d}T12:00`); return x >= t && x - t < 14 * 864e5; };
    const changes = [...(w.delay_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: pickups run a day late`]),
      ...(w.yard_holidays || []).filter((x) => soon(x.date)).map((x) => [x.date, `${x.name}: no yard waste`])].sort();
    const leaf = w.leaf_season && ymd(t) >= w.leaf_season.start && ymd(t) <= w.leaf_season.end ? `Loose-leaf season, through ${short(new Date(`${w.leaf_season.end}T12:00`))}` : null;
    return h("div", { class: "tile-body" }, head("trash", "#1f8a8a", "Trash & recycling"),
      changes.length ? h("div", { class: "mini-head" }, "Holiday changes") : null,
      h("ul", { class: "sx-rows sx-cal" }, changes.map(([d, txt]) => h("li", {}, h("b", {}, short(new Date(`${d}T12:00`))), h("span", {}, txt)))),
      h("div", { class: "mini-head" }, "What goes out"),
      h("ul", { class: "sx-rows sx-food" }, (w.services || []).slice(0, 4).map((x) => h("li", {}, h("b", {}, `${x.emoji || ""} ${x.short_name || x.name}`), h("small", {}, x.short || x.every || "")))),
      leaf ? h("p", { class: "tile-meta" }, "🍂 ", leaf) : null);
  },
  // open now, or when: every place in a list, open ones first; a tap opens that place
  openNowTall: (ids, title, icon, color) => {
    const rows = ids.map((id) => [id, D(id)]).filter(([, s]) => s?.hours).map(([id, s]) => { let o = null; try { o = shopOpen(s); } catch { /* no hours today */ } return [id, s, o]; })
      .filter(([, , o]) => o).sort((a, b) => (b[2].open ? 1 : 0) - (a[2].open ? 1 : 0));
    if (!rows.length) return null;
    const anyOpen = rows.some(([, , o]) => o.open);
    return h("div", { class: "tile-body" }, head(icon, color, anyOpen ? title : "Hours today"),
      h("ul", { class: "sx-rows sx-now" }, rows.slice(0, 8).map(([id, s, o]) => h("li", {}, opener(id, h("span", { class: `sx-dot${o.open ? " on" : ""}`, "aria-hidden": "true" }), h("span", {}, h("b", {}, s.short || s.name), h("small", {}, o.label)))))));
  },
  // tonight's sky, in order: sunset, dark, the planets, the next space station pass
  skyTall: () => {
    const k = D("sky"); if (!k) return null;
    const pass = k.passes?.[0];
    const rows = [["🌇", "Sunset", hm(k.sunset)], ["🌌", "Dark", hm(k.dark)], ["🌕", k.moon.phase, `${k.moon.lit} lit`],
      ...(k.evening_planets || []).map((p) => ["🪐", `${p.name}, evening`, p.dir]), ...(k.morning_planets || []).slice(0, 2).map((p) => ["✨", `${p.name}, before dawn`, p.dir]),
      pass ? ["🛰️", "Space Station", `${short(new Date(pass.start))}, ${new Date(pass.start).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`] : null].filter(Boolean);
    return h("div", { class: "tile-body sx-night" }, head("moon", "var(--icon-6)", "Tonight's sky"),
      h("ul", { class: "sx-rows sx-sky" }, rows.slice(0, 7).map(([e, a, b]) => h("li", {}, h("span", { "aria-hidden": "true" }, e), h("b", {}, a), h("small", {}, b)))));
  },
  // out and about: the week's events, then the Cannon Ballers' next home games
  playTall: () => {
    const ev = D("events") ? upcomingEvents(D("events")).filter((e) => e._next - new Date() < 7 * 864e5).slice(0, 4) : [];
    const today = ymd(new Date()), games = (D("baseball")?.games || []).filter((g) => g.home && g.date >= today).slice(0, 3);
    return h("div", { class: "tile-body" }, head("star", "#2e7dd1", "Out and about"),
      ev.length ? h("div", { class: "mini-head" }, "This week") : null,
      h("ul", { class: "sx-rows sx-cal" }, ev.map((e) => h("li", {}, h("b", {}, e._onNow ? "On now" : short(e._next)), opener("events", h("span", {}, evTitle(e)))))),
      games.length ? h("div", { class: "mini-head" }, "Cannon Ballers at home") : null,
      h("ul", { class: "sx-rows sx-cal" }, games.map((g) => h("li", {}, h("b", {}, short(new Date(`${g.date}T12:00`))), opener("baseball", h("span", {}, `vs ${D("baseball").teams?.[g.opp] || g.opp}${g.time ? `, ${hm(g.time)}` : ""}`))))));
  },
  // Hall of Famers from right around here, and the next Hall of Fame birthday
  madeTall: () => {
    const N = D("ncmhof"); if (!N?.inductees) return null;
    const near = nearby(N).slice(0, 6), b = birthdays(N)[0];
    return h("div", { class: "tile-body" }, head("trophy", N.color, "From right around here"),
      h("ul", { class: "sx-rows sx-food" }, near.map((r) => h("li", {}, h("b", {}, r.p.name), h("small", {}, `${r.x.town}${r.p.year ? ` · inducted ${r.p.year}` : ""}`)))),
      b ? h("p", { class: "tile-meta sx-bd" }, "🎂 ", b.days ? `Next Hall of Fame birthday: ${b.name}, ${short(b.on)}` : `Happy birthday, ${b.name}`) : null);
  },
  // Hometown: its own widgets, each with one live line, a tap to each (the Hall of Fame has its own tile beside it)
  hometownTall: () => {
    const al = D("marlowe")?.album, k = D("ktown")?.episodes?.[0], r = D("romanda"), m = D("made");
    const rows = [
      ["marlowe", "Kameron Marlowe", al?.date ? `New album ${short(new Date(`${al.date}T12:00`))}` : D("marlowe") ? "Country singer from Kannapolis" : null],
      ["clinton", "George Clinton", D("clinton")?.tagline],
      ["joedavis", "The Joe Davis Band", D("joedavis")?.tagline],
      ["ktown", "K-Town Connection", k ? `Ep. ${k.ep}: ${k.title}` : null],
      ["romanda", r?.name || "RomanDA Photography", r?.photographer ? `Photographs by ${r.photographer}` : null],
      ["made", "Made in Kannapolis", m?.name || null],
    ].filter(([id, , sub]) => D(id) && sub !== undefined);
    return h("div", { class: "tile-body" }, head("star", "#a0522d", "From Kannapolis"),
      h("ul", { class: "sx-rows sx-now" }, rows.map(([id, name, sub]) => h("li", {}, opener(id, h("span", {}, h("b", {}, name), sub ? h("small", {}, sub) : null))))));
  },
  // The front page, small: the News tab's newspaper in a tile (nameplate, the lead with its picture, the next headlines)
  frontTile: (size = "l") => {
    const { lead, rest } = frontPicks(); if (!lead) return null;
    fpFonts();
    const n = size === "tall" ? 1 : size === "m" ? 0 : 2; // as many as fit whole
    const outlet = (s) => s.links.map((l) => l.outlet).slice(0, 2).join(" · ");
    return h("div", { class: `tile-body fp fp-tile fp-tile-${size}` },
      h("div", { class: "fp-tile-mast" }, h("span", { class: "fp-tile-name" }, "Kannapolis Talk"),
        h("span", { class: "fp-tile-date" }, new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }))),
      h("div", { class: "fp-tile-lead" },
        lead.image && size !== "m" ? h("div", { class: "fp-tile-pic" }, facePic(lead.image, lead.focus)) : null,
        h("div", {}, lead.topic ? h("div", { class: "fp-kicker" }, lead.topic) : null,
          h("h3", { class: "fp-tile-hed" }, extA(lead, lead.title)),
          size === "l" && lead.dek ? h("p", { class: "fp-tile-dek" }, lead.dek) : null,
          h("p", { class: "fp-tile-src" }, outlet(lead)))),
      n ? h("ul", { class: "fp-tile-more" }, rest.slice(0, n).map((s) => h("li", {}, extA(s, s.title), h("small", {}, outlet(s))))) : null);
  },
  // Fun: a menu of things to do and play, each with its newest or next, a tap to each
  funTall: () => {
    const today = ymd(new Date()), al = D("marlowe")?.album, kt = D("ktown")?.episodes?.[0]; // the Entertainment tab's own (the puzzles are News's; KTV has its own tile beside it)
    const home = (D("baseball")?.games || []).find((g) => g.home && g.date >= today), adult = D("gem")?.prices?.find((p) => /adult/i.test(p.who));
    const rows = [
      ["gem", "🎬", "The Gem Theatre", adult ? `Movies, ${adult.price} for adults` : D("gem")?.tagline],
      ["baseball", "⚾", "Cannon Ballers", home ? `Next home game ${short(new Date(`${home.date}T12:00`))}` : null],
      ["marlowe", "🎸", "Kameron Marlowe", al?.date ? `New album ${short(new Date(`${al.date}T12:00`))}` : "Country singer from Kannapolis"],
      ["ncmhof", "🎵", "NC Music Hall of Fame", "Right here in Kannapolis, free to visit"],
      ["pickleball", "🏓", D("pickleball")?.name || "Pickleball", D("pickleball")?.kind],
      ["ktown", "🎙️", "K-Town Connection", kt ? `Ep. ${kt.ep}: ${kt.title.split(" | ")[0]}` : null],
    ].filter(([id]) => D(id));
    return h("div", { class: "tile-body" }, head("star", "#2e7dd1", "Things to do"),
      h("ul", { class: "sx-rows sx-now" }, rows.map(([id, e, name, sub]) => h("li", {}, opener(id, h("span", { class: "sx-emoji", "aria-hidden": "true" }, e), h("span", {}, h("b", {}, name), sub ? h("small", {}, sub) : null))))));
  },
  // A glance tile (Dec. 23, 2026: "less information per tile, leaving all the info on the accompanying page/card"):
  // its name, one fact, a few words, at most one action; everything else is in the window it opens
  // (a phone number as the fact gets gl-phone: it never breaks across lines)
  // viz: one small picture of the fact (VIZ below: a sparkline, a ring, bars, steps, the day), under the fact or, a
  // ring, beside it; tone: "ok" | "warn" | "bad" colors the fact (Traffic)
  // hero: the picture first (Dec. 23, 2026: "do all three and let me see"): a sparkline the tile's whole width under
  // the number, a big ring with `inside` (the number) in its middle, a calendar page
  // beside: the words go to the right of a round picture in place of a big line (Dec. 26, 2026, the News radar:
  // "put descriptive text to right of radar and make radar bigger")
  glance: ({ icon, color, title, big, label, action, opens = "", viz = null, tone = null, hero = false, inside = null, beside = false }) => h("div", { class: `tile-body gl${viz ? ` gl-has-${viz.dataset.viz}` : ""}${hero ? " gl-hero" : ""}${beside ? " gl-beside" : ""}`, style: `--gc:${color}` }, head(icon, color, title),
    beside && viz ? h("div", { class: "gl-ringrow" }, viz, label ? h("span", { class: "gl-label" }, capFirst(label)) : null)
    : hero && inside != null && viz ? h("div", { class: "gl-ringhero" }, viz, h("b", { class: "gl-in-ring" }, inside), big ? h("b", { class: "gl-big" }, big) : null)
    : ["ring", "moon", "dome", "sun", "radar"].includes(viz?.dataset.viz) ? h("div", { class: "gl-ringrow" }, viz, big ? h("b", { class: "gl-big" }, big) : null)
      : [big ? h("b", { class: `gl-big${/^\d{3}-\d{3}-\d{4}$/.test(big) ? " gl-phone" : ""}${tone ? ` gl-${tone}` : ""}` }, big) : null, viz],
    label && !(beside && viz) ? h("span", { class: "gl-label" }, capFirst(label)) : null,
    action ? h("a", { class: "gl-act", href: action.href, ...(action.href.startsWith("http") ? { target: "_blank", rel: "noopener" } : {}), onclick: (e) => { e.stopPropagation(); trackGlance(opens, action.label); } }, action.label) : null),
  // A crash or full closure, all of it in one big tile (Dec. 23, 2026): what and where, since when, NCDOT's own
  // words, the lit sign nearest it, the nearest camera's latest frame (DriveNC, refreshed each minute like the window's)
  roadAlert: ({ e, inc, sign, cam, now, more = 0 }) => {
    const what = e.full_closure && e.kind !== "roadwork" ? "All lanes closed" : subtypeLabel(e);
    const img = cam ? h("img", { src: `${cam.cam.img}?t=${Math.floor(Date.now() / 60e3)}`, alt: `NCDOT camera, ${cameraLabel(cam.cam)}`, loading: "lazy", decoding: "async", width: 1280, height: 720 }) : null;
    if (img) { const t = setInterval(() => { if (!img.isConnected) return clearInterval(t); img.src = `${cam.cam.img}?t=${Math.floor(Date.now() / 60e3)}`; }, 60e3); }
    // what else NCDOT says about it, each only when NCDOT fills it in (Dec. 23, 2026: "use remaining room for more
    // relevant information")
    const at = (iso) => { const d = iso ? new Date(iso) : null; return d && !isNaN(d) ? d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : ""; };
    const desc = (e.description || "").toLowerCase();
    const facts = [
      at(e.start) && ["Started", at(e.start)],
      e.lanes && !desc.includes(e.lanes.toLowerCase()) && ["Lanes", e.lanes],
      e.severity && ["Severity", e.severity],
      e.detour_how?.length && ["Detour", e.detour_how[0]],
      more > 0 && ["Signs", `${more} more lit nearby`],
      at(e.updated || inc.fetched) && ["NCDOT update", at(e.updated || inc.fetched)],
    ].filter(Boolean);
    const factList = facts.length ? h("dl", { class: "gl-alert-facts" }, facts.map(([k, v]) => h("div", {}, h("dt", {}, k), h("dd", {}, v)))) : null;
    const left = sign || factList ? h("div", { class: "gl-alert-col" },
      sign ? h("figure", { class: "gl-alert-fig" }, h("span", { class: "gl-viz gl-sign", "data-viz": "sign" }, ledSign(sign)), h("figcaption", {}, `Sign · ${cameraLabel(sign)}`)) : null, factList) : null;
    return h("div", { class: "tile-body gl gl-alert" },
      head("cone", "#e07b24", "Heads up!", h("span", { class: "gl-alert-when" }, timeLabel(e, now))),
      h("b", { class: "gl-alert-what" }, what, h("span", {}, ` · ${[roadLabel(e), place(e)].filter(Boolean).join(", ")}`)),
      e.description ? h("p", { class: "gl-alert-desc" }, e.description) : null,
      h("div", { class: `gl-alert-media${left && img ? " two" : ""}` }, left,
        img ? h("figure", { class: "gl-alert-fig" }, h("div", { class: "gl-alert-cam" }, img), h("figcaption", {}, `Camera · ${cameraLabel(cam.cam)}`)) : null),
      h("span", { class: "gl-label" }, "From NCDOT's DriveNC · tap for the map and every camera"));
  },
  // the water's one fact, in the words and source the City Water & Sewer tile uses (its badge)
  waterGlance: () => {
    const ws = D("watersewer"); if (!ws) return null;
    let big = null, label = null;
    try { const b = qualityBadges(ws, { compact: true, one: true }), first = b.querySelector(".wsw-badge"); big = first?.querySelector("b")?.textContent; label = first?.querySelector("small")?.textContent; } catch { /* the window has it */ }
    // the billing vendor's cyberattack, while it lasts (Dec. 28, 2026: "maybe the tile should reflect the new issue")
    if (BILLING_INCIDENT.active) return SHAPED.glance({ opens: "water", icon: "waves", color: "#2a78d6", title: "Water & sewer", big: "Billing cyberattack",
      label: "At CSG, the City's billing vendor", action: { href: "https://billpay.kannapolisnc.gov/app/login.jsp", label: "Pay online" } });
    return SHAPED.glance({ opens: "water", icon: "waves", color: "#2a78d6", title: "Water & sewer", big, label, action: { href: `tel:${ws.phone.replace(/\D/g, "")}`, label: "Report 24/7" } }); // short enough for a phone's half-width tile
  },
  // A tall list (Dec. 23, 2026: "mix in some new tall tiles to bring the design home"): a title, rows (a colored
  // dot, a name with a line under it, a value, a bar for its share), a line at the foot. Rows slide in as it scrolls
  // into view, like the other pictures.
  listTall: ({ icon, color, title, rows, label = null, opens = "" }) => h("div", { class: "tile-body gl gl-tall", style: `--gc:${color}`, "data-opens": opens },
    head(icon, color, title),
    h("ol", { class: "gl-viz gl-list", "data-viz": "list" }, rows.map((r) => h("li", { class: r.mine ? "mine" : null },
      r.dot ? h("i", { class: "gl-list-dot", style: `background:${r.dot}` }) : null,
      h("span", { class: "gl-list-l" }, r.l, r.sub ? h("small", {}, r.sub) : null),
      h("b", { class: "gl-list-v" }, r.v),
      r.bar != null ? h("span", { class: "gl-list-bar" }, h("i", { style: `width:${(Math.max(0.03, r.bar) * 100).toFixed(1)}%` })) : null))),
    label ? h("span", { class: "gl-label" }, capFirst(label)) : null),
  // trains: the next six, both ways
  trainTall: () => {
    const tr = D("train"); if (!tr) return null;
    const next = nextTrains(tr, { n: 6 });
    return next.length ? h("div", { class: "tile-body" }, head("train", "var(--icon-1)", "NC By Train"),
      h("ul", { class: "sx-rows" }, next.map((t) => trainRow(tr, t, { compact: true })))) : null;
  },
};

