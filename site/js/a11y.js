// Accessibility fixes that apply site-wide (the accessibility audit, Dec. 27, 2026): charts, and spoken names.
//
// Charts: Observable Plot labels each part of a chart ("bar", "rule", "rect"), so a screen reader read a chart as
// "bar, bar, rule…" (axe: aria-prohibited-attr, 64 places in 11 windows). Each chart becomes one picture instead, named by
// its own label, else its caption, else the heading above it; the parts inside are left unnamed.

function chartName(svg) {
  const own = svg.getAttribute("aria-label");
  if (own) return own;
  const fig = svg.closest("figure");
  const cap = fig?.querySelector("figcaption, h2, h3, h4")?.textContent.trim();
  if (cap) return cap;
  let el = svg.parentElement;
  for (let i = 0; el && i < 4; i++, el = el.parentElement) { // the nearest heading before it, a few levels up
    let sib = el.previousElementSibling;
    while (sib) {
      const hd = sib.matches("h1, h2, h3, h4, .mini-head") ? sib : sib.querySelector?.("h2, h3, h4, .mini-head");
      if (hd?.textContent.trim()) return `Chart: ${hd.textContent.trim()}`;
      sib = sib.previousElementSibling;
    }
  }
  return "Chart";
}

function fixChart(svg) {
  if (svg.dataset.a11y) return;
  svg.dataset.a11y = "1";
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", chartName(svg));
  svg.querySelectorAll("g[aria-label]").forEach((g) => g.removeAttribute("aria-label"));
}

const CHART = "svg[class^='plot'], svg[class*=' plot']";

