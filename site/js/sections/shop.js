// Shopping tab: local shops, one widget each (Elle's Tique, Sweetest Beginnings, …). Products are read daily from
// each shop's home page (data/generated/<id>.json, etl/build_shops.py); hours and "open now" are worked out on the
// device. A shop can carry one dated event (a Black Friday sale), shown up to and on its day, and special hours for
// given dates (`special`: closed for Thanksgiving, open late on Black Friday), which override its weekly hours.
import { h, fill, cardNow, CARD } from "../ui.js";
import { hoursTable, fmtClock } from "./made.js";
import { videoLine, videoCard } from "./clips.js";
import { candle, featuredCandle } from "./candle.js";
import { showcase, featuredJewel, sparkles, jewelThumb } from "./jewel.js";

export const SHOPS = ["ellestique", "jems", "sweetest", "cardiacs", "spicetea", "cookcattle", "ktownmerch", "oldarmormerch", "lennon", "marketplace", "halfmoon", "surcee", "falls"]; // tile and window order
// An `online` shop (K-Town Connection Merch) has no storefront: no hours, open/closed or address, just its products.
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const mins = (t) => { const [hh, mm] = t.split(":").map(Number); return hh * 60 + mm; };
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const ymd = (d) => d.toLocaleDateString("en-CA");

// logo_wide: a long wordmark, cropped to fill (about 3:1); logo_half: a 2:1 logo shown whole on white
/** Owner photos: one (owner_photo), or several (owner_photos: 3 Jems' three sisters) shown like Old Armor's owners
 *  on its tile (tile-owners, owner-faces). Only the first carries the alt text, naming them together: which face is
 *  whose isn't claimed, so there are no per-owner name cards. */
const ownerPhotos = (s) => s.owner_photos || (s.owner_photo ? [s.owner_photo] : []);
const ownerImgs = (s, alt) => ownerPhotos(s).map((src, i) => h("img", { src, alt: i ? "" : alt, loading: "lazy" }));
const ownerWord = (s) => (s.owner_photo_who ? "Co-owner" : ownerPhotos(s).length > 1 ? "Owners" : "Owner");
/** Who the photo shows: the owner(s), or one of several owners (`owner_photo_who`: Surcee Scents' Shannon, of Stacy & Shannon). */
const pictured = (s) => s.owner_photo_who || s.owner;

export const shopLogo = (s, cls = "el-logo") => (s.logo ? h("span", { class: `${cls}${s.logo_wide ? " wide" : ""}${s.logo_half ? " half" : ""}` }, h("img", { src: s.logo, alt: `${s.name} logo` })) : null);

/** A day's hours: { open, close } or null (closed), with a date's special hours winning over the weekly ones. */
export function hoursOn(s, d) {
  const sp = (s.special || []).find((x) => x.date === ymd(d));
  if (sp) return sp.closed ? null : { open: sp.open, close: sp.close, special: sp.label || true };
  return s.hours.find((r) => r.days.includes(d.getDay())) || null;
}

/** Open now? If not, when it opens next (special hours included). */
export function shopOpen(s, now = cardNow()) {
  const t = now.getHours() * 60 + now.getMinutes(), today = hoursOn(s, now);
  if (CARD) return today ? { open: true, label: `Open ${fmtClock(today.open)} – ${fmtClock(today.close)} today` } : { open: false, label: "Closed today" }; // a share picture: the day's hours
  if (today && t >= mins(today.open) && t < mins(today.close)) {
    const left = mins(today.close) - t;
    return { open: true, label: left <= 60 ? `Open, closes soon (${fmtClock(today.close)})` : `Open until ${fmtClock(today.close)}` };
  }
  if (today && t < mins(today.open)) return { open: false, label: `Closed · opens ${fmtClock(today.open)} today` };
  for (let i = 1; i <= 7; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i);
    const r = hoursOn(s, d);
    if (r) return { open: false, label: `Closed · opens ${i === 1 ? "tomorrow" : DAYS[d.getDay()]} ${fmtClock(r.open)}` };
  }
  return { open: false, label: "Closed" };
}

