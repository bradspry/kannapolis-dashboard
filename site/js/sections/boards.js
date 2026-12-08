// School boards (etl/build_boards.py): the Kannapolis City, Cabarrus County and Rowan-Salisbury Boards of Education,
// read daily from each district's website (Kannapolis City's is checked by hand). The next meeting, the members (with email, phone and photo where the
// district gives them), recordings, minutes, and how to speak at a meeting.
import { h, fill } from "../ui.js";

export const BOARDS = {
  kcsboard: { title: "KCS Board of Education", color: "#13914a" },
  ccsboard: { title: "CCS Board of Education", color: "#0f5e8c" },
  rssboard: { title: "RSS Board of Education", color: "#d9622b" },
};
const ymd = (d) => d.toLocaleDateString("en-CA");
const noon = (s) => new Date(`${s}T12:00`);
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const tel = (p) => `tel:${p.replace(/[^0-9]/g, "")}`;
const clock = (t) => { if (!t) return ""; const [hh, mm] = t.split(":").map(Number); return `${hh % 12 || 12}${mm ? `:${String(mm).padStart(2, "0")}` : ""} ${hh < 12 ? "AM" : "PM"}`; };
const md = (s, o = { weekday: "short", month: "short", day: "numeric" }) => noon(s).toLocaleDateString("en-US", o);
const daysUntil = (s, now) => Math.round((noon(s) - noon(ymd(now))) / 864e5);
const dayWord = (s, now) => { const n = daysUntil(s, now); return n === 0 ? "Today" : n === 1 ? "Tomorrow" : n < 7 ? noon(s).toLocaleDateString("en-US", { weekday: "long" }) : md(s); };
const avatar = (m) => (m.photo ? h("img", { src: m.photo, alt: "", loading: "lazy" }) : h("span", { class: "avatar-fallback" }, m.name.replace(/^Dr\. /, "")[0]));
const office = (m) => m.title.replace(/^Board /, "");

/** Recordings only (Brad, Dec. 8, 2026): CCS posts each meeting's live-stream page to its playlist weeks ahead, dated
 *  for the meeting, so a "video" dated today (before the meeting's over) or later is a stream to come, not a recording. */
export function recordings(B, now = new Date()) {
  const d = ymd(now), late = now.getHours() >= 21;
  return (B.videos || []).filter((v) => v.date < d || (v.date === d && late));
}
/** The live-stream page posted for a meeting, if any. */
export const streamFor = (B, m) => (m ? (B.videos || []).find((v) => v.date === m.date) : null);

/** The next meeting not yet over (today's counts until the end of the day), and the ones after it. */
export function nextMeetings(B, now = new Date()) {
  const d = ymd(now);
  return (B.meetings || []).filter((m) => m.date >= d && !m.cancelled);
}

const when = (m, now) => `${dayWord(m.date, now)} · ${clock(m.time)}${m.end ? `–${clock(m.end)}` : ""}`;

function nextCard(B, m, now, { big = false } = {}) {
  if (!m) return h("p", { class: "tile-meta" }, "No upcoming meeting listed yet. ", ext(B.dates_link, "Meeting dates ↗"));
  return h("div", { class: `bd-next${big ? " big" : ""}` },
    h("div", { class: "date-block" }, h("span", {}, noon(m.date).toLocaleDateString("en-US", { month: "short" }).toUpperCase()), h("b", {}, String(noon(m.date).getDate()))),
    h("div", {}, h("div", { class: "bb-next-label" }, "Next meeting"), h("b", {}, m.kind), h("span", {}, when(m, now)),
      big && m.closed ? h("span", { class: "tile-meta" }, `Closed session first, at ${clock(m.closed)}`) : null,
      big && streamFor(B, m) ? ext(streamFor(B, m).url, "▶ Live stream page ↗", "pill-btn bd-live") : null));
}

const row = (m) => h("li", {}, avatar(m),
  h("div", {}, h("b", {}, m.name), h("span", {}, [office(m), m.since ? `since ${m.since}` : null, m.seat ? `Seat ${m.seat}, ${m.area}` : null].filter(Boolean).join(" · "))),
  h("span", { class: "contact-links" },
    m.phone ? h("a", { class: "mail-link", href: tel(m.phone), "aria-label": `Call ${m.name}, ${m.phone}` }, "☎") : null,
    m.email ? h("a", { class: "mail-link", href: `mailto:${m.email}`, "aria-label": `Email ${m.name}` }, "✉") : null));

