"""Gaelic Alley Irish Pub, 114 S Main St (gaelicalley.com): this season's cocktails from its Drinks page, and upcoming
events from its calendar's public iCalendar feed, read daily. The rest (hours, drafts, history, photos) is the snapshot
in data/manual/gaelicalley.json; the posted hours are checked against it. The site asks people their age in a pop-up
over pages it serves to everyone: nothing is entered in it, and the widget's links lead to it. If a page can't be read,
that part keeps its last copy."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.request
from zoneinfo import ZoneInfo

from common import MANUAL, OUT, USER_AGENT, log, write_json

SITE = "https://gaelicalley.com"
LOCAL = ZoneInfo("America/New_York")
HOURS = "Monday through Wednesday – 3 pm until 10 pm Thursday – 3 pm until 11 pm Friday – 3 pm until 1 am Saturday – 12 pm until 1 am Sunday – 12 pm until 10 pm"
SKIP = re.compile(r"shit|fuck|\bsex", re.I)  # names to leave for the pub's own menu (this site is for all ages)


def get(path: str) -> str:
    req = urllib.request.Request(SITE + path, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", re.sub(r"(?s)<(script|style).*?</\1>", " ", s)))).strip()


def cocktails(page: str) -> list[dict]:
    m = re.search(r"Seasonal Cocktails</span>(.*?)(?:View Our Mocktails|<h2)", page, re.S)
    out = []
    for p in re.findall(r"<p>(.*?)</p>", m.group(1) if m else "", re.S):
        c = re.match(r"\s*<strong>(.*?)</strong>(.*)", p, re.S)
        if c and text(c.group(1)) and text(c.group(2)) and not SKIP.search(text(c.group(1))):
            out.append({"name": text(c.group(1)), "what": text(c.group(2)).rstrip(".")})
    if not out:
        raise RuntimeError("no seasonal cocktails on the Drinks page (did its layout change?)")
    return out


def stamp(params: str, v: str) -> str:
    if len(v) == 8:  # validate the all-day date before considering its horizon
        return dt.datetime.strptime(v, "%Y%m%d").date().isoformat()
    v = v.upper()
    t = dt.datetime.strptime(v.removesuffix("Z"), "%Y%m%dT%H%M%S")
    if v.endswith("Z"):
        t = t.replace(tzinfo=dt.timezone.utc).astimezone(LOCAL)
    elif zone := re.search(r';TZID="?([^";]+)"?(?:;|$)', params, re.I):
        t = t.replace(tzinfo=ZoneInfo(zone.group(1))).astimezone(LOCAL)
    return t.strftime("%Y-%m-%dT%H:%M")


def event_fields(ics: str) -> list[dict]:
    """Read direct VEVENT properties, not nested alarm titles (RFC 5545 §§3.5–3.6)."""
    stack, rows = [], []
    complete = False
    for line in re.sub(r"\r?\n[ \t]", "", ics.lstrip("\ufeff")).splitlines():
        key, sep, value = line.partition(":")
        if not sep:
            continue
        name, _, params = key.partition(";")
        name, value = name.upper(), value.strip()
        if name == "BEGIN":
            component = value.upper()
            if not stack and component != "VCALENDAR":
                raise RuntimeError("expected a calendar")
            stack.append(component)
            if stack == ["VCALENDAR", "VEVENT"]:
                rows.append({})
        elif name == "END":
            if not stack or stack.pop() != value.upper():
                raise RuntimeError("unmatched calendar component")
            if not stack:
                complete = True
        elif stack == ["VCALENDAR", "VEVENT"]:
            rows[-1][name] = (";" + params, value)
    if stack or not complete:
        raise RuntimeError("incomplete calendar")
    return rows


def events(ics: str, today: str) -> list[dict]:
    if not ics.strip():
        return []  # the feed is empty while nothing is scheduled
    out = []
    for f in event_fields(ics):
        if "SUMMARY" not in f or "DTSTART" not in f or f.get("STATUS", ("", ""))[1].upper() == "CANCELLED":
            continue
        e = {"name": html.unescape(re.sub(r"\\([,;\\])", r"\1", f["SUMMARY"][1])), "start": stamp(*f["DTSTART"]),
             "end": stamp(*f["DTEND"]) if "DTEND" in f else None, "url": f.get("URL", ("", ""))[1] or None}
        if (e["end"] or e["start"])[:10] >= today:
            out.append(e)
    return sorted(out, key=lambda e: e["start"])[:20]


def main() -> None:
    info = json.loads((MANUAL / "gaelicalley.json").read_text())
    prev_file = OUT / "gaelicalley.json"
    prev = json.loads(prev_file.read_text()) if prev_file.exists() else {}
    today = dt.datetime.now(LOCAL).date().isoformat()
    try:
        page = get("/menu/")
        info["cocktails"] = cocktails(page)
        if HOURS not in text(page):
            log("gaelicalley: the posted hours changed; update data/manual/gaelicalley.json")
    except Exception as e:  # noqa: BLE001
        log(f"gaelicalley: couldn't read the Drinks page ({e}); keeping the last cocktails")
        info["cocktails"] = prev.get("cocktails", [])
    try:
        time.sleep(2)
        info["events"] = events(get("/calendar/?ical=1"), today)
    except Exception as e:  # noqa: BLE001
        log(f"gaelicalley: couldn't read the calendar ({e}); keeping the last events")
        info["events"] = [e for e in prev.get("events", []) if (e["end"] or e["start"])[:10] >= today]
    log(f"gaelicalley: {len(info['cocktails'])} seasonal cocktails, {len(info['events'])} upcoming events")
    write_json("gaelicalley.json", info)


if __name__ == "__main__":
    main()
