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

from common import MANUAL, OUT, USER_AGENT, log, write_json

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
            if m:
                out.setdefault(f"{m.group(1)}-{m.group(2)}-{m.group(3)}", urllib.parse.urljoin(WL + "/", link))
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
    today = dt.date.today()
    cutoff = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    sched = {s["date"]: s for s in info["schedule"]}
    ag = agendas()
    prev_file = OUT / "commissioners.json"
    prev = json.loads(prev_file.read_text()) if prev_file.exists() else {}
    vids = {m["date"]: m["video"] for m in prev.get("meetings", []) if m.get("video")}
    vids.update(videos(info["channel_id"]))
    mins = minutes({today.year - 1, today.year})
    meetings = []
    for date in sorted(set(sched) | set(ag) | set(vids), reverse=True):
        if date < cutoff:
            continue
        s, a, v = sched.get(date, {}), ag.get(date, {}), vids.get(date)
        kind = s.get("kind") or (v or {}).get("kind") or a.get("kind") or "Meeting"
        meetings.append({"date": date, "time": s.get("time"), "kind": kind, "room": s.get("room"), "note": s.get("note"),
                         "agenda": a.get("full") or a.get("cover"), "agenda_cover": a.get("cover") if a.get("full") else None,
                         "minutes": mins.get(date), "video": v})
    if not any(m["date"] >= today.isoformat() for m in meetings):
        log("commissioners: no upcoming meeting in the schedule; data/manual/commissioners.json needs updating with next year's schedule resolution")
    nxt = next((m for m in reversed(meetings) if m["date"] >= today.isoformat()), None)
    log(f"commissioners: {len(meetings)} meetings, {sum(bool(m['agenda']) for m in meetings)} agendas, {sum(bool(m['video']) for m in meetings)} videos, "
        f"{sum(bool(m['minutes']) for m in meetings)} minutes; next {nxt['date'] + ' ' + nxt['kind'] if nxt else 'none'}")
    write_json("commissioners.json", {**{k: v for k, v in info.items() if k not in ("schedule",) and not k.startswith("_")}, "meetings": meetings,
                                      "videos_page": info["channel"] + "/videos", "generated": dt.datetime.now().strftime("%Y-%m-%d")})


if __name__ == "__main__":
    main()
