// Council Meeting: the next City Council meeting, announced the way Brad's Facebook posts do once everything is
// posted: the day and time, the published agenda (and the public speaking opportunity when Speakers from the Floor
// is on it), and the City's YouTube live stream. The widget exists only while all three are posted and the meeting
// hasn't ended; then the council videos widget takes over with the recording.
//   Meeting, agenda and its items: the City's CivicClerk portal (etl/build_meetings.py, agenda_items).
//   Live stream: the City's "City Council Meetings" YouTube playlist (etl/build_videos.py), matched by start time.
import { h, fill, CARD } from "../ui.js";

const LENGTH_MIN = 180; // when CivicClerk posts no length: a meeting counts as over three hours after it starts
const ext = (href, label, cls) => h("a", { href, target: "_blank", rel: "noopener", class: cls }, label);
const ymd = (d) => d.toLocaleDateString("en-CA");
const isCouncil = (m) => /city council/i.test(`${m.category} ${m.title}`);

/** The next council meeting with its date, agenda and live stream all posted, or null. Only the very next meeting
 *  counts: if it isn't fully posted yet, nothing shows (a later one never jumps ahead of it). */
export function nextCouncil(D, now = new Date()) {
  const next = (D.meetings?.meetings || []).filter((m) => !m.canceled && m.start && isCouncil(m))
    .map((m) => ({ m, start: new Date(m.start) })).map((x) => ({ ...x, end: new Date(x.start.getTime() + (x.m.duration_min || LENGTH_MIN) * 6e4) }))
    .filter((x) => x.end > now).sort((a, b) => a.start - b.start)[0];
  if (!next || !next.m.agenda || !next.m.agenda_items?.length) return null;
  const video = (D.videos?.videos || []).find((v) => (v.start ? v.start === next.m.start : v.date === next.m.start.slice(0, 10)));
  if (!video) return null;
  const days = Math.round((new Date(`${ymd(next.start)}T12:00`) - new Date(`${ymd(now)}T12:00`)) / 864e5);
  return { ...next, video, days, live: now >= next.start && now < next.end };
}

/** "MONDAY, NOVEMBER 23 @ 6:00 PM" */
export const whenLine = (start) => `${start.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} @ ${start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`.toUpperCase();
/** "Tonight", "Tomorrow", "Monday", or "Monday, Dec 14" */
export function dayWord(n, now = new Date()) {
  if (n.days === 0) return n.start.getHours() >= 17 ? "Tonight" : "Today";
  if (n.days === 1) return "Tomorrow";
  return n.start.toLocaleDateString("en-US", n.days < 7 && !CARD ? { weekday: "long" } : { weekday: "long", month: "short", day: "numeric" });
}
export const clockText = (d) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "");

const speaking = (n, compact) => (n.m.speakers ? h("p", { class: `cm-speak${compact ? " compact" : ""}` }, "🔔 Public Speaking Opportunity") : null);
export const buttons = (n, { compact = false } = {}) => h("div", { class: "cm-btns" },
  ext(n.video.url, n.live ? "🔴 Watch live now ↗" : "▶ Live stream ↗", `btn-primary${compact ? " compact" : ""}`),
  ext(n.m.agenda_page || n.m.meeting_url, "📄 Official agenda ↗", `pill-btn${compact ? " compact" : ""}`));

/** The agenda's items with numbers or a heading, for tiles: the business and consent items, business first. */
export function headline(n, max) {
  const sec = (re) => n.m.agenda_items.find((x) => re.test(x.section))?.items || [];
  return [...sec(/^business/i), ...sec(/^consent/i)].slice(0, max);
}
const short = (t) => t.replace(/\s*\([^)]*\)\s*$/, "");

export function councilTile(n, size, head) {
  const top = head("gavel", "var(--icon-1)", "City Council Meeting");
  const when = h("div", { class: "cm-when" }, h("div", { class: `bb-next-label${n.live ? " cm-live" : ""}` }, n.live ? "● Live now" : dayWord(n)),
    h("div", { class: "cm-date" }, whenLine(n.start)));
  if (size === "s") return h("div", { class: "tile-body" }, top, when, speaking(n, true));
  if (size === "m") return h("div", { class: "tile-body" }, top, when, speaking(n, true), buttons(n, { compact: true }));
  const items = headline(n, size === "xl" ? 9 : 7); // fit.js drops rows that don't fit
  return h("div", { class: "tile-body" }, top, h("div", { class: `tile-split top cm-${size}` },
    h("div", {}, when, speaking(n, true), buttons(n, { compact: true })),
    h("div", {}, h("div", { class: "mini-head bb-mh" }, "On the agenda"), h("ul", { class: "cm-items", role: "list" }, items.map((t) => h("li", {}, short(t)))))));
}

export function renderCouncilMeeting(n) {
  const root = document.getElementById("councilmeeting-body");
  fill(root,
    h("section", { class: "card cm-hero" },
      h("h3", {}, "Kannapolis City Council Meeting"),
      n.live ? h("p", { class: "cm-live-line" }, "● Live now") : null,
      h("p", { class: "cm-date big" }, "🗓 ", whenLine(n.start)),
      speaking(n),
      n.m.speakers ? h("p", { class: "tile-meta" }, "Speakers from the Floor is on the agenda: residents can speak to the Council.") : null,
      buttons(n),
      h("p", { class: "tile-meta" }, ext(n.m.agenda.url, "Agenda packet (PDF) ↗"), " · ", ext(n.m.meeting_url, "Meeting files ↗"))),
    h("section", { class: "card" }, h("h3", {}, "Agenda"),
      h("ol", { class: "cm-agenda" }, n.m.agenda_items.map((s) => h("li", {}, h("b", {}, s.section),
        s.items.length ? h("ol", { class: "cm-sub", type: "A" }, s.items.map((t) => h("li", {}, t))) : null)))),
    h("p", { class: "note" }, "Shown once the City has posted the meeting, its agenda and its live stream. The agenda is read from the City's ",
      ext(n.m.agenda_page || n.m.meeting_url, "CivicClerk portal"), " as published (the agenda packet has each item's details); the live stream is the City's YouTube ",
      ext("https://www.youtube.com/playlist?list=PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX", "City Council Meetings playlist"), ". Both are checked daily."));
}
