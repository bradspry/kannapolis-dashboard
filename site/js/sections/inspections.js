// Restaurant Grades: Kannapolis' health inspections (etl/build_inspections.py), from North Carolina's public
// inspection lookup. The badge is drawn like the grade card posted by a restaurant's door: a white card, a big letter.
import { h, fill } from "../ui.js";

export const INSP_COLOR = "#2f7d5b";
const at = (s) => new Date(`${s}T12:00`);
const short = (s) => at(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const latest = (p) => p.inspections[0];
const fmt = (n) => (n == null ? "" : Number.isInteger(n) ? String(n) : n.toFixed(1));
const ago = (s) => Math.round((Date.now() - at(s)) / 864e5);

/** The grade card: "A" with its score under it. */
export const gradeCard = (x, cls = "") => h("span", { class: `ig-card ${x.grade ? `g-${x.grade}` : "g-none"} ${cls}`, "aria-label": x.grade ? `Grade ${x.grade}, ${fmt(x.score)}` : `Score ${fmt(x.score)}` },
  h("b", {}, x.grade || "–"), h("small", {}, fmt(x.score)));

const row = (p) => h("li", { class: "ig-row" }, gradeCard(latest(p)),
  h("span", { class: "ig-text" }, h("b", {}, p.name), h("small", {}, `${p.kind} · inspected ${short(latest(p).date)}`)));

export function inspectionsTile(d, size, head) {
  const recent = (d.places || []).filter((p) => ago(latest(p).date) <= 30);
  const n = 40; // newest first; the list shows as many whole rows as the tile has room for (style.css .ig-tile)
  const avg = recent.length ? recent.reduce((a, p) => a + (latest(p).score || 0), 0) / recent.length : null;
  // The inset: every place below an A at its last inspection, lowest score first (the window's list of the same).
  const places = d.places || [];
  const below = places.filter((p) => latest(p).grade && latest(p).grade !== "A").sort((a, b) => (latest(a).score || 0) - (latest(b).score || 0));
  const inset = h("aside", { class: `ig-inset${below.length ? "" : " ok"}` },
    h("h4", {}, "Below an A at their last inspection"),
    !below.length ? h("p", { class: "tile-meta" }, `None: all ${places.length} places earned an A.`)
      : size === "l" || size === "xl" ? h("ul", { class: "ig-list", role: "list" }, below.map(row))
      : h("p", { class: "ig-chips" }, below.map((p) => h("span", { class: `ig-chip g-${latest(p).grade}` }, h("b", {}, latest(p).grade), ` ${p.name} `, h("small", {}, fmt(latest(p).score))))));
  return h("div", { class: "tile-body ig-tile" }, head("clipboard", INSP_COLOR, "Restaurant Grades"),
    h("p", { class: "tile-meta" }, recent.length ? `${recent.length} inspected in the last 30 days · average ${avg.toFixed(1)}` : "Kannapolis health inspections"),
    h("div", { class: `ig-main ${size}` }, h("ul", { class: `ig-list ${size}`, role: "list" }, places.slice(0, n).map(row)), inset));
}

export function renderInspections(d) {
  const places = d.places || [];
  const now = new Date(), month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const monthName = now.toLocaleDateString("en-US", { month: "long" });
  const recent = places.filter((p) => p.inspections.some((x) => x.date.startsWith(month)));
  const belowA = places.filter((p) => latest(p).grade && latest(p).grade !== "A");
  const input = h("input", { type: "search", class: "ig-search", placeholder: "Find a restaurant…", "aria-label": "Find a restaurant" });
  const all = [...places].sort((a, b) => a.name.localeCompare(b.name));
  const tbody = h("tbody", {});
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    fill(tbody, ...all.filter((p) => !q || `${p.name} ${p.address}`.toLowerCase().includes(q)).map((p) => h("tr", {},
      h("td", {}, gradeCard(latest(p), "sm")),
      h("td", {}, h("b", {}, p.name), h("div", { class: "tile-meta" }, `${p.address} · ${p.kind}`)),
      h("td", { class: "ig-hist" }, h("span", {}, short(latest(p).date)),
        p.inspections.length > 1 ? h("small", {}, "before: ", p.inspections.slice(1, 4).map((x) => fmt(x.score)).join(", ")) : null))));
  };
  input.addEventListener("input", draw);
  draw();
  fill(document.getElementById("inspections-body"),
    h("section", { class: "card" }, h("h3", {}, `Inspected in ${monthName}`),
      recent.length ? h("ul", { class: "ig-list wide", role: "list" }, recent.map(row)) : h("p", { class: "tile-meta" }, `None yet in ${monthName}.`)),
    belowA.length ? h("section", { class: "card" }, h("h3", {}, "Below an A at their last inspection"),
      h("ul", { class: "ig-list wide", role: "list" }, belowA.map(row)),
      h("p", { class: "tile-meta" }, "A is 90 or more, B 80 to 89.5, C 70 to 79.5 (the lookup's grade ranges).")) : null,
    h("section", { class: "card" }, h("h3", {}, `Every Kannapolis restaurant (${places.length})`), input,
      h("table", { class: "ig-table" }, h("thead", {}, h("tr", {}, h("th", {}, "Grade"), h("th", {}, "Place"), h("th", {}, "Last inspected"))), tbody),
      h("p", { class: "tile-meta" }, "Restaurants, food stands, food trucks, push carts and meat markets in Kannapolis, with their latest scores and the ones before. From North Carolina's ",
        "public inspection lookup, for ", ext(d.sources?.Cabarrus || d.source, "Cabarrus County"), d.sources?.Rowan ? [" and ", ext(d.sources.Rowan, "Rowan County"), " (Kannapolis lies in both)"] : null,
        " (the Sanitation Inspection Ratings Lookup the Cabarrus Health Alliance links), read daily. The full reports, with each violation, open there: search the place's name.")));
}

/** A widget's own kitchen inspections (Dec. 30, 2026: "add inspections to other food and other establishments"): the
 *  places data/manual/inspection_links.json ties to it, each with its scores newest first, linked to Restaurant Grades.
 *  Added to the foot of its window by main.js; null when it has none. */
export function inspectionCard(widget, d) {
  const recs = (d?.widgets?.[widget] || []).map((r) => ({ ...r, p: (d.places || []).find((p) => p.id === r.id) })).filter((r) => r.p);
  if (!recs.length) return null;
  const md = (x) => new Date(`${x}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const sc = (n) => (n % 1 ? n.toFixed(1) : n.toFixed(0));
  const one = recs.length === 1;
  return h("section", { class: "card insp-card" }, h("h3", {}, "Kitchen inspections"),
    h("div", { class: one ? "" : "insp-grid" }, recs.map(({ p, label }) => h("div", {},
      one && !label ? null : h("div", { class: "mini-head" }, label || p.name),
      h("ul", { class: "gem-prices", role: "list" }, p.inspections.filter((x) => x.score).slice(0, one ? 6 : 3).map((x) =>
        h("li", {}, h("span", {}, md(x.date)), h("b", {}, `${x.grade ? `${x.grade} · ` : ""}${sc(x.score)}`))))))),
    h("p", { class: "tile-meta" }, `From North Carolina's public inspection lookup, as ${one ? `“${recs[0].p.name}, ${recs[0].p.address}”` : "the state lists them"}. A is 90 or more. Every Kannapolis restaurant: `,
      h("a", { href: "#inspections" }, "Restaurant Grades"), "."));
}
