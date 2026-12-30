"""Jobs tab: current openings at each employer, harvested weekly with the scrapers from
https://github.com/bradspry/kannapolis-jobs (each one already filtered to the Kannapolis area).

Unlike every other step, this one needs third-party packages (requests, playwright + Chromium) and
a checkout of kannapolis-jobs, so it isn't part of run_all.py: the weekly "Refresh jobs" workflow runs
it on its own. Locally:

    git clone https://github.com/bradspry/kannapolis-jobs .kannapolis-jobs
    python3 etl/build_jobs.py              # every employer
    python3 etl/build_jobs.py kcs atrium   # just these (the rest keep last week's results)
    python3 etl/build_jobs.py --daily      # every employer not marked "weekly" (the daily run)

Employers, sectors and careers pages are machine-parsed into data/manual/jobs.json. An employer whose
harvest fails keeps its previous results, marked with the date they're from.
Each opening also carries first_seen: the date a harvest first found it (matched by its posting URL, or by
title and location when there's no URL), carried forward from the previous jobs.json. Openings already listed
when tracking began (tracking_since) have no first_seen, so the first run doesn't call everything new.
Note: the robots.txt of governmentjobs.com (City of Kannapolis, Cabarrus County), PeopleAdmin (UNC
Charlotte, UNC, NC State, App State, UNCG) and UltiPro (Standard Process) asks automated
clients not to fetch; they're harvested anyway, once a week, by the owner's decision (Nov 2026): those eight are
marked "weekly" in data/manual/jobs.json and left out of the daily run (Dec 2026: everyone else daily). RCCC left
PeopleAdmin for SchoolJobs (no robots.txt) in Dec. 2026 and is read daily."""
from __future__ import annotations

import urllib.request
import html
import ast
import datetime as dt
import importlib
import json
import os
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import USER_AGENT, MANUAL, OUT, log, write_json  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
KJ = Path(os.environ.get("KANNAPOLIS_JOBS", ROOT / ".kannapolis-jobs"))
STALE_DAYS = 7  # a failing employer's last good openings are shown this long, then dropped

# Same patterns as kannapolis-jobs' --part-time and --evening filters (run.py, which can't be imported
# here because it also loads the Indeed modules). Keep in step with that file.
PART_TIME_RE = re.compile(
    r"^(?=.*part[\s-]*time)"
    r"|^(?!.*therap)(?=.*(?<![A-Za-z])(?<!OT/)(?-i:P/?T)(?!/OT)(?![A-Za-z]))",
    re.IGNORECASE,
)
EVENING_RE = re.compile(
    r"(?<!\w)(?:evenings?|nights?|overnight|twilight"
    r"|swing\s*shift|closing\s*shift"
    r"|(?:2nd|second|3rd|third)\s*shift"
    r"|after[\s-]*school"
    r"|pm)(?!\w)"
    r"|\d\s*(?::\d{2})?\s*pm(?!\w)",
    re.IGNORECASE,
)


def harvest(scraper_path: str) -> list[dict]:
    module, cls = scraper_path.rsplit(".", 1)
    scraper = getattr(importlib.import_module(f"scrapers.{module}"), cls)()
    seen, jobs = set(), []
    for j in scraper.fetch(""):
        url = (j.url or "").strip()
        title = re.sub(r"\s+", " ", j.title or "").strip()
        if not title or url in seen:
            continue
        seen.add(url)
        sched = getattr(j, "schedule", "") or ""  # when the source says (Target); otherwise the title tells
        jobs.append({"title": title, "location": re.sub(r"\s+", " ", j.location or "").strip(), "url": url,
                     "part_time": bool(PART_TIME_RE.search(title)) or bool(re.match(r"part[\s-]*time", sched, re.I)), "evening": bool(EVENING_RE.search(title)),
                     **({"department": dept} if (dept := re.sub(r"\s+", " ", getattr(j, "department", "") or "").strip()) else {}),
                     **({"schedule": sched} if sched else {})})
    jobs.sort(key=lambda x: x["title"].lower())
    return jobs


