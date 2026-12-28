// The Site Is Alive (Dec. 27, 2026: the Heartbeat tile "should link to a citizen friendly explanation of how,
// when, and why the site can rearrange itself, with possibly visual examples of how it works"). Every picture is drawn
// from the site's own rules (clusters.js explainHome: each cluster's clock, the timely scores behind Right now), so
// it changes when they do. It's the site's public rulebook (Dec. 27, 2026: "this page itself, is effectively the
// public facing rulebook (and for me too, I am learning from it, informing improvements)"): a change to how Home moves
// (clusters.js, pulse.js, emergency.js) changes this page in the same change.
import { h, fill, inkOn } from "../ui.js";
import { inkFor } from "../a11y.js";
import { part } from "../goldilocks.js";
import { explainHome } from "../clusters.js";

const C = { beat: "#d64b3a", sos: "#c8102e", hour: "#5c6bc0", hot: "#e07b24", };
const ampm = (hr) => (hr === 12 ? "noon" : hr === 0 ? "midnight" : `${hr % 12 || 12} ${hr < 12 ? "a.m." : "p.m."}`);
const Cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const article = (cls, ...kids) => h("article", { class: `tile-w size-s tt-gt al-tile ${cls}` }, h("div", { class: "tile-body" }, ...kids));
const head = (title, sub) => [h("h3", { class: "al-h" }, title), sub ? h("p", { class: "tile-meta al-sub" }, sub) : null];

/** A little Home, the window's one moving picture: a week of Home (each day's theme putting its cluster right under
 *  Today, Friday morning and evening), then a car crash (Transit jumps above Today) and a tornado warning (the banner
 *  rising from the bottom past every cluster to the top). From the site's own rules (explainHome); the two emergencies
 *  are marked as examples. Moves by transform and opacity only (the Web Animations API, so the number of moments can
 *  follow the data); holds still on Monday for reduced motion. */
