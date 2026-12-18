"""Cabarrus Commissioners: the Cabarrus County Board of Commissioners' meetings, agendas, minutes and videos.

kspider (kspider/sources/cabarruscommissioners.py) read the county's Board Meetings page, but that page refuses
plain requests (403) and kspider got past it by imitating a browser, which this project doesn't do. Instead,
everything here comes from official county sources that answer plainly:
- the schedule: the Board's own meeting-schedule resolution, entered by hand (data/manual/commissioners.json);
- agendas: the county's Laserfiche WebLink archive (docs.cabarruscounty.us), Public Meetings > Proposed Agendas >
  BOC > Regular Meeting / Worksession > Coversheet / Full Version. The folder pages are public (a session cookie,
  as any browser keeps); each PDF is named MMDD_commissioners_agenda_{cover|full}_YYYY. The folder RSS feeds stop
  at about 100 items by name, which cuts off the newest agendas, so the folder pages are read instead;
- minutes: the archive's Meeting Minutes > BOC folder for the year, from its RSS feed (named "BC 2026 06 15 Regular Meeting");
- recordings: the county's YouTube channel (@CabarrusCounty), from YouTube's public feed (no API key); meeting
  videos are titled "Cabarrus County BOC Regular Meeting 11.16.2026". The feed holds the channel's 15 newest videos
  (there's no meetings playlist), so recordings seen on earlier runs are kept.
Read daily."""
from __future__ import annotations

import datetime as dt
import html
import http.cookiejar
import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, kannapolis_today, log, write_json

WL = "https://docs.cabarruscounty.us/WebLink"
AGENDA_FOLDERS = {  # folder id -> (meeting kind it holds, cover or full)
    1616145: ("Regular Meeting", "cover"), 1616158: ("Regular Meeting", "full"),
    1616174: ("Work Session", "cover"), 1616186: ("Work Session", "full"),
}
MINUTES_ROOT = 1616125  # Public Meetings > Meeting Minutes > BOC (one folder per year)
YT_NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "media": "http://search.yahoo.com/mrss/"}
VIDEO_RE = re.compile(r"\bBOC\b\s+(.*?)\s+(\d{1,2})\.(\d{1,2})\.(\d{4})", re.I)
KEEP_DAYS = 400  # past meetings kept (a year of recordings, agendas and minutes)

_jar = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def get(url: str, retries: int = 3) -> str:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(4 * attempt)
        try:
            with _jar.open(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=40) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"couldn't read {url}: {last}")


def folder_pdfs(fid: int) -> list[tuple[int, str]]:
    """Every PDF in a WebLink folder, 25 to a page: (document id, file name)."""
    out: list[tuple[int, str]] = []
    for row in range(1, 2000, 25):
        page = get(f"{WL}/1/fol/{fid}/Row{row}.aspx")
        found = [(int(i), urllib.parse.unquote(n)) for i, n in re.findall(r'edoc/(\d+)/([^"&]+?\.pdf)"', page)]
        new = [x for x in dict.fromkeys(found) if x not in out]
        out += new
        if not new:
            break  # past the last page (a page can hold fewer than 25 PDFs: folders and other files share it)
    return out


def agendas() -> dict[str, dict]:
    """Agenda PDFs by meeting date: {date: {"cover": url, "full": url, "kind": ...}}."""
    by_date: dict[str, dict] = {}
    for fid, (kind, part) in AGENDA_FOLDERS.items():
        for doc, name in folder_pdfs(fid):
            m = re.match(r"(\d{2})(\d{2})_.*?(cover|full)\D*?(\d{4})", name.replace(" ", ""), re.I)
            if not m:
                continue
            try:
                date = dt.date(int(m.group(4)), int(m.group(1)), int(m.group(2))).isoformat()
            except ValueError:
                continue
            got = by_date.setdefault(date, {"kind": kind})
            p = m.group(3).lower()
            # A later upload of the same agenda (a corrected packet) has a higher document id: keep it.
            if p not in got or doc > got[p][0]:
                got[p] = (doc, f"{WL}/1/edoc/{doc}/{urllib.parse.quote(name)}")
    return {d: {k: (v[1] if isinstance(v, tuple) else v) for k, v in a.items()} for d, a in by_date.items()}


def rss_items(fid: int) -> list[tuple[str, str]]:
    xml = get(f"{WL}/rss/dbid/1/folder/{fid}/feed.rss")
    return [(html.unescape(t).strip(), html.unescape(u).strip()) for t, u in re.findall(r"<item>\s*<title>(.*?)</title>\s*<link>(.*?)</link>", xml, re.S)]


def minutes(years: set[int]) -> dict[str, str]:
    """Approved minutes by meeting date, for the given years."""
    folders = {t: u for t, u in rss_items(MINUTES_ROOT)}
    out: dict[str, str] = {}
    for y in sorted(years):
        u = folders.get(str(y))
        fid = re.search(r"startid=(\d+)", u or "")
        if not fid:
            continue
        for title, link in rss_items(int(fid.group(1))):
            m = re.search(r"(\d{4})\s+(\d{2})\s+(\d{2})", title)
            if m and link:
                out.setdefault(f"{m.group(1)}-{m.group(2)}-{m.group(3)}", urllib.parse.urljoin(WL + "/", link))
    return out


