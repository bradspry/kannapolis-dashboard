"""Kannapolis Police arrests, counted by day, by kind of charge and by hour, from the department's public Recent Arrests
list on its Police to Citizen portal (https://kannapolisnc.policetocitizen.com/RecentArrests/Catalog).

The portal lets a reader page back through about the last 1,050 arrests (roughly five months). Each daily run counts
every whole day it can reach and keeps the counts here, so the history grows a day at a time (kept for 800 days). A
day already saved is counted again while the portal still reaches it, since arrests can be posted a little late.

Statistics only. The list carries each person's name, photo, address, age, race and sex, the officer, the case number
and bond. None of that is read past this file's fetch: each arrest is cut down to its time and its charge wordings
before anything else happens, and only counts are written. No blotter, no mug shots, nothing that names or points to
anyone (Dec. 31, 2026). Race and sex are left out on purpose, even as counts. An arrest is not a conviction, and the
site says so.
"""
from __future__ import annotations

import datetime as dt
import http.cookiejar
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter

from common import OUT, USER_AGENT, log, write_json

BASE = "https://kannapolisnc.policetocitizen.com"
PAGE = f"{BASE}/RecentArrests/Catalog"
API = f"{BASE}/api/RecentArrests/200"  # 200: Kannapolis' agency number on the portal
TAKE = 50  # the most a page allows (100 is refused)
MAX_PAGES = 30  # the portal refuses to page past about 1,050 arrests
KEEP_DAYS = 800
ET = dt.timezone(dt.timedelta(hours=-5))  # the arrest times carry their own offset; this only dates "today"

# Plain kinds for the portal's charge wordings, first match wins (guns and alcohol before drugs, since their
# wordings say "POSS" too). An arrest counts once in each kind its charges touch. Unmatched charges count as "Other".
DWI = r"^(DRIVING WHILE IMPAIRED|DWI|DWI-LEVEL \d|HABITUAL IMPAIRED DRIVING)$"  # not "DWI-NO PROBABLE CAUSE"
GROUPS = [
    ("Court orders & missed court", r"FAIL TO APPEAR|WRIT|ORDER FOR ARREST|PROBATION|CONTEMPT|PAROLE|GOVERNOR|FUGITIVE|FAIL.*COMPLY|POST RELEASE|BOND|VIOLATION OF COURT"),
    ("Drunk driving", DWI),
    ("Guns", r"GUN|FIREARM|WEAPON|PISTOL|DISCHARG|GO ARMED"),
    ("Alcohol & public order", r"OPEN CONT|INTOX|ALCOHOL|ALC |ALCHOL|BEER|DISORDERLY|TRESPASS|NOISE|LOITER|URINAT|INDECENT"),
    ("Drugs", r"PARAPHERNALIA| CS |CS \(|SCH [IVX]+|MARIJUANA|COCAINE|METH|HEROIN|FENTANYL|PWIS|TRAFFICK|MAINT VEH|DRUG"),
    ("Theft & shoplifting", r"LARCENY|SHOPLIFT|STOLEN|BREAK|ENTER|BURGL|ROBBERY|EMBEZZ|FRAUD|FORGERY|UTTER|IDENTITY|FINANC|OBTAIN PROP|FALSE PRETENSE|UNAUTHORIZED USE"),
    ("Assault & threats", r"ASSAULT|THREAT|AWDW|BATTERY|STRANG|HARASS|STALK|KIDNAP|AFFRAY|MURDER|HOMICIDE|PROTECTIVE ORDER|DVPO|50B|CHILD ABUSE|RAPE|SEX"),
    ("No license, tags or insurance", r"DWLR|LICENSE|OPERATORS|REGISTRATION|REG CARD|REG PL|INSPECTION|INSURANCE|TAG|TITLE|LIC PLATE|REGISTER MV"),
    ("Driving violations", r"LANE|SPEED|RECKLESS|HEED|TINT|STOP|LIGHT|YIELD|SEAT ?BELT|HIT AND RUN|HIT/RUN|LEAVE.*SCENE|ELUDE|FLEE|PASS|FOLLOW|U-TURN|CHILD RESTRAINT|CARELESS|HEADLAMP|TIRES|UNSAFE MOVEMENT|TURN|MUFFLER|MIRROR"),
    ("Resisting officers", r"RESIST|OBSTRUCT|DELAY|FALSE INFO|FICT.*INFO|ESCAPE|FALSE REPORT"),
    ("Property damage", r"INJURY TO|DAMAGE|VANDAL|ARSON|BURN|GRAFFITI|SET FIRE"),
]


