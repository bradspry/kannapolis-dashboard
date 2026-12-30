// Dixie Cleaners, 307 Jackson Park Rd: dry cleaning and laundry, family owned since 1969 (Dec. 20, 2026: "one
// more widget for tonight: https://www.dixie-cleaners.com"; "pay attention to their Request a Pickup button"). Open now
// (on Kannapolis' clock), the Request a Pickup button (the shop's own customer portal), the free weekly pickup and
// delivery route, services, and the shop's story. From data/generated/dixie.json (etl/build_dixie.py; hand-kept from the
// shop's own pages in data/manual/dixie.json).
import { h, fill, cardNow } from "../ui.js";
import { fmtClock } from "./made.js";
import { kt } from "./sundial.js";

const mins = (t) => { const [hh, mm] = t.split(":").map(Number); return hh * 60 + mm; };
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
/** Day of the week on Kannapolis' clock, whatever the visitor's time zone. */
const ktDay = (d) => WEEKDAY[d.toLocaleDateString("en-US", { timeZone: "America/New_York", weekday: "short" })];
const hoursOn = (D, day) => D.hours.find((x) => x.days.includes(day));

/** Posted hours, not a live open/closed call (Dec. 24, 2026: "every shop's status line show posted hours"): today's
 *  hours, or the day off and the next posted opening. */
export function openState(D, now = cardNow()) {
  const day = ktDay(now), today = hoursOn(D, day);
  if (today) return { open: false, text: `○ Today ${fmtClock(today.open)} – ${fmtClock(today.close)}` };
  for (let i = 1; i <= 7; i++) {
    const next = hoursOn(D, (day + i) % 7);
    if (next) return { open: false, text: `○ Closed today · opens ${i === 1 ? "tomorrow" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][(day + i) % 7]} ${fmtClock(next.open)}` };
  }
  return { open: false, text: "○ Closed today" };
}

const status = (D, cls = "") => { const o = openState(D); return h("span", { class: `pk-status ${o.open ? "open" : ""} ${cls}` }, o.text); };
const logo = (D, cls = "") => h("span", { class: `dx-logo ${cls}` }, h("img", { src: D.logo, alt: D.logo_alt }));
/** The shop's own button: its customer portal's pickup request. */
const pickupBtn = (D, compact) => ext(D.pickup, "🧺 Request a Pickup ↗", `btn-primary dx-pickup${compact ? " compact" : ""}`);
const pic = (p, cls = "") => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });
/** The shop's motorized garment conveyor across the foot of the tile (Dec. 20, 2026: "dry cleaners have these
 *  motorized conveyors the clothes are hanging on. generate more clothing articles and the conveyor across the
 *  bottom"): an overhead rail on posts, its chain running, carrying shirts, slacks, dresses, blazers, a coat, bagged
 *  orders, uniforms (police, fire, Army, scrubs) and two pairs of tighty-whities along. Two copies of the same row slide left as one, so the loop never jumps (style.css, .dx-conv;
 *  transforms only, still under reduced motion). */
