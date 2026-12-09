// Jobs tab: one widget per employer, from the kannapolis-jobs harvest (data/generated/jobs.json): daily, or weekly for the employers marked `weekly`.
// Every listing links to the employer's own posting.
import { h, fill, inkOn } from "../ui.js";
import { chip } from "../os.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const parseDay = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const fmtDay = (s, o = { month: "short", day: "numeric" }) => (s ? parseDay(s).toLocaleDateString("en-US", o) : "");
export const sectorColor = (jobs, emp) => emp.color || `var(--icon-${jobs.sectors[emp.sector]?.color || 4})`;

/** CSS custom properties for an employer's brand color: --brand, the ink to put on it, and whether
 *  it's near-black (which needs an outline to show up in dark mode). */
export function brandVars(emp) {
  if (!emp.color) return {};
  const c = emp.color.replace("#", ""), [r, g, b] = [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return { "--brand": emp.color, "--brand-ink": lum > 0.55 ? "#0b0b0b" : "#ffffff", "--brand-ring": lum < 0.15 ? "rgb(255 255 255 / .45)" : "transparent" };
}

/** The employer's logo on its own panel (white, or the employer's color for a light logo). */
export function logoBadge(emp, cls = "job-logo") {
  if (!emp.logo) return null;
  return h("span", { class: cls, style: emp.logo_bg ? { background: emp.logo_bg } : null }, emp.wave ? wavingFlag(emp) : h("img", { src: emp.logo, alt: `${emp.name} logo` }));
}

/** A flag that waves (the Salisbury VA's U.S. flag; Brad, Dec. 9, 2026): the picture cut into thin vertical strips,
 *  each bobbing up and down a little later than the one before, more toward the fly end. Transform only, so the
 *  compositor runs it; still under reduced motion (style.css). */
const FLAG_STRIPS = 20;
function wavingFlag(emp) {
  // Each strip is a whole number of pixels wide, placed on whole pixels, showing its own slice of the picture
  // (style.css): strips meet exactly, with no overlap and no seams (Brad's screen recordings, Dec. 9, 2026, showed
  // seams, then doubled stars and a sliver of blue, from fractional widths and overlaps).
  // Style strings, not objects: h() assigns style objects, which drops custom properties like --i.
  // Each flag sets its shape and strips (jobs.json): the U.S. flag 19:10 in 20 strips; North Carolina's 3:2 in 16, so
  // either fits the same badges on whole pixels. A flag can also set its own pace and starting point (flag_wave), so two
  // flags side by side don't wave in step (Brad, Dec. 9, 2026).
  const n = emp.flag_strips || FLAG_STRIPS;
  return h("span", { class: "flag-wave", role: "img", "aria-label": `${emp.name}: ${emp.flag_name || "U.S. flag"}`, style: `--n:${n};--ratio:${emp.flag_ratio || 1.9}${emp.flag_wave ? `;--dur:${emp.flag_wave.dur};--phase:${emp.flag_wave.phase}` : ""}` },
    Array.from({ length: n }, (_, i) => h("span", { style: `background-image:url("${emp.logo}");--i:${i}` })));
}

/** Tile header: brand-colored briefcase chip, name, and the logo at the right. */
export function brandHead(emp, size) {
  const icon = chip("briefcase", emp.color || "var(--icon-4)");
  if (emp.color) icon.style.color = brandVars(emp)["--brand-ink"];
  return h("div", { class: `job-head job-head-${size}` },
    h("div", { class: "tile-head" }, icon, h("span", { class: "tile-title" }, emp.name)), logoBadge(emp));
}
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

const possessive = (name) => (/s$/i.test(name) ? `${name}'` : `${name}'s`);

/** "12 openings" / "1 opening" / "No openings posted" */
export const countText = (n) => (n ? `${n} opening${n === 1 ? "" : "s"}` : "No openings posted");

/** Shown when this week's harvest failed and the list is from an earlier week. */
export function staleNote(emp, { compact = false } = {}) {
  if (!emp.error) return null;
  return h("p", { class: `job-stale${compact ? " compact" : ""}` },
    !emp.jobs.length ? "We couldn't read their openings. See the careers site." : emp.fetched ? `From ${fmtDay(emp.fetched)}: the latest check of the careers site failed.` : "Couldn't read the careers site yet.");
}

export function careersButton(emp, { compact = false, label } = {}) {
  return h("a", { class: `btn-primary job-btn${compact ? " compact" : ""}`, href: emp.careers, target: "_blank", rel: "noopener" },
    label || "All openings ↗");
}

/** First seen in the last week's harvest (build_jobs.py first_seen). */
export const isNew = (j) => !!j.first_seen && (Date.now() - new Date(`${j.first_seen}T12:00`)) / 864e5 <= 7;
const tags = (j) => [isNew(j) ? h("span", { class: "job-tag new" }, "New") : null,
  j.part_time ? h("span", { class: "job-tag" }, "Part-time") : null, j.evening ? h("span", { class: "job-tag eve" }, "Evening") : null];

/** One listing: title (linked to the posting), department (UNC Charlotte) and location, part-time/evening tags. A compact row has room for one: the department. */
export function jobRow(j, { compact = false, location = true } = {}) {
  const place = compact ? j.department || (location && j.location) : [j.department, location && j.location].filter(Boolean).join(" · ");
  return h("li", { class: `job-row${compact ? " compact" : ""}` },
    h("a", { class: "job-title", href: j.url, target: "_blank", rel: "noopener" }, j.title),
    h("span", { class: "job-meta" }, ...tags(j), place ? h("small", {}, place) : null));
}

export const jobList = (jobs, n, o) => h("ul", { class: "job-list", role: "list" }, jobs.slice(0, n).map((j) => jobRow(j, o)));

const filters = new Map(); // employer slug -> { kind, q }

export function renderEmployer(jobs, emp) {
  const root = document.getElementById(`job-${emp.slug}-body`);
  const f = filters.get(emp.slug) || { kind: "all", q: "", dept: "" };
  filters.set(emp.slug, f);
  const pt = emp.jobs.filter((j) => j.part_time).length, eve = emp.jobs.filter((j) => j.evening).length, nw = emp.jobs.filter(isNew).length;
  const perDept = new Map();
  for (const j of emp.jobs) if (j.department) perDept.set(j.department, (perDept.get(j.department) || 0) + 1);
  const depts = [...perDept].sort((a, b) => a[0].localeCompare(b[0]));
  if (!depts.some(([name]) => name === f.dept)) f.dept = "";
  const pick = depts.length > 1 ? h("select", { class: "job-dept", "aria-label": "Department", onchange: (e) => { f.dept = e.target.value; draw(); } },
    h("option", { value: "" }, `Any department (${depts.length})`), depts.map(([name, n]) => h("option", { value: name, selected: name === f.dept }, `${name} (${n})`))) : null;
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Show" });
  const search = h("input", { type: "search", class: "wab-search job-search", placeholder: depts.length ? "Search titles and departments" : "Search these openings", "aria-label": `Search openings at ${emp.name}`, value: f.q });
  const list = h("div", {});
  const draw = () => {
    const count = { new: nw, part_time: pt, evening: eve };
    chips.replaceChildren(...[["all", `All (${emp.jobs.length})`], ["new", `New this week (${nw})`], ["part_time", `Part-time (${pt})`], ["evening", `Evening (${eve})`]]
      .filter(([k]) => k === "all" || count[k])
      .map(([k, label]) => h("button", { class: "chip", type: "button", "aria-pressed": String(f.kind === k), onclick: () => { f.kind = k; draw(); } }, label)));
    const q = f.q.trim().toLowerCase();
    const shown = emp.jobs.filter((j) => (f.kind === "all" || (f.kind === "new" ? isNew(j) : j[f.kind])) && (!f.dept || j.department === f.dept) && (!q || `${j.title} ${j.department || ""} ${j.location}`.toLowerCase().includes(q)));
    list.replaceChildren(shown.length ? jobList(shown, shown.length) : h("p", { class: "tile-meta" }, emp.jobs.length ? "No openings match." : "No openings are posted right now."));
  };
  search.addEventListener("input", () => { f.q = search.value; draw(); });
  const sector = jobs.sectors[emp.sector]?.label;
  for (const [k, v] of Object.entries(brandVars(emp))) root.style.setProperty(k, v);
  fill(root,
    h("section", { class: "card job-hero" },
      logoBadge(emp, "job-hero-logo"),
      h("div", { class: "job-hero-text" },
        h("div", { class: "bb-next-label" }, [sector, emp.where].filter(Boolean).join(" · ")),
        h("div", { class: "job-count" }, emp.error && !emp.jobs.length ? "Openings not available" : [h("b", {}, emp.jobs.length || "No"), ` opening${emp.jobs.length === 1 ? "" : "s"}${emp.jobs.length ? "" : " posted"}`]),
        emp.error && !emp.jobs.length ? null : h("p", { class: "tile-meta" }, emp.fetched ? `Checked ${fmtDay(emp.fetched, { month: "long", day: "numeric", year: "numeric" })}; updated ${emp.weekly ? "weekly" : "daily"}.` : "Not checked yet."),
        staleNote(emp)),
      h("div", { class: "job-hero-actions" }, careersButton(emp, { label: emp.careers_label || `${emp.name} careers ↗` }), h("small", { class: "tile-meta" }, hostOf(emp.careers)))),
    emp.context ? h("section", { class: "card job-context" }, h("h3", {}, emp.context.title),
      emp.context.text.map((t) => h("p", {}, t)),
      h("p", { class: "tile-meta" }, "Sources: ", emp.context.sources.flatMap((x, i) => [i ? " · " : "", ext(x.url, x.label)]))) : null,
    emp.jobs.length ? h("section", { class: "card" }, h("div", { class: "job-tools" }, search, pick, chips), list) : null,
    h("p", { class: "note" }, `Openings are read ${emp.weekly ? "once a week" : "daily"} from ${possessive(emp.name)} careers site (${hostOf(emp.careers)}) with the `,
      ext(jobs.repo, "kannapolis-jobs"), ` scrapers (jobs in: ${emp.where}). Postings change daily: check the employer's site before you apply. `,
      emp.jobs.some((j) => j.schedule) ? "“Part-time” comes from each posting, “Evening” from the job titles." : "“Part-time” and “Evening” come from the job titles."));
  draw();
}
