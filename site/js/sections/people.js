import * as Plot from "@observablehq/plot";
import { card, dataTable, legend, plotBase, segmentedBars, h } from "../ui.js";
import { tokens } from "../theme.js";
import { openWindow } from "../os.js";
import { helpLinks } from "../tiles.js";
import { num, pct, usd, tickCompact, tickUsd, ordinal } from "../format.js";

const GEOS = ["Kannapolis", "Cabarrus County", "North Carolina", "United States"];

export function renderPeople(census, budget) {
  document.getElementById("people-sub").textContent =
    `American Community Survey ${census.release} estimates (${census.years})`;
  popGrowth(budget);
  ncRank(census);
  compare(census);
  composition("age", "Age", "Share of residents", census, "age");
  composition("race", "Race & ethnicity", "Share of residents; Hispanic or Latino of any race, other groups non-Hispanic", census, "race_ethnicity");
  composition("commute", "Getting to work", "How workers 16 and older usually commute", census, "commute");
  // Linked with the Commuting window (Dec. 7, 2026): how people get to work here, where they go there.
  document.getElementById("commute").append(h("button", { type: "button", class: "link-btn cm-link", onclick: () => openWindow("commuting") }, "Where they go: Kannapolis commuting, by town ›"));
  trend(census);
}

function popGrowth(budget) {
  const t = tokens();
  const rows = budget.debt_history.map((d) => ({ year: d.fiscal_year, population: d.population }));
  const first = rows[0], last = rows.at(-1);
  const growth = (100 * (last.population - first.population)) / first.population;
  const { body, fig } = card("pop-growth", {
    title: `Kannapolis grew ${growth.toFixed(0)}% in ten years`,
    sub: `Population rose from ${num(first.population)} in ${first.year} to ${num(last.population)} in ${last.year}.`,
    note: "Annual estimates as reported in the City's 2025 audited financial report (Table 14).",
  });
  const w = body.clientWidth || 600;
  body.append(Plot.plot({
    ...plotBase(w, { height: 240, marginLeft: 52 }),
    x: { label: null, tickFormat: "d", ticks: rows.map((r) => r.year).filter((y) => y % 2 === 1) },
    y: { label: null, grid: true, nice: true, tickFormat: tickCompact, ticks: 4 },
    marks: [
      Plot.gridY({ stroke: t.grid, strokeOpacity: 1, ticks: 4 }),
      Plot.lineY(rows, { x: "year", y: "population", stroke: t.series[0], strokeWidth: 2, curve: "monotone-x" }),
      Plot.dot([last], { x: "year", y: "population", fill: t.series[0], r: 4.5, stroke: t.surface, strokeWidth: 2 }),
      Plot.text([last], { x: "year", y: "population", text: (d) => num(d.population), dy: -14, fill: t.text, fontWeight: 600, textAnchor: "end" }),
      Plot.ruleX(rows, Plot.pointerX({ x: "year", stroke: t.baseline })),
      Plot.dot(rows, Plot.pointerX({ x: "year", y: "population", fill: t.series[0], r: 4.5, stroke: t.surface, strokeWidth: 2 })),
      Plot.tip(rows, Plot.pointerX({ x: "year", y: "population", title: (d) => `${d.year}\nPopulation: ${num(d.population)}` })),
    ],
  }));
  fig.append(dataTable([{ key: "year", label: "Year" }, { key: "population", label: "Population", num: true, format: num }], rows));
}

/** Where Kannapolis ranks in North Carolina by population (Dec. 30, 2026: "how the city ranks ... make it all work
 *  together" with People): the places just above and below, how far to the next spot, and our neighbors' places. */
