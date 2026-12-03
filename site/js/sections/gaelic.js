// Gaelic Alley Irish Pub, 114 S Main St (etl/build_gaelicalley.py): open now, Irish beers on draft, this season's
// cocktails and any events on its calendar. Friday and Saturday hours run to 1 AM (made.js knows "25:00").
import { h, fill } from "../ui.js";
import { statusLine, hoursTable } from "./made.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const logo = (g, cls) => h("span", { class: `el-logo ${cls} ga-logo` }, h("img", { src: g.logo, alt: "Gaelic Alley Irish Pub logo" }));
const pic = (p, cls) => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });

/** Events that haven't ended. */
export const pubEvents = (g, now = new Date()) => (g.events || []).filter((e) => new Date(e.end?.length > 10 ? e.end : `${(e.end || e.start).slice(0, 10)}T23:59`) > now);
const eventWhen = (e) => {
  const allDay = e.start.length === 10, d = new Date(allDay ? `${e.start}T12:00` : e.start);
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + (allDay ? "" : ` · ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "")}`);
};
const eventList = (list) => h("ul", { class: "ga-events", role: "list" }, list.map((e) => h("li", {}, h("b", {}, eventWhen(e)), e.url ? ext(e.url, e.name) : h("span", {}, e.name))));
const drafts = (g) => h("ul", { class: "ga-drafts", role: "list" }, g.drafts.map((d) => h("li", {}, d)));
const cocktails = (g, n = 99) => h("ul", { class: "ga-cocktails", role: "list" }, (g.cocktails || []).slice(0, n).map((c) => h("li", {}, h("b", {}, c.name), h("p", {}, c.what))));
const buttons = (g, compact) => h("div", { class: "el-btns" }, ext(g.menu_url, "Drinks menu ↗", `btn-primary el-shop${compact ? " compact" : ""}`),
  ext(g.map, "Directions ↗", `pill-btn el-shop-2${compact ? " compact" : ""}`));

/** The owner at the right of the header (medium and up), like the other shops. */
function headWithOwner(g, size, head) {
  const hd = head("mug", g.color, "Gaelic Alley");
  if (g.owner_photo && size !== "s") {
    hd.classList.add("tile-head-chief");
    hd.append(h("div", { class: "tile-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, g.owner), h("span", {}, "Owner")),
      h("img", { src: g.owner_photo, alt: `${g.owner}, owner`, loading: "lazy" })));
  }
  return hd;
}

export function gaelicTile(g, size, head) {
  const ev = pubEvents(g), top = h("div", { class: "lib-tile-head" }, headWithOwner(g, size, head), logo(g, size));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, `Irish pub · Est. ${g.est}`), statusLine(g, "", { compact: true }),
    h("p", { class: "tile-meta el-where" }, "📍 ", g.address_short, " · downtown"));
  const next = ev.length ? [h("div", { class: "mini-head" }, "Coming up"), eventList(ev.slice(0, size === "xl" ? 4 : 2))] : null;
  if (size === "s") return h("div", { class: "tile-body" }, top, info);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-m" }, h("div", {}, info, buttons(g, true)), h("div", {}, pic(g.bar, "el-photo m"))));
  if (size === "l") return h("div", { class: "tile-body" }, top, info, pic(g.bar, "el-photo ga-bar"),
    h("div", { class: "ga-two" }, h("div", {}, h("div", { class: "mini-head" }, "Irish on draft"), drafts(g)),
      h("div", {}, next || [h("div", { class: "mini-head" }, "Seasonal cocktails"), h("ul", { class: "ga-drafts", role: "list" }, (g.cocktails || []).slice(0, 5).map((c) => h("li", {}, c.name)))])),
    buttons(g, true));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-xl" },
    h("div", { class: "el-xl-side" }, info, h("div", { class: "mini-head" }, "Irish on draft"), drafts(g), next, buttons(g, true)),
    h("div", {}, pic(g.bar, "el-photo xl"), h("div", { class: "mini-head" }, "Seasonal cocktails"), cocktails(g, 3))));
}

export function renderGaelic(g) {
  const ev = pubEvents(g);
  fill(document.getElementById("gaelicalley-body"),
    h("section", { class: "card el-hero ga-hero" }, logo(g, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, `Irish pub · Est. ${g.est} · South Main Street`), h("p", { class: "el-tagline" }, g.tagline), statusLine(g),
        h("p", { class: "tile-meta" }, ext(g.map, `${g.address} ↗`), " · ", h("a", { href: tel(g.phone) }, `☎ ${g.phone}`))),
      h("div", { class: "el-hero-actions" }, buttons(g))),
    h("section", { class: "card el-photo-card" }, pic(g.bar, "el-photo win")),
    ev.length ? h("section", { class: "card" }, h("h3", {}, "Coming up"), eventList(ev), h("p", { class: "tile-meta" }, ext(g.events_url, "The pub's calendar ↗"))) : null,
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Irish on draft"), drafts(g), h("p", { class: "tile-meta" }, "Ask about the other drafts on rotation."),
        h("h3", { class: "el-special-h" }, "Beer combinations"), h("ul", { class: "ga-combos", role: "list" }, g.combos.map(([n, w]) => h("li", {}, h("b", {}, n), h("span", {}, w))))),
      h("section", { class: "card" }, h("h3", {}, "Hours"), hoursTable(g), h("h3", { class: "el-special-h" }, "Food"), h("p", {}, g.food))),
    g.cocktails?.length ? h("section", { class: "card" }, h("h3", {}, "Seasonal cocktails"), cocktails(g), h("p", { class: "tile-meta" }, ext(g.menu_url, "The whole drinks menu, with the Irish whiskeys, bourbons and mocktails ↗"))) : null,
    h("section", { class: "card" }, h("h3", {}, "About the pub"),
      g.owner_photo ? h("div", { class: "el-owner-card" }, h("img", { src: g.owner_photo, alt: `${g.owner}, owner of Gaelic Alley`, loading: "lazy" }),
        h("div", {}, h("b", {}, g.owner), h("span", {}, "Owner, Gaelic Alley Irish Pub"))) : null,
      h("div", { class: "ga-photos" }, pic(g.photo, ""), ...g.photos.map((p) => pic(p, ""))), h("p", {}, g.history),
      ev.length ? null : h("p", { class: "tile-meta" }, "Nothing is on its ", ext(g.events_url, "event calendar"), " right now; it has held live music, bourbon tastings and a St. Patrick's Day block party."),
      h("p", { class: "el-links" }, ext(g.submit_url, "Musicians and food trucks: get in touch ↗"), " · ", h("a", { href: `mailto:${g.email}` }, `✉ ${g.email}`)),
      h("p", { class: "el-links" }, "Follow along: ", g.social.flatMap((s, i) => [i ? " · " : null, ext(s.url, `${s.label} ↗`)]))),
    h("p", { class: "note" }, "From ", ext(g.site, "gaelicalley.com"), ", which asks if you're 21 or older. Cocktails and events are read once a day; hours and the rest are machine-parsed from the same site. Hours can change: call before you go."));
}
