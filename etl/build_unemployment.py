"""Kannapolis unemployment (Jobs tab; Brad, Dec. 7, 2026).

Source: the U.S. Bureau of Labor Statistics' Local Area Unemployment Statistics (LAUS), from the BLS Public Data API
(api.bls.gov, version 1: no key, up to 25 requests a day; this is one). LAUS publishes cities of 25,000 or more, so
Kannapolis has its own monthly figures: its unemployment rate, the number unemployed and employed, and its labor force.
Beside it, on the same basis (not seasonally adjusted, as the city's figures are): Cabarrus and Rowan counties (Kannapolis
is in both), North Carolina, and the United States. The newest month is preliminary and revised the next month.
"""
from __future__ import annotations

import datetime as dt
import json
import urllib.request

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


def main() -> None:
    now = dt.date.today()
    body = json.dumps({"seriesid": [s for _, s in AREAS.values()] + list(COUNTS.values()),
                       "startyear": str(now.year - 2), "endyear": str(now.year)}).encode()
    req = urllib.request.Request(API, data=body, headers={"User-Agent": USER_AGENT, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        res = json.load(r)
    if res.get("status") != "REQUEST_SUCCEEDED":
        raise RuntimeError(f"BLS: {res.get('status')} {res.get('message')}")
    got = {}
    for s in res["Results"]["series"]:
        rows = [{"month": f"{x['year']}-{x['period'][1:]}", "value": float(x["value"]),
                 **({"preliminary": True} if any(f.get("code") == "P" for f in x.get("footnotes") or []) else {})}
                for x in s["data"] if x["period"].startswith("M") and x["period"] != "M13" and x["value"] not in ("-", "")]
        got[s["seriesID"]] = sorted(rows, key=lambda x: x["month"])
    city = got.get(AREAS["kannapolis"][1]) or []
    if not city:
        raise RuntimeError("BLS: no Kannapolis figures")
    latest = city[-1]["month"]
    # The day this month's figures first showed up here: the widget is timely for a few days after a release.
    try:
        prev = json.loads((OUT / "unemployment.json").read_text())
    except (OSError, ValueError):
        prev = {}
    released = prev.get("released") if prev.get("latest") == latest else now.isoformat()
    counts = {k: next((int(x["value"]) for x in got.get(s, []) if x["month"] == latest), None) for k, s in COUNTS.items()}
    write_json("unemployment.json", {
        "source": PAGE, "fetched": now.isoformat(), "latest": latest, "released": released, "preliminary": bool(city[-1].get("preliminary")),
        "counts": counts,
        "areas": [{"id": k, "name": name, "series": sid, "rates": [{"month": x["month"], "rate": x["value"]} for x in got.get(sid, [])]}
                  for k, (name, sid) in AREAS.items()],
    })
    log(f"unemployment: Kannapolis {city[-1]['value']}% in {latest} ({counts['unemployed']:,} of {counts['labor_force']:,})")


if __name__ == "__main__":
    main()
