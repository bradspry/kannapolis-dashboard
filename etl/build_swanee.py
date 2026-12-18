"""The Swanee Theatre (downtown live-music venue): upcoming shows from the site's public
Events Calendar REST feed (WordPress "The Events Calendar": /wp-json/tribe/events/v1/events).
Weekly happenings and rental details are machine-parsed snapshots in data/manual/swanee.json."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import MANUAL, USER_AGENT, kannapolis_today, log, write_json

API = "https://swaneetheatre.com/wp-json/tribe/events/v1/events"
MAX_PAGES = 20  # 1,000 shows at 50/page; a changing next link must still terminate


# Pauses before each try. GitHub's servers now and then get a page that isn't the feed (4 of 6 days to Dec. 15, 2026;
# the site's host, SiteGround, screens some visitors), so the later tries wait longer: about 2½ minutes in all.
WAITS = (0, 10, 40, 90)


def get(url: str) -> dict:
    last: Exception | str | None = None
    for wait in WAITS:
        time.sleep(wait)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"}), timeout=30) as r:
                body = r.read()
                try:
                    return json.loads(body)
                except ValueError:  # what came back instead, for the problems report
                    last = f"HTTP {r.status}, {r.headers.get('Content-Type')}, not the feed: {body[:120]!r}"
        except Exception as e:
            last = e
    raise RuntimeError(f"Swanee events feed failed after {len(WAITS)} tries: {last}")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def show_date(value: str, all_day: bool) -> dt.datetime:
    # The consumer reads YYYY-MM-DD and an optional local HH:MM. Python
    # silently fills midnight for a bare date; only an all-day event can
    # omit the clock without inventing a performance time.
    if not re.match(r"^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}", value):
        if not all_day or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise ValueError("missing date or clock")
    return dt.datetime.fromisoformat(value)


def archive(url: str) -> list[dict]:
    """Accept complete Events Calendar pages only. An exception leaves the prior file intact."""
    seen, shows, totals = set(), {}, {}
    while url:
        if not isinstance(url, str) or url in seen or len(seen) >= MAX_PAGES:
            raise RuntimeError("Swanee archive pagination repeated or exceeded its limit")
        seen.add(url)
        page = get(url)
        if not isinstance(page, dict) or not isinstance(page.get("events"), list):
            raise RuntimeError("Swanee response is missing the events list")
        for field in ("total", "total_pages"):
            if field not in page:
                continue
            raw = page[field]
            if not str(raw).isdecimal() or totals.setdefault(field, int(raw)) != int(raw):
                raise RuntimeError(f"Swanee archive has invalid or changing {field}")
        url = page.get("next_rest_url")
        if url is not None and (not isinstance(url, str) or not url.strip()):
            raise RuntimeError("Swanee archive has an invalid next page")
        if not page["events"]:
            if url or len(seen) > 1 or totals.get("total") != 0 or totals.get("total_pages", 0) > 1:
                raise RuntimeError("Swanee archive returned an unconfirmed empty page")
            return []
        for row in page["events"]:
            if not isinstance(row, dict) or not isinstance(row.get("title"), str) or not text(row["title"]):
                raise RuntimeError("Swanee archive has an incomplete event")
            try:
                all_day = str(row.get("all_day")).lower() == "true"
                start = show_date(row["start_date"], all_day)
                if row.get("end_date") and show_date(row["end_date"], all_day) < start:
                    raise ValueError
            except (KeyError, TypeError, ValueError) as exc:
                raise RuntimeError("Swanee archive has an invalid show date") from exc
            # Distinguish repeat performances from the same record repeated across pages.
            key = (str(row.get("id") or row.get("url") or row["title"]), start.isoformat())
            if key in shows:
                raise RuntimeError("Swanee archive repeated a show")
            shows[key] = row
        if url and (len(seen) >= totals.get("total_pages", MAX_PAGES)
                    or ("total" in totals and len(shows) >= totals["total"])):
            raise RuntimeError("Swanee archive continued past the advertised end")
    if totals.get("total", len(shows)) != len(shows) or totals.get("total_pages", len(seen)) != len(seen):
        raise RuntimeError("Swanee archive ended before matching the advertised totals")
    return [shows[key] for key in sorted(shows)]


def main() -> None:
    info = json.loads((MANUAL / "swanee.json").read_text())
    today = kannapolis_today()
    params = {"per_page": 50, "start_date": today.isoformat(), "end_date": (today + dt.timedelta(days=270)).isoformat()}
    events = []
    for e in archive(f"{API}?{urllib.parse.urlencode(params)}"):
        desc = text(e.get("description"))
        doors = re.search(r"Doors open at ([0-9:]+\s*[ap]\.?m\.?)", desc, re.I)
        img = (e.get("image") or {})
        events.append({
            "title": text(e["title"]), "start": e["start_date"][:16].replace(" ", "T"), "end": (e.get("end_date") or "")[:16].replace(" ", "T") or None,
            "all_day": str(e.get("all_day")).lower() == "true", "url": e.get("url"), "tickets": e.get("website") or None,
            "cost": text(e.get("cost")) or None, "doors": doors.group(1) if doors else None,
            "summary": text(e.get("excerpt")) or None,
            "image": (img.get("sizes", {}).get("medium", {}) or {}).get("url") or img.get("url"),
        })
    events.sort(key=lambda x: (x["start"], x["title"], x["url"] or ""))
    log(f"swanee: {len(events)} upcoming events" + (f", next {events[0]['start']} {events[0]['title']}" if events else ""))
    write_json("swanee.json", {**info, "events": events})


if __name__ == "__main__":
    main()
