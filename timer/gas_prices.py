#!/usr/bin/env python3
"""Gas prices from Brad's server, at 9:00 and noon (kdash-gas.timer). GasBuddy has refused GitHub's servers since Nov. 28,
2026 but answers this one. It runs the site's own etl/build_gas.py from a fresh copy of the repo, then hands the result to
the "Refresh gas" workflow, which checks it (etl/accept_gas.py), commits it and rebuilds the site. So the server needs only
refresh_timer.py's token (Actions: read and write), not write access to the code. If GasBuddy refuses, nothing is sent.

Setup, beside refresh_timer.py in ~/kdash (see its notes for the token):
  sudo dnf install python3.13 python3.13-pip; python3.13 -m venv ~/kdash/gas-venv; ~/kdash/gas-venv/bin/pip install py-gasbuddy==0.7.2
  kdash-gas.service and kdash-gas.timer to /etc/systemd/system/; sudo systemctl daemon-reload && sudo systemctl enable --now kdash-gas.timer
Log: journalctl -u kdash-gas. `--dry-run` reads the prices without sending them."""
import datetime as dt
import io
import json
import os
import pathlib
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.request

from refresh_timer import call, say, token

COPY = "https://codeload.github.com/bradspry/kannapolis-dashboard/tar.gz/refs/heads/main"
WF = "refresh-gas.yml"


def read_prices() -> str:
    with tempfile.TemporaryDirectory() as tmp:
        with urllib.request.urlopen(urllib.request.Request(COPY, headers={"User-Agent": "refresh-timer"}), timeout=120) as r:
            tar = tarfile.open(fileobj=io.BytesIO(r.read()))
        want = [m for m in tar.getmembers() if m.isfile() and (m.name.split("/", 1)[1].startswith(("etl/", "data/manual/")) or m.name.endswith("/data/generated/gas.json"))]
        tar.extractall(tmp, members=want, filter="data")
        root = next(pathlib.Path(tmp).iterdir())
        subprocess.run([sys.executable, "etl/run_all.py", "gas"], cwd=root, check=True, timeout=600, env={**os.environ, "TZ": "America/New_York"})
        return (root / "data" / "generated" / "gas.json").read_text()


def send(tok: str, prices: str) -> str:
    """Starts the workflow and waits for it: how it ended."""
    start = dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=5)
    call(tok, f"{WF}/dispatches", {"ref": "main", "inputs": {"prices": prices}})
    for _ in range(60):  # it may wait behind another data job
        time.sleep(15)
        runs = call(tok, f"{WF}/runs?event=workflow_dispatch&per_page=5")["workflow_runs"]
        mine = [r for r in runs if dt.datetime.fromisoformat(r["created_at"].replace("Z", "+00:00")) >= start]
        if mine and mine[-1]["status"] == "completed":
            return mine[-1]["conclusion"]
    return "still waiting after 15 minutes"


def main() -> int:
    prices = read_prices()
    grades = json.loads(prices)["grades"]
    if any(g["stale"] for g in grades.values()):
        say("GasBuddy refused or had no fresh prices; nothing sent")
        return 1
    found = "; ".join(f"{k} {len(g['stations'])} stations from ${g['stations'][0]['price']:.2f}" for k, g in grades.items())
    if "--dry-run" in sys.argv[1:]:
        say(f"{found}; not sent")
        return 0
    tok = token()
    for _ in range(2):  # GitHub cancels a waiting job when a newer one joins the line: send it once more
        end = send(tok, prices)
        say(f"{found}; {WF}: {end}")
        if end != "cancelled":
            break
    return 0 if end == "success" else 1


if __name__ == "__main__":
    sys.exit(main())
