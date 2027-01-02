import * as Plot from "@observablehq/plot";
import { card, dataTable, legend, plotBase, segmentedBars, h } from "../ui.js";
import { tokens } from "../theme.js";
import { openWindow, windowList } from "../os.js";
import { part, gTile } from "../goldilocks.js";
import { VIZ, capFirst } from "./clustertiles.js";
import { homesComing, asOf } from "./development.js";
import { helpLinks } from "../tiles.js";
import { num, pct, usd, tickCompact, tickUsd, ordinal } from "../format.js";

const GEOS = ["Kannapolis", "Cabarrus County", "North Carolina", "United States"];

export function renderPeople(census, budget, dev) {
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
  parts(census, budget, dev);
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
  { key: "bachelors_plus_pct", label: "Adults 25+ with a bachelor's or higher", fmt: (v) => pct(v), tick: (v) => `${v}%` },
  { key: "owner_occupied_pct", label: "Homes lived in by their owners", fmt: (v) => pct(v), tick: (v) => `${v}%` },
];

const SHORT = { "Kannapolis": "Kannapolis", "Cabarrus County": "Cabarrus", "North Carolina": "NC", "United States": "U.S." };

/** People's bar pictures keep all their rows and the words under them on a phone (glance tiles elsewhere show two). */
function allBars(el) { el?.classList.add("pp-allbars"); return el;
}

/** Kannapolis next to the state and the county in words: "above NC, below Cabarrus", "below NC and Cabarrus". */
function rel({ k, nc, cab }) {
  const word = (a, b) => (a > b ? "above" : a < b ? "below" : "same as");
  const w1 = nc != null ? word(k, nc) : null, w2 = cab != null ? word(k, cab) : null;
  if (w1 && w1 === w2) return `${w1} NC and Cabarrus`;
  return [w1 ? `${w1} NC` : "", w2 ? `${w2} Cabarrus` : ""].filter(Boolean).join(", ");
}

function compare(census) {
  const { fig, body } = card("compare", {
    title: "The numbers side by side",
    sub: "Kannapolis next to Cabarrus County, North Carolina and the United States.",
  });
  body.remove();
  const moe = census.city_moe || {};
  fig.append(dataTable([{ key: "metric", label: "Measure" }, ...GEOS.map((g) => ({ key: g, label: SHORT[g], num: true }))],
    [...METRICS, { key: "rent_burden_pct", label: "Renters paying 30% or more of income on rent", fmt: (v) => pct(v) }, { key: "renter_income", label: "Renters' median household income", fmt: usd }, { key: "owner_income", label: "Owners' median household income", fmt: usd }]
      .map((m) => ({ metric: m.label, ...Object.fromEntries(GEOS.map((g) => [g, m.fmt(census.geographies[g]?.[m.key])])) }))));
  // A plain note on the survey's margins: each Kannapolis estimate with its "give or take" (Census MOEs).
  const K = census.geographies.Kannapolis || {};
  const gt = (label, key) => (K[key] != null && moe[key] != null ? `${label} ${usd(K[key])}, give or take ${usd(moe[key])}` : "");
  const parts = [gt("household income", "median_household_income"), gt("home value", "median_home_value"),
    gt("rent", "median_gross_rent"), gt("renters' household income", "renter_income")].filter(Boolean);
  fig.append(h("p", { class: "note" },
    `These numbers come from a survey of some households, not a count of every one, so each is an estimate. ` +
    (parts.length ? `For Kannapolis: ${parts.join("; ")}. ` : "") + "Dollar amounts aren't adjusted for inflation."));
  const go = h("div", { class: "pp-cmp-go" }, h("button", { type: "button", class: "link-btn cm-link", onclick: () => openWindow("rccc") }, "College: Rowan-Cabarrus Community College ›"));
  fig.append(go);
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
    title: "Over time",
    sub: "Three survey periods that don't overlap, in each survey's own dollars (not adjusted for rising prices).",
  });
  // three small charts side by side (Dec. 30, 2026): the Home Value and Monthly Rent tiles land here
  const bw = body.clientWidth || 600, three = bw >= 660, cw = three ? Math.floor((bw - 56) / 3) : bw;
  const grid = h("div", { class: `pp-over${three ? " three" : ""}` });
  body.append(grid);
  for (const [key, label] of [["median_household_income", "Household income"], ["median_home_value", "Home value"], ["median_gross_rent", "Monthly rent"]]) {
    const cell = h("div", {}, h("h4", {}, label));
    grid.append(cell);
    cell.append(Plot.plot({
      ...plotBase(cw, { height: 170, marginLeft: 8, marginRight: 8, marginTop: 22 }),
      x: { label: null, domain: rows.map((r) => r.years), padding: 0.3, tickFormat: (y) => String(y).replace(/^(\d{4})-(\d{4})$/, "’$1".slice(0, 0) + "$1–$2").replace(/20(\d\d)–20(\d\d)/, "’$1–’$2") },
      y: { axis: null, domain: [0, Math.max(...rows.map((r) => r[key])) * 1.15] },
      marks: [
        Plot.barY(rows, { x: "years", y: key, fill: (d, i) => (d === rows.at(-1) ? t.series[0] : t.mutedFill), ry2: 4, insetLeft: 4, insetRight: 4 }),
        Plot.text(rows, { x: "years", y: key, text: (d) => usd(d[key]), dy: -9, fill: t.text, fontSize: 12 }),
        Plot.ruleY([0], { stroke: t.baseline }),
      ],
    }));
  }
  fig.append(dataTable([
    { key: "years", label: "Survey years" },
    { key: "population", label: "Population", num: true, format: num },
    { key: "median_household_income", label: "Household income", num: true, format: usd },
    { key: "median_home_value", label: "Home value", num: true, format: usd },
    { key: "median_gross_rent", label: "Rent", num: true, format: usd },
    { key: "poverty_rate", label: "Poverty", num: true, format: (v) => pct(v) },
  ], rows));
}

