// Kannapolis Unemployment (Jobs tab; Brad, Dec. 7, 2026): the city's own monthly figures from the Bureau of Labor
// Statistics' Local Area Unemployment Statistics (etl/build_unemployment.py), beside Cabarrus and Rowan counties,
// North Carolina and the U.S., all not seasonally adjusted, so a month is best compared with the same month a year before.
import * as Plot from "@observablehq/plot";
import { h, fill, plotBase, dataTable, legend } from "../ui.js";
import { tokens } from "../theme.js";

export const UNEMP_COLOR = "#3f7cc4";
const ext = (href, label) => h("a", { href, target: "_blank", rel: "noopener" }, label);
const at = (m) => new Date(`${m}-15T12:00`);
const monthName = (m, opts = { month: "long" }) => at(m).toLocaleDateString("en-US", opts);
const n0 = (v) => (v == null ? "—" : v.toLocaleString("en-US"));
const areaColors = () => { const t = tokens(); return [t.series[0], t.series[1], t.series[2], t.series[3], t.muted]; };

const rateOf = (a, m) => a.rates.find((r) => r.month === m)?.rate;
const city = (d) => d.areas[0];

/** "0.2 points lower than last October" (or higher, or the same). */
/** When the year before has no figures (the BLS published none for October 2025), the year before that, saying so. */
export function yearChange(d, { short = false } = {}) {
  const now = rateOf(city(d), d.latest);
  const back = [1, 2].map((n) => `${+d.latest.slice(0, 4) - n}${d.latest.slice(4)}`);
  const m = back.find((x) => rateOf(city(d), x) != null), then = m && rateOf(city(d), m);
  if (now == null || then == null) return null;
  const diff = Math.round((now - then) * 10) / 10, when = `${monthName(m)} ${m.slice(0, 4)}`;
  if (short) return diff === 0 ? `Same as ${monthName(m, { month: "short" })} ${m.slice(0, 4)}` : `${Math.abs(diff).toFixed(1)} ${diff < 0 ? "lower" : "higher"} than ${monthName(m, { month: "short" })} ${m.slice(0, 4)}`;
  const gap = m !== back[0] ? `No ${monthName(back[0])} ${back[0].slice(0, 4)} figures were published. ` : "";
  return gap + (diff === 0 ? `Same as ${when} (${then}%)` : `${Math.abs(diff).toFixed(1)} points ${diff < 0 ? "lower" : "higher"} than ${when} (${then}%)`);
}

/** The headline: "3.4%" and the month. */
function big(d) {
  return h("div", { class: "ue-big" }, h("b", {}, `${rateOf(city(d), d.latest)}%`),
    h("small", {}, `${monthName(d.latest)} ${d.latest.slice(0, 4)}${d.preliminary ? " · preliminary" : ""}`));
}

/** The other areas for the same month, each with its color key. */
function compare(d) {
  const c = areaColors();
  return h("ul", { class: "ue-rows", role: "list" }, d.areas.slice(1).map((a, i) => h("li", {},
    h("i", { class: "hm-key", style: { background: c[i + 1] }, "aria-hidden": "true" }), h("span", {}, a.name), h("b", {}, rateOf(a, d.latest) != null ? `${rateOf(a, d.latest)}%` : "—"))));
}

function chart(d, width, height, { mini = false } = {}) {
  const t = tokens(), c = areaColors();
  const names = d.areas.map((a) => a.name);
  const months = mini ? 24 : 999;
  const data = d.areas.flatMap((a) => a.rates.slice(-months).map((r) => ({ area: a.name, x: at(r.month), month: r.month, v: r.rate })));
  const lines = mini ? data.filter((r) => r.area === "Kannapolis" || r.area === "North Carolina") : data;
  return Plot.plot({
    ...plotBase(width, { height, marginLeft: mini ? 30 : 36, marginRight: 10, marginTop: 8, marginBottom: mini ? 20 : 28 }),
    x: { label: null, type: "utc", ticks: mini ? 4 : 6, tickFormat: (v) => v.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }) },
    y: { label: null, ticks: mini ? 3 : 5, grid: false, tickFormat: (v) => `${v}%`, domain: [0, Math.ceil(Math.max(...data.map((r) => r.v)) + 0.5)] },
    color: { domain: names, range: c },
    marks: [
      Plot.gridY({ stroke: t.grid, strokeOpacity: 1, ticks: mini ? 3 : 5 }),
      Plot.ruleY([0], { stroke: t.baseline }),
      Plot.lineY(lines, { x: "x", y: "v", stroke: "area", strokeWidth: (r) => (r.area === "Kannapolis" ? 2.5 : 1.6),
        strokeDasharray: (r) => (r.area === "United States" ? "5 4" : null), z: "area" }),
      Plot.dot(lines.filter((r, j, a) => !a[j + 1] || a[j + 1].area !== r.area), { x: "x", y: "v", fill: "area", r: 3.5, stroke: t.surface, strokeWidth: 1.5 }),
      mini ? null : Plot.ruleX(data, Plot.pointerX({ x: "x", stroke: t.baseline })),
      mini ? null : Plot.tip(data, Plot.pointer({ x: "x", y: "v", title: (r) => `${r.area}, ${monthName(r.month, { month: "short", year: "numeric" })}\n${r.v}%` })),
    ],
  });
}

