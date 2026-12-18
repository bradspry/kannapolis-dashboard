"""Cooperative Christian Ministry (CCM), the Concord crisis ministry that runs the Crisis Center food pantry for
Cabarrus County and Kannapolis. Read daily from cooperativeministry.com: the pantry's upcoming closings and
"Pantry Needs" (home page), the mobile pantry notice (Food page), and the Christmas programs (Opportunities to
Serve and Senior Shoeboxes pages). Everything else is a machine-parsed snapshot in data/manual/ccm.json; this
step checks the Food page still lists its satellite pantries and Samaritan's Table sites and warns if not.

Politeness: robots.txt allows these pages; four requests a day, 3 seconds apart, with the kdash User-Agent.
Keeps the last copy if the site can't be read."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

BASE = "https://cooperativeministry.com"
PAGES = {"home": "/", "food": "/need-assistance/food/", "christmas": "/donate/opportunities-to-serve-christmas/",
         "shoebox": "/donate/opportunities-to-serve-christmas/senior-shoeboxes/"}
MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
DATE = re.compile(r"\b(" + "|".join(MONTHS) + r")\s+(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?(?:,?\s*(\d{4}))?", re.I)


def get(path: str, retries: int = 3) -> str:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)  # a one-off timeout shouldn't cost a day of closings
        try:
            req = urllib.request.Request(BASE + path, headers={"User-Agent": USER_AGENT, "Accept": "text/html", "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"{path} after {retries} tries: {last}")


def lines(page: str) -> list[str]:
    """The page's text, one line per block, scripts and styles dropped."""
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    t = re.sub(r"<br\s*/?>|</(p|div|h\d|li|span)>", "\n", t, flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", " ", t)).replace(" ", " ").replace("﻿", "")
    return [x for x in (re.sub(r"\s+", " ", ln).strip() for ln in t.split("\n")) if x]


def between(ls: list[str], start: str, stop: str) -> list[str]:
    i = next((k for k, x in enumerate(ls) if start.lower() in x.lower()), None)
    if i is None:
        return []
    j = next((k for k in range(i + 1, len(ls)) if stop.lower() in ls[k].lower()), len(ls))
    return ls[i + 1:j]


def when(month: str, day: int, year: str | None, today: dt.date) -> dt.date:
    m = MONTHS.index(month.lower()) + 1
    if year:
        return dt.date(int(year), m, day)
    d = dt.date(today.year, m, day)
    if (d - today).days > 180:  # "December 23" still posted in January is last December's, not next
        return d.replace(year=today.year - 1)
    return d.replace(year=today.year + 1) if (today - d).days > 180 else d  # "January 1" read in December


def closings(ls: list[str], today: dt.date) -> list[dict]:
    """ "Tuesday, December 15 – Staff Training" -> {start, end, reason, note}, still to come."""
    out = []
    block = between(ls, "UPCOMING CLOSINGS", "PRE-ORDER FOOD")
    # The section's lines can break mid-entry: join, then split at each weekday or month that starts an entry.
    text = " ".join(x for x in block if "will be closed on the following days" not in x.lower())
    for part in re.split(r"(?=\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b(?:\s*-\s*\w+day)?\s*[,–-])|(?<=[a-z)])\s+(?=(?:" + "|".join(m.title() for m in MONTHS) + r")\s+\d)", text):
        m = DATE.search(part)
        if not m:
            continue
        start = when(m[1], int(m[2]), m[4], today)
        end = start.replace(day=int(m[3])) if m[3] else start
        rest = [x.strip() for x in re.split(r"\s+[–-]\s+", part[m.end():].strip(" –-,")) if x.strip()]
        if end >= today:
            out.append({"start": start.isoformat(), "end": end.isoformat(), "reason": rest[0] if rest else "Closed", "note": " – ".join(rest[1:]) or None})
    return out


def needs(ls: list[str]) -> dict:
    block = between(ls, "Pantry Needs", "CELEBRATE HOPE")
    items = [x for x in block if not x.lower().startswith("as always")]
    note = next((x for x in block if x.lower().startswith("as always")), None)
    return {"items": items[:12], "note": re.sub(r"^As always,\s*", "", note or "").rstrip(".").capitalize() + "." if note else None}


def hours_line(ls: list[str]) -> str | None:
    return next((x for x in ls if x.startswith("Our Drive-Thru Food Pantry is open")), None)


def mobile(ls: list[str], today: dt.date) -> dict | None:
    """The mobile pantry's posted notice, if it names a date still to come."""
    block = between(ls, "Mobile Food Pantry", "Samaritan")
    text = " ".join(block)
    notice = re.search(r"(\*+[^*]+\*+.*?)(?=You must be present|At registration|$)", text)
    dates = [when(m[1], int(m[2]), m[4], today) for m in DATE.finditer(text)]
    if not dates or max(dates) < today:
        return None
    return {"text": (notice[1] if notice else text)[:600].replace("****", "").strip(), "date": max(dates).isoformat()}


def christmas(home: list[str], xmas: list[str], box: list[str]) -> dict:
    adopt = next((x for x in xmas if "adopted" in x.lower() and ("great news" in x.lower() or "all of our families" in x.lower())), None)
    adopt = adopt or next((x for x in xmas if "all of our families" in x.lower()), None)
    m = next((DATE.search(x) for x in box if "deadline" in x.lower() and DATE.search(x)), None)
    if not m:
        m = next((DATE.search(x) for x in box if DATE.search(x)), None)
    deadline = when(m[1], int(m[2]), m[4], dt.date.today()).isoformat() if m else None
    return {"adopt_status": re.sub(r"^GREAT NEWS!\s*", "", adopt or "").strip() or None, "shoebox_deadline": deadline,
            "listed": any("Make Christmas Brighter" in x for x in home)}


def main() -> None:
    manual = json.loads((MANUAL / "ccm.json").read_text())
    today = dt.date.today()
    try:
        pages = {}
        for i, (k, path) in enumerate(PAGES.items()):
            if i:
                time.sleep(3)
            pages[k] = lines(get(path))
    except Exception as e:  # keep yesterday's copy
        log(f"ccm: couldn't read cooperativeministry.com ({e}); keeping the last copy")
        prev = OUT / "ccm.json"
        if prev.exists():
            return
        raise
    food_text = " ".join(pages["food"])
    for s in manual["satellites"]:
        if s["host"].split(" Church")[0] not in food_text:
            log(f"ccm: WARNING the Food page no longer lists {s['host']} ({s['name']}); check data/manual/ccm.json")
    for s in manual["samaritans_table"]["sites"]:
        if s["place"].split()[0] not in food_text:
            log(f"ccm: WARNING the Food page no longer lists Samaritan's Table at {s['place']}; check data/manual/ccm.json")
    out = {"generated": today.isoformat(), **manual,
           "closings": closings(pages["home"], today), "needs": needs(pages["home"]),
           "hours_text": hours_line(pages["home"]), "mobile_notice": mobile(pages["food"], today),
           "christmas": christmas(pages["home"], pages["christmas"], pages["shoebox"])}
    log(f"ccm: {len(out['closings'])} upcoming closings, {len(out['needs']['items'])} pantry needs"
        f"{', mobile pantry ' + out['mobile_notice']['date'] if out['mobile_notice'] else ''}")
    write_json("ccm.json", out)


if __name__ == "__main__":
    main()
