// Girl Grind Beverage Co. (806 S Main St, drive-thru): best sellers with photos, this month's signature drinks,
// the menu and build-your-own fizzy. From data/manual/girlgrind.json (machine-parsed from its site; the menus are
// images there, so it's a snapshot, and the signature drinks change monthly). Hours aren't on its site; while a posted
// calendar covers today (`calendar`: the January 2027 post, "Regular business hours"), they're shown from it, else: call.
import { h, fill } from "../ui.js";
import { eventLine, shopEvent } from "./shop.js";
import { fmtClock } from "./made.js";

const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const monthName = (ym) => new Date(`${ym}-15T12:00`).toLocaleDateString("en-US", { month: "long" });
/** "November signature drinks", or "Last posted: November" once the month has passed. */
const specialsLabel = (g, now = new Date()) => (now.toLocaleDateString("en-CA").slice(0, 7) === g.specials.month
  ? `${monthName(g.specials.month)} signature drinks` : `Signature drinks (last posted: ${monthName(g.specials.month)})`);

/** The shop's posted calendar, while it covers today (Dec. 31, 2026: its January calendar and post). */
const calNow = (g, now = new Date()) => {
  const c = g.calendar, t = now.toLocaleDateString("en-CA");
  return c && t >= c.from && t <= c.to ? c : null;
};
const span = (o, c) => `${fmtClock(o)} – ${fmtClock(c)}`;
/** Today's posted hours ("today 9 AM – 5 PM", "closed today"): the calendar's day first, then the week. Posted hours, not a live open call. */
function todayHours(g, now = new Date()) {
  const c = calNow(g, now); if (!c) return null;
  const d = c.days?.[now.toLocaleDateString("en-CA")];
  if (d?.closed) return "closed today";
  if (d?.open) return `today ${span(d.open, d.close)}`;
  const r = c.hours.find((x) => x.days.includes(now.getDay()));
  return r ? `today ${span(r.open, r.close)}` : "closed today";
}
const dayName = (ymd) => new Date(`${ymd}T12:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** The week, Monday first; today's row takes the calendar's own hours for the day (New Year's Eve, 8 AM – 3 PM). */
function weekTable(c, now) {
  const today = c.days?.[now.toLocaleDateString("en-CA")];
  const text = (d) => {
    if (d === now.getDay() && (today?.closed || today?.open)) return today.closed ? "Closed" : span(today.open, today.close);
    const r = c.hours.find((x) => x.days.includes(d));
    return r ? span(r.open, r.close) : "Closed";
  };
  return h("ul", { class: "gem-prices mk-hours", role: "list" }, [1, 2, 3, 4, 5, 6, 0].map((d) =>
    h("li", { class: d === now.getDay() ? "today" : "" }, h("span", {}, WEEK[d], d === now.getDay() ? " (today)" : ""), h("b", {}, text(d)))));
}
/** The week's hours and the calendar's days still ahead. */
function hoursCard(g, now = new Date()) {
  const c = calNow(g, now); if (!c) return null;
  const t = now.toLocaleDateString("en-CA");
  const ahead = Object.entries(c.days || {}).filter(([d]) => d >= t).sort();
  return h("section", { class: "card gg-hours" },
    h("div", {}, h("h3", {}, c.regular ? "Hours" : `${c.month} hours`), weekTable(c, now),
      ahead.length ? h("div", { class: "mini-head" }, `On the ${c.month} calendar`) : null,
      ahead.length ? h("ul", { class: "gem-prices gg-days", role: "list" }, ahead.map(([d, x]) => h("li", { class: d === t ? "today" : "" },
        h("span", {}, d === t ? "Today" : dayName(d)),
        h("b", {}, [x.closed ? "Closed" : x.open ? span(x.open, x.close) : null, x.note].filter(Boolean).join(" · "))))) : null,
      h("p", { class: "tile-meta" }, "From Girl Grind's ", ext(c.url, `${c.month} post on Facebook ↗`), ".")));
}

const logo = (g, cls) => h("span", { class: `el-logo ${cls} gg-logo` }, h("img", { src: g.logo, alt: "Girl Grind Beverage Co. logo" }));

export function bestSellers(g, n = 5, { compact = false } = {}) {
  return h("ul", { class: `gg-best${compact ? " compact" : ""}`, role: "list" }, g.best.slice(0, n).map((d) => h("li", {},
    h("img", { src: d.photo, alt: d.name, loading: "lazy" }), h("b", {}, d.name), compact ? null : h("span", {}, d.what))));
}

/** A few of this month's signature drinks: name, group, ingredients. */
function specialsList(g, n, { desc = true } = {}) {
  const all = g.specials.groups.flatMap((gr) => gr.items.map((i) => ({ ...i, group: gr.group })));
  return h("ul", { class: "gg-specials", role: "list" }, all.slice(0, n).map((i) => h("li", {},
    h("div", {}, h("b", {}, i.name), h("small", {}, i.group)), desc ? h("p", {}, i.desc) : null)));
}

const buttons = (g, { compact = false } = {}) => h("div", { class: "el-btns" },
  h("a", { class: `btn-primary el-call${compact ? " compact" : ""}`, href: tel(g.phone) }, "📞 Call"),
  ext(g.map, "Directions ↗", `pill-btn el-shop-2${compact ? " compact" : ""}`));

/** The owner at the right of the header (medium and up), like the other shops. */
function headWithOwner(g, size, head) {
  const hd = head("cup", g.color, "Girl Grind");
  if (g.owner_photo && size !== "s") {
    hd.classList.add("tile-head-chief");
    hd.append(h("div", { class: "tile-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, g.owner), h("span", {}, "Owner")),
      h("img", { src: g.owner_photo, alt: `${g.owner}, owner`, loading: "lazy" })));
  }
  return hd;
}

const t12 = (t) => new Date(2000, 0, 1, ...t.split(":").map(Number)).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");

/** The shop's event (the Christmas Sip & Shop), from its post: flyer, hours, the kids' hunt, vendor spots. */
function eventCard(g) {
  const e = shopEvent(g);
  if (!e) return null;
  return h("section", { class: `card gg-event${e.flyer ? "" : " no-flyer"}` },
    e.flyer ? h("img", { class: "gg-flyer", src: e.flyer.src, alt: e.flyer.alt, loading: "lazy" }) : null,
    h("div", {}, h("div", { class: "bb-next-label" }, e.when),
      h("h3", {}, e.title.replace(/, \d.*$/, "")),
      h("p", {}, h("b", {}, `${t12(e.start)} to ${t12(e.end)}`), ` · ${g.address_short}`),
      e.detail ? h("p", {}, e.detail) : null,
      e.hunt ? h("p", {}, h("b", {}, `🎁 ${e.hunt.title}, ${t12(e.hunt.start)} to ${t12(e.hunt.end)}: `), e.hunt.what) : null,
      // the site's Vendor Market page has a "Sign up now" button that links nowhere (checked Dec 8, 2026), so: the phone and the post
      e.vendors ? h("p", { class: "tile-meta" }, `Want to be a vendor? ${e.vendors} Call `, h("a", { href: tel(g.phone) }, g.phone), " or see the post.") : null,
      e.url ? h("p", { class: "el-links" }, ext(e.url, "Girl Grind's post ↗")) : null));
}

export function girlGrindTile(g, size, head) {
  const top = h("div", { class: "lib-tile-head" }, headWithOwner(g, size, head), logo(g, size));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, "Drive-thru drinks"),
    h("p", { class: "tile-meta el-where" }, "📍 ", g.address_short, " · ", todayHours(g) || h("a", { href: tel(g.phone) }, "call for hours")),
    size === "s" ? null : eventLine(g, { compact: true }));
  if (size === "s") return h("div", { class: "tile-body" }, top, info);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top el-m" },
    h("div", {}, info, buttons(g, { compact: true })), h("div", {}, bestSellers(g, 2, { compact: true }))));
  if (size === "l") return h("div", { class: "tile-body" }, top, info, h("div", { class: "mini-head" }, "Best sellers"), bestSellers(g, 4, { compact: true }),
    h("div", { class: "mini-head" }, specialsLabel(g)), specialsList(g, 2, { desc: false }), buttons(g, { compact: true }));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top gg-xl" },
    h("div", { class: "el-xl-side" }, info, h("p", { class: "tile-meta" }, g.where),
      h("div", { class: "mini-head" }, specialsLabel(g)), specialsList(g, 4), buttons(g, { compact: true })),
    h("div", {}, h("div", { class: "mini-head bb-mh" }, "Best sellers"), bestSellers(g, 5))));
}

export function renderGirlGrind(g) {
  const root = document.getElementById("girlgrind-body");
  const f = g.fizzy, sp = g.specials;
  fill(root,
    h("section", { class: "card el-hero gg-hero" }, logo(g, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, "Specialty drinks · walk-in or drive-thru · South Main Street"),
        h("p", { class: "el-tagline" }, g.tagline), h("p", { class: "tile-meta" }, ext(g.map, `${g.address} ↗`), " · ", h("a", { href: tel(g.phone) }, g.phone)),
        h("p", { class: "tile-meta" }, g.where), calNow(g) ? null : h("p", { class: "tile-meta" }, g.hours_note)),
      h("div", { class: "el-hero-actions" }, buttons(g))),
    eventCard(g),
    hoursCard(g),
    h("section", { class: "card" }, h("h3", {}, "Best sellers"), bestSellers(g, 5)),
    h("section", { class: "card" }, h("h3", {}, specialsLabel(g)),
      h("div", { class: "gg-groups" }, sp.groups.map((gr) => h("div", {}, h("h4", {}, gr.group, h("small", {}, ` · ${gr.sizes}`)),
        h("ul", { class: "gg-specials", role: "list" }, gr.items.map((i) => h("li", {}, h("div", {}, h("b", {}, i.name), i.extra ? h("small", {}, i.extra) : null), h("p", {}, i.desc))))))),
      h("p", { class: "tile-meta" }, `Milk & creamer options: ${sp.milk}. New signature drinks every month.`)),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Build your own fizzy"),
        h("p", {}, h("b", {}, "Size: "), f.sizes.join(" · ")),
        h("p", {}, h("b", {}, "Fizz (one soda included): "), f.sodas.join(", "), ` · ${f.redbull}`),
        h("p", {}, h("b", {}, "Flavors: "), `${f.flavors}+ to mix, ${f.flavor_price}, many sugar-free`),
        h("p", {}, h("b", {}, "Be extra: "), f.extras)),
      h("section", { class: "card" }, h("h3", {}, "Coffee, shakes & smoothies"),
        g.menu.map((m) => h("div", { class: "gg-menu-sec" }, h("h4", {}, m.section, m.sizes ? h("small", {}, ` · ${m.sizes}`) : null),
          h("p", {}, m.items.join(" · ")), m.note ? h("p", { class: "tile-meta" }, m.note) : null)))),
    h("section", { class: "card" }, h("h3", {}, "About Girl Grind"),
      g.owner_photo ? h("div", { class: "el-owner-card" }, h("img", { src: g.owner_photo, alt: `${g.owner}, owner of Girl Grind`, loading: "lazy" }),
        h("div", {}, h("b", {}, g.owner), h("span", {}, "Owner, Girl Grind Beverage Co."))) : null,
      h("figure", { class: "el-family" }, h("img", { src: g.market_photo.src, alt: g.market_photo.alt, loading: "lazy" })),
      h("p", {}, g.about), h("p", { class: "tile-meta" }, `Allergens: ${g.allergen}`),
      h("p", { class: "el-links" }, g.links.flatMap((l, i) => [i ? " · " : null, ext(l.url, `${l.label} ↗`)])),
      h("p", { class: "el-links" }, "Follow along: ", g.social.flatMap((s, i) => [i ? " · " : null, ext(s.url, `${s.label} ↗`)]))),
    h("p", { class: "note" }, "From the ", ext(g.site, "Girl Grind website"), ": its menus are images there, read into this page; the signature drinks change every month. ", calNow(g) ? `Hours from the shop's ${g.calendar.month} post on Facebook.` : "Hours aren't posted, so call before you go."));
}
