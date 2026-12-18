"""City of Kannapolis public meetings from the CivicClerk API (no key). Adapted from kspider.

CivicClerk marks times "Z", but they are local wall-clock times, so they are kept as naive local times.

For an upcoming City Council meeting with a published agenda, the agenda itself is read too (Events/<id> gives its
agendaId; Meetings/<agendaId> its sections and items): the Council Meeting widget lists it, and says when Speakers
from the Floor is on it. Two requests per meeting, only for the next few weeks' council meetings.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import OUT, USER_AGENT, kannapolis_today, log, write_json

API = "https://kannapolisnc.api.civicclerk.com/v1"
PORTAL = "https://kannapolisnc.portal.civicclerk.com"
UA = USER_AGENT
PAST_DAYS, FUTURE_DAYS = 62, 180
CANCELED = re.compile(r"^\s*cancel+ed\s*[-–:]\s*", re.I)


def get(path: str, params: dict, retries: int = 3) -> dict:
    url = f"{API}/{path}?{urllib.parse.urlencode(params)}"
    last: Exception | None = None
    for attempt in range(retries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30) as r:
                return json.loads(r.read())
        except Exception as e:  # transient network / server errors
            last = e
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"CivicClerk request failed: {last}")


def file_url(file_id: int) -> str:
    return f"{API}/Meetings/GetMeetingFileStream(fileId={file_id},plainText=false)"


def clean_title(name: str) -> tuple[str, bool]:
    """'Canceled- September 01, 2026, Board of Adjustment' -> ('Board of Adjustment', True)."""
    name = (name or "").strip() or "Untitled meeting"
    if not CANCELED.match(name):
        return name, False
    rest = CANCELED.sub("", name)
    # Drop a leading date like "September 01, 2026," that CivicClerk puts in canceled titles.
    rest = re.sub(r"^[A-Z][a-z]+ \d{1,2}, \d{4},?\s*", "", rest)
    return rest or name, True


def meeting(ev: dict) -> dict:
    title, canceled = clean_title(ev.get("eventName", ""))
    start = (ev.get("startDateTime") or "").rstrip("Z")[:16]  # local wall time, "YYYY-MM-DDTHH:MM"
    loc = ev.get("eventLocation") or {}
    files = [
        {"type": f.get("type") or "File", "name": (f.get("name") or "").strip(), "url": file_url(f["fileId"])}
        for f in sorted(ev.get("publishedFiles") or [], key=lambda f: f.get("sort") or 0)
        if f.get("fileId")
    ]
    agenda = next((f for f in files if "agenda" in f["type"].lower()), None)
    minutes = next((f for f in files if "minutes" in f["type"].lower()), None)
    return {
        "id": ev["id"],
        "title": title,
        "category": (ev.get("categoryName") or ev.get("eventCategoryName") or "").strip() or None,
        "start": start,
        "duration_min": (ev.get("durationHrs") or 0) * 60 + (ev.get("durationMin") or 0) or None,
        "canceled": canceled,
        "location": ", ".join(p for p in [loc.get("address1"), loc.get("city")] if p) or None,
        "has_agenda": bool(ev.get("hasAgenda")),
        "agenda": agenda,
        "minutes": minutes,
        "files": files,
        "meeting_url": f"{PORTAL}/event/{ev['id']}/files",
        "video": bool(ev.get("hasMedia")),
    }


COUNCIL_AHEAD_DAYS = 21  # read agendas up to three weeks out (every board: public hearings come from them, build_notices)


def plain(s: str) -> str:
    """Agenda item text without its HTML. Red notes (the clerk's results, added after a meeting, like "APPOINTED …")
    are dropped: the widget shows the agenda as published."""
    s = re.sub(r'<span[^>]*color:\s*rgb\(226,\s*80,\s*65\)[^>]*>.*?</span>', " ", s or "", flags=re.S | re.I)
    s = html.unescape(re.sub(r"<[^>]+>", " ", s))
    return re.sub(r"\s+", " ", s).strip(" -–—")


def first_file(event_id: int, item: dict) -> str | None:
    """An agenda item's first file on the portal, as the portal lists it: its Staff Report, else its first attachment
    (Brad, Dec. 10, 2026). The portal page, not the file itself: the files' own addresses expire within a day."""
    reports = sorted(item.get("reportsList") or [], key=lambda r: r.get("id") or 0)
    if reports:
        return f"{PORTAL}/event/{event_id}/files/report/{reports[0]['id']}"
    att = sorted([a for a in item.get("attachmentsList") or [] if a.get("isPublished", True) and not a.get("isDeleted")], key=lambda a: a.get("sortOrder") or 0)
    return f"{PORTAL}/event/{event_id}/files/attachment/{att[0]['id']}" if att else None


def agenda_items(event_id: int) -> list[dict] | None:
    """[{section, items: [text], files: [portal page or None, one per item]}] in the agenda's order, or None when it
    can't be read."""
    ev = get(f"Events/{event_id}", {})
    if not ev.get("agendaId"):
        return None
    m = get(f"Meetings/{ev['agendaId']}", {})
    out = []
    for it in sorted(m.get("items") or [], key=lambda x: x.get("sortOrder") or 0):
        kids = sorted(it.get("childItems") or [], key=lambda x: x.get("sortOrder") or 0)
        kids = [k for k in kids if plain(k.get("agendaObjectItemName"))]  # showOnPublishAgenda is false even on published items
        out.append({"section": plain(it.get("agendaObjectItemName")),
                    "items": [plain(k.get("agendaObjectItemName")) for k in kids], "files": [first_file(event_id, k) for k in kids]})
    return [x for x in out if x["section"]] or None


def main() -> None:
    today = kannapolis_today()  # Kannapolis's day: on a UTC runner, tonight's meeting would be "yesterday" by 7 PM
    lo = (today - dt.timedelta(days=PAST_DAYS)).isoformat()
    hi = (today + dt.timedelta(days=FUTURE_DAYS)).isoformat()
    log(f"meetings: CivicClerk events {lo} .. {hi}")
    raw, skip = [], 0
    while skip < 2000:  # CivicClerk sends 15 events a page, whatever $top asks: read every page
        page = get("Events", {
            "$filter": f"startDateTime ge {lo}T00:00:00Z and startDateTime le {hi}T23:59:59Z",
            "$orderby": "startDateTime asc",
            "$top": 200,
            "$skip": skip,
        }).get("value", [])
        if not page:
            break
        raw += page
        skip += len(page)
    events = [e for e in raw if e.get("isPublished", True) and not e.get("isDeleted")]
    meetings = [meeting(e) for e in events]
    prev_file = OUT / "meetings.json"  # the last run's agendas, kept for a meeting whose agenda can't be read this time
    prev = {m["id"]: m for m in json.loads(prev_file.read_text()).get("meetings", [])} if prev_file.exists() else {}
    for m in meetings:  # the next few weeks' meetings (every board) with a published agenda: read the agenda itself
        when = dt.date.fromisoformat(m["start"][:10]) if m["start"] else None
        if m["canceled"] or not m["agenda"] or not when or not (today <= when <= today + dt.timedelta(days=COUNCIL_AHEAD_DAYS)):
            continue
        try:
            m["agenda_items"] = agenda_items(m["id"])
            fid = re.search(r"fileId=(\d+)", m["agenda"]["url"])
            m["agenda_page"] = f"{PORTAL}/event/{m['id']}/files/agenda/{fid.group(1)}" if fid else m["meeting_url"]
            m["speakers"] = any(re.search(r"speakers? from the floor|public comment", x["section"], re.I) for x in m["agenda_items"] or [])
            log(f"meetings: {m['title']} {m['start']}: agenda read, {sum(len(x['items']) for x in m['agenda_items'] or [])} items"
                f"{', speakers from the floor' if m['speakers'] else ''}")
        except Exception as e:  # the meeting still shows; the widget waits for its agenda (or keeps the last one read)
            kept = {k: prev[m["id"]][k] for k in ("agenda_items", "agenda_page", "speakers") if k in prev.get(m["id"], {})}
            m.update(kept)
            log(f"meetings: couldn't read the agenda for {m['title']} {m['start']} ({e}){'; keeping the last' if kept else ''}")
    log(f"meetings: {len(meetings)} meetings, {sum(1 for m in meetings if m['agenda'])} with agendas")
    write_json("meetings.json", {
        "source": PORTAL,
        "timezone": "America/New_York",
        "meetings": meetings,
    })


if __name__ == "__main__":
    main()
