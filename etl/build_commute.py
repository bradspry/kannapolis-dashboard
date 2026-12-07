"""Commuting: where Kannapolis residents work, and where the people who work in Kannapolis live (Transportation tab;
Brad, Dec. 7, 2026).

Source: the Census Bureau's LEHD Origin-Destination Employment Statistics (LODES 8), the data behind its OnTheMap
tool: for every pair of census blocks, how many workers live in one and work in the other, from state unemployment-
insurance wage records and federal employment. lehd.ces.census.gov/data/lodes (robots.txt allows all; checked
Dec. 7, 2026). Read: North Carolina's "main" file (live and work in NC) and "aux" file (work in NC, live in another
state), South Carolina's aux file (live in NC, work in SC), and the NC crosswalk (each block's town, county and
location). Primary jobs only (JT01: one job per worker, the one that paid most), so counts are people.

Kannapolis is Census place 37-35200 (its city limits, in both Cabarrus and Rowan). Other places are named as the
Census names them ("Concord city" -> Concord); blocks outside any town count toward "elsewhere in <county>". Each
place sits at the middle of its blocks. Published yearly, about two years behind: each run checks for a newer year
and reads the files only when there is one.
"""
from __future__ import annotations

import csv
import gzip
import io
import json
import re
import urllib.request
from collections import Counter, defaultdict

from common import OUT, USER_AGENT, log, write_json

BASE = "https://lehd.ces.census.gov/data/lodes/LODES8"
PAGE = "https://lehd.ces.census.gov/data/"
KANNAPOLIS = "3735200"
STATES = {"45": "South Carolina", "51": "Virginia", "47": "Tennessee", "13": "Georgia", "12": "Florida", "11": "Washington, D.C."}
BANDS = {  # the LODES columns, as OnTheMap labels them
    "age": [("SA01", "29 or younger"), ("SA02", "30 to 54"), ("SA03", "55 or older")],
    "earnings": [("SE01", "$1,250 a month or less"), ("SE02", "$1,251 to $3,333 a month"), ("SE03", "More than $3,333 a month")],
    "industry": [("SI01", "Goods producing"), ("SI02", "Trade, transportation and utilities"), ("SI03", "All other services")],
}
COLS = [c for b in BANDS.values() for c, _ in b]
TOP = 25


def rows(url: str):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=300) as r:
        yield from csv.DictReader(io.TextIOWrapper(gzip.GzipFile(fileobj=r), encoding="utf-8"))


def latest_year() -> int:
    req = urllib.request.Request(f"{BASE}/nc/od/", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        years = re.findall(r"nc_od_main_JT01_(\d{4})\.csv\.gz", r.read().decode("utf-8", "replace"))
    if not years:
        raise RuntimeError("LODES: no NC files listed (did the folder move?)")
    return max(map(int, years))


def short(name: str) -> str:
    return re.sub(r" (city|town|village)$", "", name.replace(", NC", ""))


def main() -> None:
    year = latest_year()
    try:
        prev = json.loads((OUT / "commute.json").read_text())
    except (OSError, ValueError):
        prev = {}
    if prev.get("year") == year:
        log(f"commute: LODES {year} already read")
        return

    # Each block's area: its town (or "elsewhere in" its county), and where the area's middle is.
    area, inside = {}, set()
    sums = defaultdict(lambda: [0.0, 0.0, 0])
    for r in rows(f"{BASE}/nc/nc_xwalk.csv.gz"):
        b, plc = r["tabblk2020"], r["stplc"]
        county = r["ctyname"].replace(", NC", "")
        key = (short(r["stplcname"]), county, "place") if plc and plc != "9999999" and r["stplcname"] else (f"Elsewhere in {county}", county, "county")
        if plc == KANNAPOLIS:
            inside.add(b)
            key = ("Kannapolis", "Cabarrus and Rowan counties", "home")
        area[b] = key
        s = sums[key]
        s[0] += float(r["blklondd"]); s[1] += float(r["blklatdd"]); s[2] += 1
    where = {k: (round(x / n, 4), round(y / n, 4)) for k, (x, y, n) in sums.items()}

    both = Counter()  # live and work in Kannapolis, by band
    out, inn = Counter(), Counter()
    out_bands, in_bands = Counter(), Counter()
    for r in rows(f"{BASE}/nc/od/nc_od_main_JT01_{year}.csv.gz"):
        w, hm = r["w_geocode"] in inside, r["h_geocode"] in inside
        if not (w or hm):
            continue
        n = int(r["S000"])
        bands = Counter({c: int(r[c]) for c in COLS})
        if w and hm:
            both["total"] += n; both.update(bands)
        elif hm:
            out[area[r["w_geocode"]]] += n; out_bands.update(bands)
        else:
            inn[area[r["h_geocode"]]] += n; in_bands.update(bands)
    from_states = Counter()
    for r in rows(f"{BASE}/nc/od/nc_od_aux_JT01_{year}.csv.gz"):  # work in NC, live in another state
        if r["w_geocode"] in inside:
            n = int(r["S000"])
            from_states[STATES.get(r["h_geocode"][:2], "Another state")] += n
            in_bands.update({c: int(r[c]) for c in COLS})
    to_sc = 0
    for r in rows(f"{BASE}/sc/od/sc_od_aux_JT01_{year}.csv.gz"):  # live in NC, work in South Carolina
        if r["h_geocode"] in inside:
            to_sc += int(r["S000"])
            out_bands.update({c: int(r[c]) for c in COLS})

    def top(c: Counter) -> list:
        return [{"name": k[0], "county": k[1], "kind": k[2], "lon": where[k][0], "lat": where[k][1], "workers": n} for k, n in c.most_common(TOP)]

    def split(c: Counter) -> dict:
        return {b: [{"label": label, "workers": c[col]} for col, label in cols] for b, cols in BANDS.items()}

    total_out = sum(out.values()) + to_sc
    total_in = sum(inn.values()) + sum(from_states.values())
    home = where[("Kannapolis", "Cabarrus and Rowan counties", "home")]
    write_json("commute.json", {
        "source": PAGE, "tool": "https://onthemap.ces.census.gov/", "year": year, "jobs": "primary",
        "home": {"lon": home[0], "lat": home[1]},
        "totals": {"live_and_work": both["total"], "commute_out": total_out, "commute_in": total_in,
                   "residents_working": both["total"] + total_out, "jobs_here": both["total"] + total_in},
        "out": top(out), "out_other": sum(out.values()) - sum(n for _, n in out.most_common(TOP)), "out_to_sc": to_sc,
        "in": top(inn), "in_other": sum(inn.values()) - sum(n for _, n in inn.most_common(TOP)),
        "in_from_states": [{"name": k, "workers": n} for k, n in from_states.most_common()],
        "bands": {"live_and_work": split(both), "commute_out": split(out_bands), "commute_in": split(in_bands)},
    })
    log(f"commute: LODES {year}: {both['total']:,} live and work in Kannapolis, {total_out:,} commute out, {total_in:,} commute in")


if __name__ == "__main__":
    main()
