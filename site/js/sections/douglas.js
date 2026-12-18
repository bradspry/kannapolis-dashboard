// Douglas Vineyards, 7696 Freeze Rd: a family-owned Kannapolis winery (open since 2015), sweet fruit and muscadine
// wines plus dry ones, open Friday to Sunday. From data/manual/douglas.json (its website, read Dec. 8, 2026); its posted
// address and hours are checked daily (etl/build_shops.py parse_douglas). The online store (Vinoshipper) is linked.
import { h, fill } from "../ui.js";
import { hoursTable } from "./made.js";
import { shopStatus, hoursSummary } from "./shop.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const logo = (d, cls) => h("span", { class: `el-logo ${cls} dv-logo` }, h("img", { src: d.logo, alt: `${d.name} logo` }));
const pic = (p, cls = "") => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });
/** Each wine in the glass it's traditionally served in, filled with its color (douglas.json `glass`, `color`):
 *  bowl outline, the wine as a fill clipped to the bowl below `level`, then stem and foot. viewBox 0 0 40 64. */
const GLASS = {
  bordeaux: { bowl: "M11 5 C9.5 17 9.5 26 20 30.5 C30.5 26 30.5 17 29 5 Z", level: 16, stem: [30.5, 55] },
  burgundy: { bowl: "M14 7 C4 15 5 29.5 20 31 C35 29.5 36 15 26 7 Z", level: 17, stem: [31, 55] },
  white: { bowl: "M13.5 8 C12.5 18 13 26 20 28.5 C27 26 27.5 18 26.5 8 Z", level: 17, stem: [28.5, 55] },
  rose: { bowl: "M11.5 7 C13 9 13.5 11 13 13 C11.5 21 13.5 27 20 28.5 C26.5 27 28.5 21 27 13 C26.5 11 27 9 28.5 7 Z", level: 17, stem: [28.5, 55] },
  port: { bowl: "M14 18 C13 28 15 33.5 20 34.5 C25 33.5 27 28 26 18 Z", level: 24, stem: [34.5, 49] },
};
let glassN = 0;
function glass(w, cls = "") {
  const id = `dvg${++glassN}`, c = w.color || "#7a1f3d", span = h("span", { class: `dv-glass ${cls}`, role: "img", "aria-label": `${w.name}${w.color_why ? `, ${w.color_why}` : ""}` });
  if (w.glass === "mug") { // mulled wine is served warm, in a mug
    span.innerHTML = `<svg viewBox="0 0 40 64" aria-hidden="true"><path d="M9 22h18v24a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" fill="${c}" opacity=".9"/><path d="M9 22h18v24a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4z" class="g-line"/><path d="M27 27h3a4 4 0 0 1 0 12h-3" class="g-line"/><path d="M14 18c-1-3 2-4 1-7M20 18c-1-3 2-4 1-7" class="g-line thin"/></svg>`;
    return span;
  }
  const g = GLASS[w.glass] || GLASS.white, [s0, s1] = g.stem, [mx, my] = g.bowl.slice(1).split(" "); // the bowl's starting point ("M11 5 …")
  span.innerHTML = `<svg viewBox="0 0 40 64" aria-hidden="true"><defs><clipPath id="${id}"><path d="${g.bowl}"/></clipPath></defs>`
    + `<path d="${g.bowl}" class="g-glass"/><rect x="0" y="${g.level}" width="40" height="40" fill="${c}" clip-path="url(#${id})"/>`
    + `<path d="${g.bowl}" class="g-line"/><path d="M20 ${s0}V${s1}" class="g-line"/><path d="M11 ${s1 + 1.5}Q20 ${s1 - 1.5} 29 ${s1 + 1.5}" class="g-line"/>`
    + `<path d="M${mx} ${Number(my) + 3}" class="g-shine"/></svg>`;
  return span;
}

/** November and December: the seasonal dessert wines are pouring. */
const inSeason = (d, now = new Date()) => d.seasonal?.months.includes(now.getMonth() + 1);
const bottles = (list, cls = "") => h("ul", { class: `dv-bottles ${cls}`, role: "list" }, list.map((w) => h("li", {}, glass(w), h("span", {}, w.name),
  w.price ? h("small", {}, `${w.price}${w.size && w.size !== "750 mL" ? ` · ${w.size}` : ""}`) : null)));
/** The window's wine list: bottle, name, the store's type, size and alcohol, its description, and its price (or "in the tasting room"). */
const wineRows = (list) => h("ul", { class: "dv-rows", role: "list" }, list.map((w) => h("li", {},
  glass(w),
  h("div", {}, h("b", {}, w.name), h("span", { class: "dv-meta" }, [w.type, w.size, w.abv ? `${w.abv} alcohol` : null].filter(Boolean).join(" · ")),
    w.desc ? h("p", {}, w.desc) : null),
  h("span", { class: "dv-price" }, w.price || h("small", {}, "In the tasting room")))));
const buttons = (d, compact) => h("div", { class: "el-btns" },
  h("a", { class: `btn-primary el-call${compact ? " compact" : ""}`, href: tel(d.phone), "aria-label": `Call ${d.name}, ${d.phone}` }, "📞 Call"),
  ext(d.map, "Directions ↗", `pill-btn el-shop-2${compact ? " compact" : ""}`),
  compact ? null : ext(d.store, "🍷 Shop online ↗", "pill-btn el-shop-2"));