const WEEK = [[1, 10, "Monday"], [2, 10, "Tuesday"], [3, 10, "Wednesday"], [4, 10, "Thursday"], [5, 8, "Friday morning"], [5, 18, "Friday evening"], [6, 11, "Saturday"]];
const STEP = 3200, EASE = "cubic-bezier(.6,0,.3,1)"; // each moment, ms; each move's curve
// Black or white text on each bar, whichever reads better on its color by the WCAG formula (Dec. 27, 2026: News's
// crimson and Transit's green need white). It's read from the bar as drawn, since some colors are CSS variables. The bars
// fade in and out, so the page's own contrast check leaves them be (data-a11y-own).
function miniHome(X) {
  const days = WEEK.map(([d, hr]) => X.orderAt(d, hr)), last = days[days.length - 2]; // the emergencies on a Friday evening
  const transit = days.flat().find((c) => c.id === "transportation") || { id: "transportation", name: "Transit", color: "#1f9e74" };
  const crash = [transit, ...last.filter((c) => c.id !== transit.id)], warn = [null, ...last];
  const phases = [...days, crash, warn], N = phases.length, ROW = 30, rows = Math.max(...phases.map((o) => o.length));
  const lines = [...WEEK.map(([d, hr, name], i) => { const t = X.dayTheme(d, hr); return [`${name}: ${t.name === "the weekend" ? "the Weekend" : t.name}`, `${days[i][1].name} right under Today: ${t.say}`]; }),
    ["Example: Car Crash", "Transit jumps above Today"], ["Example: Tornado Warning", "The banner rises above everything"]];
  const all = new Map(phases.flat().filter(Boolean).map((c) => [c.id, c]));
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches, T = N * STEP;
  const y = (k) => `translateY(${k * ROW}px)`;
  const bars = [...all.values()].map((c) => {
    const at = phases.map((o) => o.findIndex((x) => x?.id === c.id)), pos = (i) => (at[i] < 0 ? rows : at[i]), op = (i) => (at[i] < 0 ? 0 : 1);
    const ring = c.id === transit.id ? h("i", { class: "al-ring" }) : null;
    const el = h("div", { class: "al-bar", "data-a11y-own": "", style: `--c:${c.color}; color:${inkOn(c.color)}; transform:${y(pos(0))}; opacity:${op(0)}` }, h("span", {}, c.name), ring);
    requestAnimationFrame(() => { const k = el.isConnected && inkFor(getComputedStyle(el).backgroundColor); if (k) el.style.color = k; });
    if (!still) {
      const kf = []; phases.forEach((_, i) => { const a = i / N, hold = i === N - 1 ? a + 0.03 / N : a; // in the warning, they step down as it rises
        kf.push({ offset: a + (i === N - 1 ? 0.6 / N : i ? 0.18 / N : 0), transform: y(pos(i)), opacity: op(i) }, { offset: (i + 0.92) / N, transform: y(pos(i)), opacity: op(i), easing: EASE }); void hold; });
      kf.push({ offset: 1, transform: y(pos(0)), opacity: op(0) });
      requestAnimationFrame(() => el.animate(kf, { duration: T, iterations: Infinity }));
      if (ring) requestAnimationFrame(() => ring.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: (N - 2) / N + 0.1 / N }, { opacity: 1, offset: (N - 2) / N + 0.2 / N },
        { opacity: 1, offset: (N - 1) / N - 0.05 / N }, { opacity: 0, offset: (N - 1) / N }, { opacity: 0, offset: 1 }], { duration: T, iterations: Infinity }));
    }
    return el;
  });
  const banner = h("div", { class: "al-bar al-banner", style: "--c:#b3001b; opacity:0" }, h("span", {}, "⚠ Tornado Warning"));
  if (!still) requestAnimationFrame(() => banner.animate([{ offset: 0, opacity: 0, transform: y(rows - 1) }, { offset: (N - 1) / N, opacity: 0, transform: y(rows - 1) },
    { offset: (N - 1) / N + 0.08 / N, opacity: 1, transform: y(rows - 1), easing: "ease-in-out" }, { offset: (N - 1) / N + 0.6 / N, opacity: 1, transform: y(0) },
    { offset: 1 - 0.05 / N, opacity: 1, transform: y(0) }, { offset: 1, opacity: 0, transform: y(0) }], { duration: T, iterations: Infinity }));
  const caps = lines.map(([a, b], i) => {
    const p = h("p", { class: i >= WEEK.length ? "al-emph" : "", style: `opacity:${i === 0 ? 1 : 0}` }, h("b", {}, a), " ", b);
    if (!still) requestAnimationFrame(() => p.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: Math.max(0, i / N) }, { opacity: 1, offset: Math.min(1, i / N + 0.04 / N) },
      { opacity: 1, offset: (i + 0.94) / N }, { opacity: 0, offset: Math.min(1, (i + 1) / N) }, { opacity: 0, offset: 1 }].filter((k, j, a) => !j || k.offset >= a[j - 1].offset), { duration: T, iterations: Infinity }));
    return p;
  });
  const said = lines.map(([a, b]) => `${a}: ${b}`).join(". ");
  return article("al-mini-tile", ...head("A Week on Home", "Each day's theme, then two emergencies"),
    h("div", { class: "al-mini", role: "img", "aria-label": `Home through a week. ${said}.` },
      h("div", { class: "al-when", "aria-hidden": "true" }, caps),
      h("div", { class: "al-stack", style: `--rows:${rows}; --row:${ROW}px` }, banner, bars)),
    // the rules, right under the picture (the scores in plain words beside it) (Dec. 27, 2026: "move these definitions underneath animation")
    h("dl", { class: "al-rules" }, RULES.map(([a, b, c], i) => h("div", { class: "al-rule" }, h("dt", { class: `r${i}` }, a), h("dd", {}, h("b", {}, b), h("span", {}, c))))));
}

/** A day strip: the cluster that leads Home (right under Today) for each hour, by its own clock. */
function dayStrip(X, dow, name) {
  const lead = Array.from({ length: 24 }, (_, hr) => X.orderAt(dow, hr, true)[1]); // the clock alone (Dec. 27, 2026: "for the strips, ignore the bias of each day's theme")
  const runs = []; lead.forEach((c, hr) => { const r = runs.at(-1); if (r && r.c.id === c.id) r.to = hr + 1; else runs.push({ c, from: hr, to: hr + 1 }); });
  const now = new Date(), here = now.getDay() === dow ? now.getHours() + now.getMinutes() / 60 : null;
  // every run named (Dec. 27, 2026: "it's okay to label it for the sake of understanding, even if the yellow bar isn't
  // precise"): a short run is drawn wide enough for its name, and the now line is placed on the drawn widths
  const wide = (r) => Math.max(r.to - r.from, Math.min(4, 0.75 + r.c.name.length * 0.26)), all = runs.reduce((a, r) => a + wide(r), 0);
  const at = (t) => { let x = 0; for (const r of runs) { if (t < r.to) return ((x + ((t - r.from) / (r.to - r.from)) * wide(r)) / all) * 100; x += wide(r); } return 100; };
  const said = runs.map((r) => `${ampm(r.from)} to ${ampm(r.to % 24)}, ${r.c.name}`).join("; ");
  return h("div", { class: "al-day" },
    h("b", { class: "al-dname" }, name),
    h("div", { class: "al-strip", role: "img", "aria-label": `${name}: ${said}` },
      runs.map((r) => h("span", { class: "al-run", style: `--c:${r.c.color}; flex:${wide(r)}`, title: `${ampm(r.from)}–${ampm(r.to % 24)}: ${r.c.name}` }, r.c.name)),
      here != null ? h("i", { class: `al-now${here > 20 ? " al-now-l" : ""}`, style: `left:${at(here)}%`, "aria-hidden": "true" }, h("span", {}, "Now")) : null));
}