/** The chart fills what's left of the tile once it's on the page. */
function miniChart(d, ht) {
  const box = h("div", { class: "ue-mini" });
  const draw = (tries) => (box.isConnected ? fill(box, chart(d, box.clientWidth || 300, box.clientHeight >= 70 ? Math.min(ht, box.clientHeight - 2) : ht, { mini: true }))
    : tries && requestAnimationFrame(() => draw(tries - 1)));
  requestAnimationFrame(() => draw(120));
  return box;
}

export function unemploymentTile(d, size, head) {
  const top = head("chart", UNEMP_COLOR, "Unemployment");
  const change = yearChange(d, { short: size === "s" });
  const lead = h("div", {}, h("div", { class: "bb-next-label" }, "Kannapolis unemployment"), big(d), change ? h("p", { class: "tile-meta" }, change) : null);
  if (size === "s") return h("div", { class: "tile-body ue-tile" }, top, lead);
  if (size === "m") return h("div", { class: "tile-body ue-tile" }, top, h("div", { class: "tile-split top" }, lead, compare(d)));
  const c = areaColors();
  return h("div", { class: "tile-body ue-tile" }, top, h("div", { class: "tile-split top" }, lead, compare(d)),
    h("div", { class: "mini-head" }, "Two years: ", h("i", { class: "hm-key", style: { background: c[0] } }), " Kannapolis ", h("i", { class: "hm-key", style: { background: c[3] } }), " North Carolina"),
    miniChart(d, 420));
}

export function renderUnemployment(d) {
  const root = document.getElementById("unemployment-body");
  const c = areaColors(), k = d.counts || {};
  const box = h("div", { class: "chart" });
  const months = city(d).rates.map((r) => r.month).reverse();
  fill(root,
    h("section", { class: "card ue-hero" },
      h("div", { class: "ue-hero-grid" },
        h("div", {}, h("div", { class: "bb-next-label" }, "Kannapolis unemployment rate"), big(d), yearChange(d) ? h("p", { class: "tile-meta" }, yearChange(d)) : null),
        h("div", { class: "ue-counts" },
          h("div", {}, h("b", {}, n0(k.unemployed)), h("small", {}, "looking for work")),
          h("div", {}, h("b", {}, n0(k.employed)), h("small", {}, "working")),
          h("div", {}, h("b", {}, n0(k.labor_force)), h("small", {}, "in the labor force"))),
        h("div", {}, h("div", { class: "mini-head" }, `${monthName(d.latest)} elsewhere`), compare(d)))),
    h("figure", { class: "card" }, h("figcaption", {}, h("h3", {}, "Unemployment rate by month"),
      h("p", { class: "sub" }, "Not seasonally adjusted: rates rise and fall with the seasons (school years, holidays, harvests), so compare a month with the same month a year before. The dashed line is the U.S.")),
      box, legend(d.areas.map((a, i) => ({ label: a.name, color: c[i], line: true })))),
    dataTable([{ key: "month", label: "Month", format: (m) => monthName(m, { month: "short", year: "numeric" }) },
      ...d.areas.map((a) => ({ key: a.id, label: a.name.replace(" County", ""), num: true, format: (v) => (v == null ? "—" : `${v}%`) }))],
    months.map((m) => ({ month: m, ...Object.fromEntries(d.areas.map((a) => [a.id, rateOf(a, m)])) })), "Show every month"),
    h("p", { class: "note" }, "From the U.S. Bureau of Labor Statistics' ", ext(d.source, "Local Area Unemployment Statistics"),
      ", which publishes cities of 25,000 or more on their own: Kannapolis's figures are the city's, not the county's. Kannapolis is in both Cabarrus and Rowan counties. Someone is unemployed if they had no job, were available to work and looked for work in the past four weeks. Figures run about two months behind; the newest month is preliminary and revised the next. Read daily."));
  requestAnimationFrame(() => fill(box, chart(d, box.clientWidth || 640, 280)));
}
