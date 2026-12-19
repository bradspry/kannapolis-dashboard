"""Current drought conditions:
- the City's water-conservation level and drought news, read from kannapolisnc.gov/drought (daily);
- the U.S. Drought Monitor (USDM) for Cabarrus and Rowan counties, weekly, from the USDM data service.
What each level means, conservation tips and earlier rules are machine-parsed into data/manual/drought.json."""
from __future__ import annotations

import datetime as dt
import io
import json
import re
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser

from build_news import RELEASE as CITY_RELEASE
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


class CityPage(HTMLParser):
    """Visible text and offsets, so a dated link cannot inherit an earlier story's date."""

    blocks = ("p", "br", "div", "li", "h1", "h2", "h3", "h4", "h5", "h6", "tr", "td")

    def __init__(self):
        super().__init__()
        self.body = io.StringIO()
        self.links = []
        self.link = None
        self.hidden = None

    def handle_starttag(self, tag, attrs):
        if self.hidden:
            return
        if tag in ("script", "style", "title", "textarea"):
            self.hidden = tag
        elif tag in self.blocks:
            self.body.write(" ")
        elif tag == "a":
            self.link = (self.body.tell(), dict(attrs).get("href") or "")

    def handle_endtag(self, tag):
        if self.hidden:
            if tag == self.hidden:
                self.hidden = None
        elif tag in self.blocks:
            self.body.write(" ")
        elif tag == "a" and self.link is not None:
            start, href = self.link
            self.links.append((start, self.body.tell(), href))
            self.link = None

    def handle_data(self, data):
        if not self.hidden:
            self.body.write(data)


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
    page = CityPage()
    page.feed(get(CITY_PAGE, "text/html").decode("utf-8", "replace"))
    page.close()
    body = page.body.getvalue()
    current = re.search(r"\bCurrent\s+Drought\s+Conditions\b", body, re.I)
    start = current.end() if current else 0
    end = re.compile(r"\bWhat\s+Does\s+This\s+Mean\b", re.I).search(body, start)
    stop = end.start() if end else len(body)
    section = re.compile(r"\bDrought\s+News\b", re.I).search(body, start, stop)
    # Even if the header is incomplete, never join its level to a date in archived news.
    head = " ".join(body[start:section.start() if section else stop].split())[:3000]
    # No level at all: "The City of Kannapolis lifts all Drought-Related Water Restrictions, effective December 18, 2026"
    # (the City's page, Dec. 18, 2026). Level 0, as the gauge already calls Normal.
    lifted = re.search(rf"lifts? all drought[- ]related water restrictions,?\s+effective\s+({DATE})", head, re.I)
    m = re.search(rf"Level\s*(\d)\b\s*,?\s*(.+?)\s+effective\s+({DATE})", head)
    if lifted and (not m or lifted.start() < m.start()):
        level, name, stamp = 0, "No Water Restrictions", lifted.group(1)
    elif m:
        level, name, stamp = int(m.group(1)), m.group(2).strip(" ,."), m.group(3)
    else:
        raise RuntimeError("drought: couldn't find the City's current level on kannapolisnc.gov/drought; page layout may have changed")
    if not day(stamp):
        raise RuntimeError(f"drought: couldn't read the date {stamp!r} on kannapolisnc.gov/drought")
    effective = day(stamp).isoformat()
    news, seen = [], set()
    cursor = section.end() if section else stop
    for left, right, href in page.links:
        if left < cursor or left >= stop:
            continue
        title = " ".join(body[left:right].split()).lstrip("| ").strip()
        if not title or title.lower() == "(read more)":
            continue
        try:
            url = urllib.parse.urljoin(CITY_PAGE, href.strip())
        except ValueError:
            continue
        release = CITY_RELEASE.match(url)
        if not release:
            continue
        dates = re.findall(rf"({DATE})", body[cursor:left])
        cursor = right
        date = day(" ".join(dates[-1].split())) if dates else None
        if date and release[1] not in seen:
            seen.add(release[1])
            news.append({"date": date.isoformat(), "title": title, "url": url})
            if len(news) == 8:
                break
    return {"level": level, "name": name, "effective": effective, "news": news}


def county_weeks(rows, fips: str, *, saved=False) -> list[dict]:
    """Count distinct release dates, not HTTP rows. The last entry supplies the current conditions."""
    indexed = {}
    for item in rows:
        stamp = item["date"] if saved else item["mapDate"][:10]
        if dt.date.fromisoformat(stamp).isoformat() != stamp:
            raise ValueError(f"invalid USDM date for {fips}")
        week = {"date": stamp, **{k: round(float(item[k]), 2) for k in ("none", "d0", "d1", "d2", "d3", "d4")}}
        if not (0 <= week["none"] <= 100 and 100 >= week["d0"] >= week["d1"] >= week["d2"] >= week["d3"] >= week["d4"] >= 0):
            raise ValueError(f"invalid cumulative USDM percentages for {fips} on {stamp}")
        if stamp in indexed and indexed[stamp] != week:
            raise ValueError(f"conflicting USDM values for {fips} on {stamp}")
        indexed[stamp] = week
    if len(indexed) < 50:
        raise RuntimeError(f"drought: only {len(indexed)} USDM weeks for {fips}")
    return [indexed[key] for key in sorted(indexed)]


def usdm(fips: str) -> list[dict]:
    """Weekly USDM statistics: percent of the county at each category OR WORSE (cumulative), oldest first."""
    end = dt.date.today()
    start = end - dt.timedelta(days=HISTORY_DAYS)
    q = urllib.parse.urlencode({"aoi": fips, "startdate": f"{start.month}/{start.day}/{start.year}",
                                "enddate": f"{end.month}/{end.day}/{end.year}", "statisticsType": 1})
    rows = json.loads(get(f"{USDM_API}?{q}", "application/json"))
    return county_weeks(rows, fips)


def main() -> None:
    info = json.loads((MANUAL / "drought.json").read_text())
    # One unreadable saved county must not erase the other county's fallback.
    prev = {}
    try:
        saved = json.loads((OUT / "drought.json").read_text())
    except (OSError, ValueError):
        saved = {}
    if isinstance(saved, dict) and isinstance(saved.get("counties"), list):
        for county in saved["counties"]:
            try:
                code = county["fips"]
                prev[code] = county_weeks(county["weeks"], code, saved=True)
            except (KeyError, TypeError, ValueError, RuntimeError, OverflowError):
                log("drought: couldn't read saved USDM county history")
    city = city_status()
    if str(city["level"]) not in info["levels"]:
        raise RuntimeError(f"drought: the City is at Level {city['level']}, which drought.json doesn't describe")
    counties = []
    for fips, name in COUNTIES:
        try:
            weeks = usdm(fips)
            if fips in prev and weeks[-1]["date"] < prev[fips][-1]["date"]:
                raise RuntimeError(f"older USDM release ending {weeks[-1]['date']}")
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
