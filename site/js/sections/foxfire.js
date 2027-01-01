// Foxfire Lanes, 225 Security St: a 24-lane bowling center. Can you bowl right now (leagues take the lanes most
// weeknights), what a game costs at this hour, and a free game for every A on a report card. From
// data/manual/foxfire.json; its hours, prices and the free-games offer are checked daily (etl/build_shops.py parse_foxfire).
import { h, fill, cardNow, CARD } from "../ui.js";
import { fmtClock } from "./made.js";
import { hoursOn, shopOpen, shopStatus, specialList, eventLine } from "./shop.js";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const mins = (t) => { const [hh, mm] = t.split(":").map(Number); return hh * 60 + mm; };
const ymd = (d) => d.toLocaleDateString("en-CA");
const usd = (n) => `$${n.toFixed(2)}`;
const day = (iso, o = { month: "long", day: "numeric" }) => new Date(`${iso}T12:00`).toLocaleDateString("en-US", o);
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const logo = (f, cls) => h("span", { class: `el-logo wide fx-logo ${cls}` }, h("img", { src: f.logo, alt: "Foxfire Lanes logo" }));

/** League play today (or a holiday to call about): { text, cls } while it's on or still to come; null once it's over, or with none. */
export function lanes(f, now = cardNow()) {
  const call = f.call_days?.[ymd(now)]; // a holiday whose hours Foxfire hasn't posted
  if (call) return { cls: "some", text: call };
  const lg = f.league_times[now.getDay()], t = now.getHours() * 60 + now.getMinutes();
  if (!lg || !hoursOn(f, now) || t >= mins(lg.to)) return null;
  const none = lg.lanes === "none";
  if (!CARD && t >= mins(lg.from)) return none ? { cls: "full", text: `Leagues have all lanes until ${fmtClock(lg.to)}` } : { cls: "some", text: `Leagues have some lanes until ${fmtClock(lg.to)}` };
  const span = `${fmtClock(lg.from).replace(/ PM$/, "")}–${fmtClock(lg.to)}`;
  return { cls: "soon", text: none ? `League night: no open bowling ${span}` : `League night: fewer open lanes ${span}`, short: none ? `Leagues have all lanes ${span}` : `Leagues have some lanes ${span}` };
}

/** The price per game now, or when Foxfire next opens: { when, row }. */
export function priceNow(f, now = cardNow()) {
  const t = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i);
    const open = hoursOn(f, d), rows = f.prices[d.getDay()];
    if (!open || (!i && t >= mins(open.close))) continue;
    const row = i ? rows[0] : rows.find((r) => t < mins(r.to)) || rows.at(-1);
    return { when: i === 0 ? (!CARD && t >= mins(row.from) && t < mins(row.to) ? "Now" : "Today") : i === 1 ? "Tomorrow" : DAYS[d.getDay()], row };
  }
  return null;
}

/** The next first Friday from today on: Homeschool Friday, 11 to 3. */
export function homeschoolNext(now = new Date()) {
  for (let m = 0; m < 2; m++) {
    const d = new Date(now.getFullYear(), now.getMonth() + m, 1);
    d.setDate(1 + ((5 - d.getDay() + 7) % 7));
    if (ymd(d) > ymd(now) || (ymd(d) === ymd(now) && now.getHours() < 15)) return d;
  }
  return null;
}

/** The next grading period to end at Kannapolis City Schools, from its calendar. */
export function gradesEnd(kcs, now = new Date()) {
  return (kcs?.events || []).find((e) => e.kind === "quarter" && e.date >= ymd(now)) || null;
}

const art = (f) => (f.fox && ymd(new Date()) <= f.fox.until ? f.fox : f.photo); // the holiday fox, then the storefront
const buttons = (f, compact) => h("div", { class: "el-btns" }, ext(f.book, "🎳 Book a lane ↗", `btn-primary el-call${compact ? " compact" : ""}`),
  h("a", { class: `pill-btn el-shop-2${compact ? " compact" : ""}`, href: tel(f.phone), "aria-label": `Call Foxfire Lanes, ${f.phone}` }, "📞 Call"));
const laneLine = (f, brief) => { const l = lanes(f); return l ? h("p", { class: `fx-lanes ${l.cls}` }, (brief && l.short) || l.text) : null; };

