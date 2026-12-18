#!/usr/bin/env python3
"""Asks GitHub to refresh the site on time. GitHub runs its own schedules hours late (Dec 2026: the every-15-minutes
deploy ran 5 to 19 hours apart), but starts a run promptly when asked. Run this every 30 minutes; it looks at when each
workflow last ran and starts only the ones that are due, so missed turns (a sleeping computer), pushes and GitHub's own
schedules never double up. The work itself happens on GitHub: nothing is fetched or built here.

One file, Python 3.8+, no packages. It runs on Brad's server (Amazon Linux, systemd; since Dec. 3, 2026):
  1. Copy this file to ~/kdash/ there, and kdash-refresh.service and kdash-refresh.timer to /etc/systemd/system/.
  2. Make a fine-grained GitHub token: only the kannapolis-dashboard repository, Actions: read and write.
     Put it in ~/.config/kdash/github_token and `chmod 600` that file. When it expires, replace it the same way.
  3. sudo systemctl daemon-reload && sudo systemctl enable --now kdash-refresh.timer
  Log: journalctl -u kdash-refresh. After changing this file, copy it to the server again.
If the server is ever down, mac/com.kannapolistalk.refresh.plist (launchd) runs the same file on a Mac, signed in
through the `gh` command.
`--dry-run` says what's due without starting anything. (Gas prices are separate: gas_prices.py.)"""
import datetime as dt
import json
import os
import pathlib
import subprocess
import sys
import time
import urllib.error
import urllib.request

API = "https://api.github.com/repos/bradspry/kannapolis-dashboard/actions/workflows"
# (workflow, start it when the last run is at least this many minutes old, its inputs)
JOBS = [
    ("refresh-news.yml", 25, {}),                           # every 30 minutes (Brad, Dec. 15, 2026; was 2 hours); finishing it also rebuilds the site
    ("refresh-jobs.yml", 25 * 60, {"employers": "--daily"}),  # daily, if GitHub's own run didn't; never the weekly-only employers
    ("deploy.yml", 25, {}),                                 # every 30 minutes: traffic incidents, eBay listings
]

# Refresh data, by the clock (UTC): everything, Mondays from 09:00 (4 a.m. Eastern, 5 in summer), or by Tuesday night if the
# server was down; and the daily steps, every day from 10:30 unless everything ran that morning. Each once. The runs are told
# apart by name (refresh-data.yml's run-name).
DATA, EVERYTHING, DAILY = "refresh-data.yml", "Refresh data: everything", "Refresh data: daily"


def due(now):
    """What the clock calls for now: (the name to start, its steps, the names that already cover it, since when)."""
    nine = now.replace(hour=9, minute=0, second=0, microsecond=0)
    nine -= dt.timedelta(days=now < nine)
    monday = nine - dt.timedelta(days=nine.weekday())
    if now < monday + dt.timedelta(days=1, hours=15):
        yield EVERYTHING, "", (EVERYTHING,), monday
    if now >= nine + dt.timedelta(minutes=90):
        yield DAILY, "daily", (EVERYTHING, DAILY), nine


def data(tok: str, now, dry: bool) -> bool:
    """True when this tick starts (or would start) a refresh that includes all the news steps."""
    for name, steps, covers, since in due(now):
        runs = call(tok, f"{DATA}/runs?per_page=50&created=%3E%3D{since:%Y-%m-%dT%H:%M:%SZ}")["workflow_runs"]
        if any(r["display_title"] in covers and r["conclusion"] != "cancelled" for r in runs):
            if dry:
                say(f"{name}: already started")
            continue
        if not dry:
            call(tok, f"{DATA}/dispatches", {"ref": "main", "inputs": {"steps": steps} if steps else {}})
        say(f"{name}: {'due' if dry else 'started'}")
        return True
    return False


def token() -> str:
    t = os.environ.get("KDASH_GITHUB_TOKEN", "").strip()
    f = pathlib.Path.home() / ".config" / "kdash" / "github_token"
    if not t and f.exists():
        t = f.read_text().strip()
    if not t:
        t = subprocess.run(["gh", "auth", "token"], capture_output=True, text=True, check=True).stdout.strip()
    return t


def call(tok: str, path: str, body=None):
    req = urllib.request.Request(f"{API}/{path}", data=json.dumps(body).encode() if body is not None else None, headers={
        "Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json", "User-Agent": "refresh-timer", "Content-Type": "application/json"})
    for attempt in range(5):  # just after a computer wakes, the network may take a minute or two
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                raw = r.read()
                return json.loads(raw) if raw else None
        except urllib.error.HTTPError:
            raise
        except OSError:
            if attempt == 4:
                raise
            time.sleep(30)


def say(msg: str) -> None:
    print(f"{dt.datetime.now():%Y-%m-%d %H:%M} {msg}", flush=True)


def periodic(now, read_runs, start, dry=False, covers_news=False) -> int:
    """Check the interval jobs using only the supplied workflow history and dispatch callbacks."""
    bad = 0
    # The news threshold is shorter than the timer interval. A successful news dispatch
    # must not skip the jobs check forever. Skip only the immediate, redundant build.
    news_started = False
    for wf, minutes, inputs in JOBS:
        if (wf == "refresh-news.yml" and covers_news) or (wf == "deploy.yml" and news_started):
            continue
        try:
            runs = [r for r in read_runs(wf) if r["conclusion"] != "cancelled"]
            age = (now - dt.datetime.fromisoformat(runs[0]["created_at"].replace("Z", "+00:00"))).total_seconds() / 60 if runs else 1e9
            busy = any(r["status"] != "completed" for r in runs)
            if busy or age < minutes:
                if dry:
                    say(f"{wf}: {'running now' if busy else f'last ran {age:.0f} min ago, not due'}")
                continue
            if not dry:
                start(wf, inputs)
            say(f"{wf}: last ran {age:.0f} min ago, {'due' if dry else 'started'}")
            if wf == "refresh-news.yml":
                news_started = True  # workflow_run rebuilds the site on completion
        except (OSError, KeyError, ValueError) as e:  # HTTPError and URLError are OSErrors
            bad = 1
            say(f"{wf}: {type(e).__name__}: {e}")
    return bad


def main() -> int:
    dry, bad, now = "--dry-run" in sys.argv[1:], 0, dt.datetime.now(dt.timezone.utc)
    try:
        tok = token()
    except (OSError, subprocess.CalledProcessError) as e:
        say(f"no GitHub token ({type(e).__name__})")
        return 1
    covers_news = False
    try:
        covers_news = data(tok, now, dry)
    except (OSError, KeyError, ValueError) as e:
        bad = 1
        say(f"{DATA}: {type(e).__name__}: {e}")
    return max(bad, periodic(now, lambda wf: call(tok, f"{wf}/runs?per_page=10")["workflow_runs"],
                             lambda wf, inputs: call(tok, f"{wf}/dispatches", {"ref": "main", "inputs": inputs}),
                             dry, covers_news))


if __name__ == "__main__":
    sys.exit(main())
