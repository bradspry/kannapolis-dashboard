// Skateland of Kannapolis, 311 Brookdale St: a roller rink since 1974, open by session. The next session and what it costs
// with skates, the week's sessions, the parent rule and birthday parties. From data/manual/skateland.json; its sessions and
// prices are checked daily, and notices on its schedule page passed on (etl/build_shops.py parse_skateland).
import { h, fill, cardNow, CARD } from "../ui.js";
import { fmtClock } from "./made.js";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const mins = (t) => { const [hh, mm] = t.split(":").map(Number); return hh * 60 + mm; };
const ymd = (d) => d.toLocaleDateString("en-CA");
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (n) => `tel:${n.replace(/\D/g, "")}`;
const logo = (s, cls) => h("span", { class: `el-logo sk-logo ${cls}` }, h("img", { src: s.logo, alt: "Skateland logo: a pair of roller skates" }));
/** "6–8:30 PM" */
const span = (x) => `${fmtClock(x.open).replace(/ PM$/, "")}–${fmtClock(x.close)}`;

/** The session on now or the next one: the session plus { days (from today), on, date, holiday }. */
export function nextSession(s, now = cardNow()) {
  const t = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now); d.setDate(d.getDate() + i);
    const x = s.sessions.find((q) => q.day === d.getDay() && (i || t < mins(q.close)));
    const holiday = s.call_days?.[ymd(d)] || null; // hours not posted: never said to be open
    if (x) return { ...x, days: i, on: !i && !CARD && !holiday && t >= mins(x.open), date: ymd(d), holiday };
  }
  return null;
}

const when = (n) => (n.days === 0 ? (n.open >= "17:00" ? "Tonight" : "Today") : n.days === 1 ? (n.open >= "17:00" ? "Tomorrow night" : "Tomorrow") : DAYS[new Date(`${n.date}T12:00`).getDay()]);
const status = (n) => h("span", { class: `pk-status sk-status ${n.on ? "open" : ""}` }, n.on ? `● Skating until ${fmtClock(n.close)}` : `○ ${when(n)}, ${n.holiday ? "usually " : ""}${span(n)}`);
const holiday = (n) => (n.holiday ? h("p", { class: "fx-lanes some" }, `${n.holiday}: call to be sure it's open`) : null);

const cost = (s, n) => h("div", { class: "fx-cost" },
  h("div", {}, h("b", {}, `$${n.price}`), h("span", {}, "to get in", h("br"), `+ $${s.rental} to rent skates`)),
  h("p", {}, `Ages 4 & under: $${s.toddler.price}, skates included`));

const buttons = (s, compact) => h("div", { class: "el-btns" }, h("a", { class: `btn-primary el-call${compact ? " compact" : ""}`, href: tel(s.phone), "aria-label": `Call Skateland, ${s.phone}` }, "📞 Call"),
  ext(s.party_book, "🎂 Book a party ↗", `pill-btn el-shop-2${compact ? " compact" : ""}`));

/** The week's sessions as a strip; the next one is lit. */
function week(s, n) {
  return h("ul", { class: "sk-week", role: "list" }, s.sessions.map((x) => h("li", { class: n && x.day === n.day && x.open === n.open ? "next" : "" },
    h("b", {}, DAYS[x.day].slice(0, 3)), h("span", {}, span(x).replace(/ PM$/, "")), h("em", {}, `$${x.price}`))));
}

const pic = (p, cls = "") => h("img", { class: cls, src: p.src, alt: p.alt, loading: "lazy" });

/** A skate glides across under drifting disco lights, spinning once in the middle (style.css, .sk-floor; transforms and opacity only). */
const floor = () => h("div", { class: "sk-floor", "aria-hidden": "true" }, [0, 1, 2, 3].map((i) => h("i", { class: `sk-light l${i}` })), h("i", { class: "sk-skate" }, h("i", {}, "🛼")));

