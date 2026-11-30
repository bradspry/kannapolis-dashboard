// Local Headlines: Kannapolis stories from local TV stations, the Salisbury Post and the Charlotte Business Journal,
// found by a Google Alert and picked by fixed rules (etl/build_alerts.py): approved outlets only, about Kannapolis,
// the same story from several outlets shown once.
import { h, fill } from "../ui.js";

const day = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const longDay = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const COLOR = "#c2410c";
const outlets = (s, cls = "al-outlets") => h("span", { class: cls }, s.links.map((l) => h("a", { href: l.url, target: "_blank", rel: "noopener", class: "al-outlet" }, l.outlet)));

export function alertsTile(a, size, head) {
  const hd = head("news", COLOR, "Local Headlines");
  const n = { s: 2, m: 4, l: 6, xl: 10 }[size] || 4;
  return h("div", { class: "tile-body" }, hd,
    h("ul", { class: `news-mini al-mini ${size === "xl" ? "cols-2" : ""}`, role: "list" }, a.stories.slice(0, n).map((s) => h("li", {},
      h("span", { class: "mini-date" }, day(s.date)),
      h("div", {}, h("span", { class: "news-mini-title" }, s.title), size !== "s" ? h("small", { class: "al-mini-src" }, s.links.map((l) => l.outlet).join(" · ")) : null)))));
}

export function renderAlerts(a) {
  fill(document.getElementById("alerts-body"),
    h("ul", { class: "news-list", role: "list" }, a.stories.map((s) => h("li", { class: "news-item" },
      h("div", { class: "news-meta" }, h("time", { datetime: s.date }, longDay(s.date)), outlets(s)),
      h("h3", { class: "news-title" }, h("a", { href: s.links[0].url, target: "_blank", rel: "noopener" }, s.title)),
      s.excerpt ? h("p", { class: "news-snippet" }, s.excerpt, "…") : null))),
    h("p", { class: "note" }, `Kannapolis stories from ${a.outlets.join(", ").replace(/, ([^,]*)$/, " and $1")}, from the last ${a.days} days. `,
      "Found by a Google Alert for \"Kannapolis\" and picked automatically by fixed rules, not by an editor: only these outlets; ",
      "Kannapolis in the headline or a Kannapolis dateline; the same story from several outlets shown once, with each outlet linked. ",
      "Excerpts are Google's. Some outlets need a subscription."));
}
