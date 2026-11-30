// City Notices: the City's open bids and requests for proposals (its Current RFPs and Bids page), and public
// hearings on upcoming agendas (CivicClerk), from etl/build_notices.py.
import { h, fill } from "../ui.js";

const COLOR = "#4f6d7a";
const at = (s) => { const [d, t = "00:00"] = s.split("T"); const [y, m, dd] = d.split("-").map(Number); const [hh, mm] = t.split(":").map(Number); return new Date(y, m - 1, dd, hh, mm); };
const day = (s) => at(s).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const clock = (s) => at(s).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);

/** Upcoming hearings and open bids still before their deadline, soonest first. */
export function current(n, now = new Date()) {
  const hearings = (n.hearings || []).filter((x) => at(x.start) >= new Date(now.getFullYear(), now.getMonth(), now.getDate())).sort((a, b) => a.start.localeCompare(b.start));
  const open = (n.bids || []).filter((b) => /open/i.test(b.status) && (!b.due || at(b.due) > now)).sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
  return { hearings, open };
}

const hearingLi = (x) => h("li", {}, h("span", { class: "mini-date" }, day(x.start)),
  h("span", {}, ext(x.url, x.title), h("small", { class: "nt-sub" }, `${x.kind} · ${x.board} · ${clock(x.start)}`)));
const bidLi = (b) => h("li", {}, h("span", { class: "mini-date" }, b.due ? day(b.due) : ""),
  h("span", {}, b.document ? ext(b.document.url, b.title) : b.title, h("small", { class: "nt-sub" }, `Bid ${b.number} · due ${b.due ? `${day(b.due)}, ${clock(b.due)}` : b.due_text}`)));

export function noticesTile(n, size, head) {
  const { hearings, open } = current(n);
  const k = { s: 2, m: 3, l: 5, xl: 8 }[size] || 3;
  const items = [...hearings.map((x) => ({ x, li: hearingLi(x), t: x.start })), ...open.map((b) => ({ x: b, li: bidLi(b), t: b.due || "9" }))]
    .sort((a, b) => a.t.localeCompare(b.t)).slice(0, k);
  return h("div", { class: "tile-body" }, head("gavel", COLOR, "City Notices"),
    h("p", { class: "tile-meta" }, `${hearings.length} public hearing${hearings.length === 1 ? "" : "s"} · ${open.length} open bid${open.length === 1 ? "" : "s"}`),
    items.length ? h("ul", { class: "mini-list nt-mini", role: "list" }, items.map((i) => i.li)) : h("p", { class: "tile-meta" }, "No public hearings or open bids right now."));
}

export function renderNotices(n) {
  const { hearings, open } = current(n);
  const closed = (n.bids || []).filter((b) => !open.includes(b));
  const bidRow = (b) => h("tr", {}, h("td", {}, b.number), h("td", {}, b.document ? ext(b.document.url, b.title) : b.title,
    b.addenda?.length ? h("div", { class: "nt-add" }, "Addenda: ", ...b.addenda.flatMap((a, i) => [i ? " · " : null, ext(a.url, a.label)])) : null),
    h("td", {}, b.due ? `${day(b.due)}, ${clock(b.due)}` : b.due_text), h("td", {}, b.status));
  fill(document.getElementById("notices-body"),
    h("section", { class: "card" }, h("h3", {}, "Public Hearings"),
      hearings.length ? h("ul", { class: "mini-list nt-list", role: "list" }, hearings.map(hearingLi))
        : h("p", { class: "tile-meta" }, "None on the agendas posted so far. Agendas are usually posted about a week before each meeting."),
      h("p", { class: "tile-meta" }, "From the agendas the City posts on its CivicClerk portal: items under Public Hearings (City Council, Planning & Zoning) and Evidentiary Hearing (Board of Adjustment). Each links to its agenda.")),
    h("section", { class: "card" }, h("h3", {}, "Bids & Requests for Proposals"),
      h("table", { class: "nt-table" }, h("thead", {}, h("tr", {}, ...["Bid #", "Title", "Due", "Status"].map((t) => h("th", {}, t)))),
        h("tbody", {}, [...open, ...closed].map(bidRow))),
      h("p", { class: "tile-meta" }, "From the City's ", ext(n.bids_page, "Current RFPs and Bids page"), ", read daily; each title opens the bid document. Questions go to the department named in it.")));
}