/** The wines a tile shows: this season's dessert wines in November and December, otherwise a few from the list. */
function tileWines(d, n) {
  const priced = (list) => [...list.filter((w) => w.price), ...list.filter((w) => !w.price)]; // ones with a price first (from its online store)
  return inSeason(d) ? { head: "In season: dessert wines", list: priced(d.seasonal.wines).slice(0, n) } : { head: "A few of the wines", list: priced(d.wines.filter((_, i) => i % 3 === 0)).slice(0, n) };
}

export function douglasTile(d, size, head) {
  const top = h("div", { class: "lib-tile-head" }, head("wine", d.color, d.short), logo(d, size === "s" ? "" : "wide"));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, d.kind), shopStatus(d, { compact: true }),
    h("p", { class: "tile-meta el-where" }, "📍 ", d.address_short, " · Fri–Sun"));
  if (size === "s") return h("div", { class: "tile-body" }, top, info);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-m" }, h("div", {}, info, buttons(d, true)), h("div", {}, bottles(tileWines(d, 2).list, "compact"))));
  const w = tileWines(d, size === "l" ? 4 : 6);
  if (size === "l") return h("div", { class: "tile-body" }, top, info,
    h("div", { class: "mini-head" }, w.head), bottles(w.list, "compact"), h("p", { class: "tile-meta dv-tastings" }, "🍷 ", d.tastings), buttons(d, true));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-xl" },
    h("div", { class: "el-xl-side" }, info, h("p", { class: "tile-meta el-xl-hours" }, "🕒 ", hoursSummary(d)), h("p", { class: "tile-meta" }, d.tastings), buttons(d, true)),
    h("div", {}, h("div", { class: "mini-head" }, w.head), bottles(w.list, "compact")))); // no photos on the tile (Brad, Dec. 8, 2026)
}

export function renderDouglas(d) {
  const season = inSeason(d);
  const seasonal = h("section", { class: "card" }, h("h3", {}, "Seasonal dessert wines", season ? h("small", { class: "dv-now" }, " · pouring now") : null),
    h("p", { class: "tile-meta" }, d.seasonal.note, " The port-style wines in the online store come in 375 mL bottles."), wineRows(d.seasonal.wines));
  fill(document.getElementById("douglas-body"),
    h("section", { class: "card el-hero dv-hero-card" }, logo(d, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, `${d.kind} · Kannapolis`), h("p", { class: "el-tagline" }, d.tagline), shopStatus(d),
        h("p", { class: "tile-meta" }, ext(d.map, `${d.address} ↗`), " · ", h("a", { href: tel(d.phone) }, `☎ ${d.phone}`))),
      h("div", { class: "el-hero-actions" }, buttons(d))),
    h("section", { class: "card" }, h("div", { class: "dv-pics" }, ["vineyard", "glass", "tasting", "porch"].map((k) => pic(d.photos[k])))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Hours"), hoursTable(d), h("p", { class: "tile-meta" }, d.hours_note)),
      h("section", { class: "card" }, h("h3", {}, "Tastings"), h("p", {}, d.tastings),
        h("h3", { class: "el-special-h" }, "More than wine"), h("ul", { class: "dv-more" }, d.more.map((x) => h("li", {}, x))),
        h("div", { class: "dv-pair" }, pic(d.photos.slushie), pic(d.photos.cheese)))),
    season ? seasonal : null,
    h("section", { class: "card" }, h("h3", {}, "The wines"),
      h("p", { class: "tile-meta" }, `Sweet fruit and muscadine wines, plus a selection of dry wines: ${d.wines.length} on the list. Prices, types and descriptions are from its online store (${d.store_note.discount}), as of ${new Date(`${d.store_note.as_of}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}; wines it doesn't carry online are in the tasting room. `, ext(d.store, "Order online for shipping ↗")),
      h("p", { class: "tile-meta dv-glass-note" }, d.glasses_note),
      wineRows(d.wines),
      d.store_only?.length ? [h("h3", { class: "el-special-h" }, "Also in the online store"), wineRows(d.store_only)] : null),
    season ? null : seasonal,
    h("section", { class: "card dv-events" }, pic(d.photos.wedding, "el-photo win"),
      h("div", {}, h("h3", {}, "Parties & weddings"), h("p", {}, h("b", {}, "Private parties: "), d.events.parties), h("p", {}, h("b", {}, "Weddings: "), d.events.weddings),
        h("p", { class: "el-links" }, ext(d.pages.contact, "Contact the winery ↗"), " · ", ext(d.pages.weddings, "Weddings ↗"), " · ", ext(d.pages.parties, "Private parties ↗")))),
    h("section", { class: "card" }, h("h3", {}, "About the “D”"),
      h("p", {}, `A family business, run by ${d.owners}. "${d.about}"`),
      h("p", {}, "Events happen all year; the winery posts them on ", ext(d.facebook, "its Facebook page ↗"), "."),
      h("p", { class: "el-links" }, ext(d.pages.reviews, "What visitors say ↗"), " · ", h("a", { href: `mailto:${d.email}` }, d.email))),
    h("p", { class: "note" }, "From ", ext(d.site, "douglasvineyardswines.com"), ", with its posted address and hours checked once a day, and its ", ext(d.store, "online store"), " (prices as saved Dec. 8, 2026); photos are the winery's. Hours may change for special events, so call before you go. Please enjoy responsibly; 21+ to drink."));
}