const HOOK = '<path d="M20 9.5V7.6c0-1.6 1.6-2.3 3-2.3a2.4 2.4 0 1 0-2.4-2.4" fill="none" stroke="#c9c9c9" stroke-width="1.5" stroke-linecap="round"/>';
const BAR = '<path d="M20 9.5 4 16.5h32Z" fill="none" stroke="#c9c9c9" stroke-width="1.5" stroke-linejoin="round"/>';
const SEAM = 'fill="none" stroke="rgb(0 0 0 / .22)" stroke-width="1"';
const GARMENTS = {
  shirt: (c) => HOOK + BAR + `<path d="M12 13.5 4 17v8l5-1.5V46h22V23.5l5 1.5v-8l-8-3.5c-1.2 2.6-4.2 4.2-8 4.2s-6.8-1.6-8-4.2Z" fill="${c}"/><path d="M20 17.7V46M16.5 14.5l3.5 3.2 3.5-3.2" ${SEAM}/>`,
  pants: (c) => HOOK + BAR + `<path d="M8 16.5h24l-1.5 33h-6.5L20 26l-4 23.5H9.5Z" fill="${c}"/><path d="M8.2 19.5h23.6M20 19.5v6" ${SEAM}/>`,
  dress: (c) => HOOK + BAR + `<path d="M15 13l-2 6 2.5 5L7 50h26l-8.5-26 2.5-5-2-6c-1 1.6-2.6 2.6-5 2.6s-4-1-5-2.6Z" fill="${c}"/><path d="M15.5 24h9" ${SEAM}/>`,
  blazer: (c) => HOOK + BAR + `<path d="M12 13 3 17.5 4 44l5-1V48h22v-5l5 1 1-26.5L28 13l-8 10Z" fill="${c}"/><path d="M12 13l5 13M28 13l-5 13M20 23v25" ${SEAM}/><circle cx="20" cy="33" r=".9" fill="rgb(0 0 0 / .35)"/><circle cx="20" cy="39" r=".9" fill="rgb(0 0 0 / .35)"/>`,
  coat: (c) => HOOK + BAR + `<path d="M12 13 4 17l-1 33h6v4h22v-4h6l-1-33-8-4-8 7Z" fill="${c}"/><path d="M20 20v34M12 13l3 9M28 13l-3 9M9 36h6M25 36h6" ${SEAM}/>`,
  // the funny ones (Dec. 20, 2026: "add a few funny things like white mens underwear and some uniforms"), and the
  // uniforms the shop cleans at a discount: military, first responders, ROTC
  briefs: (c) => HOOK + BAR + `<path d="M20 16.5v4" stroke="#c9c9c9" stroke-width="1.2"/><path d="M9 20.5h22l-1 7c-3.5 1-6 3.2-7.5 7h-5c-1.5-3.8-4-6-7.5-7Z" fill="${c}"/><path d="M9.2 22.5h21.6" stroke="#9fb3c8" stroke-width="1.6"/><path d="M17 27.5c1 1.6 1.5 3.4 1.6 5" ${SEAM}/>`,
  police: (c) => GARMENTS.shirt(c) + `<path d="M24.5 23.5l2.2-.8 2.2.8v2.3c0 1.3-1 2.2-2.2 2.7-1.2-.5-2.2-1.4-2.2-2.7Z" fill="#e2c35a"/><rect x="11" y="23" width="6" height="1.2" fill="#c9c9c9"/><path d="M5 18.2l3.6-1.6M35 18.2l-3.6-1.6" stroke="#e2c35a" stroke-width="1.2"/>`,
  fire: (c) => GARMENTS.coat(c) + `<path d="M4 40h32M4 44h32M9 30h22" stroke="#d8e06a" stroke-width="2.2"/><path d="M4 40h32M4 44h32M9 30h22" stroke="#c9ccd1" stroke-width=".7"/>`,
  camo: (c) => GARMENTS.blazer(c) + `<g fill="rgb(40 46 30 / .55)"><ellipse cx="10" cy="24" rx="3" ry="1.6"/><ellipse cx="27" cy="20" rx="2.4" ry="1.4"/><ellipse cx="14" cy="38" rx="2.6" ry="1.5"/><ellipse cx="28" cy="34" rx="3" ry="1.6"/><ellipse cx="22" cy="44" rx="2.2" ry="1.2"/></g><g fill="rgb(150 130 90 / .6)"><ellipse cx="31" cy="27" rx="2.2" ry="1.3"/><ellipse cx="8" cy="33" rx="2" ry="1.1"/><ellipse cx="18" cy="30" rx="1.8" ry="1"/></g>`,
  scrubs: (c) => GARMENTS.shirt(c) + `<path d="M15.5 14.5 20 21l4.5-6.5" fill="none" stroke="rgb(0 0 0 / .3)" stroke-width="1"/><rect x="23" y="28" width="5" height="4" rx=".6" fill="none" stroke="rgb(0 0 0 / .3)" stroke-width=".9"/><path d="M14.5 24h2M15.5 23v2" stroke="#d64545" stroke-width=".9"/>`,
  bag: (c) => HOOK + `<path d="M20 9 6 16v38h28V16Z" fill="rgb(235 240 245 / .28)" stroke="rgb(235 240 245 / .55)" stroke-width="1"/><path d="M12 15 4 18.5v7l5-1.4V44h22V24.1l5 1.4v-7L28 15c-1.2 2.4-4.2 3.8-8 3.8s-6.8-1.4-8-3.8Z" fill="${c}" opacity=".85"/><rect x="13" y="47" width="14" height="5" rx="1" fill="#f3e9c6"/><path d="M15 49.5h10" stroke="#8a7a4a" stroke-width=".8"/>`,
};
const RACK = [["shirt", "#f2f2f2"], ["pants", "#3d4a5c"], ["police", "#24324a"], ["dress", "#b23a48"], ["dress", "#ff8fb1"], ["briefs", "#fbfbfb"], ["shirt", "#8fbfe0"],
  ["bag", "#f2f2f2"], ["dress", "#f2a531"], ["camo", "#6b7553"], ["blazer", "#2b2b30"], ["shirt", "#2e9e57"], ["scrubs", "#5aa9a4"], ["dress", "#2fb5c9"], ["coat", "#a8865a"], ["pants", "#c7b48f"],
  ["fire", "#b99a5a"], ["dress", "#6a4fa3"], ["dress", "#e8e04a"], ["briefs", "#fbfbfb"], ["bag", "#8fbfe0"], ["shirt", "#f4d35e"], ["blazer", "#55606e"], ["dress", "#e2477a"], ["shirt", "#ffffff"]];
const garment = ([kind, color], i) => { const el = h("span", { class: `dx-g g-${kind} s${i % 4}` }); el.innerHTML = `<svg viewBox="0 0 40 56">${GARMENTS[kind](color)}</svg>`; return el; };
const rail = () => h("div", { class: "dx-conv", "aria-hidden": "true" },
  h("i", { class: "dx-beam" }, h("i", { class: "dx-chain" })), h("i", { class: "dx-post l" }), h("i", { class: "dx-post r" }),
  h("div", { class: "dx-belt" }, ...[0, 1].map(() => h("div", { class: "dx-set" }, RACK.map(garment)))));