def retained_minutes(records: dict[str, str], cutoff: dt.date, today: dt.date) -> dict[str, str]:
    """An approved record can establish a past meeting, never a future one."""
    out = {}
    for key, link in records.items():
        if not isinstance(key, str) or not isinstance(link, str) or not link.strip():
            continue
        try:
            day = dt.date.fromisoformat(key)
        except ValueError:
            continue
        if key == day.isoformat() and cutoff <= day <= today:
            out[key] = link
    return out


def videos(channel_id: str) -> dict[str, dict]:
    """Meeting recordings (and live streams) from the county's YouTube channel, by meeting date."""
    root = ET.fromstring(get(f"https://www.youtube.com/feeds/videos.xml?channel_id={channel_id}"))
    out: dict[str, dict] = {}
    for e in root.findall("a:entry", YT_NS):
        title = e.findtext("a:title", "", YT_NS).strip()
        m = VIDEO_RE.search(title)
        vid = e.findtext("yt:videoId", "", YT_NS)
        if not (m and vid):
            continue
        date = dt.date(int(m.group(4)), int(m.group(2)), int(m.group(3))).isoformat()
        g = e.find("media:group", YT_NS)
        stats = g.find("media:community/media:statistics", YT_NS) if g is not None else None
        out.setdefault(date, {"id": vid, "title": title, "url": f"https://www.youtube.com/watch?v={vid}",
                              "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg", "posted": e.findtext("a:published", "", YT_NS)[:10],
                              "views": int(stats.get("views")) if stats is not None and stats.get("views") else 0, "kind": m.group(1).title()})
    return out


def main() -> None:
    info = json.loads((MANUAL / "commissioners.json").read_text())
    today = kannapolis_today()
    cutoff_date = today - dt.timedelta(days=KEEP_DAYS)
    cutoff = cutoff_date.isoformat()
    sched = {s["date"]: s for s in info["schedule"]}
    # A future packet or livestream is not the resolution with the times and rooms.
    if not any(date >= today.isoformat() for date in sched):
        log("commissioners: no upcoming meeting in the schedule; data/manual/commissioners.json needs updating with next year's schedule resolution")

    prev_file = OUT / "commissioners.json"
    prev = json.loads(prev_file.read_text()) if prev_file.exists() else {}
    old = {m["date"]: m for m in prev.get("meetings", []) if m["date"] >= cutoff}

    def read(source, fetch, *args):
        try:
            return fetch(*args)
        except (RuntimeError, OSError, ValueError, ET.ParseError) as exc:
            log(f"commissioners: couldn't read {source} ({type(exc).__name__}); using saved {source} where available")
            return None  # an empty but readable archive is different from a failed request

    ag = read("agendas", agendas)
    fresh = read("videos", videos, info["channel_id"])
    # A 400-day window still includes the end of the year before last each January.
    mins = read("minutes", minutes, set(range(cutoff_date.year, today.year + 1)))
    if ag is None and fresh is None and mins is None:
        raise RuntimeError("commissioners: no readable external source; keeping the last snapshot")

    # The video feed is rolling. Only retain the other links on actual read failures.
    vids = {d: m["video"] for d, m in old.items() if m.get("video")}
    vids.update(fresh or {})
    if ag is None:
        ag = {}
        for d, row in old.items():
            if not row.get("agenda"):
                continue
            # A saved future packet must not re-create a date removed from the schedule.
            if d >= today.isoformat() and (d not in sched or row.get("kind") != sched[d].get("kind")):
                continue
            ag[d] = {"kind": row.get("kind"), "full": row["agenda"], "cover": row.get("agenda_cover")}
    if mins is None:
        mins = {d: m["minutes"] for d, m in old.items() if m.get("minutes")}
    mins = retained_minutes(mins, cutoff_date, today)
    # The annual resolution can roll off before the 400-day archive does.
    # Today's minutes may annotate a known meeting, not advertise a new one.
    past_minutes = {d for d in mins if d < today.isoformat()}
    meetings = []
    for date in sorted(set(sched) | set(ag) | set(vids) | past_minutes, reverse=True):
        if date < cutoff:
            continue
        s, a, v = sched.get(date, {}), ag.get(date, {}), vids.get(date)
        saved = old.get(date, {})
        archived_kind = saved.get("kind") if date in past_minutes and saved.get("minutes") == mins[date] else None
        kind = s.get("kind") or (v or {}).get("kind") or a.get("kind") or archived_kind or "Meeting"
        meetings.append({"date": date, "time": s.get("time"), "kind": kind, "room": s.get("room"), "note": s.get("note"),
                         "agenda": a.get("full") or a.get("cover"), "agenda_cover": a.get("cover") if a.get("full") else None,
                         "minutes": mins.get(date), "video": v})
    nxt = next((m for m in reversed(meetings) if m["date"] >= today.isoformat()), None)
    log(f"commissioners: {len(meetings)} meetings, {sum(bool(m['agenda']) for m in meetings)} agendas, {sum(bool(m['video']) for m in meetings)} videos, "
        f"{sum(bool(m['minutes']) for m in meetings)} minutes; next {nxt['date'] + ' ' + nxt['kind'] if nxt else 'none'}")
    write_json("commissioners.json", {**{k: v for k, v in info.items() if k not in ("schedule",) and not k.startswith("_")}, "meetings": meetings,
                                      "videos_page": info["channel"] + "/videos", "generated": today.isoformat()})


if __name__ == "__main__":
    main()