/** Special hours in the next two weeks: "Thursday, Nov 26: Closed (Thanksgiving)". */
export function specialList(s, now = new Date(), { days = 14, max = 99, compact = false } = {}) {
  const from = ymd(now), to = ymd(new Date(now.getTime() + days * 864e5));
  const list = (s.special || []).filter((x) => x.date >= from && x.date <= to).sort((a, b) => a.date.localeCompare(b.date)).slice(0, max);
  if (!list.length) return null;
  return h("ul", { class: `gem-prices el-special${compact ? " compact" : ""}`, role: "list" }, list.map((x) => h("li", { class: x.date === from ? "today" : "" },
    h("span", {}, new Date(`${x.date}T12:00`).toLocaleDateString("en-US", compact ? { weekday: "short", month: "short", day: "numeric" } : { weekday: "long", month: "short", day: "numeric" }),
      x.label ? ` (${x.label})` : ""),
    h("b", {}, x.closed ? "Closed" : `${fmtClock(x.open)} – ${fmtClock(x.close)}`))));
}

export function shopStatus(s, { compact = false } = {}) {
  if (s.online) return h("span", { class: "pk-status open" }, "● Online shop · ships to you");
  if (!s.hours?.length && s.appointment) return h("span", { class: "pk-status" }, "○ ", h("a", { href: s.appointment.url, target: "_blank", rel: "noopener" }, s.appointment.label)); // a studio open by appointment (Surcee Scents)
  if (!s.hours?.length) return h("span", { class: "pk-status" }, "○ ", s.phone ? h("a", { href: `tel:${s.phone.replace(/\D/g, "")}` }, "Call for hours") : "Hours not posted"); // a shop that posts no hours
  const st = shopOpen(s);
  return h("span", { class: `pk-status ${st.open ? "open" : ""}` }, st.open ? "● " : "○ ", compact ? st.label.replace(/^Closed · o/, "O") : st.label);
}

/** The shop's event while it's coming up (from show_from) through its day; null otherwise. Adds a `when` label. */
export function shopEvent(s, now = new Date()) {
  const e = s.event, today = ymd(now);
  if (!e || today > e.date || (e.show_from && today < e.show_from)) return null;
  const days = Math.round((new Date(`${e.date}T12:00`) - new Date(`${today}T12:00`)) / 864e5);
  const when = days === 0 ? "Today" : days === 1 ? "Tomorrow" : new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
  return { ...e, days, when };
}
export function eventLine(s, { compact = false } = {}) {
  const e = shopEvent(s);
  if (!e) return null;
  const when = compact && e.days > 1 ? new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) : e.when;
  // compact: the two-line clamp sits on an inner span, so a third line can't peek into the padding
  return h("p", { class: `el-event${compact ? " compact" : ""}` }, h("span", { class: "el-event-text" }, h("b", {}, `${when}: `), e.title, compact ? null : ` · ${e.detail}`));
}

/** One product: picture, name, price (and the struck-through price on sale). */
export function item(a, { compact = false, jewel = false } = {}, n = 0) {
  // `jewel` (Falls Jewelers' tile): the name without its carat weight and metal ("Signature Diamond Necklace"), in full,
  // and no category beside the price (Brad); the window keeps both
  if (jewel) a = { ...a, name: a.name.replace(/, [\d.]+ ct\b.*$|, \d+K [\w-]+ gold$/, ""), note: null };
  return h("li", { class: `el-item${compact ? " compact" : ""}${jewel ? " jw-item" : ""}` },
    h("a", { href: a.url, target: "_blank", rel: "noopener", class: "el-item-link" },
      a.image ? (jewel ? jewelThumb(h("img", { src: a.image, alt: "", loading: "lazy" }), n) : h("img", { src: a.image, alt: "", loading: "lazy" })) : h("span", { class: "el-noimg", "aria-hidden": "true" }, "🛍"),
      h("span", { class: "el-item-name" }, a.name),
      a.note && !compact ? h("span", { class: "el-item-note" }, a.note) : null, // compact: on the price line
      a.by && !compact ? h("span", { class: "el-item-by" }, `${a.by}'s pick`) : null, // compact: on the price line
      h("span", { class: "el-item-price" }, a.was ? h("s", {}, a.was) : null, a.was ? " " : null, a.price || "", a.sold_out ? h("em", {}, " · Sold out") : null,
        a.by && compact ? h("span", { class: "el-item-by" }, ` · ${a.by}'s pick`) : null,
        a.note && compact ? h("span", { class: "el-item-note" }, ` · ${a.note}`) : null)));
}
export const items = (s, n, o) => h("ul", { class: `el-grid${o?.compact ? " compact" : ""}`, role: "list" }, (s.arrivals || []).slice(0, n).map((a, i) => item(a, o, i)));