def group_of(charge: str) -> str:
    for name, pat in GROUPS:
        if re.search(pat, charge):
            return name
    return "Other"


def fetch() -> tuple[list[dict], bool]:
    """Every arrest the portal will page to, newest first, each cut to its time and charges at once. The flag says
    whether the paging stopped at the portal's limit (then the oldest day reached is partial)."""
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    hdr = {"User-Agent": USER_AGENT, "Accept": "application/json"}
    op.open(urllib.request.Request(PAGE, headers=hdr), timeout=30).read()
    token = next((c.value for c in jar if c.name == "XSRF-TOKEN"), "")
    post = {**hdr, "Content-Type": "application/json", "X-XSRF-TOKEN": urllib.parse.unquote(token)}
    arrests: list[dict] = []
    for page in range(MAX_PAGES):
        body = {"IncludeCount": True,
                "PagingOptions": {"SortOptions": [{"Name": "ArrestedDateTime", "SortDirection": "Descending", "Sequence": 1}], "Take": TAKE, "Skip": page * TAKE},
                "FilterOptionsParameters": {"IntersectionSearch": True, "SearchText": "", "Parameters": []}}
        try:
            got = json.loads(op.open(urllib.request.Request(API, data=json.dumps(body).encode(), headers=post), timeout=30).read())
        except urllib.error.HTTPError as e:
            if e.code == 400 and arrests:
                return arrests, True  # past the portal's paging limit
            raise
        rows = got.get("RecentArrests") or []
        # only what the counts need: the time and the charge wordings (nothing about the person, officer or case)
        arrests += [{"at": r.get("ArrestedDateTime") or "",
                     "charges": [(c.get("Description") or "").strip().upper() for c in (r.get("Charges") or [])]} for r in rows]
        if len(rows) < TAKE:
            return arrests, False
        time.sleep(1.5)
    return arrests, True


def main() -> None:
    path = OUT / "arrests.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    days: dict[str, dict] = {d["date"]: d for d in old.get("days", [])}
    try:
        arrests, capped = fetch()
    except Exception as e:  # keep the counts already saved
        log(f"arrests: couldn't read the Police to Citizen arrest list ({e}); kept the last counts")
        return
    arrests = [a for a in arrests if re.match(r"\d{4}-\d\d-\d\dT\d\d", a["at"])]
    if not arrests:
        log("arrests: couldn't find any arrests in the Police to Citizen list; kept the last counts")
        return
    today = dt.datetime.now(ET).date().isoformat()
    oldest = min(a["at"][:10] for a in arrests)
    by_day: dict[str, list[dict]] = {}
    for a in arrests:
        by_day.setdefault(a["at"][:10], []).append(a)
    for day, items in by_day.items():
        if day >= today or (capped and day == oldest):
            continue  # today isn't over; the oldest day reached at the paging limit is partial
        groups: Counter = Counter()
        charges: Counter = Counter()
        hours, dwi_hours = [0] * 24, [0] * 24
        for a in items:
            cs = {c for c in a["charges"] if c}
            groups.update({group_of(c) for c in cs})
            charges.update(cs)
            h = int(a["at"][11:13])  # the arrest's own local hour (its time carries Kannapolis' offset)
            hours[h] += 1
            if any(re.search(DWI, c) for c in cs):
                dwi_hours[h] += 1
        days[day] = {"date": day, "total": len(items), "groups": dict(groups.most_common()),
                     "charges": dict(charges.most_common()), "hours": hours, "dwi_hours": dwi_hours}
    keep = sorted(days.values(), key=lambda d: d["date"])[-KEEP_DAYS:]
    write_json("arrests.json", {
        "source": PAGE,
        "fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "groups": [g for g, _ in GROUPS] + ["Other"],
        "days": keep,
    })


if __name__ == "__main__":
    main()
