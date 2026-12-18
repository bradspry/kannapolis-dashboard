"""When the legislatures meet: the NC General Assembly and both chambers of Congress, for the State and Federal widgets.
All official, read daily:
- NC House and Senate: the General Assembly's Legislative Calendar (ncleg.gov/LegislativeCalendar), the "Session
  Convenes" events (date, time, chamber, stream link); committee meetings are left out;
- U.S. Senate: senate.gov's floor schedule (the next day it convenes and when, and its previous meeting);
- U.S. House: the House's Bills This Week (docs.house.gov/floor: the week's floor schedule as XML, each bill's number,
  title and text).
Each source is optional: if one can't be read, the others still show."""
from __future__ import annotations

import datetime as dt
import html
import re
import time
import urllib.request

from common import USER_AGENT, log, write_json

NCLEG = "https://www.ncleg.gov"
SENATE = "https://www.senate.gov/legislative/schedule/floor_schedule.htm"
HOUSE = "https://docs.house.gov/floor/"


def get(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=40) as r:
        return r.read().decode("utf-8-sig", "replace")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def hhmm(s: str) -> str | None:
    """'12:00 PM', '3:00 p.m.' -> '12:00', '15:00'."""
    m = re.search(r"(\d{1,2}):(\d{2})\s*([ap])\.?\s*m", s, re.I)
    if not m:
        return None
    h = int(m.group(1)) % 12 + (12 if m.group(3).lower() == "p" else 0)
    return f"{h:02d}:{m.group(2)}"


def nc_sessions() -> list[dict]:
    page = get(f"{NCLEG}/LegislativeCalendar")
    out = []
    for day in re.split(r'<div class="row cal-event-day">', page)[1:]:
        d = re.search(r'cal-event-day-full">\s*([A-Za-z]+, [A-Za-z]+ \d{1,2}, \d{4})', day)
        if not d:
            continue
        try:
            date = dt.datetime.strptime(d.group(1), "%A, %B %d, %Y").date().isoformat()
        except ValueError:
            log("sessions: NC calendar day unreadable; skipping that date")
            continue
        for ev in re.split(r'<div class="cal-event row">', day)[1:]:
            ch = re.search(r'fw-bold">\s*(House|Senate):', ev)
            title = re.search(r"fw-bold\">[^<]*</span>\s*(?:<a[^>]*>)?([^<]+)", ev)
            if not (ch and title and re.search(r"session convenes", title.group(1), re.I)):
                continue
            # Only a cancellation of the session itself, not e.g. an unrelated committee.
            label = re.sub(r"[\s:(),.!\-–—]+", " ", html.unescape(title.group(1))).strip()
            if re.fullmatch(r"cancell?ed session convenes|session convenes cancell?ed", label, re.I):
                continue
            stream = re.search(r'href="([^"]+)"[^>]*title="Stream meeting"', ev)
            out.append({"date": date, "time": hhmm(ev[:ev.find("fw-bold")]), "chamber": ch.group(1), "title": title.group(1).strip(),
                        "stream": (NCLEG + stream.group(1)) if stream and stream.group(1).startswith("/") else (stream.group(1) if stream else None)})
    return out


def us_senate() -> dict | None:
    page = get(SENATE)
    # An empty upcoming block is not permission to use the previous meeting.
    upcoming = page.partition('id="proceedings_schedule"')[2].partition('id="proceedings_schedule_2"')[0]
    nxt = re.search(r'<h3>(.*?)</h3>\s*<span class="floor-schedule">(.*?)</span>', upcoming, re.S)
    prev = re.search(r'id="proceedings_schedule_2".*?<span class="floor-schedule">(.*?)</span>', page, re.S)
    if not nxt:
        return None
    for fmt in ("%A, %b %d, %Y", "%A, %B %d, %Y"):
        try:
            date = dt.datetime.strptime(text(nxt.group(1)), fmt).date().isoformat()
            break
        except ValueError:
            continue
    else:
        return None
    return {"date": date, "time": hhmm(nxt.group(2)), "note": text(nxt.group(2)), "previous": text(prev.group(1)) if prev else None,
            "webcast": "https://www.senate.gov/legislative/floor_activity_pail.htm", "source": SENATE}


def us_house() -> dict | None:
    page = get(HOUSE)
    link = re.search(r'href="(Download\.aspx\?file=/billsthisweek/(\d{8})/\d{8}\.xml)"', page)
    if not link:
        return None
    xml = get(HOUSE + link.group(1))
    week = re.search(r'week-date="([\d-]+)"', xml)
    bills = []
    skipped = 0
    for it in re.findall(r"<floor-item [^>]*remove-date=\"\"[^>]*>(.*?)</floor-item>", xml, re.S):
        number = re.search(r"<legis-num>(.*?)</legis-num>", it, re.S)
        description = re.search(r"<floor-text>(.*?)</floor-text>", it, re.S)
        title = text(description.group(1)) if description else ""
        if not number or not title:
            skipped += 1
            continue
        num = text(number.group(1))
        doc = re.search(r'doc-url="([^"]+)"', it)
        bills.append({"num": num, "title": re.sub(r",? as amended$", "", title), "url": doc.group(1).replace(" ", "%20").replace("http://", "https://") if doc else None})
    if skipped:
        log(f"sessions: {skipped} U.S. House floor items unreadable")
        if not bills:
            return None
    return {"week": week.group(1) if week else None, "bills": bills, "live": "https://live.house.gov/", "source": HOUSE}


def main() -> None:
    out = {"generated": dt.date.today().isoformat(), "nc_calendar": f"{NCLEG}/LegislativeCalendar"}
    for key, fn in (("nc", nc_sessions), ("us_senate", us_senate), ("us_house", us_house)):
        try:
            out[key] = fn()
        except Exception as e:  # noqa: BLE001 - one schedule failing leaves the others
            log(f"sessions: {key} unreadable ({e})")
            out[key] = None
        time.sleep(2)  # ncleg.gov's robots.txt asks for 2 seconds
    nc = out["nc"] or []
    log(f"sessions: NC {len(nc)} session days listed" + (f", next {nc[0]['date']} {nc[0]['time']}" if nc else "")
        + (f"; U.S. Senate {out['us_senate']['date']} {out['us_senate']['time']}" if out["us_senate"] else "")
        + (f"; U.S. House week of {out['us_house']['week']}: {len(out['us_house']['bills'])} bills" if out["us_house"] else ""))
    write_json("sessions.json", out)


if __name__ == "__main__":
    main()
