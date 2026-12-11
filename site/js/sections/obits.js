// Obituaries: the newest posted by Kannapolis' funeral homes, and the services coming up (etl/build_obits.py).
// Quiet on purpose: no motion, no colors beyond the muted header. Each name links to the funeral home's page, where
// the full obituary, the guestbook and flowers are; nothing here is written about anyone beyond what the home posted.
import { h, fill } from "../ui.js";

export const OBIT_COLOR = "#6b6f7a";
const at = (s) => new Date(`${s}T12:00`);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const short = (s) => at(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const long = (s) => at(s).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
const weekday = (s) => at(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const homeName = (o, d) => o.home_name || (d.homes || []).find((x) => x.id === o.home)?.name || ""; // home_name: a Kannapolis-roots obituary's own home

/** A Kannapolis person: Kannapolis roots, or a local obituary the build tied to Kannapolis (town, or a line such as "at her
 *  home in Kannapolis"). Listed first; everyone else is kept (Brad, Dec. 9, 2026: Kannapolis first, everyone kept). */
export const isKannapolis = (o) => !!(o.roots || o.kannapolis || o.town === "Kannapolis");
/** Kannapolis people first, then the rest; each newest first (the build's order). */
export const kannapolisFirst = (list) => [...list.filter(isKannapolis), ...list.filter((o) => !isKannapolis(o))];

/** "88 · Concord" */
const who = (o) => [o.age != null ? String(o.age) : null, o.town].filter(Boolean).join(" · ");

/** Services from today on, one entry per person per day (visitation, funeral and burial together), soonest first:
 *  [{ o, date, list: [service...] }]. */
export function upcoming(d, from = today()) {
  const days = [];
  for (const o of d.obits || []) for (const s of o.services || []) {
    if (s.date < from) continue;
    const g = days.find((x) => x.o === o && x.date === s.date);
    if (g) g.list.push(s); else days.push({ o, date: s.date, list: [s] });
  }
  return days.sort((a, b) => a.date.localeCompare(b.date) || (a.list[0].time || "").localeCompare(b.list[0].time || ""));
}
/** "Visitation 2:00 - 3:00 pm, Funeral Service 3:00 - 4:00 pm · Poplar Tent Presbyterian" */
const svcLine = (list) => {
  const places = [...new Set(list.map((s) => s.place).filter(Boolean))];
  return [list.map((s) => [s.kind, s.time?.replace(/^Starts at /i, "at ")].filter(Boolean).join(" ")).join(", "), places.join(" / ")].filter(Boolean).join(" · ");
};

const face = (o, cls = "ob-face") => (o.thumb || o.photo ? h("img", { class: cls, src: o.thumb || o.photo, alt: "", loading: "lazy" }) : h("span", { class: `${cls} ob-noface`, "aria-hidden": "true" }, "🕊"));

const row = (o) => h("li", { class: "ob-row" }, face(o),
  h("span", { class: "ob-text" }, ext(o.url, o.name, "ob-name"), h("small", {}, [who(o), `died ${short(o.died)}`].filter(Boolean).join(" · "))));

export function obitsTile(d, size, head) {
  const n = { s: 2, m: 3, l: 6, xl: 9 }[size] || 3;
  const next = upcoming(d).slice(0, size === "xl" ? 4 : size === "l" ? 3 : 0);
  const nameShort = (o) => o.name.replace(/\s+"[^"]+"/, "").split(" ").filter((w, i, a) => i === 0 || i === a.length - 1).join(" ").replace(/,$/, "");
  return h("div", { class: "tile-body ob-tile" }, head("flower", OBIT_COLOR, "Obituaries"),
    h("p", { class: "tile-meta" }, "From Kannapolis' funeral homes"),
    h("ul", { class: `ob-list ${size}`, role: "list" }, kannapolisFirst(d.obits || []).slice(0, n).map(row)),
    next.length ? [h("div", { class: "mini-head" }, "Services coming up"),
      h("ul", { class: "mini-list ob-svc", role: "list" }, next.map(({ o, date, list }) => h("li", {}, h("span", { class: "mini-date" }, weekday(date)),
        h("span", {}, ext(o.url, nameShort(o)), h("small", { class: "nt-sub" }, svcLine(list))))))] : null);
}

let only = false; // the window's All / Kannapolis chips

/** Recent obituaries, Kannapolis people first, with All / Kannapolis chips (Kannapolis: only them). */
function recentSection(d, card) {
  const list = h("ul", { class: "ob-cards", role: "list" });
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Show obituaries" });
  const all = kannapolisFirst(d.obits || []), mine = all.filter(isKannapolis);
  const draw = () => {
    chips.replaceChildren(...[[false, `All (${all.length})`], [true, `Kannapolis (${mine.length})`]].map(([v, label]) =>
      h("button", { class: "chip", type: "button", "aria-pressed": String(only === v), onclick: () => { only = v; draw(); } }, label)));
    list.replaceChildren(...(only ? mine : all).map(card));
  };
  draw();
  return h("section", { class: "card" }, h("div", { class: "ob-recent-head" }, h("h3", {}, "Recent obituaries"), chips), list);
}

/** The label over a local obituary's quoted line, from what the line says (Brad, Dec. 10, 2026: "born and raised in
 *  Kannapolis" isn't just a Kannapolis life): born here first, then raised here, then the rest (school, church, the mills, work). */
const lifeLabel = (line) => /\bborn(,? and (raised|reared))? in Kannapolis\b|\bKannapolis native\b|\bnative of Kannapolis\b/i.test(line) ? "Kannapolis native"
  : /\b(raised|reared|grew up) in Kannapolis\b/i.test(line) ? "Grew up in Kannapolis" : "Kannapolis life"; // only when the line ties it to Kannapolis ("born in Salisbury, she moved to Kannapolis" stays a life)

export function renderObits(d) {
  const next = upcoming(d);
  const card = (o) => h("li", { class: "ob-card" }, face(o, "ob-photo"),
    h("div", {}, h("b", {}, ext(o.url, o.name)),
      h("p", { class: "ob-dates" }, o.born ? `${long(o.born)} – ${long(o.died)}` : `Died ${long(o.died)}`),
      h("p", { class: "tile-meta" }, [o.age != null ? `${o.age}` : null, o.town, homeName(o, d)].filter(Boolean).join(" · ")),
      o.roots ? h("p", { class: "ob-roots" }, h("b", {}, o.tie === "family" ? "Kannapolis family: " : "Kannapolis roots: "), `“${o.roots}”`) : null, // family: a relative here (Brad, Dec. 11, 2026)
      !o.roots && o.life ? h("p", { class: "ob-roots" }, h("b", {}, `${lifeLabel(o.life)}: `), `“${o.life}”`) : null,
      (o.services || []).filter((s) => s.date >= today()).map((s) => h("p", { class: "ob-svc-line" }, `${s.kind}: ${weekday(s.date)}${s.time ? `, ${s.time}` : ""}${s.place ? ` · ${s.place}` : ""}`)),
      ext(o.url, "Read the obituary ↗", "ob-more")));
  fill(document.getElementById("obits-body"),
    next.length ? h("section", { class: "card" }, h("h3", {}, "Services coming up"),
      h("ul", { class: "mini-list ob-svc", role: "list" }, next.map(({ o, date, list }) => h("li", {}, h("span", { class: "mini-date" }, weekday(date)),
        h("span", {}, ext(o.url, o.name), h("small", { class: "nt-sub" }, svcLine(list))))))) : null,
    recentSection(d, card),
    h("section", { class: "card" }, h("h3", {}, "Kannapolis' funeral homes"),
      h("ul", { class: "ob-homes", role: "list" }, (d.homes || []).map((x) => h("li", {}, ext(x.site + x.obits, `${x.name} ↗`)))),
      h("p", { class: "tile-meta" }, "Obituaries are the funeral homes' own, as they post them; each name opens the full obituary, the guestbook and flowers on the home's site. ",
        "Whitley's and Lady's are read daily (deaths in the last 45 days, and any service still ahead). Clark's and Brown's sites turn away automated readers, so theirs are only linked here. ",
        "Obituaries marked Kannapolis roots are of people with ties here (lived, grew up or worked here, at Cannon Mills or Pillowtex, or went to A.L. Brown) from other funeral homes: Wilkinson's in Concord and Gordon's in Mt. Pleasant are checked daily, others come from a Google Alert or by hand. Kannapolis family marks one whose only tie is a relative here, named in the survivors. Each is the funeral home's own page, and the tie is quoted from the obituary. Kannapolis life quotes a local obituary's own line about a life here: born or raised here, a school, the mills, a church or work.")));
}
