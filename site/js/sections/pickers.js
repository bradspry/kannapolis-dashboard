// Kannapolis Pickers (etl/build_pickers.py): vintage and antique Kannapolis things for sale on eBay, newest first:
// postcards, photos, patches, programs, Intimidators gear, and Cannon Mills towels, sheets and ads. eBay's API License:
// listings shown may be no more than six hours older than eBay's, and the page says how old they are; past six hours
// the widget shows none (the tile steps aside, the window says so).
import { h, fill } from "../ui.js";
import { item } from "./shop.js";

export const PICKERS_COLOR = "#8a5a2b";
const MAX_AGE = 6 * 3600e3;
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

/** The listings, unless they're more than six hours old. */
export const fresh = (P, now = Date.now()) => (P?.fetched && now - Date.parse(P.fetched) <= MAX_AGE ? P : null);
const asOf = (P) => new Date(P.fetched).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
const day = (s) => new Date(`${s}T12:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
const ends = (s) => new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** One listing as a shop item: photo, title, price; an auction says when it ends. */
const card = (x, compact) => item({ url: x.url, image: x.image, name: x.title, price: x.price || "",
  note: x.auction ? `Auction${x.ends ? ` · ends ${ends(x.ends)}` : ""}` : x.listed ? `Listed ${day(x.listed)}` : null }, { compact });
const grid = (list, n, compact) => h("ul", { class: `el-grid${compact ? " compact" : ""}`, role: "list" }, list.slice(0, n).map((x) => card(x, compact)));
const both = (P) => [...(P.kannapolis?.items || []), ...(P.cannon?.items || [])];

export function pickersTile(P, size, head) {
  P = fresh(P);
  if (!P) return null;
  const top = head("bag", PICKERS_COLOR, "Kannapolis Pickers");
  const k = P.kannapolis?.items || [], meta = h("p", { class: "tile-meta" }, `On eBay as of ${asOf(P)}`);
  const lede = h("div", { class: "bb-next-label" }, "Vintage & antique Kannapolis finds");
  if (size === "s") return h("div", { class: "tile-body" }, top, lede, h("p", { class: "tile-meta" }, `${both(P).length} listings · newest: ${k[0]?.title || ""}`));
  if (size === "m") return h("div", { class: "tile-body" }, top, lede, grid(k, 2, true), meta);
  if (size === "l") return h("div", { class: "tile-body" }, top, lede, h("ul", { class: "el-grid compact pk-five", role: "list" }, k.slice(0, 10).map((x) => card({ ...x, listed: null }, true))), meta); // two rows of five; the window has the dates
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-xl" },
    h("div", { class: "el-xl-side" }, lede,
      h("p", { class: "tile-meta" }, "Postcards, photos, patches, programs and keepsakes that name Kannapolis, and Cannon Mills towels, sheets and ads, for sale on eBay, newest first."),
      h("p", { class: "tile-meta" }, `${P.kannapolis?.total ?? 0} Kannapolis listings · ${P.cannon?.total ?? 0} Cannon Mills`), meta),
    h("div", {}, h("div", { class: "mini-head bb-mh" }, "Newest"), grid(k, 10, true))));
}

export function renderPickers(P0) {
  const body = document.getElementById("pickers-body"), P = fresh(P0);
  if (!P) return fill(body, h("section", { class: "card" }, h("p", {}, "The eBay listings are more than six hours old, so they aren't shown. They'll be back after the next refresh."),
    h("p", {}, ext("https://www.ebay.com/sch/i.html?_nkw=kannapolis+vintage&_sop=10", "Search eBay for vintage Kannapolis ↗", "btn-primary"))));
  const section = (S, title, blurb) => S?.items?.length ? h("section", { class: "card" }, h("h3", {}, title), h("p", { class: "tile-meta" }, blurb),
    grid(S.items, S.items.length, false), h("p", {}, ext(S.search, `See all ${S.total} on eBay ↗`, "pill-btn"))) : null;
  fill(body,
    h("p", { class: "gem-p" }, "Vintage and antique things that name Kannapolis, for sale on eBay right now, newest listings first: old postcards and photos, patches and pins, programs, cookbooks and keepsakes, and Cannon Mills towels, sheets and ads."),
    section(P.kannapolis, "Kannapolis", `${P.kannapolis?.items.length} recent finds from ${P.kannapolis?.total} listings that name Kannapolis with a vintage word (postcard, photo, slide, a decade)`),
    section(P.cannon, "Cannon Mills", `${P.cannon?.items.length} newest of ${P.cannon?.total} vintage Cannon Mills listings`),
    h("p", { class: "note" }, `Listings from eBay (eBay's Browse API), as of ${asOf(P)}; eBay's own listing is the current one, so check it before you buy. `,
      "Reproductions, custom-made things and new merchandise (unless its title says it's old) are left out, and only the newest Intimidators hat is shown. Kannapolis Talk isn't affiliated with eBay or the sellers."));
}
