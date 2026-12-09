"""School district calendars for the Schools tab: Kannapolis City Schools (data/manual/kcs.json), Cabarrus County
Schools (ccs.json) and Rowan-Salisbury Schools (rss.json), each transcribed from the district's Board-approved 2026-2027 calendar PDF. Checks
each transcription before it ships: every date is a real date and falls on a weekday (graduation excepted), ranges run
forward, and the student days the calendar implies (weekdays from the first day to the last, less holidays, workdays
and breaks) add up to the calendar's own totals (nine weeks or semesters) where it gives them."""
from __future__ import annotations

import datetime as dt
import json

from common import MANUAL, log, write_json

DISTRICTS = ("kcs", "ccs", "rss")
NO_SCHOOL = {"holiday", "workday", "break"}


def days(e: dict) -> list[dt.date]:
    a, b = dt.date.fromisoformat(e["date"]), dt.date.fromisoformat(e.get("end", e["date"]))
    if b < a:
        raise ValueError(f"{e['title']} ends before it starts")
    return [a + dt.timedelta(n) for n in range((b - a).days + 1)]


def build(slug: str) -> None:
    info = json.loads((MANUAL / f"{slug}.json").read_text())
    off = set()
    for e in info["events"]:
        for end in {e["date"], e.get("end", e["date"])}:
            if dt.date.fromisoformat(end).weekday() > 4 and not e.get("weekend_ok"):
                raise ValueError(f"{slug}: {e['title']} on {end} is a weekend")
        if e["kind"] in NO_SCHOOL:
            off.update(d for d in days(e) if d.weekday() < 5)
    first, last = dt.date.fromisoformat(info["first_day"]), dt.date.fromisoformat(info["last_day"])
    student = [first + dt.timedelta(n) for n in range((last - first).days + 1)]
    student = [d for d in student if d.weekday() < 5 and d not in off]
    if not info.get("terms"):  # the calendar gives no count to check against (Rowan-Salisbury)
        log(f"{slug}: {info['year']} calendar, {len(info['events'])} dates, {len(student)} student days by its dates, unchecked ({first} to {last})")
        write_json(f"{slug}.json", {k: v for k, v in info.items() if not k.startswith("_")})
        return
    total = sum(t["days"] for t in info["terms"])
    if len(student) != total:
        raise ValueError(f"{slug}: the calendar implies {len(student)} student days, its own totals {total}; check the transcription")
    info["student_days"] = total
    log(f"{slug}: {info['year']} calendar, {len(info['events'])} dates, {total} student days ({first} to {last})")
    write_json(f"{slug}.json", {k: v for k, v in info.items() if not k.startswith("_")})


DOW = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def build_rccc() -> None:
    """Rowan-Cabarrus Community College (data/manual/rccc.json): its academic calendars, transcribed by hand. Each row
    keeps the weekday the PDF prints beside the date ("Monday-Friday"); every date must fall on it, and ranges run forward."""
    info = json.loads((MANUAL / "rccc.json").read_text())
    for cal in info["calendars"]:
        for e in cal["events"]:
            a = dt.date.fromisoformat(e["date"]); b = dt.date.fromisoformat(e.get("end", e["date"]))
            want = e["dow"].split("-")
            if b < a or DOW[a.weekday()] != want[0] or DOW[b.weekday()] != want[-1]:
                raise ValueError(f"rccc {cal['year']}: {e['title']} ({e['date']}{'–' + e['end'] if e.get('end') else ''}) isn't {e['dow']}; check the transcription")
        kinds = {e["kind"] for e in cal["events"]}
        for need in ("term_start", "term_end", "closed", "graduation"):
            if need not in kinds:
                raise ValueError(f"rccc {cal['year']}: no {need} dates")
        log(f"rccc: {cal['year']} calendar, {len(cal['events'])} dates, every one on its printed weekday")
    write_json("rccc.json", {k: v for k, v in info.items() if not k.startswith("_")})


def main() -> None:
    for slug in DISTRICTS:
        build(slug)
    build_rccc()


if __name__ == "__main__":
    main()
