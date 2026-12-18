"""Kannapolis unemployment (Jobs tab; Brad, Dec. 7, 2026).

Source: the U.S. Bureau of Labor Statistics' Local Area Unemployment Statistics (LAUS), from the BLS Public Data API
(api.bls.gov, version 1: no key, up to 25 requests a day; this is one). LAUS publishes cities of 25,000 or more, so
Kannapolis has its own monthly figures: its unemployment rate, the number unemployed and employed, and its labor force.
Beside it, on the same basis (not seasonally adjusted, as the city's figures are): Cabarrus and Rowan counties (Kannapolis
is in both), North Carolina, and the United States. The newest month is preliminary and revised the next month.
"""
from __future__ import annotations

import json
import math
import re
import urllib.request

import common
from common import OUT, USER_AGENT, log, write_json

API = "https://api.bls.gov/publicAPI/v1/timeseries/data/"
CITY = "LAUCT3735200000000"  # Kannapolis city, NC (place 37-35200); + 03 rate, 04 unemployed, 05 employed, 06 labor force
AREAS = {  # unemployment rates, not seasonally adjusted
    "kannapolis": ("Kannapolis", f"{CITY}03"),
    "cabarrus": ("Cabarrus County", "LAUCN370250000000003"),
    "rowan": ("Rowan County", "LAUCN371590000000003"),
    "nc": ("North Carolina", "LAUST370000000000003"),
    "us": ("United States", "LNU04000000"),
}
COUNTS = {"unemployed": f"{CITY}04", "employed": f"{CITY}05", "labor_force": f"{CITY}06"}
PAGE = "https://www.bls.gov/lau/"


def monthly(series: list[dict], current: str) -> dict:
    """Index by series/month; a comparison area can legitimately lead or lag the city."""
    indexed = {}
    for item in series:
        sid = item["seriesID"]
        rows = indexed.setdefault(sid, {})
        for point in item["data"]:
            period = point["period"]
            if not re.fullmatch(r"M(?:0[1-9]|1[0-2])", period) or point["value"] in ("-", ""):
                continue  # includes the M13 annual average
            month = f"{point['year']}-{period[1:]}"
            if not re.fullmatch(r"\d{4}-\d{2}", month) or month > current:
                raise RuntimeError(f"BLS: unexpected month for {sid}: {month}")
            value = float(point["value"])
            invalid = not value.is_integer() if sid in COUNTS.values() else value > 100
            if invalid or not math.isfinite(value) or value < 0 or isinstance(point["value"], bool):
                raise RuntimeError(f"BLS: invalid value for {sid} in {month}")
            preliminary = any(note and note.get("code") == "P" for note in point.get("footnotes") or [])
            if month in rows:
                if rows[month]["value"] != value:
                    raise RuntimeError(f"BLS: conflicting values for {sid} in {month}")
                preliminary = preliminary and rows[month]["preliminary"]
            rows[month] = {"month": month, "value": value, "preliminary": preliminary}
    return {sid: [rows[key] for key in sorted(rows)] for sid, rows in indexed.items()}


def has_city_rate(previous: dict, month: str) -> bool:
    """An orphaned latest-month label isn't evidence of a newer city release."""
    areas = previous.get("areas")
    if not isinstance(areas, list) or not areas or not isinstance(areas[0], dict) or areas[0].get("id") != "kannapolis":
        return False
    rates = areas[0].get("rates")
    return isinstance(rates, list) and any(
        isinstance(row, dict) and row.get("month") == month and type(row.get("rate")) in (int, float)
        and 0 <= row["rate"] <= 100 for row in rates
    )


def bridge_history(areas: list[dict], previous: dict, latest: str, start_year: int) -> None:
    """Keep only the comparison months that January moves outside the request.

    Releases lag the calendar. Until a new-year release arrives, the chart
    and the two-year fallback can still need the end of the dropped year.
    A missing month inside the requested years stays missing.
    """
    saved = previous.get("areas")
    if not isinstance(saved, list) or not latest.startswith(f"{start_year + 1}-"):
        return
    months = {f"{start_year - 1}-{m:02d}" for m in range(int(latest[5:]), 13)}
    for area in areas:
        if not area["rates"]:
            continue  # old data cannot stand in for a missing series
        first = area["rates"][0]["month"]
        values = {}
        for old in saved:
            if not isinstance(old, dict) or old.get("id") != area["id"] or old.get("series") != area["series"]:
                continue
            if not isinstance(old.get("rates"), list):
                continue
            for row in old["rates"]:
                if not isinstance(row, dict):
                    continue
                month, rate = row.get("month"), row.get("rate")
                if not isinstance(month, str) or month not in months or month >= first:
                    continue
                if type(rate) in (float, int) and 0 <= rate <= 100:
                    values.setdefault(month, set()).add(float(rate))
        area["rates"][:0] = [{"month": m, "rate": next(iter(v))} for m, v in sorted(values.items()) if len(v) == 1]


def main() -> None:
    now = common.kannapolis_today()
    current = now.strftime("%Y-%m")
    start_year = now.year - 2
    body = json.dumps({"seriesid": [s for _, s in AREAS.values()] + list(COUNTS.values()),
                       "startyear": str(start_year), "endyear": str(now.year)}).encode()
    req = urllib.request.Request(API, data=body, headers={"User-Agent": USER_AGENT, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        res = json.load(r)
    if res.get("status") != "REQUEST_SUCCEEDED":
        raise RuntimeError(f"BLS: {res.get('status')} {res.get('message')}")
    got = monthly(res["Results"]["series"], current)
    city = got.get(AREAS["kannapolis"][1]) or []
    if not city:
        raise RuntimeError("BLS: no Kannapolis figures")
    latest = city[-1]["month"]
    # The day this month's figures first showed up here: the widget is timely for a few days after a release.
    try:
        prev = json.loads((OUT / "unemployment.json").read_text())
    except (OSError, ValueError):
        prev = {}
    if not isinstance(prev, dict):
        prev = {}
    previous = prev.get("latest")
    if (isinstance(previous, str) and re.fullmatch(r"\d{4}-(?:0[1-9]|1[0-2])", previous)
            and latest < previous <= current and has_city_rate(prev, previous)):
        raise RuntimeError(f"BLS: delayed city figures for {latest}; keeping the last release for {previous}")
    released = prev.get("released") if previous == latest else now.isoformat()
    counts = {k: next((int(x["value"]) for x in got.get(s, []) if x["month"] == latest), None) for k, s in COUNTS.items()}
    areas = [{"id": k, "name": name, "series": sid, "rates": [{"month": x["month"], "rate": x["value"]} for x in got.get(sid, [])]}
             for k, (name, sid) in AREAS.items()]
    bridge_history(areas, prev, latest, start_year)
    write_json("unemployment.json", {
        "source": PAGE, "fetched": now.isoformat(), "latest": latest, "released": released, "preliminary": bool(city[-1].get("preliminary")),
        "counts": counts,
        "areas": areas,
    })
    detail = ""
    if counts["unemployed"] is not None and counts["labor_force"] is not None:
        detail = f" ({counts['unemployed']:,} of {counts['labor_force']:,})"
    log(f"unemployment: Kannapolis {city[-1]['value']}% in {latest}{detail}")


if __name__ == "__main__":
    main()
