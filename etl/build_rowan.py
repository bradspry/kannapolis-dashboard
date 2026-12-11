"""Rowan Commissioners: the Rowan County Board of Commissioners' meetings, from the county's CivicClerk portal
(the same public CivicClerk API, no key, that etl/build_meetings.py reads for the City of Kannapolis).

Each Board of Commissioners event gives its date and time (CivicClerk marks times "Z", but they are local wall-clock
times), room, published files (agenda, agenda packet, minutes, notice) and, once posted, the recording's address
(externalMediaUrl: a Vimeo video). The board's page on rowancountync.gov gives the place, the regular schedule and the
public comment rules (data/manual/rowan.json). The commissioners themselves (name, title, phone, county email, current
term and official photo) come from its Commissioners page (rowancountync.gov/726/Commissioners), so the board updates
itself when the county updates that page. The county's agenda RSS feeds are left alone: its robots.txt asks crawlers
to skip its RSS pages. Read daily."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from build_meetings import clean_title  # canceled-meeting titles, as CivicClerk writes them
from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json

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


SITE = "https://www.rowancountync.gov"
MEMBERS_PAGE = f"{SITE}/726/Commissioners"


def commissioners() -> list[dict]:
    """The board from the county's Commissioners page: one block per commissioner, starting at their photo."""
    time.sleep(10)  # robots.txt: Crawl-delay: 10 (the CivicClerk API is a different host)
    with urllib.request.urlopen(urllib.request.Request(MEMBERS_PAGE, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
        page = r.read().decode("utf-8", "replace")
    main = page[page.find('id="moduleContent"'):]
    # Dec 11, 2026 layout: one editor block per commissioner, an <h2 class="subhead1"> "Name, Role" (the photo, when
    # there is one, inside it), then an email link and "Terms:" (newest first). Per-member phones are gone; the board's
    # line is the page's Contact Us "Phone:".
    board_phone = re.search(r"Phone:\s*(?:<[^>]+>\s*)*([\d-]{12})", main)
    th, out = Thumbs("rowan", width=240), []
    for part in re.split(r'(?=<h2[^>]*class="subhead1")', main)[1:]:
        head = re.search(r"(?s)<h2[^>]*>(.*?)</h2>", part)
        if not head:
            continue
        name_role = html.unescape(re.sub(r"<[^>]+>", "", head.group(1))).strip()
        m = re.match(r"(.+?),\s*((?:Vice\s+)?Chair(?:man|woman)?|Commissioner)$", name_role)
        terms = re.search(r"Terms:.*?(\d{4})\s*-\s*(\d{4})", re.sub(r"<[^>]+>", " ", part[:3000]), re.S)
        if not (m and terms):
            continue
        start, end = int(terms.group(1)), int(terms.group(2))
        if end != start + 4:  # the page's own typo "2026-3030"; its Overview says four-year terms
            log(f"rowan: {m.group(1)}'s term reads {start}-{end} on the county's page; shown as {start}–{start + 4} (four-year terms)")
            end = start + 4
        img = re.search(r'<img[^>]+src="([^"]+)"', head.group(1))
        email = re.search(r'mailto:([^"?]+)', part)
        photo = None
        if img:
            src = img.group(1) if img.group(1).startswith("http") else SITE + img.group(1)
            photo = th.get(src)
        out.append({"name": m.group(1).strip(), "role": m.group(2).strip(), "phone": board_phone.group(1) if board_phone else None,
                    "email": email.group(1) if email else None, "term": f"{start}–{end}", "photo": photo})
    th.prune()
    if len(out) < 3:
        raise RuntimeError(f"rowan: only {len(out)} commissioners read from {MEMBERS_PAGE}; its layout may have changed")
    return out


def kind(name: str) -> str:
    """'Board of Commissioners Special Called Meeting' -> 'Special Called Meeting'."""
    k = re.sub(r"^Board of Commissioners\s*(Meeting\s+)?", "", name).strip()
    return k or "Meeting"


def apply_roster(board: list[dict], r: dict | None) -> tuple[list[dict], dict | None]:
    """A board change the county's page hasn't caught up with (data/manual/rowan.json `roster`): members who left come
    off, new ones go on (no photo, phone or email until the page lists them), and the chair and vice chair are set if
    known (otherwise no one is shown as chair). Applied only while the page still names someone who left."""
    if not r or not any(m["name"] in r["left"] for m in board):
        if r:
            log(f"rowan: the county's page has caught up with the {r['as_of']} board change; the hand-kept roster can be removed")
        return board, None
    out = [m for m in board if m["name"] not in r["left"]]
    out += [{"name": n, "role": "Commissioner", "phone": None, "email": None, "term": r.get("term"), "photo": None} for n in r["joined"]]
    for m in out:
        m["role"] = "Chairman" if m["name"] == r.get("chair") else r.get("vice_chair_title", "Vice Chairman") if m["name"] == r.get("vice_chair") else "Commissioner"
    log(f"rowan: applied the {r['as_of']} board change by hand (the county's page still lists {', '.join(n for n in r['left'] if n in {x['name'] for x in board})})")
    return out, {"as_of": r["as_of"], "source": r["source"], "label": r["source_label"], "officers_pending": not r.get("chair")}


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
    try:
        board = commissioners()
        log("rowan: board " + ", ".join(f"{b['name']} ({b['role']})" for b in board))
    except Exception as e:  # noqa: BLE001 - keep yesterday's board
        log(f"rowan: commissioners page unreadable ({e}); keeping the last list")
        prev = OUT / "rowan.json"
        board = json.loads(prev.read_text()).get("members", []) if prev.exists() else []
    board, roster_note = apply_roster(board, info.get("roster"))
    write_json("rowan.json", {**{k: v for k, v in info.items() if k not in ("_source", "roster")}, "meetings": meetings, "members": board, "roster_note": roster_note, "members_page": MEMBERS_PAGE,
                              "generated": dt.datetime.now().strftime("%Y-%m-%d")})


if __name__ == "__main__":
    main()