def school_bus_rules() -> tuple[list[str], re.Pattern, re.Pattern]:
    """kannapolis-jobs' --school-bus filter, read from run.py without running it (run.py imports the
    Indeed modules): SCHOOL_BUS_MODULES (the districts, in report order), SCHOOL_BUS_RE and
    SCHOOL_BUS_EXCLUDE_RE. Reading them keeps this widget in step with the harvester."""
    tree = ast.parse((KJ / "run.py").read_text())
    found = {}
    for node in tree.body:
        if isinstance(node, ast.Assign) and len(node.targets) == 1 and isinstance(node.targets[0], ast.Name):
            name, val = node.targets[0].id, node.value
            if name == "SCHOOL_BUS_MODULES":
                found[name] = list(ast.literal_eval(val))
            elif name in ("SCHOOL_BUS_RE", "SCHOOL_BUS_EXCLUDE_RE") and isinstance(val, ast.Call) and val.args:
                flags = re.IGNORECASE if "IGNORECASE" in ast.dump(val) else 0
                found[name] = re.compile(ast.literal_eval(val.args[0]), flags)
    missing = {"SCHOOL_BUS_MODULES", "SCHOOL_BUS_RE", "SCHOOL_BUS_EXCLUDE_RE"} - found.keys()
    if missing:
        raise RuntimeError(f"jobs: kannapolis-jobs run.py no longer defines {', '.join(sorted(missing))}")
    return found["SCHOOL_BUS_MODULES"], found["SCHOOL_BUS_RE"], found["SCHOOL_BUS_EXCLUDE_RE"]


def school_bus(employers: list[dict]) -> dict:
    """The School Bus Drivers widget: --school-bus run over the districts' openings already harvested."""
    modules, keep, drop = school_bus_rules()
    by_slug = {e["slug"]: e for e in employers}
    out = []
    for slug in modules:
        e = by_slug.get(slug)
        if not e:
            continue
        jobs = sorted((j for j in e["jobs"] if keep.search(j["title"]) and not drop.search(j["title"])), key=lambda j: j["title"].lower())
        out.append({"slug": slug, "name": e["name"], "short": e.get("short") or e["name"], "careers": e.get("careers"),
                    "fetched": e.get("fetched"), "error": bool(e.get("error")), "jobs": [{k: j[k] for k in ("title", "location", "url", "part_time")} for j in jobs]})
    log(f"jobs: school bus: {', '.join(f'{d['name']} {len(d['jobs'])}' for d in out)}")
    return {"districts": out, "filter": "--school-bus"}


def job_key(j: dict) -> str:
    return j.get("url") or f"{j['title'].lower()}|{j.get('location', '').lower()}"


def stamp(jobs: list[dict], old_jobs: list[dict], today: str, baseline: bool) -> None:
    """first_seen for each opening: kept from last time, today if it's new, None for the first run's baseline."""
    before = {job_key(j): j.get("first_seen") for j in old_jobs}
    for j in jobs:
        k = job_key(j)
        j["first_seen"] = before[k] if k in before else (None if baseline else today)


# An employer's own careers page can say its job board is down (Dec. 22, 2026, from Lowes Foods' page: "Our
# careers site is temporarily unavailable. Please click here to complete a candidate interest form"). When a read fails,
# that page (the employer's `notice_page`) is read for such a notice; the sentence is kept word for word, with its link.
NOTICE = re.compile(r"(?is)([^<>.]*careers? (?:site|page|portal) is (?:temporarily |currently )?(?:unavailable|down|offline)[^<>]*?\.)(.{0,600})")


def site_notice(emp: dict) -> dict | None:
    if not emp.get("notice_page"):
        return None
    try:
        req = urllib.request.Request(emp["notice_page"], headers={"User-Agent": USER_AGENT})
        page = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    except Exception:  # noqa: BLE001  no notice to read: the failure is shown as usual
        return None
    m = NOTICE.search(page)
    if not m:
        return None
    flat = lambda x: re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", x))).strip()
    rest = m.group(2)
    link = re.search(r'href="([^"]+)"[^>]*>(.*?)</a>', rest, re.S)
    tail = flat(re.split(r"</p>|</div>", rest, maxsplit=1)[0])
    text = re.sub(r"\s+([.,])", r"\1", f"{flat(m.group(1))} {tail}").strip()
    return {"text": text, "url": html.unescape(link.group(1)) if link else emp["notice_page"], "link_text": flat(link.group(2)) if link else None,
            "page": emp["notice_page"]}