/** What's earning points right now: the site's own timely scores, a bar each, with the two lines that move things. */
function risingNow(X) {
  const top = X.rising(6);
  if (!top.length) return null;
  return article("al-rise-tile", ...head("Rising Right Now", "The highest scores this minute, out of 100, and why"),
    h("ul", { class: "al-rise", style: `--grow:${X.GROW}%; --focus:${X.FOCUS}%` },
      top.map((t) => h("li", {},
        h("span", { class: "al-rname" }, t.title),
        h("span", { class: "al-rbar", "aria-hidden": "true" }, h("i", { style: `width:${Math.min(t.score, 100)}%; --c:${t.score >= X.FOCUS ? "#d64b3a" : t.score >= X.GROW ? "#e07b24" : "#6b7a8f"}` })),
        h("b", { class: "al-rscore" }, String(Math.round(t.score))),
        h("span", { class: "tile-meta al-rwhy" }, t.reason || "")))),
    h("p", { class: "tile-meta al-rkey" }, h("i", { class: "k grow" }), " 70 and up: moves up under Today · ", h("i", { class: "k focus" }), " 90 and up. What Today already shows, like tonight's events and the weather, is on top already, so it doesn't move a cluster."));
}

/** The banner and the alerts, as they look (Dec. 27, 2026: "I want one of each color"): one example of each color the
 *  site uses: red for a danger now and yellow for a watch (the weather service's, on every page; emergency.js), and a
 *  state missing-person alert in its kind's color (AMBER amber, Silver silver, the rest purple; missing.js kindClass),
 *  all in the banner on every page. Each marked Example, with plain advice and no name or photo, never a real alert's words. */
const BANNERS = [ // [color class, what, when, what to do]
  ["red", "Tornado Warning", "Until 5:45 PM", "Take shelter now in an inside room on the lowest floor."],
  ["amber", "Severe Thunderstorm Watch", "Until 9 PM", "Conditions are right for storms. Be ready to act if a warning comes."],
  ["missing", "AMBER Alert: Have you seen them?", "", "A child's photo and description, where they were last seen, and who to call."],
  ["silver", "Silver Alert: Have you seen them?", "", "Someone with dementia or another cognitive impairment: their photo, where they were last seen, and who to call."],
  ["purple", "Missing Endangered: Have you seen them?", "", "Someone in danger, the same way. Ashanti and Missing Weather Alerts look the same."],
];
function bannerDemo() {
  const bar = (cls, kind, what, when, todo) => h("div", { class: `al-em ${cls}` },
    h("div", { class: "al-em-top" }, h("b", {}, what), when ? h("span", {}, when) : null), h("p", {}, todo), h("span", { class: "al-em-kind" }, kind));
  return article("al-em-tile", ...head("The Colors", "One example of each, as the banner shows it on every page"),
    h("div", { class: "al-em-demo", role: "img", "aria-label": `Example alerts, one of each color: ${BANNERS.map(([, w]) => w).join(", ")}` },
      // all of them in the banner, on every page (Dec. 27, 2026: "All banners should appear on every page")
      BANNERS.map(([c, what, when, todo]) => bar(c, "Example", what, when, todo))));
}


/** Scores in plain words (Dec. 27, 2026: "you talk about scores, but you [don't] explain scores in a simple way"):
 *  true to pulse.js, where each widget's rule gives 0 to 100 from its own data and the clock. */
const SCORES = [
  "Every widget gets a score from 0 to 100 for how much it matters right now, from its own news and the clock.",
  "It climbs as something gets closer. The Christmas Parade scores 30 earlier in the month, 40 the week of, 62 the day before and 88 the night West Avenue closes.",
  "It's highest for what touches everyone's day: trash pickup, the roads, safety.",
  "Most widgets, most of the time, score nothing and keep their usual place."];

