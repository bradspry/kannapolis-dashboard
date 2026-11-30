// State legislators for Kannapolis, by county (etl/build_legislators.py): the NC House and Senate members whose
// districts include part of Kannapolis (Census Bureau district files), from ncleg.gov's member lists and biographies.
// Two widgets, Cabarrus Legislators and Rowan Legislators; a member whose district covers both counties is in both.
import { h, fill } from "../ui.js";
import { ncLine } from "./sessions.js";

export const LEG_WIDGETS = {
  "cabarrus-legislators": { county: "Cabarrus", title: "Cabarrus Legislators", color: "#8a3b3b" },
  "rowan-legislators": { county: "Rowan", title: "Rowan Legislators", color: "#2f6b4f" },
};
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (p) => `tel:${p.replace(/[^0-9]/g, "")}`;
const short = (m) => (m.title === "Representative" ? "Rep." : "Sen.");
const avatar = (m) => (m.photo ? h("img", { src: m.photo, alt: "", loading: "lazy" }) : h("span", { class: "avatar-fallback" }, m.name[0]));
const party = (m) => m.party[0];
const pct = (s) => (s >= 0.995 ? "all of Kannapolis" : `${Math.max(1, Math.round(s * 100))}% of Kannapolis`);
/** The district's other counties: "also Rowan", "also Davie, Yadkin". */
const also = (m, county) => { const o = m.counties.filter((c) => c !== county); return o.length ? `also ${o.join(", ")}` : null; };

export const legislatorsOf = (L, id) => (L.counties[LEG_WIDGETS[id].county] || []).map((k) => L.members[k]).filter(Boolean);

const row = (m, county) => h("li", {}, avatar(m),
  h("div", {}, h("b", {}, m.name), h("span", {}, [`${short(m)} · District ${m.district} (${party(m)})`, m.share != null ? pct(m.share) : also(m, county)].filter(Boolean).join(" · "))),
  h("span", { class: "contact-links" },
    h("a", { class: "mail-link", href: tel(m.phone), "aria-label": `Call ${m.name}, ${m.phone}` }, "☎"),
    ext(m.contact, "✉", "mail-link")));

export function legislatorsTile(id, L, size, head, S) {
  const w = LEG_WIDGETS[id], list = legislatorsOf(L, id);
  const top = head("flag", w.color, w.title);
  if (size === "s") return h("div", { class: "tile-body" }, top, h("div", { class: "avatars tight" }, list.map(avatar)),
    h("div", { class: "tile-meta" }, `${list.filter((m) => m.chamber === "House").length} House · ${list.filter((m) => m.chamber === "Senate").length} Senate`));
  const group = (ch) => { const ms = list.filter((m) => m.chamber === ch); return ms.length ? [h("div", { class: "mini-head" }, `NC ${ch}`), h("ul", { class: "council-leaders lg-list" }, ms.map((m) => row(m, w.county)))] : null; };
  return h("div", { class: "tile-body" }, top, S ? ncLine(S, { compact: true }) : null, group("House"), group("Senate"),
    size === "m" ? null : h("p", { class: "tile-meta lg-session" }, `${L.session} session · `, ext(L.find, "Find yours by address ↗")));
}

export function renderLegislators(id, L, S) {
  const w = LEG_WIDGETS[id], list = legislatorsOf(L, id);
  const card = (m) => h("section", { class: "card lg-card" },
    m.photo ? h("img", { class: "lg-photo", src: m.photo, alt: `${m.title} ${m.name}`, loading: "lazy" }) : null,
    h("div", {},
      h("div", { class: "bb-next-label" }, `NC ${m.chamber} · District ${m.district}`),
      h("h3", {}, `${short(m)} ${m.name}`),
      h("p", { class: "tile-meta" }, [m.party, `District ${m.district}: ${m.counties.join(", ")} ${m.counties.length > 1 ? "counties" : "County"}`, m.share != null ? `covers ${pct(m.share)}` : null,
        m.note ? m.note.replace(/[()]/g, "") : m.terms ? `${ordinal(m.terms)} term in the ${m.chamber}${m.terms_other ? ` (${m.terms_other} in the ${m.chamber === "House" ? "Senate" : "House"})` : ""}` : null,
        m.occupation].filter(Boolean).join(" · ")),
      h("p", { class: "tile-meta" }, `Raleigh office: ${m.office} · `, h("a", { href: tel(m.phone) }, `☎ ${m.phone}`)),
      h("div", { class: "gem-actions" }, ext(m.contact, "✉ Contact ↗", "btn-primary"), ext(m.page, "Biography ↗", "pill-btn"), ext(m.bills, "Bills ↗", "pill-btn"), ext(m.committees, "Committees ↗", "pill-btn"))));
  const chamber = (ch) => { const ms = list.filter((m) => m.chamber === ch); return ms.length ? [h("h3", { class: "about-h" }, `NC ${ch}`), ...ms.map(card)] : []; };
  fill(document.getElementById(`${id}-body`),
    h("p", { class: "gem-p" }, `The members of the North Carolina General Assembly whose districts include part of Kannapolis and part of ${w.county} County. Which ones represent you depends on your address: `,
      ext(L.find, "find yours"), " on ncleg.gov."),
    S ? h("section", { class: "card ss-card" }, ncLine(S), h("p", { class: "tile-meta" }, "From the General Assembly's ", ext(S.nc_calendar, "Legislative Calendar"), ", read daily.")) : null,
    ...chamber("House"), ...chamber("Senate"),
    h("p", { class: "note" }, "Which districts include Kannapolis, and each one's share of the city's land area: the Census Bureau's ", ext(L.districts_source, "district files"), ` for the plans used in the ${L.plan} elections. Members from the General Assembly's `, ext(L.source, "member lists"), ` and each member's biography on ncleg.gov, ${L.session} session, read daily (updated ${L.generated}). `,
      "Members elected in November appear once ncleg.gov lists the next session. Emails are behind each member's ncleg.gov contact page."));
}

const ordinal = (n) => { if (!Number.isInteger(n)) return `${n}`; const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
