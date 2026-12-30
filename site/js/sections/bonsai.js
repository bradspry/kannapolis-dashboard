// Bonsai Kitchen, 930 Floyd St: modern Asian and sushi (Japanese and Thai), sushi and hibachi, lunch and dinner on weekdays (Dec. 30, 2026:
// "new food widget: https://bonsai-kitchen.com"). Today's posted hours (never a live open/closed call), the Kannapolis
// Roll, build-a-plate prices, appetizers, the sushi rolls and both menu pages. From data/generated/bonsai.json
// (etl/build_bonsai.py; hand-kept from the restaurant's own site and posted hours in data/manual/bonsai.json).
import { h, fill, cardNow } from "../ui.js";
import { fmtClock } from "./made.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Day of the week on Kannapolis' clock, whatever the visitor's time zone. */
const ktDay = (d) => WEEKDAY[d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" })];
const mealsOn = (B, day) => B.hours.filter((x) => x.days.includes(day));
const span = (m) => `${fmtClock(m.open)}–${fmtClock(m.close)}`;

/** Posted hours, not a live open/closed call: today's lunch and dinner, or the day off and the next opening. */
export function bonsaiState(B, now = cardNow()) {
  const day = ktDay(now), today = mealsOn(B, day);
  if (today.length) return `○ Today ${today.map(span).join(" · ")}`;
  for (let i = 1; i <= 7; i++) {
    const next = mealsOn(B, (day + i) % 7);
    if (next.length) return `○ Closed today · opens ${i === 1 ? "tomorrow" : DAY[(day + i) % 7]} ${fmtClock(next[0].open)}`;
  }
  return "○ Closed today";
}

const status = (B, cls = "") => h("span", { class: `pk-status ${cls}` }, bonsaiState(B));
const pic = (p, cls = "") => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });
const roll = (B) => h("p", { class: "bk-roll" }, h("span", { "aria-hidden": "true" }, "🍣 "), h("b", {}, `${B.local_roll.name} ${B.local_roll.price}`), `: ${B.local_roll.what}`);
/** Call to order (Dec. 30, 2026: "I'd like to see a call button"): take out is called in, so the button says so. */
const callBtn = (B, compact) => h("a", { class: `btn-primary el-call bk-call${compact ? " compact" : ""}`, href: tel(B.phone) }, `📞 Call ${B.phone}`);
const where = (B) => h("p", { class: "tile-meta" }, "📍 ", B.address_short, " · ", h("a", { href: tel(B.phone) }, B.phone));

export function bonsaiTile(B, size, head) { // its inspections are in its window only, as for every place (Dec. 30, 2026)
  const top = head("bowl", B.color, B.name);
  const label = h("div", { class: "bb-next-label" }, `${B.kind} · ${B.address_short}`);
  if (size === "s") return h("div", { class: "tile-body" }, top, label, status(B), h("p", { class: "tile-meta" }, "Sushi, hibachi, curries and noodles"));
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top bk-m" },
    h("div", {}, label, status(B), h("p", { class: "tile-meta" }, "Sushi, hibachi, curries and noodles"), callBtn(B, true)), pic(B.hero, "bk-pic")));
  return h("div", { class: "tile-body bk-tile" }, top, pic(B.hero, "bk-hero-pic"),
    h("div", { class: "bk-info" }, label, status(B, "big"), roll(B), h("p", { class: "tile-meta" }, "📍 ", B.address_short), callBtn(B, true)));
}

const list = (rows) => h("ul", { class: "gem-prices", role: "list" }, rows.map(([a, b]) => h("li", {}, h("span", {}, a), h("b", {}, b))));

export function renderBonsai(B) {
  const L = B.links; // its inspections: main.js adds the shared card (inspections.js)
  fill(document.getElementById("bonsai-body"),
    h("section", { class: "card bk-hero" }, pic(B.hero, "bk-wide"),
      h("div", { class: "bk-hero-text" },
        h("div", { class: "bb-next-label" }, `${B.kind} · ${B.where}`),
        status(B, "big"),
        h("p", {}, B.hours_text, h("span", { class: "tile-meta" }, ` · ${B.hours_note}`)),
        callBtn(B),
        h("p", { class: "el-links" }, ext(B.map, `${B.address} ↗`), " · ", h("a", { href: tel(B.phone) }, B.phone), " · ", h("a", { href: `mailto:${B.email}` }, B.email)),
        h("p", { class: "dx-quote" }, `“${B.promise}”`))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Build a plate"), h("p", {}, B.plate.how), list(B.plate.proteins),
        h("ul", { class: "dx-services", role: "list" }, B.plate.dishes.map(([a, b]) => h("li", {}, h("b", {}, a), h("span", {}, b))))),
      h("section", { class: "card" }, h("h3", {}, "Kannapolis' own roll"), roll(B), pic(B.hibachi, "bk-side-pic"),
        h("h3", {}, "Appetizers"), list(B.appetizers), h("p", { class: "tile-meta" }, B.soups))),
    h("section", { class: "card" }, h("h3", {}, "Sushi rolls"),
      h("div", { class: "bk-rolls" }, B.rolls.map((g) => h("div", {}, h("div", { class: "mini-head" }, g.group), list(g.items))))),
    h("section", { class: "card" }, h("h3", {}, "Dine in, take out or pick up"),
      h("ul", { class: "dx-services", role: "list" }, B.ways.map(([a, b]) => h("li", {}, h("b", {}, a), h("span", {}, b))))),
    h("section", { class: "card" }, h("h3", {}, "The whole menu"),
      h("div", { class: "bk-menus" }, B.menu_pages.map((p) => h("a", { href: p.src, target: "_blank", rel: "noopener" }, pic(p, "bk-menu-pic")))),
      h("p", { class: "tile-meta" }, B.menu_note)),
    h("p", { class: "el-links" }, ext(L.site, "bonsai-kitchen.com ↗"), " · ", ext(L.facebook, "Facebook ↗"), " · ", ext(L.instagram, "Instagram ↗")),
    h("p", { class: "note" }, "From Bonsai Kitchen's own website, read Dec. 30, 2026 (photos and menu are the restaurant's), and its posted hours and phone. Prices as the menu shows them; call to check."));
}
