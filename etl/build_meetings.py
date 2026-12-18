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
CANCELED = re.compile(r"^\s*cancell?ed(?:\s*[-–—:]\s*|$)", re.I)
CANCELED_END = re.compile(r"(?:\s+[-–—]\s*cancell?ed|\s*\(cancell?ed\))$", re.I)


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


def event_pages(fetch, params: dict, limit: int = 2000) -> list[dict]:
    """Read all CivicClerk events or fail before a partial window can replace the calendar.
    The server may return just 15 per page regardless of $top; only [] ends the walk.
    """
    events, seen, total = [], set(), None
    while True:
        result = fetch("Events", {**params, "$skip": len(events)})
        if not isinstance(result, dict) or not isinstance(result.get("value"), list):
            raise RuntimeError("CivicClerk events page missing its value list")
        if "@odata.count" in result:
            count = result["@odata.count"]
            if isinstance(count, str) and count.isdecimal():
                count = int(count)
            if type(count) is not int or count < 0 or (total is not None and count != total):
                raise RuntimeError("CivicClerk event count changed or unreadable")
            total = count
        page = result["value"]
        if not page:
            if result.get("@odata.nextLink") or (total is not None and len(events) != total):
                raise RuntimeError("CivicClerk events ended before the reported total")
            return events
        if len(events) + len(page) > limit:
            raise RuntimeError("CivicClerk events exceeded the calendar limit")
        for event in page:
            key = event.get("id") if isinstance(event, dict) else None
            if type(key) not in (str, int) or not str(key).strip() or str(key) in seen:
                raise RuntimeError("CivicClerk events contain a missing or repeated id")
            seen.add(str(key))
        events.extend(page)


def file_url(file_id: int | str) -> str:
    return f"{API}/Meetings/GetMeetingFileStream(fileId={file_id},plainText=false)"


def clean_title(name: str) -> tuple[str, bool]:
    """'Canceled- September 01, 2026, Board of Adjustment' -> ('Board of Adjustment', True)."""
    name = (name or "").strip() or "Untitled meeting"
    if not CANCELED.match(name):
        rest, marked = CANCELED_END.subn("", name)
        return rest.strip() or name, bool(marked)
    rest = CANCELED.sub("", name)
    # Drop a leading date like "September 01, 2026," that CivicClerk puts in canceled titles.
    rest = re.sub(r"^[A-Z][a-z]+ \d{1,2}, \d{4},?\s*", "", rest)
    return rest or name, True


def documents(rows, id_key: str, order_key: str) -> list[dict]:
    """Keep readable documents in portal order. A broken optional link
    must not discard the hearing text or an entire meeting calendar."""
    if not isinstance(rows, list):
        return []

    def order(row):
        value = row.get(order_key)
        if type(value) in (int, float):
            return value
        try:
            return int(value)
        except (ValueError, TypeError):
            return 0

    def usable_id(value):
        # Portal links use positive file numbers, sometimes delivered as strings.
        if type(value) is int:
            return value > 0
        return isinstance(value, str) and bool(re.fullmatch(r"0*[1-9][0-9]*", value))

    return sorted((row for row in rows if isinstance(row, dict) and usable_id(row.get(id_key))), key=order)