/** "Shop online" plus, for a shop that takes phone orders (`call_button`), a Call button beside it. */
export const shopButtons = (s, o = {}) => (s.call_button && s.phone
  ? h("div", { class: "el-btns" }, h("a", { class: `btn-primary el-call${o.compact ? " compact" : ""}`, href: `tel:${s.phone.replace(/\D/g, "")}`, "aria-label": `Call ${s.name}, ${s.phone}` }, "📞 Call"),
    h("a", { class: `pill-btn el-shop-2${o.compact ? " compact" : ""}`, href: s.shop_url || s.site, target: "_blank", rel: "noopener" }, s.site_label || "Shop online ↗"),
    ...(s.social_buttons ? (s.social || []).map((x) => h("a", { class: `pill-btn el-shop-2 el-social${o.compact ? " compact" : ""}`, href: x.url, target: "_blank", rel: "noopener", "aria-label": `${s.name} on ${x.label}` }, `${x.label} ↗`)) : []))
  : shopButton(s, o));

export const shopButton = (s, { compact = false, label = s.site_label || "Shop online ↗" } = {}) =>
  h("a", { class: `btn-primary el-shop${compact ? " compact" : ""}`, href: s.shop_url || s.site, target: "_blank", rel: "noopener" }, label);

/** "📍 109 West Ave · downtown" */
/** "Owned by Claire" */
export const owner = (s, cls = "tile-meta el-owner") => (s.owner ? h("p", { class: cls }, `Owned by ${s.owner}`) : null);

export const where = (s) => s.online ? null : h("p", { class: "tile-meta el-where" }, "📍 ", s.address_short || s.address.split(",")[0], s.area ? ` · ${s.area}` : "");

/** Animals wandering along the bottom of a shop's tile (Cook Cattle Farm: a cow and a bull). Decorative:
 *  hidden from screen readers, no taps, and still for anyone who prefers reduced motion. */
const GRASS = [["🌱", 8], ["🌿", 27], ["🌾", 46]]; // emoji, % along the edge: left of center only, clear of the prices
// (paused while the widget is off screen: os.js watchOffscreen)
const walkers = (s) => (s.walkers?.length ? h("div", { class: "walkers", "aria-hidden": "true" },
  GRASS.map(([e, at], i) => { const g = h("span", { class: "grass" }, e); g.style.left = `${at}%`; g.style.setProperty("--g", i % 3); return g; }),
  // two walkers from opposite ends: they meet face to face in the middle, a heart pops up, then they head home
  s.walkers.slice(0, 2).map((e, i) => h("span", { class: `walker walker-${i ? "b" : "a"}` }, h("span", { class: "walker-face" }, e))),
  h("span", { class: "walker-heart" }, "❤️")) : null);

/** The tile for one shop, at any size. */
export function shopTile(s, size, head) {
  const tile = shopTileBody(s, size, head);
  const w = walkers(s);
  if (w) tile.prepend(w);
  return tile;
}

