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

from common import MANUAL, OUT, USER_AGENT, kannapolis_today, log, write_json

BASE = "https://cooperativeministry.com"
PAGES = {"home": "/", "food": "/need-assistance/food/", "christmas": "/donate/opportunities-to-serve-christmas/",
         "shoebox": "/donate/opportunities-to-serve-christmas/senior-shoeboxes/"}
MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
MONTH = "(" + "|".join(MONTHS) + ")"
DAY = r"(\d{1,2})(?:st|nd|rd|th)?\b(?:(?:,\s*|\s+)(\d{4}))?"
# A notice such as "December 19 – 10 am" lists one date, not a range.
DATE = re.compile(r"\b" + MONTH + r"\s+" + DAY
                  + r"(?:\s*[-–]\s*(?:" + MONTH + r"\s+)?" + DAY + r"(?!\s*(?:[ap]\.?m\b|:\d)))?", re.I)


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
    # Infer the year before validating leap day.
    offset = (dt.date(today.year, m, 1) + dt.timedelta(days=day - 1) - today).days
    target = today.year - 1 if offset > 180 else today.year + 1 if offset < -180 else today.year
    return dt.date(target, m, day)


def date_span(match: re.Match, today: dt.date) -> tuple[dt.date, dt.date]:
    month, day, year, end_month, end_day, end_year = match.groups()
    # In "December 30 – January 2, 2027" the posted year belongs to the end.
    end = when(end_month or month, int(end_day), end_year, today) if end_year else None
    start = when(month, int(day), year, end or today)
    if end_day and not end:
        end = when(end_month or month, int(end_day), None, start)
    if end and end < start:
        raise ValueError("reversed pantry date range")
    return start, end or start


def closings(ls: list[str], today: dt.date) -> list[dict]:
    """ "Tuesday, December 15 – Staff Training" -> {start, end, reason, note}, still to come."""
    out = []
    # The site can put a date on either heading line. Bound the section
    # before splitting entries, so a date elsewhere cannot become a closing.
    section = re.search(r"^(?:CCM\s+)?UPCOMING CLOSINGS\b\s*:?\s*(.*?)\s*\b(?:PRE[- ]ORDER FOOD|PANTRY NEEDS)\b",
                        "\n".join(ls), re.I | re.M | re.S)
    if not section:
        raise ValueError("missing pantry calendar section")
    intro = re.compile(r"^.*?\bwill be closed on the following days\s*:?\s*", re.I)
    text = " ".join(intro.sub("", line) for line in section[1].splitlines())
    valid = invalid = 0
    for part in re.split(r"(?=\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b(?:\s*-\s*\w+day)?\s*[,–-])|(?<=[a-z)])\s+(?=(?:" + "|".join(m.title() for m in MONTHS) + r")\s+\d)", text):
        m = DATE.search(part)
        if not m:
            continue
        try:
            start, end = date_span(m, today)
        except ValueError:
            invalid += 1
            continue
        valid += 1
        rest = [x.strip() for x in re.split(r"\s+[–-]\s+", part[m.end():].strip(" –-,")) if x.strip()]
        if end >= today:
            out.append({"start": start.isoformat(), "end": end.isoformat(), "reason": rest[0] if rest else "Closed", "note": " – ".join(rest[1:]) or None})
    # All dated entries may have expired. Missing/unreadable dates are
    # different: only an explicit empty notice can retire the last copy.
    empty = r"(?:none|no (?:upcoming |scheduled )?(?:closings|closures)(?: scheduled)?)(?: at this time)?[.!]?"
    if not valid and not re.fullmatch(empty, text.strip(), re.I):
        raise ValueError("no readable pantry closure dates")
    if invalid:
        log(f"ccm: couldn't read {invalid} closing date(s); kept other entries")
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
    # An ID or registration deadline outside the announcement cannot extend it.
    notice = re.search(r"\*+[^*]+\*+.*", text)
    posted = re.split(r"\b(?:You must be present|At registration)\b", notice[0] if notice else text,
                      maxsplit=1, flags=re.I)[0]
    dates = [date_span(m, today)[1] for m in DATE.finditer(posted)]
    if not dates or max(dates) < today:
        return None
    return {"text": posted[:600].replace("****", "").strip(), "date": max(dates).isoformat()}


def christmas(home: list[str], xmas: list[str], box: list[str], today: dt.date | None = None) -> dict:
    adopt = next((x for x in xmas if "adopted" in x.lower() and ("great news" in x.lower() or "all of our families" in x.lower())), None)
    adopt = adopt or next((x for x in xmas if "all of our families" in x.lower()), None)
    m = next((DATE.search(x) for x in box if "deadline" in x.lower() and DATE.search(x)), None)
    if not m:
        m = next((DATE.search(x) for x in box if DATE.search(x)), None)
    deadline = date_span(m, today or kannapolis_today())[0].isoformat() if m else None
    return {"adopt_status": re.sub(r"^GREAT NEWS!\s*", "", adopt or "").strip() or None, "shoebox_deadline": deadline,
            "listed": any("Make Christmas Brighter" in x for x in home)}


def main() -> None:
    manual = json.loads((MANUAL / "ccm.json").read_text())
    today = kannapolis_today()
    try:
        pages = {}
        for i, (k, path) in enumerate(PAGES.items()):
            if i:
                time.sleep(3)
            pages[k] = lines(get(path))
        calendar = closings(pages["home"], today)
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
           "closings": calendar, "needs": needs(pages["home"]),
           "hours_text": hours_line(pages["home"]), "mobile_notice": mobile(pages["food"], today),
           "christmas": christmas(pages["home"], pages["christmas"], pages["shoebox"], today)}
    log(f"ccm: {len(out['closings'])} upcoming closings, {len(out['needs']['items'])} pantry needs"
        f"{', mobile pantry ' + out['mobile_notice']['date'] if out['mobile_notice'] else ''}")
    write_json("ccm.json", out)


if __name__ == "__main__":
    main()