export function skatelandTile(s, size, head) {
  const n = nextSession(s), top = h("div", { class: "lib-tile-head" }, head("skate", s.color, "Skateland"), logo(s, size));
  const label = h("div", { class: "bb-next-label" }, n.on ? "Open now" : "Next session");
  if (size === "s") return h("div", { class: "tile-body" }, top, label, status(n), h("p", { class: "tile-meta" }, `$${n.price} + $${s.rental} skates`));
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top sk-m" },
    h("div", { class: "fx-now" }, status(n), holiday(n), cost(s, n)), h("div", {}, week(s, n), buttons(s, true))));
  const now = h("div", { class: "fx-now" }, label, status(n), holiday(n), cost(s, n), buttons(s, true));
  const rule = h("p", { class: "sk-rule" }, h("b", {}, "Under 18 without your own skates?"), " A parent has to stay.");
  if (size === "l") return h("div", { class: "tile-body fx-body" }, top, h("div", { class: "fx-big" }, now, pic(s.photos.blacklight, "fx-pic"), week(s, n), rule), floor());
  return h("div", { class: "tile-body fx-body" }, top, h("div", { class: "sk-xl" }, now, pic(s.photos.blacklight, "fx-pic"), pic(s.photos.party, "fx-pic"), week(s, n), rule,
    h("p", { class: "sk-rule" }, h("b", {}, `${s.party.title} from ${s.party.from}`), " for up to 13 skaters.")), floor());
}

export function renderSkateland(s) {
  const n = nextSession(s), today = new Date().getDay();
  fill(document.getElementById("skateland-body"),
    h("section", { class: "card el-hero sk-hero" }, logo(s, "lg"),
      h("div", { class: "el-hero-text" }, h("div", { class: "bb-next-label" }, s.kind), status(n), holiday(n),
        h("p", { class: "tile-meta" }, ext(s.map, `${s.address} ↗`), " · ", h("a", { href: tel(s.phone) }, `☎ ${s.phone}`))),
      h("div", { class: "el-hero-actions" }, buttons(s), ext(s.map, "Directions ↗", "pill-btn"))),
    s.notes?.length ? s.notes.map((x) => h("p", { class: "note" }, "⚠ ", x)) : null,
    h("div", { class: "el-two" },
      h("section", { class: "card" }, h("h3", {}, "Public sessions"),
        h("ul", { class: "gem-prices sk-sessions", role: "list" }, s.sessions.map((x) => h("li", { class: x.day === today ? "today" : "" }, h("span", {}, DAYS[x.day]), h("span", {}, span(x)), h("b", {}, `$${x.price}`)))),
        h("p", { class: "tile-meta" }, "No public sessions are listed Monday through Wednesday. Holiday hours aren't posted, so call around Christmas and New Year's.")),
      h("section", { class: "card" }, h("h3", {}, "Skates"), h("ul", { class: "gem-prices", role: "list" },
        h("li", {}, h("span", {}, "Skate rental"), h("b", {}, `$${s.rental}`)), h("li", {}, h("span", {}, "Skate mate (helps with balance)"), h("b", {}, `$${s.skate_mate}`)),
        h("li", {}, h("span", {}, "Ages 4 & under, with clip-on skates"), h("b", {}, `$${s.toddler.price}`))),
        h("p", {}, s.skates), h("h3", { class: "el-special-h" }, "Before you go"), h("ul", { class: "sk-rules" }, s.rules.map((r) => h("li", {}, r))))),
    h("div", { class: "sk-photos" }, [s.photos.blacklight, s.photos.rink, s.photos.arcade].map((p) => pic(p))),
    h("section", { class: "card sk-party" }, pic(s.photos.party), h("div", {}, h("h3", {}, `🎂 ${s.party.title}, from ${s.party.from}`), h("p", {}, s.party.detail), h("ul", { class: "sk-rules" }, s.party.includes.map((x) => h("li", {}, x))),
      h("p", { class: "tile-meta" }, s.party.note), h("p", {}, h("b", {}, `${s.private.title}, from ${s.private.from}`), `: ${s.private.detail}`),
      h("p", { class: "el-links" }, ext(s.party_book, "Check dates & book ↗"), " · ", ext(s.party_page, "Party details ↗")))),
    h("section", { class: "card" }, h("h3", {}, "About Skateland"), h("p", {}, s.about), h("p", {}, s.lessons), h("p", { class: "el-links" }, ext(s.facebook, "Facebook ↗"))),
    h("p", { class: "note" }, "Machine-parsed from ", ext(s.site, "skatekann.com"), ", with its ", ext(s.schedule_page, "sessions, prices and notices"), " checked once a day. Photos: Skateland. Call before you go."));
}