function priceCard(f, { compact = false } = {}) {
  const p = priceNow(f);
  if (!p) return null;
  const r = p.row, same = r.adult === r.kid;
  return h("div", { class: `fx-price${compact ? " compact" : ""}` },
    h("span", { class: "fx-when" }, `${r.special ? `${r.special} · ` : ""}${p.when} ${r.label}`),
    h("div", {}, h("b", {}, usd(r.adult)), h("small", {}, same ? "a game, all ages" : "a game")),
    h("span", {}, `${same ? "" : `${usd(r.kid)} for 17 & under, 60+ · `}${same ? "Shoes" : "shoes"} ${f.shoes.all}`));
}

/** The large tile's price, without a box: "$5.25 a game until 6 PM". */
function priceLine(f) {
  const p = priceNow(f);
  if (!p) return null;
  const r = p.row, same = r.adult === r.kid;
  return h("div", { class: "fx-cost" }, r.special ? h("em", {}, r.special) : null,
    h("div", {}, h("b", {}, usd(r.adult)), h("span", {}, "a game", h("br"), p.when === "Now" ? `until ${fmtClock(r.to)}` : `${p.when} ${r.label}`)),
    h("p", {}, `${same ? "All ages" : `Kids & 60+ ${usd(r.kid)}`} · shoes ${f.shoes.all}`));
}

const aCard = (f, kcs, { compact = false } = {}) => {
  const q = gradesEnd(kcs);
  return h("div", { class: `fx-a${compact ? " compact" : ""}` }, h("span", { class: "fx-grade", "aria-hidden": "true" }, "A+"),
    h("div", {}, h("b", {}, f.students.short), h("span", {}, compact ? "Bring your report card" : f.students.detail),
      !compact && q ? h("span", { class: "fx-q" }, `The next grading period at Kannapolis City Schools ends ${day(q.date)}.`) : null));
};

/** A ball rolls down the lane and the pins fall, over and over (style.css, .fx-lane; moved only with transforms). */
const lane = () => h("div", { class: "fx-lane", "aria-hidden": "true" }, h("i", { class: "fx-ball" }, h("i", {})), [0, 1, 2].map((i) => h("i", { class: `fx-pin p${i}` })));

export function foxfireTile(f, kcs, size, head) {
  const hd = head("bowling", f.color, "Foxfire Lanes");
  if (f.owner_photo && size !== "s") { // the owner at the right of the header, like the other shops (Jan. 1, 2027)
    hd.classList.add("tile-head-chief");
    hd.append(h("div", { class: "tile-chief" }, h("div", { class: "tile-chief-text" }, h("b", {}, f.owner), h("span", {}, "Owner")),
      h("img", { src: f.owner_photo, alt: `${f.owner}, owner`, loading: "lazy" })));
  }
  const top = h("div", { class: "lib-tile-head" }, hd, logo(f, size));
  const info = h("div", { class: "el-info" }, h("div", { class: "bb-next-label" }, f.kind), shopStatus(f, { compact: true }), laneLine(f, true));
  if (size === "s") return h("div", { class: "tile-body" }, top, info);
  // the ball rolls down the lane along the foot of the medium tile too (Dec. 23, 2026: "animations like bowling")
  if (size === "m") return h("div", { class: "tile-body fx-mshow" }, top, lane(), h("div", { class: "tile-split top fx-m" },
    h("div", {}, info, h("p", { class: "fx-phone-a" }, h("b", {}, "A+"), ` ${f.students.short}: bring your report card`), buttons(f, true)), h("div", {}, priceCard(f, { compact: true }), aCard(f, kcs, { compact: true }))));
  const a = art(f), pic = h("img", { class: `fx-pic${a === f.fox ? " fox" : ""}`, src: a.src, alt: a.alt, loading: "lazy" });
  if (size === "l") return h("div", { class: "tile-body fx-body" }, top, h("div", { class: "fx-big" },
    h("div", { class: "fx-now" }, shopStatus(f, { compact: true }), laneLine(f, true), priceLine(f), buttons(f, true)), pic,
    h("div", { class: "fx-a wide" }, h("span", { class: "fx-grade", "aria-hidden": "true" }, "A+"), h("div", {}, h("b", {}, f.students.short), h("span", {}, "Bring your report card to Foxfire"))),
    regulars(f)), lane());
  return h("div", { class: "tile-body fx-body" }, top, h("div", { class: "tile-split top fx-xl" },
    h("div", {}, info, priceCard(f), buttons(f, true)), pic,
    h("div", {}, aCard(f, kcs), regulars(f))), lane());
}

