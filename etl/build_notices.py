"""City Notices: what the City of Kannapolis is asking for, and what it will hear from the public.

  Bids:     the City's Current RFPs and Bids page (Finance, Purchasing): bid number, title, its bid document,
            due date and time, status (Open/Closed) and addenda, from the page's table.
  Hearings: public hearings on the next few weeks' agendas, from CivicClerk (meetings.json, read by
            build_meetings first): agenda sections named "Public Hearing(s)" (City Council, Planning & Zoning) or
            "Evidentiary Hearing" (Board of Adjustment), each item with its board, date and agenda link.
The Downtown Revitalization RFP page needs a City login, so it isn't read.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import OUT, USER_AGENT, log, write_json

SITE = "https://www.kannapolisnc.gov"
BIDS = f"{SITE}/Government-Departments/Finance/Current-RFPs-and-Bids"
HEARING = re.compile(r"hearing", re.I)


def fetch(url: str, retries: int = 3) -> str:
    last = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"couldn't read {url}: {last}")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or "")).replace("\xa0", " ")).strip()


def due(s: str) -> str | None:
    """Only turn a printed deadline into a timestamp if both the day and time are clear."""
    m = re.search(r"\b([A-Za-z]+ \d{1,2}, \d{4})\b", s)
    if not m:
        return None
    clock = re.match(r"\s*[-–—,]?\s*(?:at\s+)?(?:(\d{1,2})(?::(\d{2}))?\s*([ap])\.?m\b|(?:12(?::00)?\s+)?noon\b)",
                     s[m.end():], re.I)
    if not clock:
        return None  # the original deadline remains available in due_text
    time_text = f"{clock[1]}:{clock[2] or '00'}{clock[3]}M" if clock[1] else "12:00PM"
    try:
        d = dt.datetime.strptime(f"{m[1]} {time_text}", "%B %d, %Y %I:%M%p")
    except ValueError:
        return None
    return d.strftime("%Y-%m-%dT%H:%M")


def bid_cells(row: str) -> list[str]:
    return re.findall(r"<t[hd]\b[^>]*>(.*?)</t[hd]\s*>", row, re.I | re.S)


def bid_table(page: str) -> tuple[list[str], list[str]]:
    # Locate the table by its own header, not the first table within a character
    # window (which may be a layout table, or start at the end of a long page).
    for table in re.findall(r"<table\b[^>]*>(.*?)</table\s*>", page, re.I | re.S):
        rows = re.findall(r"<tr\b[^>]*>(.*?)</tr\s*>", table, re.I | re.S)
        for i, row in enumerate(rows):
            cells = bid_cells(row)
            if cells and re.fullmatch(r"bid\s*#", text(cells[0]), re.I):
                return [text(cell).lower() for cell in cells], rows[i + 1:]
    raise RuntimeError("no bids table on the page (did it change?)")


def bid_links(cell: str) -> list[dict]:
    links = re.findall(r"""<a\b[^>]*?\bhref\s*=\s*(["'])(.*?)\1[^>]*>(.*?)</a\s*>""", cell, re.I | re.S)
    return [{"label": text(l), "url": urllib.parse.urljoin(SITE, html.unescape(u))} for _, u, l in links]


def bids(page: str) -> list[dict]:
    headers, rows = bid_table(page)
    # Some versions link the title itself; others provide a dedicated file
    # column. Never use a calendar, status or addendum link as the title link.
    aliases = {"bid title": "title", "description": "title", "due date": "due",
               "document": "file", "addendum": "addenda", "addendums": "addenda"}
    columns = {aliases.get(label, label): i for i, label in enumerate(headers)}
    columns = {role: i for role, i in columns.items() if role in {"title", "file", "due", "addenda", "status"}}
    if not {"title", "due", "addenda", "status"} <= columns.keys():
        # Keep the original six-column layout for older, less specific headings.
        columns = {"title": 1, "file": 2, "due": 3, "addenda": 4, "status": 5}
    out = []
    for row in rows:
        cells = bid_cells(row)
        if len(cells) <= max(columns.values()) or re.fullmatch(r"bid\s*#", text(cells[0]), re.I):
            continue
        title = cells[columns["title"]]
        if not text(title):
            continue
        docs = bid_links(title)
        if "file" in columns:
            docs.extend(bid_links(cells[columns["file"]]))
        addenda = docs[1:] + bid_links(cells[columns["addenda"]])
        if docs:
            addenda = [a for a in addenda if a["url"] != docs[0]["url"]]
        deadline = text(cells[columns["due"]])
        out.append({"number": text(cells[0]), "title": text(title), "due_text": deadline, "due": due(deadline),
                    "status": text(cells[columns["status"]]), "document": docs[0] if docs else None,
                    "addenda": addenda})
    if not out and any(text(row) and not re.search(r"\bno\s+(?:(?:open|current|active)\s+)?(?:bids?|rfps?)\b", text(row), re.I)
                       for row in rows):
        raise RuntimeError("no readable rows in the bids table")
    return out


def hearings() -> list[dict]:
    p = OUT / "meetings.json"
    if not p.exists():
        return []
    today = dt.date.today().isoformat()
    out = []
    for m in json.loads(p.read_text()).get("meetings", []):
        if m.get("canceled") or not m.get("start") or m["start"][:10] < today:
            continue
        for sec in m.get("agenda_items") or []:
            if HEARING.search(sec["section"]):
                for item in sec["items"]:
                    out.append({"title": item, "kind": sec["section"].title(), "board": m.get("category") or m.get("title"), "start": m["start"],
                                "url": m.get("agenda_page") or m.get("meeting_url")})
    return out


def main() -> None:
    prev = OUT / "notices.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    try:
        b = bids(fetch(BIDS))
    except Exception as e:  # keep the last list
        b = old.get("bids", [])
        log(f"notices: couldn't read the bids page ({e}); keeping the last {len(b)}")
    h = hearings()
    log(f"notices: {sum(x['status'].lower() == 'open' for x in b)} open bids of {len(b)}; {len(h)} public hearing items")
    write_json("notices.json", {"bids_page": BIDS, "bids": b, "hearings": h})


if __name__ == "__main__":
    main()