function shopTileBody(s, size, head) {
  // An owner with a photo sits at the right of the header, like the police and fire chiefs; otherwise a line under the kind.
  const hd = head(s.icon || "bag", s.color, s.short || s.name); // `icon`: matched to what the shop sells
  if (ownerPhotos(s).length) {
    hd.classList.add("tile-head-chief");
    const several = ownerPhotos(s).length > 1, imgs = ownerImgs(s, `${pictured(s)}, ${ownerWord(s).toLowerCase()}`);
    hd.append(h("div", { class: `tile-chief${several ? " tile-owners" : ""}` }, h("div", { class: "tile-chief-text" }, h("b", {}, pictured(s)), h("span", {}, ownerWord(s))),
      several ? h("span", { class: "owner-faces" }, imgs) : imgs));
  }
  const top = h("div", { class: "lib-tile-head" }, hd, s.photo_banner && size === "xl" ? null : shopLogo(s, `el-logo ${size}`)); // a banner already has the logo in it
  // `owner_photo_who` (one of several owners pictured): the "Owned by" line too, except on a medium tile, where the photo has to do
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, s.kind), ownerPhotos(s).length && (!s.owner_photo_who || size === "m") ? null : owner(s), shopStatus(s, { compact: true }), where(s));
  if (!s.arrivals?.length && s.photo && size !== "s") return photoTile(s, size, top, info);
  const label = s.arrivals_label || "New arrivals";
  // `tile_art: "candle"` (Surcee Scents): their candle burning, labeled with the one featured: in the corner of a small tile,
  // in place of products on a medium one, beside the details on a large one
  const art = s.tile_art === "candle" && size !== "xl" ? candle(s) : null;
  // `tile_art: "jewel"` (Falls Jewelers): sparkles on the edges of every piece's picture; the first piece bigger, in place of
  // products on a medium tile and beside the details on a large one (with the shop's line and services)
  const jewel = s.tile_art === "jewel";
  if (jewel && size === "s") return h("div", { class: "tile-body jw" }, top, info, eventLine(s, { compact: true }), h("span", { class: "jw-s" }, "💎", sparkles([[0, 0, 11, 0.4], [70, 60, 9, 1.3], [-10, 70, 7, 2]])));
  // medium: two pieces from the cases, not the featured one (Brad, Dec. 6, 2026: "a few products, not the pendant")
  if (jewel && size === "m" && featuredJewel(s)) return h("div", { class: "tile-body jw" }, top, h("div", { class: "tile-split top el-m" },
    h("div", {}, info, eventLine(s, { compact: true }), shopButton(s, { compact: true })),
    h("div", {}, items({ ...s, arrivals: s.arrivals.filter((x) => x.url !== featuredJewel(s).url) }, 2, { compact: true, jewel: true }))));
  if (jewel && size === "l" && featuredJewel(s)) return h("div", { class: "tile-body jw" }, top, h("div", { class: "jw-l" },
    h("div", { class: "jw-l-side" }, info, s.tile_line ? h("p", { class: "jw-line" }, s.tile_line) : null,
      s.tile_services?.length ? h("p", { class: "jw-services" }, s.tile_services.map((x) => h("span", {}, x))) : null,
      shopButton(s, { compact: true })), showcase(s)),
    items({ ...s, arrivals: s.arrivals.filter((x) => x.url !== featuredJewel(s).url) }, 4, { compact: true, jewel: true })); // not the one in the case; no heading, so the labels fit (Brad)
  if (size === "s") return h("div", { class: "tile-body" }, top, info, eventLine(s, { compact: true }), art ? h("div", { class: "cd-s" }, art) : null);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: `tile-split top el-m${art ? " cd-m" : ""}` },
    h("div", {}, info, eventLine(s, { compact: true }), shopButton(s, { compact: true })), h("div", {}, art || items(s, 2, { compact: true }))));
  if (size === "l" && art) return h("div", { class: "tile-body" }, top, h("div", { class: "el-l-cd" }, h("div", {}, info, shopButton(s, { compact: true })), art),
    h("div", { class: "mini-head" }, label), items({ ...s, arrivals: s.arrivals.filter((x) => x.url !== featuredCandle(s)?.url) }, 3, { compact: true })); // not the candle drawn above
  if (size === "l") return h("div", { class: "tile-body" }, top, info, eventLine(s, { compact: true }),
    h("div", { class: "mini-head" }, label), items(s, 4, { compact: true }), shopButton(s, { compact: true }));
  // Extra-large: the shop's story on the left (event, notices, the week's hours, categories), and two rows of
  // products on the right (fit.js trims the grid if a row won't fit).
  return h("div", { class: `tile-body${jewel ? " jw" : ""}` }, top, h("div", { class: "tile-split top el-xl" },
    h("div", { class: "el-xl-side" }, info, eventLine(s, { compact: true }),
      s.notes?.length ? h("ul", { class: "el-xl-notes", role: "list" }, s.notes.slice(0, 2).map((n) => h("li", {}, n))) : null,
      s.online ? h("p", { class: "tile-meta el-xl-hours" }, s.tagline) : s.hours?.length ? h("p", { class: "tile-meta el-xl-hours" }, "🕒 ", hoursSummary(s)) : null,
      h("div", { class: "el-chips compact" }, (s.shop || []).slice(0, 6).map((c) => h("a", { href: c.url, target: "_blank", rel: "noopener", class: "chip" }, c.label))),
      ktownLine(s), shopButtons(s, { compact: true })),
    h("div", {}, h("div", { class: "mini-head bb-mh" }, label), items(s, 10, { compact: true, jewel }))));
}

