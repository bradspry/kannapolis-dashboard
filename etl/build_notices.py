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

from common import OUT, USER_AGENT, kannapolis_today, log, write_json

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
    """'Monday, November 30, 2026 11:00 am' or '… 2026 - 4:00 pm' -> '2026-11-30T11:00'."""
    m = re.search(r"([A-Z][a-z]+ \d{1,2}, \d{4})", s)
    if not m:
        return None
    d = dt.datetime.strptime(m.group(1), "%B %d, %Y")
    tm = re.search(r"(\d{1,2}:\d{2})\s*([ap])\.?m", s[m.end():], re.I)
    if tm:
        t = dt.datetime.strptime(f"{tm.group(1)}{tm.group(2).upper()}M", "%I:%M%p")
        d = d.replace(hour=t.hour, minute=t.minute)
    return d.strftime("%Y-%m-%dT%H:%M")


def bids(page: str) -> list[dict]:
    table = re.search(r"<table.*?</table>", page[page.find("Bid#") - 2000:], re.S)
    if not table:
        raise RuntimeError("no bids table on the page (did it change?)")
    out = []
    for row in re.findall(r"<tr>(.*?)</tr>", table.group(0), re.S)[1:]:
        cells = re.findall(r"<td[^>]*>(.*?)</td>", row, re.S)
        if len(cells) < 6 or not text(cells[1]):
            continue
        docs = [{"label": text(l), "url": urllib.parse.urljoin(SITE, html.unescape(u))} for u, l in re.findall(r'href="([^"]+)"[^>]*>(.*?)</a>', row, re.S)]
        out.append({"number": text(cells[0]), "title": text(cells[1]), "due_text": text(cells[3]), "due": due(text(cells[3])),
                    "status": text(cells[5]), "document": docs[0] if docs else None, "addenda": docs[1:]})
    return out


def hearings() -> list[dict]:
    data = json.loads((OUT / "meetings.json").read_text())
    if not isinstance(data, dict) or not isinstance(data.get("meetings"), list):
        raise ValueError("expected a meetings list")
    today = kannapolis_today().isoformat()  # Kannapolis's day, so tonight's hearings stay listed through the evening
    out = []
    for m in data["meetings"]:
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
    try:
        h = hearings()
    except (OSError, ValueError) as e:
        # Missing input is not confirmation that every hearing was withdrawn.
        # A readable empty calendar or an explicit cancellation still clears it.
        today = kannapolis_today()
        h = []
        saved = old.get("hearings")
        for row in saved if isinstance(saved, list) else []:
            if not isinstance(row, dict) or not isinstance(row.get("start"), str) or not row.get("title"):
                continue
            try:
                if dt.datetime.fromisoformat(row["start"]).date() >= today:
                    h.append(row)
            except ValueError:
                continue
        log(f"notices: couldn't read the meeting calendar ({e}); keeping the last {len(h)} unexpired hearings")
    log(f"notices: {sum(x['status'].lower() == 'open' for x in b)} open bids of {len(b)}; {len(h)} public hearing items")
    write_json("notices.json", {"bids_page": BIDS, "bids": b, "hearings": h})


if __name__ == "__main__":
    main()
