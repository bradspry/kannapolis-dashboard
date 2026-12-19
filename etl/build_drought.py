"""Current drought conditions:
- the City's water-conservation level and drought news, read from kannapolisnc.gov/drought (daily);
- the U.S. Drought Monitor (USDM) for Cabarrus and Rowan counties, weekly, from the USDM data service.
What each level means, conservation tips and earlier rules are machine-parsed into data/manual/drought.json."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

CITY_PAGE = "https://www.kannapolisnc.gov/drought"
USDM_API = "https://usdmdataservices.unl.edu/api/CountyStatistics/GetDroughtSeverityStatisticsByAreaPercent"
COUNTIES = [("37025", "Cabarrus County"), ("37159", "Rowan County")]
HISTORY_DAYS = 2 * 365 + 7


def get(url: str, accept: str = "*/*", retries: int = 3) -> bytes:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(4 * attempt)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
            with urllib.request.urlopen(req, timeout=40) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"{url} failed: {last}")


def text(s: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
DATE = r"[A-Z][a-z]+\.?\s+\d{1,2},\s*\d{4}"


def day(s: str) -> dt.date | None:
    """'November 3, 2026', 'Nov. 3, 2026' or 'Sept 5, 2026' -> the date (None if it isn't one), by the month's first
    three letters: the City's page has typos ('Decemember 18, 2026')."""
    m = re.match(r"([A-Za-z]+)\.?\s+(\d{1,2}),\s*(\d{4})", s.strip())
    if not m or m.group(1)[:3].lower() not in MONTHS:
        return None
    try:
        return dt.date(int(m.group(3)), MONTHS.index(m.group(1)[:3].lower()) + 1, int(m.group(2)))
    except ValueError:
        return None


def city_status() -> dict:
    """The City's headline ("...moving to Level 1, Voluntary Water Conservation effective November 3, 2026")
    and its list of drought news posts."""
    page = get(CITY_PAGE, "text/html").decode("utf-8", "replace")
    body = page.split("Current Drought Conditions", 1)[-1]
    head = text(body[:3000])
    # No level at all: "The City of Kannapolis lifts all Drought-Related Water Restrictions, effective December 18, 2026"
    # (the City's page, Dec. 18, 2026). Level 0, as the gauge already calls Normal.
    lifted = re.search(rf"lifts? all drought[- ]related water restrictions,?\s+effective\s+({DATE})", head, re.I)
    m = re.search(rf"Level\s*(\d)\s*,?\s*(.+?)\s+effective\s+({DATE})", head)
    if lifted and (not m or lifted.start() < m.start()):
        level, name, stamp = 0, "No Water Restrictions", lifted.group(1)
    elif m:
        level, name, stamp = int(m.group(1)), m.group(2).strip(" ,."), m.group(3)
    else:
        raise RuntimeError("drought: couldn't find the City's current level on kannapolisnc.gov/drought; page layout may have changed")
    if not day(stamp):
        raise RuntimeError(f"drought: couldn't read the date {stamp!r} on kannapolisnc.gov/drought")
    effective = day(stamp).isoformat()
    # Drought news: each headline link, paired with the date that comes just before it.
    sec = body.split("Drought News", 1)[-1].split("What Does This Mean", 1)[0]
    news, seen = [], set()
    for link in re.finditer(r'<a[^>]*href="([^"]*/news/ID/[^"]+)"[^>]*>(.*?)</a>', sec, re.S):
        title = text(link.group(2)).lstrip("| ").strip()
        url = urllib.parse.urljoin(CITY_PAGE, html.unescape(link.group(1)))
        if not title or title == "(read more)" or url in seen:
            continue
        dates = re.findall(rf"({DATE})", text(sec[:link.start()]))
        if not dates or not day(dates[-1]):
            continue
        seen.add(url)
        news.append({"date": day(dates[-1]).isoformat(), "title": title, "url": url})
    return {"level": level, "name": name, "effective": effective, "news": news[:8]}


def usdm(fips: str) -> list[dict]:
    """Weekly USDM statistics: percent of the county at each category OR WORSE (cumulative), newest first."""
    end = dt.date.today()
    start = end - dt.timedelta(days=HISTORY_DAYS)
    q = urllib.parse.urlencode({"aoi": fips, "startdate": f"{start.month}/{start.day}/{start.year}",
                                "enddate": f"{end.month}/{end.day}/{end.year}", "statisticsType": 1})
    rows = json.loads(get(f"{USDM_API}?{q}", "application/json"))
    weeks = [{"date": r["mapDate"][:10], **{k: round(float(r[k]), 2) for k in ("none", "d0", "d1", "d2", "d3", "d4")}} for r in rows]
    weeks.sort(key=lambda w: w["date"])
    if len(weeks) < 50:
        raise RuntimeError(f"drought: only {len(weeks)} USDM weeks for {fips}")
    return weeks


def main() -> None:
    info = json.loads((MANUAL / "drought.json").read_text())
    try:  # the last USDM weeks, kept for a county the data service can't answer for today
        prev = {c["fips"]: c.get("weeks") for c in json.loads((OUT / "drought.json").read_text()).get("counties", [])}
    except Exception:  # noqa: BLE001
        prev = {}
    city = city_status()
    if str(city["level"]) not in info["levels"]:
        raise RuntimeError(f"drought: the City is at Level {city['level']}, which drought.json doesn't describe")
    counties = []
    for fips, name in COUNTIES:
        try:
            weeks = usdm(fips)
        except Exception as e:  # noqa: BLE001
            if not prev.get(fips):
                raise
            weeks = prev[fips]
            log(f"drought: USDM for {name} failed ({e}); keeping the last {len(weeks)} weeks")
        counties.append({"fips": fips, "name": name, "weeks": weeks})
        time.sleep(1)
    now = counties[0]["weeks"][-1]
    log(f"drought: City Level {city['level']} ({city['name']}) since {city['effective']}; "
        f"USDM {now['date']} Cabarrus D0+ {now['d0']}%, D1+ {now['d1']}%")
    write_json("drought.json", {**info, "city": city, "counties": counties})


if __name__ == "__main__":
    main()
