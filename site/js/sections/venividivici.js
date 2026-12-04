// Veni Vidi Vici Cafe, 804 N Main St: coffee, tea and pastries in a house with a porch. From
// data/manual/venividivici.json; its posted hours are checked daily (etl/build_shops.py parse_venividivici).
import { h, fill } from "../ui.js";
import { hoursTable } from "./made.js";
import { shopStatus, hoursSummary } from "./shop.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const logo = (v, cls) => h("span", { class: `el-logo ${cls} vv-logo` }, h("img", { src: v.logo, alt: `${v.name} logo` }));
const pic = (p, cls) => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });
const chips = (list, compact) => h("ul", { class: `vv-chips${compact ? " compact" : ""}`, role: "list" }, list.map((x) => h("li", {}, x)));
/** The cafe's "friendly" list as who it's friendly to, to follow the tile's "Friendly to" heading ("Kid friendly" is "Kids"). */
const WHO = { "Gluten-free": "Gluten-free eaters", Vegan: "Vegans", Dog: "Dogs", Kid: "Kids", "Work-from-home": "Remote workers" };
const short = (v) => v.friendly.map((f) => f.replace(" friendly", "")).map((f) => WHO[f] || f);
const buttons = (v, compact) => h("div", { class: "el-btns" }, h("a", { class: `btn-primary el-call${compact ? " compact" : ""}`, href: tel(v.phone), "aria-label": `Call ${v.name}, ${v.phone}` }, "📞 Call"),
  ext(v.map, "Directions ↗", `pill-btn el-shop-2${compact ? " compact" : ""}`));

/** The owner at the right of the header (medium and up), like the other shops. */
function headWithOwner(v, size, head) {
  const hd = head("cup", v.color, v.short);
  if (v.owner_photo && size !== "s") {
    hd.classList.add("tile-head-chief");
    hd.append(h("div", { class: "tile-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, v.owner), h("span", {}, "Owner")),
      h("img", { src: v.owner_photo, alt: `${v.owner}, owner`, loading: "lazy" })));
  }
  return hd;
}

export function vvTile(v, size, head) {
  const top = h("div", { class: "lib-tile-head" }, headWithOwner(v, size, head), logo(v, size));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, v.kind), shopStatus(v, { compact: true }),
    h("p", { class: "tile-meta el-where" }, "📍 ", v.address_short));
  if (size === "s") return h("div", { class: "tile-body" }, top, info);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-m" }, h("div", {}, info, buttons(v, true)), h("div", {}, pic(v.photos.pastries, "el-photo m vv-food"))));
  const friendly = [h("div", { class: "mini-head" }, "Friendly to"), chips(short(v), true)];
  if (size === "l") return h("div", { class: "tile-body" }, top, info,
    h("div", { class: "vv-pics" }, pic(v.photos.porch, ""), pic(v.photos.pastries, ""), pic(v.photos.espresso, "")), friendly, buttons(v, true));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-xl" },
    h("div", { class: "el-xl-side" }, info, h("p", { class: "vv-motto" }, v.motto), h("p", { class: "tile-meta el-xl-hours" }, "🕒 ", hoursSummary(v)), friendly, buttons(v, true)),
    h("div", {}, pic(v.photos.porch, "el-photo xl"))));
}

export function renderVv(v) {
  fill(document.getElementById("venividivici-body"),
    h("section", { class: "card el-hero vv-hero" }, logo(v, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, `${v.kind} · North Main Street`), h("p", { class: "el-tagline" }, v.tagline), shopStatus(v),
        h("p", { class: "tile-meta" }, ext(v.map, `${v.address} ↗`), " · ", h("a", { href: tel(v.phone) }, `☎ ${v.phone}`))),
      h("div", { class: "el-hero-actions" }, buttons(v))),
    h("section", { class: "card" }, h("p", { class: "vv-motto" }, v.motto), h("div", { class: "vv-pics win" }, Object.values(v.photos).map((p) => pic(p, "")))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Hours"), hoursTable(v), h("p", { class: "tile-meta" }, v.hours_note)),
      h("section", { class: "card" }, h("h3", {}, "Come as you are"), chips(v.friendly),
        h("h3", { class: "el-special-h" }, "Drinks from its menu"), chips(v.drinks),
        h("p", { class: "tile-meta" }, "From older menu pages on the cafe's website, so ask what's being made today."))),
    h("section", { class: "card" }, h("h3", {}, "About the cafe"),
      v.owner_photo ? h("div", { class: "el-owner-card" }, h("img", { src: v.owner_photo, alt: `${v.owner}, owner of ${v.name}`, loading: "lazy" }),
        h("div", {}, h("b", {}, v.owner), h("span", {}, `Owner, ${v.name}`))) : null,
      h("p", {}, v.about),
      h("p", { class: "el-links" }, "Follow along: ", v.social.flatMap((s, i) => [i ? " · " : null, ext(s.url, `${s.label} ↗`)]))),
    h("p", { class: "note" }, "Machine-parsed from ", ext(v.site, "venividivicicafe.com"), ", with its posted hours checked once a day. Photos: Veni Vidi Vici Cafe (its website, and ", ext(v.owner_photo_url, `${v.owner}'s from its Instagram`), "). Hours can change: call before you go."));
}