function ncRank(census) {
  const fig = document.getElementById("nc-rank"), r = census.rank;
  if (!r) { fig.hidden = true; return; }
  fig.hidden = false;
  const t = tokens();
  const i = r.ladder.findIndex((x) => x.name === "Kannapolis"), up = r.ladder[i - 1], down = r.ladder[i + 1];
  const { body } = card("nc-rank", {
    title: `Kannapolis is North Carolina's ${ordinal(r.rank)} largest city`,
    sub: [up ? `${num(up.population - r.population)} people behind ${up.name}` : null, down ? `${num(r.population - down.population)} ahead of ${down.name}` : null].filter(Boolean).join(", ") + ".",
    note: `Population from the American Community Survey ${r.years} 5-year estimates, the same survey for every city, so they compare fairly. The City's own estimate (above) is a little different.`,
  });
  // our neighbors on the same list at the ladder's ends (Dec. 30, 2026: "tack those onto the ladder ends"), a gap row between
  const lo = r.ladder[0].rank, hi = r.ladder.at(-1).rank, near = r.nearby || [];
  const rows = [...near.filter((x) => x.rank < lo).sort((a, b) => a.rank - b.rank), ...r.ladder, ...near.filter((x) => x.rank > hi).sort((a, b) => a.rank - b.rank)];
  const max = Math.max(...rows.map((x) => x.population));
  const row = (x) => h("li", { "data-here": x.name === "Kannapolis" ? "1" : null, "data-near": near.some((n) => n.name === x.name) ? "1" : null },
    h("span", { class: "pp-rk" }, ordinal(x.rank)), h("span", { class: "pp-nm" }, x.name),
    h("span", { class: "pp-bar", "aria-hidden": "true" }, h("i", { style: { width: `${(100 * x.population) / max}%`, background: x.name === "Kannapolis" ? t.series[0] : t.grid } })),
    h("b", {}, num(x.population)));
  body.append(h("ol", { class: "pp-ladder", role: "list" }, rows.flatMap((x, k) => k && x.rank - rows[k - 1].rank > 1
    ? [h("li", { class: "pp-gap", "aria-hidden": "true" }, "⋯"), row(x)] : [row(x)])));
}

const METRICS = [
  { key: "median_household_income", label: "Median household income", fmt: usd, tick: tickUsd },
  { key: "median_home_value", label: "Median home value", fmt: usd, tick: tickUsd },
  { key: "median_gross_rent", label: "Median rent (monthly)", fmt: usd, tick: tickUsd },
  { key: "poverty_rate", label: "Living below poverty line", fmt: (v) => pct(v), tick: (v) => `${v}%` },
  { key: "bachelors_plus_pct", label: "Adults 25+ with a bachelor's degree", fmt: (v) => pct(v), tick: (v) => `${v}%` },
  { key: "owner_occupied_pct", label: "Homes that are owner-occupied", fmt: (v) => pct(v), tick: (v) => `${v}%` },
];

function compare(census) {
  const t = tokens();
  const { body, fig } = card("compare", {
    title: "How Kannapolis compares",
    sub: "Kannapolis (blue) next to the county, state and nation.",
  });
  const grid = h("div", { class: "compare-grid" });
  body.append(grid);
  const tableRows = [];
  for (const m of METRICS) {
    const rows = GEOS.map((g) => ({ geo: g, value: census.geographies[g]?.[m.key] })).filter((r) => r.value != null);
    const cell = h("div", {}, h("h4", {}, m.label));
    grid.append(cell);
    const w = Math.max(220, cell.clientWidth || 300);
    cell.append(Plot.plot({
      ...plotBase(w, { height: 4 * 30 + 10, marginLeft: 112, marginRight: 64, marginTop: 4, marginBottom: 4 }),
      x: { axis: null, domain: [0, Math.max(...rows.map((r) => r.value)) * 1.0] },
      y: { label: null, domain: GEOS, tickSize: 0, padding: 0.35 },
      marks: [
        Plot.barX(rows, { x: "value", y: "geo", fill: (d) => (d.geo === "Kannapolis" ? t.series[0] : t.mutedFill), rx2: 4 }),
        Plot.text(rows, { x: "value", y: "geo", text: (d) => m.fmt(d.value), dx: 6, textAnchor: "start",
          fill: (d) => (d.geo === "Kannapolis" ? t.text : t.text2), fontWeight: (d) => (d.geo === "Kannapolis" ? 600 : 400) }),
        Plot.ruleX([0], { stroke: t.baseline }),
      ],
    }));
    if (m.key === "poverty_rate") { const links = helpLinks("pp-help"); if (links) cell.append(links); }
    for (const r of rows) tableRows.push({ metric: m.label, geo: r.geo, value: m.fmt(r.value) });
  }
  const moe = census.city_moe || {};
  fig.append(h("p", { class: "note" },
    `Survey estimates have margins of error. For Kannapolis: household income ±${usd(moe.median_household_income)}, ` +
    `home value ±${usd(moe.median_home_value)}, rent ±${usd(moe.median_gross_rent)}. ${census.dollars_note}`));
  fig.append(dataTable([{ key: "metric", label: "Measure" }, { key: "geo", label: "Place" }, { key: "value", label: "Value", num: true }], tableRows));
}