const RULES = [ // what moves Home, most to least: [what, how, examples], each as short as it can be
  ["Urgent", "Goes above Today", "Weather warnings, crashes, missing persons, breaking danger, Council live"],
  ["Timely: 70 and up", "Right under Today, tile doubled", "Trash delay (92), parade tonight (88)"],
  ["Spotlight", "Scores 75 on its day", "A widget picked to feature for one day"],
  ["The day", "Day's theme under Today", "Marketing Monday, Town Hall Tuesday, Work Wednesday, Getting Around Thursday, Friday Night Out"],
  ["The clock", "Each cluster's hours", "Commute at 7, lunch at noon, shows at 6"],
  ["Always", "Today first, News third", "Unless a story moves it"],
];

export function renderAlive() {
  const X = explainHome(), now = X.now(), lead = now[1];
  const hr = new Date().getHours();
  const body = document.getElementById("alive-body");
  const rise = risingNow(X);
  fill(body,
    h("p", { class: "al-intro" }, "No one lays out Kannapolis Talk by hand. Your phone or computer puts first what matters now, and this page is the rulebook: every rule it follows, in plain words. Nothing is promoted for money."),
    part({ id: "al-every", name: "How It Moves", color: C.beat, big: String(X.orderAt(2, 10).length), unit: "clusters", label: "reordered all week by each day's theme, the clock, every widget's score and any emergency",
      // what the 10 minutes leaves out (Dec. 27, 2026: "this little description is now simplistic compared to our information"):
      // the weather and warnings every 15 minutes (weather.js), the Council meeting on the minute (main.js), the news every
      // 30 (refresh-news), and all of it on the visitor's own device (clusters.js ordered())
      lede: "Home takes a fresh look every 10 minutes. Some things don't wait: the Council meeting moves Home the minute it starts, and warnings are checked every 15 minutes. It's all worked out on your own phone or computer.",
      tiles: [
        { el: miniHome(X), w: 2 },
        { el: article("al-score-tile", ...head("What Moves It"), SCORES.map((t) => h("p", { class: "al-score-say" }, t))), w: 1, wp: 2 },
        { el: article("al-days-tile", ...head("The Clock, Hour by Hour", `Each cluster's own hours, before the day's theme; the line is now (${X.orderAt(new Date().getDay(), hr, true)[1]?.name || ""} at ${ampm(hr)})`),
          h("div", { class: "al-days" }, [[1, "Monday"], [2, "Tuesday"], [3, "Wednesday"], [4, "Thursday"], [5, "Friday"], [6, "Saturday"], [0, "Sunday"]].map(([d, n]) => dayStrip(X, d, n)),
            h("div", { class: "al-day al-axis", "aria-hidden": "true" }, h("span", {}), h("div", { class: "al-ticks" }, ["Midnight", "6 a.m.", "Noon", "6 p.m.", ""].map((t) => h("span", {}, t))))),
          (() => { const seen = new Map(); [0, 1, 2, 3, 4, 5, 6].forEach((d) => { for (let x = 0; x < 24; x++) { const c = X.orderAt(d, x, true)[1]; seen.set(c.id, c); } });
            return h("ul", { class: "al-key", "aria-hidden": "true" }, [...seen.values()].map((c) => h("li", { style: `--c:${c.color}` }, c.name))); })()), w: 3 },
        rise && { el: rise, w: 3 },
      ] }),
    part({ id: "al-sos", name: "In an Emergency", color: C.sos, big: "Red", label: "a weather warning, an emergency message or a missing person, above everything on every page",
      tiles: [
        { el: bannerDemo(), w: 2 },
        { el: article("al-em-what", ...head("What Goes in the Banner"), h("ul", { class: "al-list" },
          h("li", {}, h("b", { class: "al-red" }, "Red: "), "a danger now: a tornado, flash flood or severe storm warning; a Child Abduction Emergency, Shelter in Place, an evacuation."),
          h("li", {}, h("b", { class: "al-amber" }, "Yellow: "), "a watch: be ready."),
          h("li", {}, "Checked for the city center and the Rowan side as the page opens and every 15 minutes. Advisories stay in Weather."),
          // missing persons (Dec. 27, 2026: "I do not see any mention of missing people"): pulse.js missing(), score 95, urgent
          h("li", {}, h("b", { class: "al-orange" }, "Missing persons: "), "a state alert last seen in Kannapolis, China Grove, Landis or Concord, from the N.C. Center for Missing Persons, goes in the banner with their photo and who to call, and Kannapolis Missing goes above Today: ", h("i", {}, "Have you seen them?"), " AMBER Alerts are amber, Silver Alerts silver, the others purple; read every 30 minutes.")),
          h("p", { class: "tile-meta" }, "It never says \u201call clear\u201d and doesn't replace your phone's alerts or 911.")), w: 1, wp: 2 },
      ] }),
  );
}
