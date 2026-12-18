"""City of Kannapolis "Upcoming Events" calendar, from its public RSS feed (no key), plus the Kannapolis events Explore
Cabarrus (the county's visitors bureau) lists that the City's calendar doesn't (build_explore.py; Brad, Dec. 5, 2026).

https://www.kannapolisnc.gov/DesktopModules/Events/EventRSS.aspx?mid=650&tabid=56

The feed lists every occurrence separately (a holiday light show is ~40 items), so repeats are
merged into one "series": same title, location and start time → one entry with all its dates.
Times in the feed are Kannapolis local time (EventTimeZoneId = Eastern).
"""
from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, log, write_json

FEED = "https://www.kannapolisnc.gov/DesktopModules/Events/EventRSS.aspx?mid=650&tabid=56"
CALENDAR = "https://www.kannapolisnc.gov/Community/Calendar"
UA = USER_AGENT  # the City site accepts an honest, identifying User-Agent (checked 2026-11-18)
NS = {"e": "https://www.dnnsoftware.com/dnnevents"}
MEETING_WORDS = re.compile(r"\b(council|commission|board|committee|meeting|hearing)\b", re.I)
MIN_SERIES = 3  # merge only real runs of 3+ identical events
SEASON_GAP = 93  # even quarterly events fit; don't stretch this winter's run into next winter


def is_meeting(o: dict) -> bool:
    """Public meetings are never merged: each one has its own agenda and decisions."""
    return o["category"] == "Meetings" or bool(MEETING_WORDS.search(o["title"]))
TITLE_DATE = re.compile(r"\s+-\s+\d{1,2}/\d{1,2}/\d{4}(\s+\d{1,2}:\d{2}\s*[AP]M)?\s*$")


def fetch(retries: int = 3) -> bytes:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            with urllib.request.urlopen(urllib.request.Request(FEED, headers={"User-Agent": UA}), timeout=30) as r:
                return r.read()
        except Exception as e:
            last = e
    raise RuntimeError(f"Events feed fetch failed: {last}")


def occurrences(xml: bytes) -> list[dict]:
    out, skipped = [], 0
    for it in ET.fromstring(xml).iter("item"):
        g = lambda tag: (it.findtext(tag, namespaces=NS) or "").strip()  # noqa: E731
        begin = g("e:EventTimeBegin")
        title = TITLE_DATE.sub("", g("title")).strip()
        try:
            start = dt.datetime.strptime(begin, "%Y-%m-%d %H:%M:%S")
        except ValueError:
            skipped += 1
            continue
        if not title:
            skipped += 1
            continue
        length = g("e:Duration")
        duration = int(length) if length.isdecimal() else None
        out.append({
            "title": title,
            "category": g("e:Category") or None,
            "location": g("e:LocationName") or None,
            "start": start,
            "duration_min": duration or None,
            "all_day": g("e:AllDayEvent").lower() == "true",
            "canceled": g("e:Cancelled").lower() == "true",
            "url": g("link") or CALENDAR,
        })
    if skipped:
        log(f"events: couldn't read {skipped} City entries; retaining the valid ones")
    return out


def fmt_day(d: dt.date) -> str:
    return f"{d:%b} {d.day}"


def except_text(missing: list[dt.date]) -> str:
    """[Nov 26, Dec 24, Dec 25] -> 'Nov 26, Dec 24–25'."""
    runs: list[list[dt.date]] = []
    for d in missing:
        if runs and (d - runs[-1][-1]).days == 1:
            runs[-1].append(d)
        else:
            runs.append([d])
    parts = []
    for r in runs:
        if len(r) == 1:
            parts.append(fmt_day(r[0]))
        elif r[0].month == r[-1].month:
            parts.append(f"{fmt_day(r[0])}–{r[-1].day}")
        else:
            parts.append(f"{fmt_day(r[0])}–{fmt_day(r[-1])}")
    return ", ".join(parts)


