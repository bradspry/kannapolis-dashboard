// Federal: Kannapolis's members of Congress (etl/build_federal.py). Two widgets: U.S. Representatives (the districts
// that include part of Kannapolis, from the Census Bureau's district file, members from the House Clerk) and
// U.S. Senators (North Carolina's two, from the Senate's contact list).
import { h, fill } from "../ui.js";
import { senateLine, houseLine, houseBills } from "./sessions.js";

export const FED_WIDGETS = {
  "us-house": { title: "U.S. Representatives", color: "#1f4e8c", icon: "landmark" },
  "us-senate": { title: "U.S. Senators", color: "#6b2f5f", icon: "landmark" },
};
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (p) => `tel:${p.replace(/[^0-9]/g, "")}`;
const avatar = (m) => (m.photo ? h("img", { src: m.photo, alt: "", loading: "lazy" }) : h("span", { class: "avatar-fallback" }, (m.name || "?")[0]));
const pct = (s) => (s >= 0.995 ? "all of Kannapolis" : s >= 0.5 ? `most of Kannapolis (${Math.round(s * 100)}%)` : `a small part of Kannapolis (${Math.max(1, Math.round(s * 100))}%)`);
const membersOf = (F, id) => (id === "us-house" ? F.representatives : F.senators) || [];
const sub = (m) => (m.chamber === "House" ? (m.vacant ? `NC-${m.district} · vacant` : `NC-${m.district} · ${m.party} · ${pct(m.share)}`) : `${m.party} · ${m.class || "U.S. Senate"}`);
const committees = (m) => (m.committees || []).map((c) => c.replace(/^Committee on (the )?/, ""));

export function federalTile(id, F, size, head, S) {
  const status = S ? (id === "us-house" ? houseLine(S, { compact: true }) : senateLine(S, { compact: true })) : null;
  const w = FED_WIDGETS[id], list = membersOf(F, id);
  const top = head(w.icon, w.color, w.title);
  if (size === "s") return h("div", { class: "tile-body" }, top, h("div", { class: "avatars" }, list.map(avatar)), h("div", { class: "tile-meta" }, list.map((m) => m.name?.split(" ").pop()).join(" · ")));
  return h("div", { class: "tile-body" }, top, status,
    h("ul", { class: `fed-list${size === "m" && status ? " tight" : ""}`, role: "list" }, list.map((m) => h("li", {}, avatar(m),
      h("div", {}, h("b", {}, m.vacant ? `District ${m.district}` : `${m.title === "Senator" ? "Sen." : "Rep."} ${m.name}`), h("span", {}, sub(m)),
        m.committees?.length && !(size === "m" && status) ? h("small", {}, committees(m).join(" · ")) : null),
      m.vacant ? null : h("span", { class: "contact-links" },
        h("a", { class: "mail-link", href: tel(m.phone), "aria-label": `Call ${m.name}, ${m.phone}` }, "☎"),
        ext(m.contact || m.website, "✉", "mail-link"))))),
    size === "m" ? null : h("p", { class: "tile-meta" }, id === "us-house" ? ext(F.find, "Find yours by address ↗") : "North Carolina's two seats, statewide"));
}

export function renderFederal(id, F, S) {
  const w = FED_WIDGETS[id], list = membersOf(F, id);
  const card = (m) => m.vacant ? h("section", { class: "card" }, h("h3", {}, `NC-${m.district}: vacant`), h("p", { class: "tile-meta" }, `The House Clerk lists no member for this district right now. It covers ${pct(m.share)}.`)) :
    h("section", { class: "card lg-card fed-card" },
      m.photo ? h("img", { class: "lg-photo fed-photo", src: m.photo, alt: `${m.title} ${m.name}`, loading: "lazy" }) : null,
      h("div", {},
        h("div", { class: "bb-next-label" }, m.chamber === "House" ? `U.S. House · NC-${m.district}` : `U.S. Senate · North Carolina · ${m.class}`),
        h("h3", {}, `${m.title === "Senator" ? "Sen." : "Rep."} ${m.name}`),
        h("p", { class: "tile-meta" }, [m.party, m.chamber === "House" ? `District ${m.district} covers ${pct(m.share)}` : null,
          m.sworn ? `in office since ${new Date(`${m.sworn.slice(0, 4)}-${m.sworn.slice(4, 6)}-${m.sworn.slice(6)}T12:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" })}` : null].filter(Boolean).join(" · ")),
        m.committees?.length ? h("p", { class: "tile-meta" }, "Committees: ", committees(m).join(", ")) : null,
        h("p", { class: "tile-meta" }, `Washington office: ${m.office} · `, h("a", { href: tel(m.phone) }, `☎ ${m.phone}`)),
        h("div", { class: "gem-actions" }, m.contact ? ext(m.contact, "✉ Contact ↗", "btn-primary") : null, m.website ? ext(m.website, "Website ↗", m.contact ? "pill-btn" : "btn-primary") : null,
          m.page ? ext(m.page, "House Clerk profile ↗", "pill-btn") : null)));
  fill(document.getElementById(`${id}-body`),
    h("p", { class: "gem-p" }, id === "us-house"
      ? [list.length > 1 ? `Kannapolis is split ${list.length === 2 ? "between two" : `among ${["", "", "", "three", "four", "five"][list.length] || list.length}`} congressional districts. Which representative is yours depends on your address: ` : "All of Kannapolis is in one congressional district. ", ext(F.find, list.length > 1 ? "find yours on house.gov" : "Find your representative on house.gov"), "."]
      : "North Carolina's two U.S. senators represent the whole state, Kannapolis included."),
    S && (id === "us-house" ? houseLine(S) : senateLine(S)) ? h("section", { class: "card ss-card" }, id === "us-house" ? houseLine(S) : senateLine(S),
      id === "us-senate" && S.us_senate?.previous ? h("p", { class: "tile-meta" }, `Last met: ${S.us_senate.previous}`) : null) : null,
    ...list.map(card),
    S && id === "us-house" ? houseBills(S) : null,
    h("p", { class: "note" }, id === "us-house"
      ? ["Districts from the Census Bureau's congressional district file for the ", `${F.district_congress}th Congress`, " (each district's share of Kannapolis's land area); members, offices, phones and committees from the House Clerk's member data; websites from house.gov's directory; official photos from the House Clerk. Read daily (updated ", F.generated, ")."]
      : ["Names, offices, phones, contact forms and websites from the Senate's contact list on senate.gov; portraits from each senator's own website. Read daily (updated ", F.generated, "). A new senator appears once senate.gov lists them."]));
}

export const fedMembers = membersOf;