export function boardTile(id, B, size, head) {
  const now = new Date(), w = BOARDS[id], next = nextMeetings(B, now)[0];
  const top = head("school", w.color, w.title);
  if (size === "s") return h("div", { class: "tile-body" }, top, h("div", { class: "avatars tight" }, B.members.map(avatar)),
    h("div", { class: "tile-meta" }, next ? `Next: ${md(next.date)}` : `${B.members.length} members`));
  const list = h("ul", { class: "council-leaders lg-list bd-list", role: "list" }, B.members.map(row));
  if (size === "m") return h("div", { class: "tile-body" }, top, nextCard(B, next, now), h("div", { class: "avatars tight" }, B.members.map(avatar)));
  const today = next && next.date === ymd(now) && streamFor(B, next), v = recordings(B, now)[0];
  if (size === "xl") {
    const ups = nextMeetings(B, now).slice(1, 4), mins = (B.minutes || []).slice(0, 2);
    return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top bd-xl" },
      h("div", {}, nextCard(B, next, now),
        ups.length ? [h("div", { class: "mini-head" }, "After that"), h("ul", { class: "bd-meets compact", role: "list" }, ups.map((m) => h("li", {}, h("b", {}, md(m.date)), h("span", {}, `${m.kind} · ${clock(m.time)}`))))] : null,
        mins.length ? [h("div", { class: "mini-head" }, "Latest minutes"), h("ul", { class: "bd-meets compact", role: "list" }, mins.map((m) => h("li", {}, h("b", {}, md(m.date, { month: "short", day: "numeric", year: "numeric" })), ext(m.url, m.title || "Minutes"))))] : null,
        today ? h("p", { class: "tile-meta bd-video" }, "▶ ", ext(today.url, "Watch live tonight")) : v ? h("p", { class: "tile-meta bd-video" }, "▶ ", ext(v.url, `Latest recording: ${md(v.date, { month: "short", day: "numeric" })}`)) : null),
      h("div", {}, h("div", { class: "mini-head" }, `Members (${B.members.length})`), list)));
  }
  return h("div", { class: "tile-body" }, top, nextCard(B, next, now), list,
    today ? h("p", { class: "tile-meta bd-video" }, "▶ ", ext(today.url, "Watch live tonight")) : v ? h("p", { class: "tile-meta bd-video" }, "▶ ", ext(v.url, `Latest recording: ${md(v.date, { month: "short", day: "numeric" })}`)) : null);
}

