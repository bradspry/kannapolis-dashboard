// Events widget: the City's official "Upcoming Events" calendar, plus Kannapolis events from Explore Cabarrus. Repeating events arrive merged into
// one series (etl/build_events.py), so a 40-night light show is one entry, not forty.
import { h, fill, CARD } from "../ui.js";
import { DAY, dateKey, kannapolisTime } from "../civic-time.js";

const parseDay = (s) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
const fmtDay = (d, o = { month: "short", day: "numeric" }) => d.toLocaleDateString("en-US", o);
export const fmtTime = (hhmm) => {
  if (!hhmm) return "All day";
  const [h24, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h24, m).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
};

/** Occurrences are local starts, not every calendar date the event touches. */
export function eventClock(now = new Date()) {
  const { day, minute } = kannapolisTime(now);
  const yesterday = dateKey(day - DAY), weekday = new Date(day).getUTCDay();
  const weekend = weekday === 0 || weekday === 6 || (weekday === 5 && minute >= 15 * 60);
  const continues = (e) => {
    if (!e.time || !Number.isFinite(e.duration_min) || !e.dates?.includes(yesterday)) return false;
    const [h, m] = e.time.split(":").map(Number);
    return 1440 + minute < h * 60 + m + e.duration_min;
  };
  return { today: dateKey(day), tomorrow: dateKey(day + DAY), yesterday, minute, weekend, continues };
}

/** Upcoming events with their next date; series that are under way count as "on now". */
export function upcomingEvents(data) {
  const { today, yesterday, continues } = eventClock();
  return data.events
    .filter((e) => !e.canceled)
    .map((e) => {
      // Keep the actual evening start until the published closing minute.
      // Do not insert another occurrence or change the source count.
      const ongoing = continues(e);
      const index = e.dates.findIndex((d) => d >= (ongoing ? yesterday : today));
      if (index < 0) return null;
      const dates = e.dates.map(parseDay);
      const shut = (e.weather_closed || []).find((c) => c.date === today);
      const started = e.dates[0] <= today || (!!shut && e.start.slice(0, 10) <= today);
      return { ...e, _dates: dates, _next: dates[index], _onNow: e.count > 1 && started,
        _left: dates.length - index, _closed: shut, _ongoing: ongoing };
    })
    .filter(Boolean)
    .sort((a, b) => a._next - b._next || (a.time || "").localeCompare(b.time || ""));
}

export function whenLabel(e) {
  if (e._ongoing) return "On now";
  if (e._closed) return `Closed tonight (${e._closed.why})`;
  const next = Date.UTC(e._next.getFullYear(), e._next.getMonth(), e._next.getDate());
  const days = (next - kannapolisTime().day) / DAY;
  if (days === 0) return e.time && Number(e.time.slice(0, 2)) >= 17 ? "Tonight" : "Today";
  if (days === 1) return "Tomorrow";
  if (days < 7 && !CARD) return fmtDay(e._next, { weekday: "long" }); // a share picture names the date
  return null;
}

/** A venue with its own widget here: the event's place opens it (the Swanee's show, the Gem's matinee, Old Armor's open mic). */
export const VENUE_WIDGET = { "the swanee theatre": "swanee", "swanee theatre": "swanee", "gem theatre": "gem", "the gem theatre": "gem", "old armor beer company": "oldarmor",
  "atrium health ballpark": "baseball", "village park": "parks", "kannapolis train station": "train", "editions": "editions", "gaelic alley": "gaelicalley",
  "provisions on main": "provisions", "foxfire lanes": "foxfire", "skateland": "skateland", "putthaus": "putthaus" };
const place = (loc) => {
  if (typeof loc !== "string") return null;
  const id = VENUE_WIDGET[loc.toLowerCase()];
  return id && document.getElementById(id) ? h("a", { href: `#${id}` }, loc) : loc;
};
/** Explore Cabarrus titles name the host twice ("… Presented by the Kannapolis Cannon Ballers"). */
export const evTitle = (e) => e.title.replace(/\s+(presented by|with) the (kannapolis )?cannon ballers$/i, "").replace(/^the swanee theatre presents:\s*/i, "");

let filter = "all";

export function renderEvents(data) {
  const root = document.getElementById("events-body");
  const all = upcomingEvents(data);
  const cats = [["all", "All"], ["Events", "Community events"], ["Meetings", "Public meetings"]];
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Filter events" });
  const list = h("ul", { class: "ev-list", role: "list" });

  const draw = () => {
    chips.replaceChildren(...cats.filter(([k]) => k === "all" || all.some((e) => e.category === k)).map(([k, label]) =>
      h("button", { class: "chip", type: "button", "aria-pressed": String(filter === k), onclick: () => { filter = k; draw(); } }, label)));
    const items = all.filter((e) => filter === "all" || e.category === filter);
    list.replaceChildren(...items.map((e) => {
      const series = e.count > 1;
      const when = whenLabel(e);
      const last = e._dates.at(-1);
      return h("li", { class: `ev${series ? " series" : ""}` },
        h("div", { class: "ev-date", "aria-hidden": "true" },
          series && e._onNow
            ? [h("span", { class: "ev-now" }, "On now"), h("small", {}, `to ${fmtDay(last)}`)]
            : [h("span", {}, fmtDay(e._next, { month: "short" })), h("b", {}, e._next.getDate()), h("small", {}, fmtDay(e._next, { weekday: "short" }))]),
        h("div", { class: "ev-body" },
          h("div", { class: "ev-title" },
            h("a", { href: e.url, target: "_blank", rel: "noopener" }, evTitle(e)),
            when ? h("span", { class: "mtg-badge soon" }, when) : null,
            e.category === "Meetings" ? h("span", { class: "ev-tag" }, "Meeting") : null),
          h("div", { class: "ev-meta" }, ...[fmtTime(e.time), place(e.location), e.admission && e.admission !== "See Website" ? e.admission : null].filter(Boolean).flatMap((x, i) => (i ? [" · ", x] : [x])),
            e.source === "explore" ? h("span", { class: "ev-src" }, " · via Explore Cabarrus") : null),
          series ? h("div", { class: "ev-recur" },
            h("span", { class: "ev-count" }, `${e.count} dates`), e.recurrence,
            e._onNow ? ` · ${e._left} left` : "") : null));
    }));
    if (!items.length) list.replaceChildren(h("li", { class: "loading" }, "Nothing upcoming in this category."));
  };
  draw();
  fill(root, 
    chips, list,
    h("p", { class: "note" },
      "From the City's official ",
      h("a", { href: data.calendar, target: "_blank", rel: "noopener" }, "events calendar"),
      ` (${data.feed_items} listings, with repeats merged)`,
      data.explore_count ? [", plus ", String(data.explore_count), " Kannapolis events from ", h("a", { href: data.explore, target: "_blank", rel: "noopener" }, "Explore Cabarrus"),
        ", the county's visitors bureau (one the City also lists is shown once)"] : null,
      `. For agendas, open the `,
      h("a", { href: "#meetings" }, "Public meetings"), ` widget. Updated ${data.generated}.`));
}