function composition(id, title, sub, census, key) {
  const t = tokens();
  const { body, fig } = card(id, { title, sub });
  const cats = Object.keys(census.geographies.Kannapolis[key]);
  const colors = Object.fromEntries(cats.map((c, i) => [c, t.series[i]]));
  body.append(legend(cats.map((c) => ({ label: c, color: colors[c] }))));
  const geos = ["Kannapolis", "North Carolina"];
  body.append(segmentedBars(geos.map((g) => ({
    name: g,
    parts: cats.map((c) => ({ label: c, value: census.geographies[g][key][c], color: colors[c] })),
  }))));
  const people = census.geographies.Kannapolis[`${key}_people`]; // the Kannapolis share as people, where the data has it (commute)
  if (people) body.append(h("p", { class: "tile-meta" }, `In Kannapolis: ${cats.filter((c) => people[c] != null).map((c) => `${c.toLowerCase()}, about ${(Math.round(people[c] / 100) * 100).toLocaleString("en-US")}`).join("; ")}, of about ${(Math.round(census.geographies.Kannapolis.workers / 100) * 100).toLocaleString("en-US")} workers (survey estimates).`));
  fig.append(dataTable(
    [{ key: "cat", label: "Group" }, ...geos.map((g) => ({ key: g, label: g, num: true, format: (v) => pct(v) })),
      ...(people ? [{ key: "people", label: "Kannapolis people", num: true, format: num }] : [])],
    cats.map((c) => ({ cat: c, ...Object.fromEntries(geos.map((g) => [g, census.geographies[g][key][c]])), ...(people ? { people: people[c] } : {}) })),
  ));
}

function trend(census) {
  const fig = document.getElementById("census-trend");
  if (!census.trend?.length) { fig.hidden = true; return; }
  fig.hidden = false;
  const t = tokens();
  const rows = census.trend;
  const { body } = card("census-trend", {
    title: "Household income over time",
    sub: `Median household income across three non-overlapping survey periods (not inflation-adjusted).`,
  });
  body.append(Plot.plot({
    ...plotBase(body.clientWidth || 500, { height: 220 }),
    x: { label: null, domain: rows.map((r) => r.years), padding: 0.4 },
    y: { label: null, grid: true, tickFormat: tickUsd, ticks: 4 },
    marks: [
      Plot.gridY({ stroke: t.grid, strokeOpacity: 1, ticks: 4 }),
      Plot.barY(rows, { x: "years", y: "median_household_income", fill: t.series[0], ry2: 4, insetLeft: 8, insetRight: 8 }),
      Plot.text(rows, { x: "years", y: "median_household_income", text: (d) => usd(d.median_household_income), dy: -10, fill: t.text }),
      Plot.ruleY([0], { stroke: t.baseline }),
    ],
  }));
  fig.append(dataTable([
    { key: "years", label: "Survey years" },
    { key: "population", label: "Population", num: true, format: num },
    { key: "median_household_income", label: "Household income", num: true, format: usd },
    { key: "median_home_value", label: "Home value", num: true, format: usd },
    { key: "median_gross_rent", label: "Rent", num: true, format: usd },
    { key: "poverty_rate", label: "Poverty", num: true, format: (v) => pct(v) },
  ], rows));
}