/** A shop with no product list a page carries (its chain's catalog answers automated clients with 429): the
 *  storefront photo, its notices, and the special hours coming up (holidays, the parade). */
const photo = (s, cls = "el-photo") => h("img", { class: cls, src: s.photo, alt: s.photo_alt || `${s.name} storefront`, loading: "lazy" });
function photoTile(s, size, top, info) {
  const coming = specialList(s, new Date(), { days: 45, max: size === "xl" ? 5 : 3, compact: true });
  const notes = s.notes?.length ? h("ul", { class: "el-xl-notes", role: "list" }, s.notes.slice(0, 2).map((n) => h("li", {}, n))) : null;
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-m" },
    h("div", {}, info, shopButtons(s, { compact: true })), h("div", {}, photo(s, "el-photo m"))));
  if (size === "l") return h("div", { class: "tile-body" }, top, info, photo(s, `el-photo l${s.photo_banner ? " banner" : ""}`),
    coming ? [h("div", { class: "mini-head" }, "Holiday hours"), coming] : notes, shopButtons(s, { compact: true }));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-xl" },
    h("div", { class: "el-xl-side" }, info, notes, h("p", { class: "tile-meta el-xl-hours" }, "🕒 ", hoursSummary(s)),
      h("div", { class: "el-chips compact" }, s.shop.slice(0, 6).map((c) => h("a", { href: c.url, target: "_blank", rel: "noopener", class: "chip" }, c.label))),
      shopButtons(s, { compact: true })),
    h("div", { class: "el-photo-col" }, photo(s, `el-photo xl${s.photo_banner ? " banner" : ""}`), coming ? [h("div", { class: "mini-head" }, "Holiday hours"), coming] : null)));
}

