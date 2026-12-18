"""Homeless Students (City tab): students identified as homeless under the McKinney-Vento Act in Kannapolis City,
Cabarrus County and Rowan-Salisbury Schools, from Brad Spry's bradspry/kannapolis-mckinney-vento.

That repo pulls the federal record (U.S. Department of Education ED Data Express, EDFacts FS 118: homeless
students enrolled at any point in the school year, by district; NCES Common Core of Data enrollment and Census
SAIPE population via the Urban Institute's Education Data Portal) into data/processed/*.csv. This reads those
CSVs and the district list (mckinney_vento/config.py) straight from the repo and works out the same rates as
mckinney_vento/load.py: per 1,000 enrolled, per 1,000 children 5-17 in the district's area, and per 100
children in poverty. North Carolina's total is the sum of the statewide nighttime-residence counts, as
state_totals() does. Federal data lags about two years; the repo is refreshed by hand, so this runs weekly."""
from __future__ import annotations

import csv
import io
import json
import math

from common import MANUAL, log, repo_constants, repo_file, write_json

REPO = "kannapolis-mckinney-vento"
P = "data/processed/north_carolina_"


def rows(name: str) -> list[dict]:
    # The statewide CSV can map distinct residence details to one display
    # group. Key the source by detail, not the condensed group label.
    # Never double-count a repeated row or silently choose between competing totals.
    column = "residence" if name == "state_residence" else "leaid"
    unique = {}
    for row in csv.DictReader(io.StringIO(repo_file(REPO, f"{P}{name}.csv"))):
        detail = row.get("residence_detail") if column == "residence" else None
        key = (detail or row[column], row["school_year"])
        if not all(key) or (key in unique and unique[key] != row):
            raise ValueError(f"{name}: missing or conflicting school-year key")
        unique[key] = row
    return list(unique.values())


def num(v: str | None) -> float | None:
    try:
        value = float(v)
        return value if math.isfinite(value) and value >= 0 else None
    except (TypeError, ValueError):
        return None


def chart_start(row: dict) -> int:
    """The table label and the chart's x coordinate refer to the same school year."""
    start = int(row["school_year_start"])
    if row["school_year"] != f"{start}-{start + 1}":
        raise ValueError("inconsistent school year and start")
    return start


def align_years(districts: list[dict], covid_years) -> None:
    # The comparison table takes its labels from district zero and reads
    # the same index for every district. Leave a gap, not a shifted count.
    # State history is matched separately by label and may start later.
    timeline = sorted({(y["start"], y["year"]) for d in districts for y in d["years"]})
    for district in districts:
        by_year = {y["year"]: y for y in district["years"]}
        aligned = []
        for start, year in timeline:
            row = by_year.get(year)
            if row is None:
                row = {key: None for key in district["years"][0]}
                row.update(year=year, start=start, covid=year in covid_years)
            aligned.append(row)
        district["years"] = aligned


def main() -> None:
    cfg = repo_constants(REPO, "mckinney_vento/config.py", {"DISTRICTS", "COVID_YEARS"})
    lea, enr, pop, res = rows("lea_homeless"), rows("lea_enrollment"), rows("lea_population"), rows("state_residence")
    enroll = {(r["leaid"], r["school_year"]): num(r["enrollment"]) for r in enr}
    popn = {(r["leaid"], r["school_year"]): (num(r["pop_total"]), num(r["pop_5_17"])) for r in pop}
    rate = lambda a, b, k: round(k * a / b, 1) if a is not None and b else None  # noqa: E731
    districts = []
    for leaid, d in cfg["DISTRICTS"].items():
        years = []
        for r in sorted((r for r in lea if r["leaid"] == leaid), key=lambda r: r["school_year_start"]):
            sy = r["school_year"]
            n, e = num(r["homeless_enrolled"]), enroll.get((leaid, sy))
            pt, p517 = popn.get((leaid, sy), (None, None))
            poor = num(r["children_5_17_poverty"])
            years.append({"year": sy, "start": chart_start(r), "students": n, "status": r["homeless_status"],
                          "enrollment": e, "per_1000_enrolled": rate(n, e, 1000), "per_1000_children": rate(n, p517, 1000),
                          "per_100_poor": rate(n, poor, 100), "children_in_poverty": poor, "poverty_rate": num(r["saipe_poverty_rate_pct"]),
                          "population": pt, "children_5_17": p517, "subgrantee": r.get("mv_subgrantee") == "True",
                          "covid": sy in cfg["COVID_YEARS"]})
        districts.append({"leaid": leaid, "name": d["name"], "short": d["short"], "nc_dpi_code": d.get("nc_dpi_code"), "years": years})
    # North Carolina: statewide counts by where students slept, summed by year, over every LEA's enrollment.
    state_enr: dict[str, float] = {}
    for r in enr:
        if (v := num(r["enrollment"])) is not None:
            state_enr[r["school_year"]] = state_enr.get(r["school_year"], 0) + v
    by_year: dict[str, dict] = {}
    for r in res:
        y = by_year.setdefault(r["school_year"], {"year": r["school_year"], "start": chart_start(r), "students": None, "residence": {}})
        v = num(r["students"])
        group = r["residence"]
        previous = y["residence"].setdefault(group, None)
        if v is not None:
            y["residence"][group] = (previous or 0) + v
            y["students"] = (y["students"] or 0) + v
    state = []
    for y in sorted(by_year.values(), key=lambda y: y["start"]):
        y["enrollment"] = state_enr.get(y["year"])
        y["per_1000_enrolled"] = rate(y["students"], y["enrollment"], 1000)
        y["covid"] = y["year"] in cfg["COVID_YEARS"]
        state.append(y)
    if not any(y["students"] is not None for y in state):
        raise ValueError("state_residence: no reported counts")
    if not districts or any(all(y["students"] is None for y in d["years"]) for d in districts):
        raise ValueError("lea_homeless: missing district counts")
    last = districts[0]["years"][-1]
    counts = []
    for d in [*districts, {"short": "NC", "years": state}]:
        y = d["years"][-1]
        total = f"{y['students']:,.0f}" if y["students"] is not None else "unreported"
        counts.append(f"{d['short']} {total} ({y['year']})")
    log("homeless: " + ", ".join(counts))
    align_years(districts, cfg["COVID_YEARS"])
    contacts = json.loads((MANUAL / "homeless.json").read_text())
    for d in districts:  # who families call: each district's McKinney-Vento liaison (data/manual/homeless.json)
        d["liaison"] = contacts["liaisons"].get(d["leaid"])
    write_json("homeless.json", {"title": "Homeless Students", "latest": last["year"], "districts": districts, "state": state,
                                 "covid_years": sorted(cfg["COVID_YEARS"]), "repo": "https://github.com/bradspry/kannapolis-mckinney-vento",
                                 "links": {"edx": "https://eddataexpress.ed.gov/dashboard/homeless/2022-2023",
                                           "nc": "https://hepnc.uncg.edu/", "directory": contacts["directory"]},
                                 "helpline": contacts["state"], "contacts_checked": contacts["checked"]})


if __name__ == "__main__":
    main()