// Goldilocks (Dec. 30, 2026: "let's goldilocks the People window"): three parts, each a lead-in with one big fact and
// glance tiles, above the charts that tell the rest. Every number is the charts' own; a tile taps to its chart, or to
// the widget that helps (the VA's jobs, the library, Rider Transit, Rowan-Cabarrus).
const PP = { count: "#5c6bc0", money: "#3f7fd0", life: "#7a5cc0" };
const yrs = (y) => String(y).replace("-", "–");
const go = (id) => () => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
const has = (id) => windowList().some((w) => w.id === id);
const nc = (census, key, f = pct) => { const v = census.geographies["North Carolina"]?.[key]; return v != null ? `NC ${f(v)}` : ""; };

function parts(census, budget, dev) {
  const k = census.geographies.Kannapolis || {}, tr = census.trend || [], first = tr[0];
  const set = (id, el) => document.getElementById(id)?.replaceChildren(...(el ? [el] : []));

  // How Many of Us: the City's own count, then the rank, growth and ages
  const pops = (budget?.debt_history || []).map((d) => ({ year: d.fiscal_year, population: d.population })).filter((d) => d.population);
  const now = pops.at(-1), was = pops[0], r = census.rank;
  const ri = r ? r.ladder.findIndex((x) => x.name === "Kannapolis") : -1, up = ri > 0 ? r.ladder[ri - 1] : null;
  const growth = now && was ? Math.round((100 * (now.population - was.population)) / was.population) : null;
  set("pp-count-part", now ? part({ id: "pp-count", name: "How Many of Us", color: PP.count, big: num(now.population), unit: "", label: `people live in Kannapolis, by the City's ${now.year} estimate`,
    lede: "Where we rank in the state, how fast we're growing and how old we are.",
    tiles: [
      r ? { el: gTile({ icon: "landmark", color: PP.count, title: "Statewide Rank", big: ordinal(r.rank), opens: "people",
        viz: allBars(VIZ.bars(r.ladder.slice(Math.max(0, ri - 1), ri + 2).map((x) => ({ label: x.name, value: x.population, text: num(x.population), mine: x.name === "Kannapolis" })), { stack: true })),
        label: `Among North Carolina's cities${up ? `, ${num(up.population - r.population)} people behind ${up.name}` : ""}` }, go("nc-rank"), "Go to where Kannapolis ranks"), wp: 2 } : null,
      growth != null ? { el: gTile({ icon: "growth", color: "#3d8fd0", title: "Growth Spurt", big: `${growth >= 0 ? "+" : ""}${growth}%`, hero: true, opens: "people",
        viz: VIZ.spark(pops.map((d) => d.population)), label: `From ${num(was.population)} in ${was.year}` }, go("pop-growth"), "Go to population over time") } : null,
      k.age ? { el: gTile({ icon: "baby", color: "#8a6fd0", title: "Under 18", big: pct(k.age["Under 18"], 0), opens: "people",
        viz: VIZ.people(Math.round(k.age["Under 18"] / 10), 10), label: `Children; median age ${k.median_age}` }, go("age"), "Go to ages") } : null,
    ] }) : null);

  // Money & Homes (Dec. 30, 2026: the comparison "need[s] to be glance tiles"): income leads, beside the county and
  // state; each tile's picture is its strip from the lowest to the highest of the four places, Kannapolis the blue dot
  const g = census.geographies, ky = (key) => ({ key, k: k[key], nc: g["North Carolina"]?.[key], cab: g["Cabarrus County"]?.[key] });
  const vsNC = (key, f) => (g["North Carolina"]?.[key] != null ? `NC ${f(g["North Carolina"][key])}` : "");
  // Prices vs. Paychecks (Dec. 30, 2026: "the new housing and apartments and condos and town[homes] are unaffordable
  // for normal people who live here", Brad's opinion; the site shows the facts side by side and lets readers judge):
  // what a typical home costs in years of a typical household's income, then and now, renters' paychecks against the
  // rent, the share of renters past 30%, and the homes the City lists as being built
  const yearsPay = (home, inc) => (home && inc ? home / inc : null);
  const nowYears = yearsPay(k.median_home_value, k.median_household_income), thenYears = first ? yearsPay(first.median_home_value, first.median_household_income) : null;
  const upBy = (key) => (first?.[key] && k[key] ? Math.round((100 * (k[key] - first[key])) / first[key]) : null);
  const devHomes = dev?.projects ? dev.projects.filter((p) => ["Under construction", "Approved"].includes(p.status) && ["Residential", "Mixed Use"].includes(p.kind)) : [];
  const kinds = [["Houses", "single_family"], ["Townhomes", "townhomes"], ["Apartments", "apartments"]].map(([label, f]) => ({ label, value: devHomes.reduce((a, p) => a + (p[f] || 0), 0) })).filter((x) => x.value);
  const coming = dev?.projects ? homesComing(dev) : 0;
  set("pp-money-part", nowYears ? part({ id: "pp-money", name: "Prices vs. Paychecks", color: PP.money, big: nowYears.toFixed(1), unit: "years' pay", label: "what a typical home costs, in a typical household's income", cols: 4,
    lede: thenYears && upBy("median_home_value") != null
      ? `It was ${thenYears.toFixed(1)} years in ${yrs(first.years)}. Home values are up ${upBy("median_home_value")}% since then; household income, ${upBy("median_household_income")}%.`
      : `Census survey, ${yrs(census.years)}.`,
    extra: helpLinks("pp-help"),
    tiles: [
      { el: gTile({ icon: "home", color: PP.money, title: "Home Value", big: usd(k.median_home_value), hero: true, opens: "people",
        viz: tr.length > 1 ? VIZ.spark(tr.map((t) => t.median_home_value)) : null, label: `Median; ${vsNC("median_home_value", usd)}` }, go("census-trend"), "Go to home value over time") },
      k.renter_income ? { el: gTile({ icon: "bill", color: "#2f9e8f", title: "Renters' Pay", big: usd(k.renter_income), opens: "people",
        viz: k.owner_income ? VIZ.bars([{ label: "Renters", value: k.renter_income, text: usd(k.renter_income), mine: true }, { label: "Owners", value: k.owner_income, text: usd(k.owner_income) }], { stack: true }) : null,
        label: `30% is ${usd(Math.round((k.renter_income * 0.3) / 12))} a month; rent ${usd(k.median_gross_rent)}` }, go("census-trend"), "Go to rent over time") } : null,
      k.rent_burden_pct != null ? { el: gTile({ icon: "dollar", color: "#d0743d", title: "Rent Squeeze", big: pct(k.rent_burden_pct, 0), opens: "people",
        viz: VIZ.ring(k.rent_burden_pct / 100), label: "Of renters pay 30%+ of income" }, null, "") } : null,
      coming && kinds.length ? { el: gTile({ icon: "cone", color: "#e07b24", title: "Being Built", big: num(coming), opens: has("development") ? "development" : "people",
        viz: allBars(VIZ.bars(kinds.map((x) => ({ label: x.label, value: x.value, text: num(x.value) })), { stack: true })),
        label: `Under way or approved${asOf(dev) ? ` (${asOf(dev).replace(/^As of /, "")})` : ""}` }, has("development") ? () => openWindow("development") : null, "Open City Planning: What's Being Built") } : null,
    ] }) : null);

  // Everyday Life: veterans lead, then internet, cars, getting to work and degrees, each tapping to the widget that helps
  const cn = (key) => { const c = census.geographies.Concord?.[key], s = census.geographies["North Carolina"]?.[key]; return [c != null ? `Concord ${pct(c)}` : "", s != null ? `NC ${pct(s)}` : ""].filter(Boolean).join(", "); };
  const kv = k.veterans_pct, cv = census.geographies.Concord?.veterans_pct, sv = census.geographies["North Carolina"]?.veterans_pct;
  const open = (id, fallback) => (has(id) ? () => openWindow(id) : go(fallback));
  set("pp-life-part", k.veterans ? part({ id: "pp-life", name: "Everyday Life", color: PP.life, big: num(Math.round(k.veterans / 100) * 100), cols: 4, unit: "veterans", label: `live here, by the survey's estimate: ${pct(kv)} of adults`,
    lede: kv > cv && kv > sv ? `A larger share than Concord (${pct(cv)}) or North Carolina (${pct(sv)}).` : cn("veterans_pct") + ".",
    extra: has("job-va") ? h("button", { type: "button", class: "link-btn cm-link", onclick: () => openWindow("job-va") }, "Jobs at the Salisbury VA Medical Center ›") : null,
    tiles: [
      k.no_internet_pct != null ? { el: gTile({ icon: "home", color: "#5a7fd0", title: "No Internet", big: pct(k.no_internet_pct), opens: has("library") ? "library" : "people",
        viz: allBars(VIZ.bars([["Kannapolis", k.no_internet_pct], ["Concord", census.geographies.Concord?.no_internet_pct], ["NC", census.geographies["North Carolina"]?.no_internet_pct]].filter(([, v]) => v != null).map(([label, v]) => ({ label, value: v, text: pct(v), mine: label === "Kannapolis" })), { stack: true })),
        label: "Of homes have no internet at all" }, open("library", "commute"), has("library") ? "Open Cabarrus County Public Library" : "No internet") } : null,
      k.no_car_pct != null ? { el: gTile({ icon: "bus", color: "#c0563a", title: "No Car", big: pct(k.no_car_pct), opens: has("rider") ? "rider" : "people",
        viz: VIZ.split(k.no_car_pct, 100), label: `Of households; ${nc(census, "no_car_pct")}` }, open("rider", "commute"), has("rider") ? "Open Rider Transit" : "No car") } : null,
      k.commute ? { el: gTile({ icon: "road", color: "#9a5cc0", title: "Getting to Work", big: pct(k.commute["Drove alone"], 0), opens: "people",
        viz: VIZ.people(Math.round(k.commute["Drove alone"] / 10), 10), label: `Drive alone; ${pct(k.commute["Worked from home"], 0)} work from home` }, go("commute"), "Go to getting to work") } : null,
      k.bachelors_plus_pct != null ? { el: gTile({ icon: "cap", color: "#b0679a", title: "College Degree", big: pct(k.bachelors_plus_pct, 0), opens: has("rccc") ? "rccc" : "people",
        viz: VIZ.ring(k.bachelors_plus_pct / 100), label: `Of adults 25+; ${vsNC("bachelors_plus_pct", (v) => pct(v, 0))}` }, open("rccc", "compare"), has("rccc") ? "Open Rowan-Cabarrus Community College" : "College degree") } : null,
    ] }) : null);
}