/** K-Town Connection episodes about the shop (build_shops ktown_for): a thumbnail with a play mark, the episode, the title. */
export function ktownLine(s, { compact = true } = {}) {
  const e = s.ktown?.[0]; if (!e) return videoLine(s, { compact });
  return h("a", { class: `el-ktown${compact ? " compact" : ""}`, href: e.url, target: "_blank", rel: "noopener" },
    h("span", { class: "el-ktown-thumb" }, h("img", { src: e.thumb, alt: "", loading: "lazy" }), h("i", { "aria-hidden": "true" }, "▶")),
    h("span", { class: "el-ktown-text" }, h("small", {}, `🎙 On K-Town Connection · EP ${e.ep}`), h("b", {}, e.title)));
}
export function ktownCard(s) {
  if (!s.ktown?.length) return null;
  return h("section", { class: "card" }, h("h3", {}, `${s.short || s.name} on K-Town Connection`),
    h("ul", { class: "el-ktown-list", role: "list" }, s.ktown.map((e) => h("li", {},
      h("a", { class: "el-ktown-thumb big", href: e.url, target: "_blank", rel: "noopener", "aria-label": `Watch EP ${e.ep}: ${e.title}` }, h("img", { src: e.thumb, alt: "", loading: "lazy" }), h("i", { "aria-hidden": "true" }, "▶")),
      h("div", {}, h("small", {}, `EP ${e.ep} · ${new Date(`${e.date}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}`),
        h("b", {}, h("a", { href: e.url, target: "_blank", rel: "noopener" }, e.title)), e.summary ? h("p", {}, e.summary) : null)))),
    h("p", { class: "tile-meta" }, "From the K-Town Connection podcast, the Kannapolis show on YouTube."));
}

/** The week in one line: "Tue–Fri 11 AM – 6 PM · Sat 10 AM – 6 PM · Sun 1 – 4 PM · Mon closed". */
export function hoursSummary(s) {
  const order = [1, 2, 3, 4, 5, 6, 0], short = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const key = (d) => { const r = s.hours.find((x) => x.days.includes(d)); return r ? `${fmtClock(r.open)} – ${fmtClock(r.close)}` : "closed"; };
  // Group the days with the same hours wherever they fall in the week, then write each group's days as runs:
  // "Tue, Thu–Fri 4 PM – 7 PM · Sat 9 AM – 1 PM · Mon, Wed, Sun closed".
  const groups = new Map();
  for (const d of order) groups.set(key(d), [...(groups.get(key(d)) || []), d]);
  const days = (list) => {
    const runs = [];
    for (const d of list) {
      const last = runs.at(-1);
      if (last && order.indexOf(d) === order.indexOf(last.to) + 1) last.to = d; else runs.push({ from: d, to: d });
    }
    return runs.map((r) => (r.from === r.to ? short[r.from] : `${short[r.from]}–${short[r.to]}`)).join(", ");
  };
  const parts = [...groups].filter(([k]) => k !== "closed").map(([k, list]) => `${days(list)} ${k}`);
  if (groups.has("closed")) parts.push(`${days(groups.get("closed"))} closed`);
  return parts.join(" · ");
}

/** Other shops that sell this one's goods (Surcee Scents' candles at Lennon Boutique and three more): a box each, as the
 *  maker's site shows them; one with a widget here (`widget`) opens it. */
function stockistsCard(s) {
  if (!s.stockists?.length) return null;
  return h("section", { class: "card" }, h("h3", {}, s.stockists_heading || "Also sold at"),
    h("ul", { class: "el-stockists", role: "list" }, s.stockists.map((x) => h("li", {}, x.widget
      ? h("a", { href: `#${x.widget}`, "aria-label": `${x.name}, ${x.where}: open its widget` }, h("span", { "aria-hidden": "true" }, "🛍️"), h("b", {}, x.name), h("small", {}, x.where), h("em", {}, "Open widget ›"))
      : [h("span", { "aria-hidden": "true" }, "🛍️"), h("b", {}, x.name), h("small", {}, x.where)]))),
    s.stockists_note ? h("p", { class: "tile-meta" }, s.stockists_note) : null);
}

export function renderShop(s) {
  const root = document.getElementById(`${s.id}-body`);
  root.style.setProperty("--el-color", s.color);
  const ev = shopEvent(s), label = s.arrivals_label || "New arrivals";
  fill(root,
    h("section", { class: "card el-hero" }, shopLogo(s, "el-logo lg"),
      h("div", { class: "el-hero-text" },
        h("div", { class: "bb-next-label" }, [s.kind, s.area_long || s.area].filter(Boolean).join(" · ")),
        h("p", { class: "el-tagline" }, s.tagline),
        ownerPhotos(s).length ? null : owner(s, "el-owner win"),
        shopStatus(s),
        s.online ? null : h("p", { class: "tile-meta" }, ext(s.map, `${s.address} ↗`), s.directions ? ` · ${s.directions}` : "")),
      h("div", { class: "el-hero-actions" }, shopButtons(s), s.online ? null : ext(s.map, "Directions ↗", "pill-btn"))),
    ev ? h("section", { class: "card el-event-card" }, h("h3", {}, `${ev.when}: ${ev.title}`), h("p", {}, ev.detail),
      ev.url ? h("p", {}, ext(ev.url, "Details ↗")) : null) : null,
    s.notes?.length ? h("section", { class: "card el-notes" }, h("ul", { role: "list" }, s.notes.map((n) => h("li", {}, n)))) : null,
    !s.arrivals?.length && s.photo ? h("section", { class: "card el-photo-card" }, photo(s, "el-photo win")) : null,
    s.arrivals?.length ? h("section", { class: "card" }, h("h3", {}, label), items(s, s.window_items || 12), // Falls Jewelers: every category's piece
      s.arrivals_url ? h("p", { class: "tile-meta" }, ext(s.arrivals_url, s.arrivals_more || "See more ↗")) : null) : null,
    s.online ? null : h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Hours"), s.hours?.length ? hoursTable(s) : null, s.hours_note ? h("p", { class: "tile-meta" }, s.hours_note) : null,
        specialList(s, new Date(), { days: s.no_products ? 60 : 14 }) ? [h("h3", { class: "el-special-h" }, s.no_products ? "Holiday hours" : "Special hours"), specialList(s, new Date(), { days: s.no_products ? 60 : 14 })] : null,
        s.phone ? h("p", { class: "tile-meta" }, h("a", { href: `tel:${s.phone.replace(/\D/g, "")}` }, `☎ ${s.phone}`), s.email ? [" · ", h("a", { href: `mailto:${s.email}` }, `✉ ${s.email}`)] : null)
          : s.email ? h("p", { class: "tile-meta" }, h("a", { href: `mailto:${s.email}` }, `✉ ${s.email}`)) : null),
      h("section", { class: "card" }, h("h3", {}, s.shop_heading || "Shop by category"),
        h("div", { class: "el-chips" }, s.shop.map((c) => ext(c.url, c.label, "chip"))),
        s.links?.length ? h("p", { class: "el-links" }, s.links.flatMap((l, i) => [i ? " · " : null, ext(l.url, l.label)])) : null)),
    stockistsCard(s),
    ktownCard(s),
    videoCard(s),
    h("section", { class: "card" }, h("h3", {}, "About the shop"),
      s.family_photo ? h("figure", { class: `el-family${s.family_photo.whole ? " whole" : ""}` }, h("img", { src: s.family_photo.src, alt: s.family_photo.alt, loading: "lazy" }),
        s.family_photo.caption ? h("figcaption", {}, s.family_photo.caption) : null) : null,
      ownerPhotos(s).length ? h("div", { class: "el-owner-card" }, h("span", { class: "owner-faces" }, ownerImgs(s, `${pictured(s)}, ${ownerWord(s).toLowerCase()} of ${s.name}`)),
        h("div", {}, h("b", {}, pictured(s)), h("span", {}, `${ownerWord(s)}, ${s.short || s.name}`))) : null,
      h("p", {}, s.about),
      s.social?.length ? h("p", { class: "el-links" }, "Follow along: ", s.social.flatMap((x, i) => [i ? " · " : null, ext(x.url, `${x.label} ↗`)])) : null),
    s.no_products
      ? s.details_from ? h("p", { class: "note" }, s.details_from, ". Hours can change: call before you go.") : h("p", { class: "note" }, "Hours, holiday hours and details are read once a day from the shop's ", ext(s.page || s.site, "store page"),
        ". Hours can change: call before you go.")
      : s.online ? h("p", { class: "note" }, `${label} is read once a day from the shop's home page, `, ext(s.site, s.site.replace(/^https?:\/\//, "")), ". Prices and what's available change: check the shop before you order.")
      : h("p", { class: "note" }, `${label} and the shop's notices are read once a day from `, ext(s.site, s.site.replace(/^https?:\/\//, "")),
        s.details_from ? `; ${s.details_from}` : "; hours and details are machine-parsed from the same site", ". Prices and stock change: check the shop before you go."));
}
