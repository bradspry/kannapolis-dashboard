"""City Council meeting videos: the City's "City Council Meetings" YouTube playlist, read daily
from YouTube's public RSS feed (no API key). The City posts each meeting's live stream a few days
ahead, so the newest entry is often the upcoming meeting. Each video is matched by date to the
City's meeting calendar (data/generated/meetings.json, the last two months), and older ones to the City's CivicClerk
portal directly, for agenda and minutes links. Each meeting's agenda itself (its sections and items) is read too, so
the City Council window shows what was on the agenda beside the recording; a past meeting's agenda doesn't change,
so it is read once and kept (two CivicClerk requests per meeting, only for meetings not read before)."""
from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from datetime import timedelta

from common import OUT, USER_AGENT, log, write_json
import build_meetings as bm

CHANNEL = "https://www.youtube.com/@CityofKannapolis"
PLAYLIST = "PLVO_mqWw3g38u7X_oE4-9k0F2BN05dEaX"
FEED = f"https://www.youtube.com/feeds/videos.xml?playlist_id={PLAYLIST}"
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "media": "http://search.yahoo.com/mrss/"}
DATE_RE = re.compile(r"(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\s*,\s*(\d{4})")  # "December 14 , 2026" (the City's Dec. 14, 2026 title) too


def get(url: str, retries: int = 3) -> bytes:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(4 * attempt)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"YouTube feed failed: {last}")


def council_meetings() -> dict[str, dict]:
    """City Council meetings from the City calendar, keyed by date (YYYY-MM-DD)."""
    try:
        data = json.loads((OUT / "meetings.json").read_text())
    except FileNotFoundError:
        return {}
    out = {}
    for m in data.get("meetings", []):
        if re.search(r"council", f"{m.get('category', '')} {m.get('title', '')}", re.I) and not m.get("canceled"):
            out.setdefault(m["start"][:10], m)
    return out


def older_council_meetings(dates: list[str], known: dict) -> dict[str, dict]:
    """Council meetings from CivicClerk for video dates the calendar file doesn't reach (it looks back two months)."""
    want = sorted(d for d in dates if d not in known)
    if not want:
        return {}
    events = bm.event_pages(bm.get, {
        "$filter": f"startDateTime ge {want[0]}T00:00:00Z and startDateTime le {want[-1]}T23:59:59Z",
        "$orderby": "startDateTime asc", "$top": 200,
    })
    out = {}
    for ev in events:
        if ev.get("isPublished", True) and not ev.get("isDeleted"):
            m = bm.meeting(ev)
            if re.search(r"council", f"{m.get('category') or ''} {m['title']}", re.I) and not m["canceled"] and m["start"][:10] in want:
                out.setdefault(m["start"][:10], m)
    return out


def main() -> None:
    root = ET.fromstring(get(FEED))
    cal = council_meetings()
    try:
        prev = {v["id"]: v for v in json.loads((OUT / "videos.json").read_text()).get("videos", [])}
    except FileNotFoundError:
        prev = {}
    videos = []
    for e in root.findall("a:entry", NS):
        title = e.findtext("a:title", "", NS).strip()
        vid = e.findtext("yt:videoId", "", NS)
        d = DATE_RE.search(title)
        if not (vid and d):
            continue
        try:
            date = dt.datetime.strptime(f"{d.group(1)} {d.group(2)} {d.group(3)}", "%B %d %Y").date().isoformat()
        except ValueError:
            # An impossible date in one title is no more usable than a missing date.
            log("videos: skipping a recording with an invalid calendar date")
            continue
        g = e.find("media:group", NS)
        stats = g.find("media:community/media:statistics", NS) if g is not None else None
        try:
            views = max(0, int(stats.get("views", "0"))) if stats is not None else 0
        except ValueError:
            views = 0  # View counts are optional; keep the recording and agenda.
        m = cal.get(date) or {}
        videos.append({"_m": m,
            "id": vid, "title": title, "date": date,
            "start": m.get("start") or f"{date}T18:00",  # Council meets at 6 p.m.; the calendar has the real time
            "url": f"https://www.youtube.com/watch?v={vid}",
            "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg",
            "views": views,
            "posted": e.findtext("a:published", "", NS)[:10],
            "agenda": (m.get("agenda") or {}).get("url"),
            "minutes": (m.get("minutes") or {}).get("url") if isinstance(m.get("minutes"), dict) else m.get("minutes"),
            "meeting_url": m.get("meeting_url"),
        })
    if not videos:
        raise RuntimeError("Council videos: no dated videos in the playlist feed; feed format may have changed")
    try:  # recordings older than the calendar file: their meetings straight from CivicClerk
        older = older_council_meetings([v["date"] for v in videos if not v["_m"]], cal)
    except Exception as e:  # noqa: BLE001
        log(f"videos: couldn't look up older meetings in CivicClerk ({e})")
        older = None  # a failed lookup is not confirmation that the archive has no entry
    day = bm.kannapolis_today()
    today = day.isoformat()
    archive_before = (day - timedelta(days=bm.PAST_DAYS)).isoformat()
    read = 0
    for v in videos:
        m = v.pop("_m") or (older or {}).get(v["date"]) or {}
        if m and not v["agenda"]:
            v.update({"start": m.get("start") or v["start"], "agenda": (m.get("agenda") or {}).get("url"),
                      "minutes": (m.get("minutes") or {}).get("url") if isinstance(m.get("minutes"), dict) else m.get("minutes"),
                      "meeting_url": m.get("meeting_url")})
        # The agenda's sections and items: kept from earlier runs once the meeting is past; read when new or upcoming.
        old = prev.get(v["id"], {})
        if old.get("date") not in (None, v["date"]):
            old = {}  # A reused recording id is not sufficient to identify a meeting.
        if not m and older is None and v["date"] < archive_before and old.get("date") == v["date"]:
            # Outside the calendar's coverage, retain only the meeting metadata
            # for this exact recording and date, not the old feed title or views.
            v.update({k: old[k] for k in ("start", "agenda", "minutes", "meeting_url") if old.get(k)})
        if v["agenda"] and old.get("agenda") not in (None, v["agenda"]):
            old = {}  # The recording now links to a replacement agenda.
        if v["agenda"] and old.get("agenda_items") and v["date"] < today:
            v["agenda_items"] = old["agenda_items"]
        elif m.get("id") and v["agenda"]:
            try:
                v["agenda_items"] = bm.agenda_items(m["id"])
                read += 1
            except Exception as e:  # noqa: BLE001 - the recording still shows, with the last agenda items read if any
                if old.get("agenda_items"):
                    v["agenda_items"] = old["agenda_items"]
                log(f"videos: no agenda items for {v['date']} ({e})")
    videos.sort(key=lambda v: v["date"], reverse=True)
    log(f"videos: {sum(bool(v.get('agenda')) for v in videos)} with agendas, {sum(bool(v.get('agenda_items')) for v in videos)} with agenda items ({read} read now)")
    log(f"videos: {len(videos)} council videos, {sum(v['date'] >= today for v in videos)} upcoming, latest recording "
        + next((v["date"] for v in videos if v["date"] < today), "none"))
    write_json("videos.json", {
        "channel": CHANNEL, "streams": f"{CHANNEL}/streams",
        "playlist": f"https://www.youtube.com/playlist?list={PLAYLIST}",
        "videos": videos,
    })


if __name__ == "__main__":
    main()