def summarize(dates: list[dt.date], evening: bool) -> str:
    """Plain-language recurrence: 'Nightly, Nov 18 – Dec 30 (not Nov 26, Dec 24–25)'."""
    first, last = dates[0], dates[-1]
    span = f"{fmt_day(first)} – {fmt_day(last)}"
    gaps = [(b - a).days for a, b in zip(dates, dates[1:])]
    if all(g == 7 for g in gaps):
        return f"Every {first:%A}, {span}"
    days = (last - first).days + 1
    if days - len(dates) <= max(3, days // 8):  # (almost) every day
        scheduled = set(dates)
        missing = [d for i in range(days) if (d := first + dt.timedelta(days=i)) not in scheduled]
        word = "Nightly" if evening else "Daily"
        return f"{word}, {span}" + (f" (not {except_text(missing)})" if missing else "")
    return f"{len(dates)} dates, {span}"


STOP = {"the", "a", "an", "of", "and", "at", "in", "on", "with", "kannapolis", "presented", "by", "presents", "2026", "2027"}


def words(t: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]+", t.lower())) - STOP


def explore_events(city: list[dict]) -> list[dict]:
    """Kannapolis events from Explore Cabarrus (build_explore.py, which runs first), as this calendar's entries, tagged
    `source: "explore"`. One the City lists too (a City event on the same day whose title shares most of its words:
    "Kannapolis Christmas Parade" and "Christmas Parade") is left to the City's listing."""
    path = OUT / "explore.json"
    if not path.exists():
        return []
    # Compare against every City listing, including canceled dates. A second
    # listing must not silently reopen a City event the City has called off.
    dates_by_title = {}
    for c in city:
        dates_by_title.setdefault(c["title"], set()).update(c["dates"])
    city_words = [(dates, words(title)) for title, dates in dates_by_title.items()]
    def optional_text(value):
        return value.strip() if isinstance(value, str) and value.strip() else None

    out = []
    for e in json.loads(path.read_text()).get("events", []):
        try:
            start, end = dt.date.fromisoformat(e["start"]), dt.date.fromisoformat(e["end"])
            if end < start or not all(isinstance(e.get(k), str) and e[k].strip() for k in ("title", "url")):
                raise ValueError
            opening = dt.time.fromisoformat(e["from"]) if e.get("from") else None
            closing = dt.time.fromisoformat(e["to"]) if e.get("to") else None
        except (KeyError, TypeError, ValueError):
            log("events: couldn't read a county calendar entry; keeping the other dates")
            continue

        dur = None
        overnight = False
        if opening and closing:
            a, b = (x.hour * 60 + x.minute for x in (opening, closing))
            # An evening that runs past midnight is not a second event the next evening.
            # A single printed date gives the county parser start == end.
            # The earlier closing clock then belongs to the next morning.
            if end == start and b < a and start < dt.date.max:
                end += dt.timedelta(days=1)
            overnight = (end - start).days == 1 and b < a
            dur = (1440 + b - a) if overnight else (b - a if b > a else None)
        n = 1 if overnight else min((end - start).days, 90) + 1
        dates = [start + dt.timedelta(days=k) for k in range(n)]
        iso = [d.isoformat() for d in dates]
        w = words(e["title"])
        if w and any(not ds.isdisjoint(iso) and other and len(w & other) / min(len(w), len(other)) >= 0.6
                     for ds, other in city_words):
            continue
        clock = opening.strftime("%H:%M") if opening else None
        first = clock or "00:00"
        last = closing.strftime("%H:%M") if overnight else first
        ev = {"title": e["title"], "category": "Events", "location": optional_text(e.get("venue")), "time": clock, "duration_min": dur,
              "start": f"{start}T{first}", "end": f"{end}T{last}",
              "dates": iso, "count": len(dates), "canceled": False, "url": e["url"], "source": "explore",
              "admission": optional_text(e.get("admission"))}
        if len(dates) > 1:
            ev["recurrence"] = summarize(dates, evening=first >= "17:00")
        out.append(ev)
    return out


def main() -> None:
    occ = occurrences(fetch())
    if not occ:
        raise RuntimeError("Events feed had no items; the City's feed may have changed.")
    groups: dict[tuple, list[dict]] = {}
    seen = set()
    city_listings = []
    # A shared calendar URL can describe more than one listing. Break ties
    # before grouping as well as before output so the representative is stable.
    for o in sorted(occ, key=lambda o: (o["start"], o["title"], o["url"], o["location"] or "",
                                         o["all_day"], o["canceled"], o["category"] or "",
                                         o["duration_min"] is None, o["duration_min"] or 0)):
        exact = tuple(o.items())
        if exact in seen:
            continue
        seen.add(exact)
        city_listings.append({"title": o["title"], "dates": [o["start"].date().isoformat()]})
        key = (o["title"].lower(), (o["location"] or "").lower(), o["start"].strftime("%H:%M"), o["all_day"])
        groups.setdefault(key, []).append(o)

    batches = []
    for items in groups.values():
        runs = []
        for o in items:
            if not runs or (o["start"] - runs[-1][-1]["start"]).days > SEASON_GAP:
                runs.append([])
            runs[-1].append(o)
        for run in runs:
            # Canceled dates count toward the original run length, but should
            # not classify the remaining dates as a set of public meetings.
            active = [o for o in run if not o["canceled"]]
            merge = len(run) >= MIN_SERIES and not any(is_meeting(o) for o in (active or run))
            batches.extend([run] if merge else [[o] for o in run])

    events = []
    for items in batches:
        live = [o for o in items if not o["canceled"]]
        visible = live or items
        first, last = visible[0], visible[-1]
        dates = sorted({o["start"].date() for o in live})
        ev = {
            "title": first["title"],
            "category": next((o["category"] for o in visible if o["category"]), None)
            or ("Meetings" if MEETING_WORDS.search(first["title"]) else "Events"),
            "location": next((o["location"] for o in visible if o["location"]), None),
            "time": None if first["all_day"] else first["start"].strftime("%H:%M"),
            "duration_min": first["duration_min"],
            "start": first["start"].strftime("%Y-%m-%dT%H:%M"),
            "end": last["start"].strftime("%Y-%m-%dT%H:%M"),
            "dates": [d.isoformat() for d in dates],
            "count": len(dates),
            "canceled": not live,
            "url": first["url"],
        }
        if len(dates) > 1:
            ev["recurrence"] = summarize(dates, evening=first["start"].hour >= 17)
        events.append(ev)
    # Nights the City closed the Celebration of Lights for weather (data/manual/parks.json holiday.weather_closed):
    # the calendar feed isn't updated for these, so take them out of the series and say why.
    closed = json.loads((MANUAL / "parks.json").read_text()).get("holiday", {}).get("weather_closed", [])
    for ev in events:
        if closed and "celebration of lights" in ev["title"].lower():
            shut = [c for c in closed if c["date"] in ev["dates"]]
            if shut:
                closed_dates = {c["date"] for c in shut}
                ev["dates"] = [d for d in ev["dates"] if d not in closed_dates]
                ev["count"] = len(ev["dates"])
                ev["weather_closed"] = [{"date": c["date"], "why": c["why"]} for c in shut]
                ev["canceled"] = not ev["dates"]
                ev.pop("recurrence", None)
                if len(ev["dates"]) > 1:
                    ev["recurrence"] = summarize([dt.date.fromisoformat(d) for d in ev["dates"]], evening=(ev["time"] or "") >= "17:00")
    city = len(events)
    events += explore_events(city_listings)
    events.sort(key=lambda e: (e["start"], e["title"], e["url"], e.get("source", ""), e["location"] or "",
                               e["category"], e["time"] or "", e["end"], e["canceled"], e["dates"],
                               e["duration_min"] or 0, e.get("admission") or ""))
    merged = sum(1 for e in events if e["count"] > 1)
    log(f"events: {len(occ)} feed items -> {city} City events ({merged} repeating series), plus {len(events) - city} from Explore Cabarrus")
    write_json("events.json", {"source": FEED, "calendar": CALENDAR, "feed_items": len(occ), "explore": "https://www.explorecabarrus.com/events/",
                               "explore_count": len(events) - city, "events": events})


if __name__ == "__main__":
    main()