// Spoken names that start with the words on screen (WCAG 2.5.3, Label in Name; axe: label-content-name-mismatch, about 90
// places): a link that shows "Call 911" but was named "Call 911 for an emergency" didn't answer a voice-control user's
// "tap Call 911". The name is now what it shows, and its extra detail follows in hidden words ("dwilson@kannapolisnc.gov,
// Email Doug Wilson"). Emoji and parts hidden from screen readers don't count as words on screen.
const NAMED = "a[aria-label], button[aria-label]";
const norm = (t) => t.replace(/\p{Extended_Pictographic}|[\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();
function shown(el) {
  let out = "";
  const walk = (n) => {
    for (const c of n.childNodes) {
      if (c.nodeType === 3) out += c.textContent;
      else if (c.nodeType === 1 && c.getAttribute("aria-hidden") !== "true" && !c.hidden && c.tagName !== "svg") { out += " "; walk(c); out += " "; }
    }
  };
  walk(el);
  return norm(out);
}
function fixName(el) {
  if (el.dataset.a11yName) return;
  el.dataset.a11yName = "1";
  const words = shown(el), name = el.getAttribute("aria-label") || "";
  if (!/[\p{L}\p{N}]{2}/u.test(words)) return; // an icon or a single symbol: its name stands alone
  if (norm(name).toLowerCase().includes(words.toLowerCase())) return;
  // the name comes from the words on screen, and the detail follows in words only screen readers hear
  el.removeAttribute("aria-label");
  const extra = document.createElement("span");
  extra.className = "visually-hidden";
  extra.textContent = `, ${name}`;
  el.append(extra);
}

// Faint text (Dec. 27, 2026: "fix the 106 problems left"; 82 of them were contrast): a widget's accent color, an
// employer's or a shop's own color, a small gray caption, each a little under WCAG's 4.5 to 1 (3 to 1 for large text)
// against what's behind it. Each piece of text is checked as it appears, against its real background and any fading
// (opacity) on the way; one that falls short is moved toward white (on dark) or black (on light), only as far as it
// needs, so its color stays recognizably its own. Text that passes is never touched. A button whose own background
// can't carry its text gets black or white text, whichever reads better. Redone when the light or dark theme changes.
// a computed color in any of the forms the browser hands back: rgb(), color(srgb …), oklab(), oklch()
const oklab2rgb = (L, A, B) => { const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s2 = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s2, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s2, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s2];
  return lin.map((c) => 255 * Math.min(1, Math.max(0, c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055))); };
function rgb(s) {
  if (!s) return null;
  let m = s.match(/rgba?\(([^)]+)\)/);
  if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
  const nums = (t) => t.split(/[ ,/]+/).filter(Boolean).map((x) => (x.endsWith("%") ? parseFloat(x) / 100 : parseFloat(x)));
  if ((m = s.match(/color\(srgb ([^)]+)\)/))) { const p = nums(m[1]); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
  if ((m = s.match(/oklab\(([^)]+)\)/))) { const p = nums(m[1]); return [...oklab2rgb(p[0], p[1], p[2]), p.length > 3 ? p[3] : 1]; }
  if ((m = s.match(/oklch\(([^)]+)\)/))) { const p = nums(m[1]), h = (p[2] * Math.PI) / 180; return [...oklab2rgb(p[0], p[1] * Math.cos(h), p[1] * Math.sin(h)), p.length > 3 ? p[3] : 1]; }
  return null;
}
/** Black or white, whichever reads better on a computed background color (any form the browser gives); ui.js inkOn takes #rrggbb. */
export function inkFor(bg) { const c = rgb(bg); if (!c) return null; const y = lum(c); return (y + 0.05) / 0.05 >= 1.05 / (y + 0.05) ? "#000" : "#fff"; }
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
/** What's behind an element: the first solid background up the page, the fading on the way, or null (a picture or a gradient). */
function behind(el) {
  let fade = 1; const layers = []; // see-through tints on the way down (a card's 4% white), laid over the solid one
  for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
    const st = getComputedStyle(n);
    fade *= +st.opacity;
    if (st.backgroundImage !== "none" && n !== el) {
      // a gradient: its colors, so the text is checked against the hardest one; a picture: leave it
      if (/url\(/.test(st.backgroundImage)) return null;
      const stops = (st.backgroundImage.match(/(?:rgba?|oklab|oklch|color)\([^)]+\)/g) || []).map(rgb).filter((c) => c && c[3] >= 0.99);
      if (!stops.length) return null;
      return { bgs: stops.map((c) => { let bg = c.slice(0, 3); for (const l of [...layers].reverse()) bg = mix(bg, l, l[3]); return bg; }), fade };
    }
    const c = rgb(st.backgroundColor);
    if (c && c[3] >= 0.99) { let bg = c.slice(0, 3); for (const l of layers.reverse()) bg = mix(bg, l, l[3]); return { bg, fade }; }
    if (c && c[3] > 0.01) layers.push(c);
  }
  let bg = document.documentElement.dataset.theme === "light" ? [255, 255, 255] : [0, 0, 0];
  for (const l of layers.reverse()) bg = mix(bg, l, l[3]);
  return { bg, fade };
}
const own = (el) => [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
function fixContrast(el) {
  if (!own(el) || el.closest("svg, [aria-hidden='true'], [data-a11y-own], .visually-hidden")) return; // .visually-hidden: words only screen readers hear // data-a11y-own: the widget picks its own
  const st = getComputedStyle(el), c = rgb(st.color); if (!c || st.visibility === "hidden") return;
  const b = behind(el); if (!b) return;
  // caught mid-fade (a panel fading between notices: KTV's guide, Dec. 29, 2026): look again once it has settled, instead
  // of judging nearly see-through text and pushing it all the way to white; a few tries, then it's taken as it is
  if (b.fade < 0.98 && (el.a11yTries = (el.a11yTries || 0) + 1) <= 4) { setTimeout(() => checkSoon(el), 500); return; }
  if (b.bgs) { const worst = b.bgs.reduce((w, x) => (ratio(c, x) < ratio(c, w) ? x : w)); b.bg = worst; }
  const size = parseFloat(st.fontSize), large = size >= 24 || (size >= 18.66 && +st.fontWeight >= 700), need = (large ? 3 : 4.5) + 0.25; // a margin: a checker that sees the background a shade differently still agrees
  const seen = (t) => mix(b.bg, t, Math.min(1, c[3] * b.fade)); // the color as it lands on the screen
  if (ratio(seen(c), b.bg) >= need) return;
  const toward = ratio([255, 255, 255], b.bg) >= ratio([0, 0, 0], b.bg) ? [255, 255, 255] : [0, 0, 0];
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const n = mix(c, toward, t);
    if (ratio(seen(n), b.bg) >= need || t > 0.999) {
      el.dataset.a11yColor = "1";
      el.style.setProperty("color", `rgb(${n.map(Math.round).join(" ")})`, "important");
      return;
    }
  }
}
const TEXT = "p, span, b, strong, small, em, i, a, li, dd, dt, h1, h2, h3, h4, h5, h6, label, button, td, th, div, time";
// in small slices while the browser is idle, never a long pause that could catch a scroll (2,800 pieces of text on Home)
let roots = new Set(), work = [], queued = false;
const later = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 50));
function run(deadline) {
  for (const r of roots) { if (r.isConnected) { if (r.matches?.(TEXT)) work.push(r); if (r.querySelectorAll) work.push(...r.querySelectorAll(TEXT)); } }
  roots = new Set();
  // a busy page may never be idle: past the deadline, do a small batch anyway (a light-theme audit found Sweetest's
  // photo grid still waiting at 7 seconds), so the work always moves forward
  let n = 0;
  while (work.length && (deadline.timeRemaining() > 2 || (deadline.didTimeout && n++ < 60))) fixContrast(work.pop());
  if (work.length || roots.size) later(run, { timeout: 800 }); else queued = false;
}
function checkSoon(root) {
  roots.add(root);
  if (!queued) { queued = true; later(run, { timeout: 800 }); }
}
function recheckAll() { // the theme changed: back to each element's own color, then check again
  document.querySelectorAll("[data-a11y-color]").forEach((e) => { e.style.removeProperty("color"); delete e.dataset.a11yColor; });
  checkSoon(document.body);
}

