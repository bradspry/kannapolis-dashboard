// County commissioners: Kannapolis sits in two counties, so two widgets share this code.
//   Cabarrus Commissioners (etl/build_commissioners.py): the Board's meeting-schedule resolution; agendas and minutes from
//   the county's document archive (Laserfiche WebLink); recordings from the county's YouTube channel (played in the window).
//   Rowan Commissioners (etl/build_rowan.py): meetings, agendas, minutes and recordings (Vimeo, opened on Vimeo) from
//   Rowan County's CivicClerk portal; place, schedule and public comment rules from its Board of Commissioners page.
import { h, fill, CARD } from "../ui.js";

export const COUNTIES = {
  commissioners: { title: "Cabarrus Commissioners", color: "#7a4b2a", county: "Cabarrus" },
  rowan: { title: "Rowan Commissioners", color: "#3d5a80", county: "Rowan" },
};
const LIVE_HOURS = 4; // a meeting counts as "live" from its start for this long
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const at = (m) => new Date(`${m.date}T${m.time || "18:00"}`); // the county's local time
const ymd = (d) => d.toLocaleDateString("en-CA");
const clock = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");
const day = (d, o = { weekday: "long", month: "long", day: "numeric" }) => d.toLocaleDateString("en-US", o);

/** The next meeting (or the one live now), the ones after it, and past meetings, newest first. */
export function splitMeetings(c, now = new Date()) {
  const all = c.meetings.map((m) => ({ ...m, _d: at(m) }));
  const isLive = (m) => now >= m._d && now - m._d < LIVE_HOURS * 3600e3;
  const ahead = all.filter((m) => m._d > now || isLive(m)).sort((a, b) => a._d - b._d);
  const past = all.filter((m) => !ahead.includes(m)).sort((a, b) => b._d - a._d);
  const next = ahead[0] ? { ...ahead[0], live: isLive(ahead[0]) } : null;
  return { next, later: ahead.slice(1), past, latest: past.find((m) => m.video) };
}