export function renderBoard(id, B) {
  const now = new Date(), w = BOARDS[id], ups = nextMeetings(B, now), next = ups[0];
  const card = (m) => h("section", { class: "card lg-card bd-card" },
    m.photo ? h("img", { class: "lg-photo", src: m.photo, alt: m.name, loading: "lazy" }) : h("span", { class: "lg-photo avatar-fallback bd-initial" }, m.name.replace(/^Dr\. /, "")[0]),
    h("div", {}, h("div", { class: "bb-next-label" }, office(m)), h("h3", {}, m.name),
      m.since ? h("p", { class: "tile-meta" }, `On the board since ${m.since}`) : null,
      m.seat ? h("p", { class: "tile-meta" }, `Seat ${m.seat} · ${m.area} area`, m.term ? [" · ", h("span", { class: "nowrap" }, `term ${m.term.replace("-", "–")}`)] : null) : null,
      m.schools ? h("p", { class: "tile-meta" }, m.schools) : null,
      h("div", { class: "gem-actions" }, m.email ? h("a", { class: "btn-primary", href: `mailto:${m.email}`, title: m.email }, "✉ Email") : null,
        m.phone ? h("a", { class: "pill-btn", href: tel(m.phone) }, `☎ ${m.phone}`) : null)));
  const vids = recordings(B, now).slice(0, 6);
  const pc = B.public_comment;
  fill(document.getElementById(`${id}-body`),
    h("section", { class: "card" }, nextCard(B, next, now, { big: true }),
      next?.place ? h("p", { class: "tile-meta" }, `📍 ${next.place}`) : null,
      ups.length > 1 ? [h("div", { class: "mini-head" }, "After that"),
        h("ul", { class: "bd-meets", role: "list" }, ups.slice(1, 7).map((m) => h("li", {}, h("b", {}, md(m.date)), h("span", {}, `${m.kind} · ${clock(m.time)}${m.end ? `–${clock(m.end)}` : ""}`))))] : null,
      B.schedule ? h("p", { class: "tile-meta" }, B.schedule) : null,
      h("div", { class: "gem-actions" }, B.dates_link ? ext(B.dates_link, "All meeting dates ↗", "pill-btn") : null, B.agenda_link ? ext(B.agenda_link, "Agendas ↗", "pill-btn") : null,
        B.live_link ? ext(B.live_link, "▶ Livestream ↗", "pill-btn") : null)),
    B.group_photo ? h("figure", { class: "card bd-group" }, h("img", { src: B.group_photo, alt: `The ${B.name}`, loading: "lazy" }),
      h("figcaption", { class: "tile-meta" }, B.members.map((m) => `${m.name}${m.title !== "Board Member" ? ` (${office(m)})` : ""}`).join(", "))) : null,
    h("h3", { class: "about-h" }, `Members (${B.members.length})`),
    B.roster_note ? h("p", { class: "tile-meta" }, `The board as of ${md(B.roster_note.as_of, { month: "long", day: "numeric" })}, from `, ext(B.roster_note.source, B.roster_note.label),
      ": the district's board page hasn't been updated yet, so new members have no photo or email here.") : null,
    h("div", { class: "bd-members" }, B.members.map(card)),
    B.terms?.length ? h("p", { class: "tile-meta" }, "Members are elected by seat in partisan elections every four years, terms staggered. ", B.terms.map((t) => `Terms ending ${t.year}: ${t.seats}`).join(". "), ".") : null,
    B.staff ? h("p", { class: "tile-meta" }, `${B.staff.title}: ${B.staff.name}`, B.staff.email ? [" · ", h("a", { href: `mailto:${B.staff.email}` }, B.staff.email)] : null, B.staff.phone ? [" · ", h("a", { href: tel(B.staff.phone) }, B.staff.phone)] : null) : null,
    vids.length ? h("section", { class: "card" }, h("h3", {}, "Recordings"),
      h("div", { class: "bd-vids" }, vids.map((v) => h("a", { class: "bd-vid", href: v.url, target: "_blank", rel: "noopener" },
        v.thumb ? h("img", { src: v.thumb, alt: "", loading: "lazy" }) : null, h("b", {}, md(v.date, { month: "short", day: "numeric", year: "numeric" })), h("span", {}, v.kind || "Board meeting")))),
      B.video_link ? h("p", { class: "tile-meta" }, ext(B.video_link, "Every recording ↗")) : null) : B.video_note ? h("p", { class: "tile-meta" }, B.video_note) : null,
    pc?.paragraphs?.length ? h("section", { class: "card" }, h("h3", {}, "Speaking at a meeting"), pc.paragraphs.map((p) => h("p", { class: "gem-p" }, p)),
      h("p", { class: "tile-meta" }, ext(pc.source, "As the district words it ↗"), pc.policy ? [" · ", ext(pc.policy, "Policy 2310 ↗")] : null, B.clerk_email ? [" · Sign up: ", h("a", { href: `mailto:${B.clerk_email}` }, B.clerk_email)] : null)) : null,
    h("section", { class: "card" }, h("h3", {}, "Minutes"),
      B.minutes_note ? h("p", { class: "tile-meta" }, B.minutes_note) : null,
      B.minutes?.length ? h("ul", { class: "bd-meets", role: "list" }, B.minutes.slice(0, 8).map((m) => h("li", {}, h("b", {}, md(m.date, { month: "short", day: "numeric", year: "numeric" })), ext(m.url, m.title || "Minutes")))) :
        h("p", { class: "tile-meta" }, "Agendas and minutes are on the board's meeting portal."),
      h("div", { class: "gem-actions" }, ext(B.minutes_link, B.minutes?.length ? "All minutes ↗" : "Agendas & minutes ↗", "pill-btn"), ext(B.policy_manual, "Policy manual ↗", "pill-btn"))),
    h("p", { class: "note" }, `From ${B.district}' own pages: `, ext(B.source, "the board's page"), B.dates_link ? [", ", ext(B.dates_link, "meeting dates")] : null,
      B.minutes_link ? [", ", ext(B.minutes_link, "minutes")] : null, B.video_link ? [", ", ext(B.video_link, "recordings")] : null,
      id === "kcsboard" ? `. Last read ${md(B.generated, { month: "long", day: "numeric", year: "numeric" })}. The district's site turns away automated readers, so this is updated by hand; see those pages for anything newer.` : `. Read daily (updated ${B.generated}).`, id === "ccsboard" ? " The meeting schedule and speaking rules are on the district's meeting portal, which asks automated readers to stay out, so they're copied by hand and checked each school year." : "",
      id === "rssboard" ? [" Members as the board page names them; their phones, emails, photos, seats, areas and terms, the board clerk, and when public comment is heard are from the board's ", ext(B.simbli, "Simbli page"), ", which blocks automated readers, so they're copied by hand."] : ""));
}