export function dixieTile(D, size, head) {
  const top = h("div", { class: "lib-tile-head" }, head("hanger", D.color, D.name), logo(D, "in-tile"));
  const facts = h("p", { class: "tile-meta" }, "Dry cleaning, laundry and alterations · free pickup & delivery");
  if (size === "s") return h("div", { class: "tile-body" }, top, status(D), facts);
  // Dec. 29, 2026: the medium tile "needs more info": what the shop does and the free route, not just hours and the button
  if (size === "m") return h("div", { class: "tile-body dx-body" }, top,
    h("div", { class: "dx-m" },
      h("div", { class: "dx-m-l" }, status(D, "big"), pickupBtn(D, true)),
      h("div", { class: "dx-m-r" },
        h("p", { class: "tile-meta" }, "Dry cleaning, laundry & alterations"),
        h("p", { class: "tile-meta" }, h("b", {}, "Free pickup & delivery"), " · since 1969"))),
    rail());
  return h("div", { class: "tile-body dx-body" }, top, h("div", { class: "dx-l" },
    h("div", { class: "dx-now" }, status(D, "big"), facts, h("p", { class: "tile-meta" }, D.tagline), pickupBtn(D, true),
      h("a", { class: "dx-call", href: tel(D.phone) }, `📞 Call ${D.phone}`)),
    h("div", { class: "dx-side" }, pic(D.photos.store, "dx-pic"),
      h("p", { class: "tile-meta" }, h("b", {}, "Free route: "), D.route.schedule.map(([a, b]) => `${a.replace(" pickup", "")} pickup, back ${b.replace("delivered ", "")}`).join(" · ")),
      h("p", { class: "tile-meta" }, D.hours_text))), rail());
}

export function renderDixie(D) {
  const R = D.route, L = D.links;
  fill(document.getElementById("dixie-body"),
    h("section", { class: "card dx-hero" }, logo(D, "big"),
      h("div", {},
        h("p", { class: "dx-tag" }, D.tagline),
        status(D, "big"),
        h("p", {}, D.hours_text, h("span", { class: "tile-meta" }, ` · ${D.hours_note}`)),
        pickupBtn(D),
        h("p", { class: "tile-meta" }, "Opens Dixie's own customer site, where you register for pickup."),
        h("p", { class: "el-links" }, h("a", { href: D.map, target: "_blank", rel: "noopener" }, D.address), " · Store ",
          h("a", { href: tel(D.phone) }, D.phone), " · Route ", h("a", { href: tel(D.route_phone) }, D.route_phone), " · ",
          h("a", { href: `mailto:${D.email}` }, D.email))),
      rail()), // the tile's conveyor runs along the foot of the window's hero too (Dec. 20, 2026)
    pic(D.photos.store, "dx-wide"),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Free pickup and delivery"),
        h("p", {}, R.what),
        h("ul", { class: "gem-prices", role: "list" }, R.schedule.map(([a, b]) => h("li", {}, h("span", {}, a), h("b", {}, b)))),
        h("p", {}, R.how),
        h("p", { class: "tile-meta" }, `Serving ${R.areas.slice(0, -1).join(", ")} and ${R.areas.at(-1)}.`),
        h("p", { class: "el-links" }, ext(L.route, "How the route works ↗"), " · ", ext(D.portal, "Client portal ↗"))),
      h("section", { class: "card dx-story" }, h("h3", {}, "The Dixie family"),
        pic(D.photos.owner, "dx-owner"),
        h("p", {}, D.story),
        h("p", { class: "dx-quote" }, `“${D.owner_quote}” — Jeremy`),
        h("p", { class: "tile-meta" }, D.rewards))),
    h("section", { class: "card" }, h("h3", {}, "What they clean"),
      h("ul", { class: "dx-services", role: "list" }, D.services.map(([name, what]) => h("li", {}, h("b", {}, name), h("span", {}, what)))),
      h("p", { class: "tile-meta" }, "🇺🇸 ", D.thanks)),
    h("section", { class: "card" }, h("h3", {}, "In the community"),
      h("p", {}, D.partners.text),
      h("p", { class: "tile-meta" }, `${D.partners.race} is one of the City's `, h("a", { href: "#events" }, "Run Kannapolis"), " races; next year's dates show in Upcoming Events once posted.")),
    h("p", { class: "el-links" }, ext(L.site, "dixie-cleaners.com ↗"), " · ", ext(L.services, "Services ↗"), " · ", ext(L.faq, "FAQ ↗"), " · ",
      ext(L.partners, "Community partners ↗"), " · ", ext(L.facebook, "Facebook ↗"), " · ", ext(L.instagram, "Instagram ↗")),
    h("p", { class: "note" }, `From Dixie Cleaners' own website, read Dec. 20, 2026; photos and logo are the shop's. ${D.fine_print}`));
}
