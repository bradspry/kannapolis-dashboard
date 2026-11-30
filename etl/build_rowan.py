"""Rowan Commissioners: the Rowan County Board of Commissioners' meetings, from the county's CivicClerk portal
(the same public CivicClerk API, no key, that etl/build_meetings.py reads for the City of Kannapolis).

Each Board of Commissioners event gives its date and time (CivicClerk marks times "Z", but they are local wall-clock
times), room, published files (agenda, agenda packet, minutes, notice) and, once posted, the recording's address
(externalMediaUrl: a Vimeo video). The board's page on rowancountync.gov gives the place, the regular schedule and the
public comment rules (data/manual/rowan.json). The county's agenda RSS feeds are left alone: its robots.txt asks
crawlers to skip its RSS pages. Read daily."""
from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.parse
import urllib.request

from build_meetings import clean_title  # canceled-meeting titles, as CivicClerk writes them
from common import MANUAL, USER_AGENT, log, write_json

API = "https://rowancountync.api.civicclerk.com/v1"
PAST_DAYS, FUTURE_DAYS = 400, 180
CATEGORY = "Board of Commissioners"


def get(path: str, params: dict, retries: int = 3) -> dict:
    url = f"{API}/{path}?{urllib.parse.urlencode(params)}"
    last: Exception | None = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
                return json.loads(r.read())
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"Rowan CivicClerk request failed: {last}")


def file_url(fid: int) -> str:
    return f"{API}/Meetings/GetMeetingFileStream(fileId={fid},plainText=false)"


def kind(name: str) -> str:
    """'Board of Commissioners Special Called Meeting' -> 'Special Called Meeting'."""
    k = re.sub(r"^Board of Commissioners\s*(Meeting\s+)?", "", name).strip()
    return k or "Meeting"


def main() -> None:
    info = json.loads((MANUAL / "rowan.json").read_text())
    portal = info["portal"]
    today = dt.date.today()
    lo, hi = (today - dt.timedelta(days=PAST_DAYS)).isoformat(), (today + dt.timedelta(days=FUTURE_DAYS)).isoformat()
    events, skip = [], 0
    while skip < 1000:  # CivicClerk sends 15 events a page, whatever $top asks
        page = get("Events", {"$filter": f"startDateTime ge {lo}T00:00:00Z and startDateTime le {hi}T23:59:59Z and categoryName eq '{CATEGORY}'",
                              "$orderby": "startDateTime desc", "$skip": skip}).get("value", [])
        if not page:
            break
        events += page
        skip += len(page)
    meetings = []
    for ev in events:
        if not ev.get("isPublished", True) or ev.get("isDeleted"):
            continue
        title, canceled = clean_title(ev.get("eventName", ""))
        start = (ev.get("startDateTime") or "").rstrip("Z")[:16]
        if not start:
            continue
        files = {}
        for f in sorted(ev.get("publishedFiles") or [], key=lambda f: f.get("sort") or 0):
            t = (f.get("type") or "").lower()
            if f.get("fileId") and t not in files:
                files[t] = f["fileId"]
        loc = ev.get("eventLocation") or {}
        media = (ev.get("externalMediaUrl") or "").strip()
        vid = re.search(r"vimeo\.com/(\d+)", media)
        meetings.append({
            "date": start[:10], "time": start[11:16], "kind": kind(title), "canceled": canceled,
            "room": loc.get("address2") or None, "note": None,
            "agenda": f"{portal}/event/{ev['id']}/files/agenda/{files['agenda']}" if "agenda" in files else None,
            "packet": file_url(files["agenda packet"]) if "agenda packet" in files else None,
            "minutes": file_url(files["minutes"]) if "minutes" in files else None,
            "notice": file_url(files["notice"]) if "notice" in files else None,
            "page": f"{portal}/event/{ev['id']}/files",
            "video": {"host": "vimeo", "id": vid.group(1), "url": f"https://vimeo.com/{vid.group(1)}"} if vid else ({"host": "web", "url": media} if media.startswith("http") else None),
        })
    meetings = [m for m in meetings if not m["canceled"]]
    if not meetings:
        raise RuntimeError("Rowan commissioners: no Board of Commissioners events from CivicClerk; the category name may have changed")
    nxt = min((m for m in meetings if m["date"] >= today.isoformat()), key=lambda m: m["date"] + m["time"], default=None)
    log(f"rowan: {len(meetings)} meetings, {sum(bool(m['agenda']) for m in meetings)} agendas, {sum(bool(m['minutes']) for m in meetings)} minutes, "
        f"{sum(bool(m['video']) for m in meetings)} recordings; next {nxt['date'] + ' ' + nxt['time'] if nxt else 'none'}")
    write_json("rowan.json", {**{k: v for k, v in info.items() if k != "_source"}, "meetings": meetings,
                              "generated": dt.datetime.now().strftime("%Y-%m-%d")})


if __name__ == "__main__":
    main()