/** "Tonight", "Tomorrow", "Monday", or "Monday, Dec 21". */
export function dayWord(m, now = new Date()) {
  const days = Math.round((new Date(`${m.date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
  if (days === 0) return m._d.getHours() >= 17 ? "Tonight" : "Today";
  if (days === 1) return "Tomorrow";
  return day(m._d, days < 7 && !CARD ? { weekday: "long" } : { weekday: "long", month: "short", day: "numeric" });
}
const daysTo = (m, now = new Date()) => Math.round((new Date(`${m.date}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);

const dateBlock = (d, cls = "") => h("div", { class: `date-block sm ${cls}` }, h("span", {}, d.toLocaleDateString("en-US", { month: "short" })), h("b", {}, d.getDate()));
const thumb = (v, size, logo) => v.thumb
  ? h("div", { class: `vd-thumb ${size}` }, h("img", { src: v.thumb, alt: "", loading: "lazy", referrerpolicy: "no-referrer" }), h("span", { class: "vd-play", "aria-hidden": "true" }, "▶"))
  : h("div", { class: `vd-thumb ${size} bc-nothumb` }, logo ? h("img", { class: "bc-logo", src: logo, alt: "", loading: "lazy" }) : null, h("span", { class: "vd-play", "aria-hidden": "true" }, "▶")); // Vimeo gives no picture for these: the county's logo
const host = (v) => (v.host === "vimeo" ? "Vimeo" : v.host === "web" ? "the web" : "YouTube");

function nextBlock(c, n, { compact = true, note = false } = {}) {
  return h("div", { class: "vd-tile-next bc-next" }, dateBlock(n._d),
    h("div", {}, h("div", { class: `bb-next-label${n.live ? " cm-live" : ""}` }, n.live ? "● Live now" : `Next · ${dayWord(n)}`),
      h("div", { class: "gem-tile-title" }, `${n.kind} · ${clock(n._d)}`),
      note && n.note ? h("div", { class: "tile-meta bc-note" }, n.note) : null,
      h("div", { class: "cm-btns" },
        n.live && c.live ? ext(c.live, "🔴 Watch live ↗", `btn-primary${compact ? " compact" : ""}`) : null,
        n.agenda ? ext(n.agenda, "📄 Agenda ↗", `pill-btn${compact ? " compact" : ""}`) : h("span", { class: "tile-meta" }, c.live ? "Agenda posts the day of the meeting" : "Agenda not posted yet"))));
}

function latestBlock(c, m) {
  return h("a", { class: "vd-tile-latest", href: m.video.url, target: "_blank", rel: "noopener", "aria-label": `Watch the ${day(m._d, { month: "long", day: "numeric" })} ${m.kind} on ${host(m.video)}` },
    thumb(m.video, "sm", c.logo), h("div", {}, h("div", { class: "bb-next-label" }, "Latest recording"), h("b", {}, day(m._d, { month: "short", day: "numeric" })), h("span", { class: "tile-meta" }, m.kind)));
}

const laterList = (list, n) => h("ul", { class: "mini-list" }, list.slice(0, n).map((m) => h("li", {}, h("span", { class: "mini-date" }, day(m._d, { month: "short", day: "numeric" })), h("span", {}, `${m.kind}, ${clock(m._d)}`))));
const pastList = (list, n) => h("ul", { class: "mini-list" }, list.filter((m) => m.agenda || m.video).slice(0, n).map((m) => h("li", {}, h("span", { class: "mini-date" }, day(m._d, { month: "short", day: "numeric" })),
  h("span", {}, m.kind, " ", m.agenda ? ext(m.agenda, "Agenda ↗") : null, m.video ? [" ", ext(m.video.url, "Video ↗")] : null))));

// The board: chair first, then vice chair, then the rest as the county lists them.
const RANK = (r) => (/vice/i.test(r) ? 1 : /chair/i.test(r) ? 0 : 2);
export const boardOf = (c) => [...(c.members || [])].sort((a, b) => RANK(a.role) - RANK(b.role));
const face = (m) => (m.photo ? h("img", { src: m.photo, alt: "", loading: "lazy" }) : h("span", { class: "avatar-fallback" }, m.name[0]));
const tel = (p) => `tel:${p.replace(/[^0-9]/g, "")}`;
function boardStrip(c) {
  const b = boardOf(c);
  if (!b.length) return null;
  const chair = b.find((m) => RANK(m.role) === 0);
  return h("div", { class: "bc-board" }, h("div", { class: "avatars tight" }, b.map(face)),
    h("span", { class: "tile-meta" }, `${b.length} commissioners${chair ? ` · ${chair.role} ${chair.name}` : ""}`));
}

export function commissionersTile(id, c, size, head) {
  const { next, later, past, latest } = splitMeetings(c);
  const top = head("landmark", COUNTIES[id].color, COUNTIES[id].title);
  const nb = next ? nextBlock(c, next) : h("p", { class: "tile-meta" }, "No meetings scheduled yet");
  if (size === "s") return h("div", { class: "tile-body" }, top, nb);
  if (size === "m") return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top" }, nb, latest ? latestBlock(c, latest) : laterList(later, 2)));
  if (size === "l") return h("div", { class: "tile-body" }, top, boardStrip(c), next ? nextBlock(c, next, { note: true }) : nb, latest ? latestBlock(c, latest) : null,
    later.length ? [h("div", { class: "mini-head" }, "Coming up"), laterList(later, 2)] : null, h("div", { class: "mini-head" }, "Recent meetings"), pastList(past, 3));
  return h("div", { class: "tile-body" }, top, h("div", { class: "tile-split top" },
    h("div", {}, boardStrip(c), next ? nextBlock(c, next, { note: true }) : nb, latest ? latestBlock(c, latest) : null),
    h("div", {}, later.length ? [h("div", { class: "mini-head bb-mh" }, "Coming up"), laterList(later, 3)] : null, h("div", { class: "mini-head" }, "Recent meetings"), pastList(past, 8))));
}

const playing = {}; // per widget: the recording loaded in the player

export function renderCommissioners(id, c) {
  const root = document.getElementById(`${id}-body`);
  const { next, later, past } = splitMeetings(c);
  const recs = past.filter((m) => m.video?.host === "youtube" || (m.video && !m.video.host)); // YouTube plays in the window
  if (!playing[id] || !recs.some((m) => m.video.id === playing[id])) playing[id] = recs[0]?.video.id || null;
  const player = h("div", { class: "vd-player" }), caption = h("div", { class: "vd-caption" });
  const drawPlayer = (go) => {
    const m = recs.find((x) => x.video.id === playing[id]);
    if (!m) return;
    player.replaceChildren(go
      ? h("iframe", { src: `https://www.youtube-nocookie.com/embed/${m.video.id}?autoplay=1&rel=0`, title: m.video.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" })
      : h("button", { class: "vd-start", type: "button", "aria-label": `Play ${m.video.title}`, onclick: () => drawPlayer(true) }, thumb(m.video, "lg")));
    caption.replaceChildren(h("div", { class: "bb-next-label" }, "Recorded meeting"),
      h("h3", {}, `${m.kind} · ${day(m._d, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`),
      h("div", { class: "pk-links" }, ext(m.video.url, "Open on YouTube ↗"), m.agenda ? ext(m.agenda, "Agenda ↗") : null, m.minutes ? ext(m.minutes, "Minutes ↗") : null));
  };
  drawPlayer(false);

  const row = (m) => h("tr", {}, h("td", {}, day(m._d, { month: "short", day: "numeric", year: "numeric" })), h("td", {}, m.kind),
    h("td", {}, m.agenda ? ext(m.agenda, "Agenda ↗") : m.notice ? ext(m.notice, "Notice ↗") : "—"), h("td", {}, m.minutes ? ext(m.minutes, "Minutes ↗") : "—"),
    h("td", {}, !m.video ? "—" : recs.includes(m) ? h("button", { type: "button", class: "linkish", onclick: () => { playing[id] = m.video.id; drawPlayer(true); player.scrollIntoView({ behavior: "smooth", block: "nearest" }); } }, "▶ Watch")
      : ext(m.video.url, `▶ ${host(m.video)} ↗`)));

  fill(root,
    next ? h("section", { class: `card gem-hero vd-next${next.live ? " live" : ""}` },
      h("div", { class: "date-block bc-big" }, h("span", {}, next._d.toLocaleDateString("en-US", { month: "short" })), h("b", {}, next._d.getDate())),
      h("div", { class: "gem-hero-text" },
        h("div", { class: "bb-next-label" }, next.live ? "● Live now" : daysTo(next) < 7 ? `Next meeting · ${dayWord(next)}` : "Next meeting"),
        h("h3", {}, `${next.kind} · ${day(next._d)} · ${clock(next._d)}`),
        h("p", {}, `${next.room ? `${next.room}, ` : ""}${c.place}.`, next.note ? ` ${next.note}.` : ""),
        c.tv ? h("p", { class: "tile-meta" }, `Streams live on the county's YouTube channel and on ${c.tv}.`) : null,
        c.public_comment ? h("p", { class: "tile-meta" }, "🎤 ", c.public_comment) : null,
        h("div", { class: "gem-actions" }, c.live ? ext(c.live, next.live ? "🔴 Watch live now ↗" : "▶ Live streams ↗", "btn-primary") : null,
          next.agenda ? ext(next.agenda, "📄 Agenda ↗", c.live ? "pill-btn" : "btn-primary") : h("span", { class: "tile-meta" }, c.live ? "The agenda is posted to the county's archive on the day of the meeting." : "The agenda isn't posted yet."),
          next.page ? ext(next.page, "Meeting page ↗", "pill-btn") : null))) : null,
    boardOf(c).length ? h("section", { class: "card" }, h("h3", {}, "The Board"),
      c.board_photo ? h("figure", { class: "bc-photo" }, h("img", { src: c.board_photo.src, alt: c.board_photo.alt, loading: "lazy" }), h("figcaption", { class: "tile-meta" }, c.board_photo.caption)) : null,
      h("ul", { class: "people-list cols-2 bc-members" }, boardOf(c).map((m) => h("li", {}, face(m),
        h("div", {}, h("b", {}, m.name), h("span", {}, [m.role, m.term ? `term ${m.term}` : null].filter(Boolean).join(" · "))),
        h("span", { class: "contact-links" },
          m.phone ? h("a", { class: "mail-link", href: tel(m.phone), "aria-label": `Call ${m.name}, ${m.phone}` }, "☎") : null,
          m.email ? h("a", { class: "mail-link", href: `mailto:${m.email}`, "aria-label": `Email ${m.name}` }, "✉") : null)))),
      c.roster_note ? h("p", { class: "tile-meta" }, `The board sworn in ${new Date(`${c.roster_note.as_of}T12:00`).toLocaleDateString("en-US", { month: "long", day: "numeric" })}, from `, ext(c.roster_note.source, c.roster_note.label),
        `: the county's page hasn't been updated yet, so new members have no photo or contact here${c.roster_note.officers_pending ? ", and the new chair and vice chair aren't reported yet" : ""}.`) : null,
      c.members_page ? h("p", { class: "tile-meta" }, "From the county's ", c.announcement ? [ext(c.announcement, "announcement of the new board"), " and its "] : null, ext(c.members_page, "Board of Commissioners page"), c.members.some((m) => m.term) ? ", which also has each commissioner's background." : ".") : null) : null,
    later.length ? h("section", { class: "card" }, h("h3", {}, "Coming up"),
      h("ul", { class: "mtg-list bc-later", role: "list" }, later.slice(0, 4).map((m) => h("li", {}, h("b", {}, day(m._d, { weekday: "short", month: "short", day: "numeric" })), ` ${m.kind}, ${clock(m._d)}${m.room && m.room !== next?.room ? ` · ${m.room}` : ""}`)))) : null,
    recs.length ? h("section", { class: "card vd-now" }, player, caption) : null,
    h("section", { class: "card" }, h("h3", {}, "Past meetings"),
      h("div", { class: "table-wrap" }, h("table", { class: "bc-table" },
        h("thead", {}, h("tr", {}, ["Date", "Meeting", "Agenda", "Minutes", "Video"].map((t) => h("th", {}, t)))),
        h("tbody", {}, past.map(row)))),
      h("p", { class: "tile-meta" }, "Minutes are posted once the Board approves them, usually a few months later.")),
    id === "rowan" ? rowanFoot(c) : cabarrusFoot(c));
}

const cabarrusFoot = (c) => [
  h("div", { class: "pk-links" }, ext(c.videos_page, "All county videos ↗"), ext(c.archive, "Agenda archive ↗"), ext(c.board_page, "Board Meetings page ↗"), ext(c.schedule_url, "2026 meeting schedule (PDF) ↗")),
  h("p", { class: "note" }, "Meeting dates, times and rooms from the Board's 2026 meeting-schedule resolution; agendas and approved minutes from Cabarrus County's ",
    ext(c.archive, "document archive"), "; recordings from the county's ", ext(c.channel, "YouTube channel"), ". Checked daily (updated ", c.generated,
    "). Special meetings called with notice may not appear here. Videos play from YouTube's privacy-enhanced player only after you press play.")];

const rowanFoot = (c) => [
  h("div", { class: "pk-links" }, ext(c.portal, "Meeting portal ↗"), ext(c.board_page, "Board of Commissioners page ↗")),
  h("p", { class: "note" }, c.regular, ". Meetings, agendas, minutes and recordings from Rowan County's ", ext(c.portal, "CivicClerk portal"),
    "; the place and public comment rules from its ", ext(c.board_page, "Board of Commissioners page"), ". Checked daily (updated ", c.generated,
    "). A meeting shows here once the county posts it to the portal. Recordings open on Vimeo.")];