/** The regular specials, the next Homeschool Friday first when it's within a week. */
const regulars = (f) => {
  const hs = homeschoolNext(), soon = hs ? Math.round((new Date(`${ymd(hs)}T12:00`) - new Date(`${ymd(new Date())}T12:00`)) / 864e5) : 99;
  return h("ul", { class: "fx-more", role: "list" },
    h("li", {}, h("b", {}, `${f.homeschool.title.replace("Fridays", "Friday")} · ${f.homeschool.price}`), h("span", {}, hs && f.call_days?.[ymd(hs)] ? `${day(ymd(hs), { weekday: "short", month: "short", day: "numeric" })}: call first` : soon === 0 ? "Today, 11 to 3" : soon === 1 ? "Tomorrow, 11 to 3" : hs ? `${day(ymd(hs), { weekday: "short", month: "short", day: "numeric" })}, 11 to 3` : f.homeschool.when)),
    h("li", {}, h("b", {}, "Light & sound show"), h("span", {}, f.show.when)));
};

function priceTable(f) {
  const today = new Date().getDay();
  return h("div", { class: "fx-scroll", tabindex: "0", role: "region", "aria-label": "Price per game (scrolls sideways)" }, h("table", { class: "fx-table" },
    h("thead", {}, h("tr", {}, ["Day", "Time", "18–59", "17 & under, 60+", "League bowlers"].map((x) => h("th", { scope: "col" }, x)))),
    h("tbody", {}, [1, 2, 3, 4, 5, 6, 0].flatMap((d) => f.prices[d].map((r, i) => h("tr", { class: `${d === today ? "today" : ""}${i ? "" : " first"}` },
      h("th", { scope: "row" }, i ? h("span", { class: "visually-hidden" }, DAYS[d]) : DAYS[d]), h("td", {}, r.label, r.special ? h("em", {}, r.special) : null),
      h("td", {}, usd(r.adult)), h("td", {}, usd(r.kid)), h("td", {}, usd(r.league))))))));
}

function hoursList(f) {
  const today = new Date().getDay();
  return h("ul", { class: "gem-prices fx-hours", role: "list" }, [1, 2, 3, 4, 5, 6, 0].map((d) => {
    const r = f.hours.find((x) => x.days.includes(d)), lg = f.league_times[d];
    return h("li", { class: d === today ? "today" : "" }, h("span", {}, DAYS[d], lg ? h("small", {}, `${lg.lanes === "none" ? "Leagues have all lanes" : "Leagues have some lanes"} ${fmtClock(lg.from).replace(/ PM$/, "")}–${fmtClock(lg.to)}`) : null),
      h("b", {}, `${fmtClock(r.open)} – ${fmtClock(r.close)}`));
  }));
}

