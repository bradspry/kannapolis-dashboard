"""City staff org chart, from data/manual/org_chart.json (machine-parsed from the City's published chart).

Validates the reporting tree and attaches photo paths for people with a cropped headshot in site/photos/staff/.

Watches for position changes (Brad, Dec. 9, 2026: "keep an eye on the city's org chart for position updates"), since
the chart here is hand-kept. Each run, two checks, each logged as a line that goes to the "Harvester problems" issue
(etl/common.py PROBLEM_RE: "needs updating"):
  - a new chart: the chart link on the City's Administration page (its file or its ?ver= stamp) differs from the one
    the hand-kept chart was transcribed from (`source`);
  - an announcement first: a City news release newer than the chart's `checked` date whose headline names, appoints,
    promotes or retires someone (Winecoff and Barnette, Dec. 9, came before any new chart).
Update org_chart.json (people, `source`, `checked`) to clear them.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request

from common import MANUAL, OUT, SITE, USER_AGENT, kannapolis_today, log, write_json

STAFF_DIR = SITE / "photos" / "staff"
ADMIN_PAGE = "https://www.kannapolisnc.gov/Government-Departments/Administration"
CITY = "https://www.kannapolisnc.gov"
CHART_LINK = re.compile(r'href="([^"]*Organizational[^"]*\.(?:png|pdf|jpe?g)[^"]*)"', re.I)
POSITION_NEWS = re.compile(
    r"\b(named|appointed|appoints|promoted|retires|retiring|hired|selected|sworn in|"
    r"announces? (?:(?:his|her|their) )?retirement(?=$|[^\w\s]| (?:after|from|effective|following|in|on|as)\b)|"
    r"retire from|takes? (?:the )?oath of office)\b", re.I
)


def _norm(url: str) -> str:
    """One spelling of a link, whatever its encoding: absolute, decoded."""
    url = html.unescape(url)
    if url.startswith("/"):
        url = CITY + url
    return urllib.parse.unquote(url).replace("https://kannapolisnc.gov", CITY)


def watch(data: dict) -> None:
    try:
        req = urllib.request.Request(ADMIN_PAGE, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=30) as r:
            page = r.read().decode("utf-8", errors="replace")
        link = CHART_LINK.search(page)
        if not link:
            log(f"org: couldn't check for a new org chart (no chart link on {ADMIN_PAGE}); the hand-kept chart may need updating")
        elif _norm(link.group(1)) != _norm(data["source"]):
            log(f"org: the City published a new org chart ({_norm(link.group(1))}); the hand-kept chart needs updating")
    except Exception as e:  # noqa: BLE001
        log(f"org: couldn't check for a new org chart ({e})")
    checked = data.get("checked", "")
    news = OUT / "news.json"
    # News is advisory. An unavailable snapshot must not delay an already
    # announced change in the hand-kept chart.
    try:
        snapshot = json.loads(news.read_text())
    except FileNotFoundError:
        return
    except (OSError, ValueError):
        log("org: couldn't read City news for personnel changes")
        return
    items = snapshot.get("items") if isinstance(snapshot, dict) else None
    if not isinstance(items, list):
        log("org: couldn't read City news for personnel changes")
        return
    skipped = 0
    for n in items:
        if not isinstance(n, dict) or not isinstance(n.get("title"), str):
            skipped += 1
            continue
        # Undated releases cannot establish a change since the last check.
        if n.get("date") in (None, ""):
            continue
        try:
            published = dt.date.fromisoformat(n["date"]).isoformat()
        except (ValueError, TypeError):
            skipped += 1
            continue
        if published > checked and POSITION_NEWS.search(n["title"]):
            log(f"org: City release \"{n['title']}\" ({n['date']}) may change a position; the hand-kept chart needs updating ({n.get('url', '')})")
    if skipped:
        log(f"org: couldn't read {skipped} City news items for personnel changes")


def main() -> None:
    data = json.loads((MANUAL / "org_chart.json").read_text())
    ids = {p["id"] for p in data["people"]}
    today = kannapolis_today().isoformat()
    for p in data["people"]:
        nxt = p.pop("successor", None)  # an announced change with a date (Barnette, Dec. 23, 2026): shown ahead, applied on the day
        if nxt and today >= nxt["from"]:
            for k in ("email", "email_source", "phone"):
                p.pop(k, None)  # the departing person's
            p.update(id=p["id"], name=nxt["name"], title=nxt.get("title", p["title"]), source=nxt["source"], since=nxt["from"], no_photo=True)
        elif nxt:
            when = dt.date.fromisoformat(nxt["from"])
            p["note"] = f"{nxt['name']} from {when.strftime('%b')}. {when.day}"
        for key in ("reports_to", "dotted_to"):
            if p.get(key) and p[key] not in ids:
                raise ValueError(f"{p['id']}: {key} '{p[key]}' is not a known id")
        if not p.pop("no_photo", False) and (STAFF_DIR / f"{p['id']}.jpg").exists():  # a successor isn't the photo's person
            p["photo"] = f"photos/staff/{p['id']}.jpg"
    watch(data)
    write_json("org.json", {k: v for k, v in data.items() if k not in ("checked", "_checked")})


if __name__ == "__main__":
    main()