def main(only: list[str] | None = None, daily: bool = False) -> None:
    if not (KJ / "scrapers" / "base.py").exists():
        raise SystemExit(f"jobs: no kannapolis-jobs checkout at {KJ} (git clone https://github.com/bradspry/kannapolis-jobs {KJ})")
    sys.path.insert(0, str(KJ))
    info = json.loads((MANUAL / "jobs.json").read_text())
    prev_file = OUT / "jobs.json"
    prev_all = json.loads(prev_file.read_text()) if prev_file.exists() else {}
    prev = {e["slug"]: e for e in prev_all.get("employers", [])}
    today = dt.date.today().isoformat()
    tracking_since = prev_all.get("tracking_since") or today  # the first run with first_seen dates is the baseline
    out, failed = [], []
    for emp in info["employers"]:
        slug = emp["slug"]
        if emp.get("paused"):  # can't be read honestly (data/manual/jobs.json says why): not requested, no widget
            log(f"jobs: {emp['name']} paused ({emp['paused']}); skipped")
            continue
        if (only and slug not in only) or (daily and emp.get("weekly")):
            if slug in prev:
                out.append({**emp, **{k: prev[slug][k] for k in ("jobs", "fetched", "error", "last_good") if k in prev[slug]}})
            continue
        t0 = time.time()
        # the last good count, remembered through a week of failed reads after its old openings are dropped (Dec. 30, 2026:
        # RCCC moved its job board on Dec. 6; once its 10 old openings were dropped, "0, 0 last time" looked normal)
        had = len(prev.get(slug, {}).get("jobs", [])) or prev.get(slug, {}).get("last_good", 0)

        def read():
            jobs = harvest(emp["scraper"])
            if not jobs and had >= 3:  # a sudden zero is a scraper that read the page wrong (Dec 2, 2026: KCS on GitHub's servers), not every job filled
                raise RuntimeError(f"0 openings found, {had} last time: keeping the last list")
            return jobs
        try:
            try:
                jobs = read()
            except Exception as e:  # noqa: BLE001 — a slow moment at the site (Dec. 15, 2026: City and County timed out): once more after a pause
                log(f"jobs: {emp['name']}: {type(e).__name__}: {str(e)[:120]}; trying once more in 30 s")
                time.sleep(30)
                jobs = read()
            # An employer harvested for the first time since tracking began is its own baseline too.
            stamp(jobs, prev.get(slug, {}).get("jobs", []), today, baseline=tracking_since == today or slug not in prev)
            out.append({**emp, "jobs": jobs, "fetched": today})
            log(f"jobs: {emp['name']}: {len(jobs)} openings ({time.time() - t0:.0f}s)")
        except Exception as e:  # noqa: BLE001 — one employer's site changing mustn't stop the rest
            failed.append(slug)
            old = prev.get(slug, {})
            # A week of failed reads: its old openings are dropped rather than shown as current (Dec. 8, 2026); the
            # widget then links the careers site, and the next good read brings it back.
            age = (dt.date.fromisoformat(today) - dt.date.fromisoformat(old["fetched"])).days if old.get("fetched") else None
            fresh = age is not None and age <= STALE_DAYS
            keep = old.get("jobs", []) if fresh else []
            row = {**emp, "jobs": keep, "fetched": old.get("fetched"), "error": f"{type(e).__name__}: {e}"[:300]}
            if had:
                row["last_good"] = had  # so a sudden zero stays a failure after the old openings are dropped
            # the employer says its job board is down: say so, in its words, with its own way in; no old openings. If its page
            # can't be read this time (lowesfoods.com often times out), the notice from the last read stands.
            note = site_notice(emp) or old.get("notice")
            if note:
                row.update(jobs=[], notice=note)
                failed.pop()  # a known outage, by the employer's own word: not a harvester problem (Dec. 28, 2026: "quiet that daily alert")
                out.append(row)
                log(f"jobs: {emp['name']}: board down by its own notice (\"{note['text'][:120]}\"); last good read {old.get('fetched') or 'never'}")
                continue
            out.append(row)
            log(f"jobs: {emp['name']} FAILED ({type(e).__name__}: {str(e)[:160]}); "
                + (f"keeping results from {old['fetched']} ({len(keep)} openings)" if fresh else f"last good read {old.get('fetched') or 'never'}, over {STALE_DAYS} days ago: its openings are dropped, the careers site is linked"))
    for e in out:
        e.pop("scraper", None)
    total = sum(len(e["jobs"]) for e in out)
    log(f"jobs: {total} openings at {len(out)} employers" + (f"; failed: {', '.join(failed)}" if failed else ""))
    new = sum(1 for e in out for j in e["jobs"] if j.get("first_seen") == today)
    log(f"jobs: {new} new since the last harvest (tracking since {tracking_since})")
    write_json("jobs.json", {"repo": info["repo"], "sectors": info["sectors"], "tracking_since": tracking_since, "employers": out, "school_bus": school_bus(out)})
    if len(failed) > len(info["employers"]) // 2:
        raise SystemExit(f"jobs: {len(failed)} of {len(info['employers'])} employers failed")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--daily"]
    main(args or None, daily="--daily" in sys.argv[1:])