export function renderFoxfire(f, kcs) {
  const s = f.students, hs = homeschoolNext(), q = gradesEnd(kcs), a = art(f), now = ymd(new Date()), starts = f.league_starts.filter((x) => x.date >= now);
  fill(document.getElementById("foxfire-body"),
    h("section", { class: "card el-hero fx-hero" }, logo(f, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, `${f.kind} · family-owned`), shopStatus(f), laneLine(f),
        h("p", { class: "tile-meta" }, ext(f.map, `${f.address} ↗`), " · ", h("a", { href: tel(f.phone) }, `☎ ${f.phone}`), " · ", h("a", { href: `mailto:${f.email}` }, f.email)), eventLine(f)),
      h("div", { class: "el-hero-actions" }, buttons(f), ext(f.map, "Directions ↗", "pill-btn"))),
    f.notes?.length ? f.notes.map((n) => h("p", { class: "note" }, "⚠ ", n)) : null,
    h("section", { class: "card fx-students" }, h("span", { class: "fx-grade big", "aria-hidden": "true" }, "A+"),
      h("div", {}, h("h3", {}, s.title), h("p", { class: "fx-lead" }, s.detail), h("ul", {}, s.rules.map((r) => h("li", {}, r))),
        h("p", { class: "tile-meta" }, q ? `The next grading period at Kannapolis City Schools ends ${day(q.date, { weekday: "long", month: "long", day: "numeric" })}. ` : "", ext(s.page, "Foxfire's offer ↗")))),
    h("div", { class: "el-two fx-top" },
      h("section", { class: "card" }, h("h3", {}, "Price per game"), priceTable(f), h("p", { class: "tile-meta" }, `Shoe rental ${f.shoes.all}, ${f.shoes.league} for Foxfire league bowlers. `, ext(f.prices_page, "Hours & Prices ↗"))),
      h("section", { class: "card" }, h("h3", {}, "Hours & leagues"), hoursList(f), specialList(f, new Date(), { days: 30 }), h("p", { class: "tile-meta" }, f.hours_note))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, f.homeschool.title), h("p", { class: "fx-lead" }, h("b", {}, f.homeschool.price), " · ", f.homeschool.when), h("p", {}, f.homeschool.detail),
        h("p", { class: "tile-meta" }, hs ? `Next: ${hs.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}${f.call_days?.[ymd(hs)] ? " (a holiday: call first)" : ""}. ` : "", ext(f.homeschool_page, "Homeschool Fridays ↗"))),
      h("section", { class: "card" }, h("h3", {}, f.show.title), h("p", { class: "fx-lead" }, f.show.when), h("p", {}, f.show.detail), h("p", { class: "tile-meta" }, ext(f.show_page, "Light & Sound Show ↗")))),
    h("section", { class: "card" }, h("h3", {}, "Rent a lane by the hour"),
      h("div", { class: "fx-scroll", tabindex: "0", role: "region", "aria-label": "Lane rental prices (scrolls sideways)" }, h("table", { class: "fx-table" }, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "When"), f.packages.columns.map((c) => h("th", { scope: "col" }, c)))),
        h("tbody", {}, f.packages.rows.map(([w, ...v]) => h("tr", { class: "first" }, h("th", { scope: "row" }, w), v.map((x) => h("td", {}, x))))))),
      h("p", { class: "tile-meta" }, f.packages.note), h("p", {}, "🍕 ", h("b", {}, f.family.title), `: ${f.family.detail} ${f.family.prices}.`),
      h("p", { class: "tile-meta" }, ext(f.bundles_page, "Bundles & deals ↗"))),
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Leagues, 2026–27"), h("ul", { class: "fx-leagues", role: "list" }, f.leagues.map(([d, t, n, who]) => h("li", {}, h("span", {}, `${d.slice(0, 3)} ${t}`), h("div", {}, h("b", {}, n), h("small", {}, who))))),
        starts.length ? [h("h3", { class: "el-special-h" }, "Starting soon"), h("ul", { class: "fx-leagues", role: "list" }, starts.map((x) => h("li", {}, h("span", {}, day(x.date, { weekday: "short", month: "short", day: "numeric" })), h("div", {}, h("b", {}, x.title), h("small", {}, [x.time, x.note].filter(Boolean).join(" · "))))))] : null,
        f.league_signup_note ? h("p", {}, f.league_signup_note) : null,
        h("p", { class: "tile-meta" }, ext(f.leagues_page, "Leagues ↗"), " · ", ext(f.league_signup, "Sign up ↗"))),
      h("section", { class: "card" }, h("h3", {}, "Foxfire Kitchen"), h("ul", { class: "gem-prices", role: "list" }, f.menu.map(([n, p]) => h("li", {}, h("span", {}, n), h("b", {}, p)))),
        h("p", {}, f.menu_note), h("p", { class: "tile-meta" }, ext(f.menu_page, "Full menu ↗")))),
    h("section", { class: "card fx-about" }, h("img", { src: a.src, alt: a.alt, loading: "lazy" }), h("div", {}, h("h3", {}, "About Foxfire"),
      f.owner_photo ? h("div", { class: "el-owner-card" }, h("img", { src: f.owner_photo, alt: `${f.owner}, owner of Foxfire Lanes`, loading: "lazy" }),
        h("div", {}, h("b", {}, f.owner), h("span", {}, "Owner, Foxfire Lanes"))) : null,
      h("p", {}, f.about), h("h3", { class: "el-special-h" }, "Parties & lock-ins"), h("p", {}, f.parties),
      h("p", { class: "el-links" }, ext(f.lockins_page, "Lock-ins ↗"), " · ", ext(f.proshop_page, "Pro shop ↗"), " · ", ext(f.facebook, "Facebook ↗")))),
    h("p", { class: "note" }, "Machine-parsed from ", ext(f.site, "foxfirelanes.com"), ` on ${day(f.checked, { month: "long", day: "numeric", year: "numeric" })}, with its hours, prices per game and the report card offer checked once a day. Where its pages differ, this uses the Hours & Prices page. Pictures: Foxfire Lanes. Call before you go.`));
}