// Tables that scroll sideways on a phone (WCAG 2.1.1; axe: scrollable-region-focusable): the box can be reached with Tab
// and scrolled with the arrow keys, and is named for its table, so the columns past the edge aren't out of reach
// (keyboard walk-through and axe re-run, Dec. 28, 2026: Water & Sewer's bill table at 390).
const SCROLLBOX = ".table-wrap, .qb-table-wrap";
function fixScroll(box) {
  if (box.dataset.a11yScroll) return;
  box.dataset.a11yScroll = "1";
  if (box.querySelector("a[href],button,input,select,textarea,[tabindex]")) return; // something in it takes focus already
  const t = box.querySelector("table"), cap = t?.querySelector("caption")?.textContent.trim();
  const head = box.closest("section, .card, figure")?.querySelector("h2, h3, h4, figcaption")?.textContent.trim();
  box.setAttribute("tabindex", "0"); box.setAttribute("role", "region"); box.setAttribute("aria-label", cap || head || "Table");
}

export function startA11y() {
  checkSoon(document.body);
  new MutationObserver(recheckAll).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", recheckAll);
  document.querySelectorAll(CHART).forEach(fixChart);
  document.querySelectorAll(NAMED).forEach(fixName);
  document.querySelectorAll(SCROLLBOX).forEach(fixScroll);
  new MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.matches(CHART)) fixChart(n);
      else if (n.querySelector) n.querySelectorAll(CHART).forEach(fixChart);
      checkSoon(n);
      if (n.matches(NAMED)) fixName(n);
      if (n.querySelector) n.querySelectorAll(NAMED).forEach(fixName);
      if (n.matches(SCROLLBOX)) fixScroll(n);
      if (n.querySelector) n.querySelectorAll(SCROLLBOX).forEach(fixScroll);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