def meeting(ev: dict) -> dict:
    title, canceled = clean_title(ev.get("eventName", ""))
    start = (ev.get("startDateTime") or "").rstrip("Z")[:16]  # local wall time, "YYYY-MM-DDTHH:MM"
    loc = ev.get("eventLocation") or {}
    files = [
        {"type": f["type"] if isinstance(f.get("type"), str) and f["type"] else "File",
         "name": f["name"].strip() if isinstance(f.get("name"), str) else "", "url": file_url(f["fileId"])}
        for f in documents(ev.get("publishedFiles"), "fileId", "sort")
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
    reports = documents(item.get("reportsList"), "id", "id")
    if reports:
        return f"{PORTAL}/event/{event_id}/files/report/{reports[0]['id']}"
    att = [a for a in documents(item.get("attachmentsList"), "id", "sortOrder")
           if a.get("isPublished", True) and not a.get("isDeleted")]
    return f"{PORTAL}/event/{event_id}/files/attachment/{att[0]['id']}" if att else None


def agenda_items(event_id: int) -> list[dict] | None:
    """Sections in agenda order. Explicitly empty or removed agendas clear old
    items; incomplete replies take the same recovery path as a failed read."""
    ev = get(f"Events/{event_id}", {})
    if ev.get("hasAgenda") is False:
        return None
    if "agendaId" not in ev:
        raise ValueError("missing agenda id field")
    if not ev["agendaId"]:
        return None
    m = get(f"Meetings/{ev['agendaId']}", {})
    if not isinstance(m.get("items"), list):
        raise ValueError("missing agenda items")
    out = []
    for it in sorted(m["items"], key=lambda x: x.get("sortOrder") or 0):
        kids = sorted(it.get("childItems") or [], key=lambda x: x.get("sortOrder") or 0)
        kids = [k for k in kids if plain(k.get("agendaObjectItemName"))]  # showOnPublishAgenda is false even on published items
        out.append({"section": plain(it.get("agendaObjectItemName")),
                    "items": [plain(k.get("agendaObjectItemName")) for k in kids], "files": [first_file(event_id, k) for k in kids]})
    sections = [x for x in out if x["section"]]
    if out and not sections:
        raise ValueError("no readable agenda sections")
    return sections or None


def main() -> None:
    today = kannapolis_today()  # Kannapolis's day: on a UTC runner, tonight's meeting would be "yesterday" by 7 PM
    lo = (today - dt.timedelta(days=PAST_DAYS)).isoformat()
    hi = (today + dt.timedelta(days=FUTURE_DAYS)).isoformat()
    log(f"meetings: CivicClerk events {lo} .. {hi}")
    raw = event_pages(get, {
        "$filter": f"startDateTime ge {lo}T00:00:00Z and startDateTime le {hi}T23:59:59Z",
        "$orderby": "startDateTime asc", "$top": 200,
    })
    events = [e for e in raw if e.get("isPublished", True) and not e.get("isDeleted")]
    meetings = [meeting(e) for e in events]
    prev_file = OUT / "meetings.json"  # the last run's agendas, kept for a meeting whose agenda can't be read this time
    # Use the same identity as event_pages: CivicClerk IDs may be numbers or strings.
    prev = {str(m["id"]): m for m in json.loads(prev_file.read_text()).get("meetings", [])} if prev_file.exists() else {}
    for m in meetings:  # the next few weeks' meetings (every board) with a published agenda: read the agenda itself
        when = dt.date.fromisoformat(m["start"][:10]) if m["start"] else None
        if m["canceled"] or not m["agenda"] or not when or not (today <= when <= today + dt.timedelta(days=COUNCIL_AHEAD_DAYS)):
            continue
        fid = re.search(r"fileId=(\d+)", m["agenda"]["url"])
        m["agenda_page"] = f"{PORTAL}/event/{m['id']}/files/agenda/{fid.group(1)}" if fid else m["meeting_url"]
        try:
            m["agenda_items"] = agenda_items(m["id"])
            m["speakers"] = any(re.search(r"speakers? from the floor|public comment", x["section"], re.I) for x in m["agenda_items"] or [])
            log(f"meetings: {m['title']} {m['start']}: agenda read, {sum(len(x['items']) for x in m['agenda_items'] or [])} items"
                f"{', speakers from the floor' if m['speakers'] else ''}")
        except Exception as e:  # the meeting still shows; the widget waits for its agenda (or keeps the last one read)
            old = prev.get(str(m["id"]), {})
            old_url = (old.get("agenda") or {}).get("url")
            old_page = old.get("agenda_page")
            # Across an ID type change, require a matching file reference too.
            if (old_url not in (None, m["agenda"]["url"]) or old_page not in (None, m["agenda_page"])
                    or (old.get("id") != m["id"] and not old_url and not old_page)):
                old = {}  # Don't advertise a superseded hearing under the replacement file.
            kept = {k: old[k] for k in ("agenda_items", "speakers") if k in old}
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
