"""Kannapolis Police dispatch calls (CAD: calls from the public and officers' own stops), counted by day and kind, from the department's public dispatch log on its Police to
Citizen portal (https://kannapolisnc.policetocitizen.com/CADCalls: closed calls, posted after a short delay; the
department turns on the list's download button, so it is meant for the public).

The portal shows only about the last four days. Each daily run counts every whole day in that window and keeps the
counts here, so the history grows a day at a time (kept for 400 days).

Only counts are kept (by kind, and by hour of the day): no addresses, no map points, no incident numbers. Calls at people's homes (domestic disputes,
welfare checks) must never be pointed to (Dec. 28, 2026: "let's avoid 'Domestic verbal only' and 'Check welfare' at
people's homes"), so nothing that could locate a call is read past the counting. A call is a report to police, not a
confirmed crime, and the site says so.
"""
from __future__ import annotations

import datetime as dt
import http.cookiejar
import json
import re
import time
import urllib.parse
import urllib.request
from collections import Counter

from common import OUT, USER_AGENT, log, write_json

BASE = "https://kannapolisnc.policetocitizen.com"
PAGE = f"{BASE}/CADCalls"
API = f"{BASE}/api/CADCalls/200"  # 200: Kannapolis' agency number on the portal
SETTINGS = f"{BASE}/api/CADCalls/ADSSettings/200"
KEEP_DAYS = 400
ET = dt.timezone(dt.timedelta(hours=-5))  # the call times carry their own offset; this only dates "today"

# Plain groups for the portal's call types ("Nature"), first match wins. Anything unmatched counts under "Other".
GROUPS = [
    ("Traffic stops", r"^TRAFFIC STOP"),
    ("Crashes", r"CRASH|HIT AND RUN"),
    ("Driving & parking", r"RECKLESS|PARKING|STRANDED|ABANDON|TOWED|TAG SEIZURE|ROAD BLOCKED|DWI|DUI|SPEED"),
    ("Disturbances & noise", r"DISTURBANCE|LOUD|FIREWORK|PYROTECHNIC|JUVENILE|TRESPASS|FIGHT|INTOXICATED|DRUNK"),
    ("Domestic calls", r"^DOMESTIC"),
    ("Alarms", r"ALARM"),
    ("Theft, damage & fraud", r"THEFT|LARCENY|BURGLAR|BREAKING|SHOPLIFT|ROBBERY|DAMAGE|VANDAL|FRAUD|FORGERY|EMBEZZ"),
    ("Suspicious people & cars", r"SUSPICIOUS|PROWLER"),
    ("Shots fired, threats & assaults", r"SHOT|GUN|WEAPON|THREAT|HARASS|ASSAULT|STAB|SHOOTING"),
    ("Welfare checks & assists", r"WELFARE|ASSIST|MENTAL|OVERDOSE|SUICID|MISSING"),
    ("Animals", r"ANIMAL|DOG"),
    ("911 hang-ups", r"911"),
    ("Patrols & checks", r"BUSINESS CHECK|RESIDENCE CHECK|PATROL|OPEN DOOR|ESCORT"),
    ("Warrants & follow-ups", r"WARRANT|FOLLOW UP|ATTEMPT TO LOCATE|INVESTIGATION|FOUND PROPERTY"),
]


def group_of(nature: str) -> str:
    for name, pat in GROUPS:
        if re.search(pat, nature or ""):
            return name
    return "Other"


def fetch() -> tuple[list[dict], dict]:
    """Every closed call in the portal's window, as the page itself asks for them (a visit first, for its token)."""
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    hdr = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    op.open(urllib.request.Request(PAGE, headers=hdr), timeout=30).read()
    settings = json.loads(op.open(urllib.request.Request(SETTINGS, headers=hdr), timeout=30).read())
    token = next((c.value for c in jar if c.name == "XSRF-TOKEN"), "")
    post = {**hdr, "Content-Type": "application/json", "X-XSRF-TOKEN": urllib.parse.unquote(token)}
    calls: list[dict] = []
    for page in range(30):  # 100 a page (the most it allows); about 90 calls a day, so 4-5 pages
        body = {"IncludeOpenCalls": False, "IncludeClosedCalls": True, "IncludeCount": True,
                "PagingOptions": {"SortOptions": [{"Name": "StartTime", "SortDirection": "Descending", "Sequence": 1}], "Take": 100, "Skip": page * 100},
                "FilterOptionsParameters": {"IntersectionSearch": True, "SearchText": "", "Parameters": []}}
        got = json.loads(op.open(urllib.request.Request(API, data=json.dumps(body).encode(), headers=post), timeout=30).read())
        rows = got.get("CADCalls") or []
        # only what the counts need: the day and the kind (no address, place, or incident number is kept)
        calls += [{"start": r.get("StartTime") or "", "nature": (r.get("Nature") or "").strip()} for r in rows]
        if len(rows) < 100:
            break
        time.sleep(1.5)
    return calls, settings


def main() -> None:
    path = OUT / "policecalls.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    days: dict[str, dict] = {d["date"]: d for d in old.get("days", [])}
    try:
        calls, settings = fetch()
    except Exception as e:  # keep the counts already saved
        log(f"policecalls: couldn't read the Police to Citizen call log ({e}); kept the last counts")
        return
    if not calls:
        log("policecalls: couldn't find any calls in the Police to Citizen call log; kept the last counts")
        return
    today = dt.datetime.now(ET).date().isoformat()
    start = (settings.get("ClosedCallsStartDate") or "")[:10]  # the window opens at midnight of this day
    by_day: dict[str, list[str]] = {}
    by_hour: dict[str, list[int]] = {}
    for c in calls:
        by_day.setdefault(c["start"][:10], []).append(c["nature"])
        hours = by_hour.setdefault(c["start"][:10], [0] * 24)
        if re.match(r"\d{4}-\d\d-\d\dT\d\d", c["start"]):
            hours[int(c["start"][11:13])] += 1  # the call's own local hour (its time carries Kannapolis' offset)
    for day, natures in by_day.items():
        if day >= today or (start and day < start):
            continue  # today isn't over; a day before the window's start would be partial
        groups = Counter(group_of(n) for n in natures)
        days[day] = {"date": day, "total": len(natures), "groups": dict(groups.most_common()),
                     "types": dict(Counter(n.title() for n in natures).most_common()),
                     "hours": by_hour[day]}
    keep = sorted(days.values(), key=lambda d: d["date"])[-KEEP_DAYS:]
    write_json("policecalls.json", {
        "source": PAGE,
        "fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "groups": [g for g, _ in GROUPS] + ["Other"],
        "days": keep,
    })


if __name__ == "__main__":
    main()
