"""Tell Brad when a scraper fails on the live site (Brad, Dec. 8, 2026): one standing GitHub issue, "Harvester problems".

Each workflow's last step runs this. It reads the problems the run's steps logged (etl/common.py collects any log line
saying a source couldn't be read or a step failed, into the file KDASH_PROBLEMS names) and:
  - keeps a table in the issue's body: each workflow's latest status, date and run;
  - on a failure, adds a dated comment listing what failed and why (GitHub emails it). A workflow that fails again the
    same day edits its comment rather than adding another, so a busy workflow doesn't flood the inbox;
  - when every workflow's latest run is clean, says so and closes the issue; the next failure reopens it.

The repository is public, so the values of the site's secrets are blanked out of every message before it's posted.
Needs GH_TOKEN (the workflow's own token, with `issues: write`) and the gh command, both on GitHub's runners.
"""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import subprocess
from zoneinfo import ZoneInfo

TITLE = "Harvester problems"
REPO = os.environ.get("GITHUB_REPOSITORY", "bradspry/kannapolis-dashboard")
SECRETS = ("GOOGLE_ALERTS_FEED", "DRIVENC_API_KEY", "EBAY_CLIENT_ID", "EBAY_CLIENT_SECRET", "FB_APP_TOKEN", "KDASH_CONTACT",
           "CENSUS_API_KEY", "GH_TOKEN", "GITHUB_TOKEN")
STATE_RE = re.compile(r"<!-- kdash-state (\{.*?\}) -->", re.S)
BOT_APP, BOT_USER = "app/github-actions", "github-actions[bot]"  # the workflow's token, as gh's issue list and GitHub's API name it


def gh(*args: str, data: str | None = None) -> str:
    return subprocess.run(["gh", *args], input=data, capture_output=True, text=True, check=True).stdout


def redact(text: str) -> str:
    for k in SECRETS:
        v = os.environ.get(k, "")
        if len(v) >= 6:
            text = text.replace(v, f"[{k}]")
    text = re.sub(r"(?i)([?&](?:key|token|api_key|apikey|access_token|sig|signature)=)[^&\s)\"']+", r"\1[redacted]", text)
    return text[:600]


def read_state(body: str) -> dict:
    """The status table's rows, from the issue body. A row not in the reporter's own shape is dropped, so a hand-edited or
    damaged table can't stop the reporting (every run would otherwise fail quietly before posting)."""
    m = STATE_RE.search(body)
    try:
        rows = json.loads(m.group(1)) if m else {}
    except ValueError:
        return {}
    if not isinstance(rows, dict):
        return {}
    return {k: v for k, v in rows.items() if isinstance(v, dict) and {"ok", "date", "run", "count"} <= v.keys()}


def main() -> None:
    # Refresh data and Refresh jobs run a short daily list and a weekly "everything" (KDASH_SCOPE): each keeps its own row, so a
    # clean daily run can't clear a weekly-only source's failure. A one-off list (run by hand) keeps a row only while it fails.
    workflow, scope = os.environ.get("GITHUB_WORKFLOW", "local"), " ".join(os.environ.get("KDASH_SCOPE", "").split())
    wf = f"{workflow}: {scope}" if scope else workflow
    run = f"{os.environ.get('GITHUB_SERVER_URL', 'https://github.com')}/{REPO}/actions/runs/{os.environ.get('GITHUB_RUN_ID', '')}"
    today = dt.datetime.now(ZoneInfo("America/New_York")).date().isoformat()
    path = os.environ.get("KDASH_PROBLEMS", "")
    problems = [redact(l.strip()) for l in open(path, encoding="utf-8")] if path and os.path.exists(path) else []
    problems = list(dict.fromkeys(p for p in problems if p))
    if os.environ.get("JOB_STATUS") == "failure" and not problems:
        problems = ["A step of this run failed before its scrapers could report (see the run's log)."]
    if os.environ.get("JOB_STATUS") == "cancelled" and not problems:  # superseded (Deploy) or stopped early: it checked nothing, so it clears nothing
        print(f"report: {wf} cancelled; status unchanged"); return

    # only the bot's own issue counts: the repository is public, so anyone can open an issue with this title
    found = json.loads(gh("issue", "list", "-R", REPO, "--state", "all", "--search", f'in:title "{TITLE}" author:{BOT_APP}', "--json", "number,title,state,body,author", "--limit", "5"))
    issue = next((i for i in found if i["title"] == TITLE and i["author"]["login"] == BOT_APP), None)
    state = read_state(issue["body"]) if issue else {}
    if scope:
        state.pop(workflow, None)  # the workflow's one row from before it reported by scope
    if problems or scope in ("", "everything", "daily"):
        state[wf] = {"ok": not problems, "date": today, "run": run, "count": len(problems)}
    else:
        state.pop(wf, None)
    def status(v: dict) -> str:
        return "✅ clean" if v["ok"] else f"❌ {v['count']} problem{'s' if v['count'] != 1 else ''}"
    rows = "\n".join(f"| {k} | {status(v)} | {v['date']} | [run]({v['run']}) |" for k, v in sorted(state.items()))
    body = ("The dashboard's harvesters report here (etl/report_problems.py). Each workflow's latest run:\n\n"
            "| Workflow | Latest | Date | |\n|---|---|---|---|\n" + rows +
            "\n\nA failure adds a comment (one per workflow per day). When every workflow is clean, this closes itself."
            f"\n\n<!-- kdash-state {json.dumps(state)} -->")
    all_ok = all(v["ok"] for v in state.values())

    if not issue:
        if not problems:
            print(f"report: {wf} clean; no issue open"); return
        num = int(gh("issue", "create", "-R", REPO, "--title", TITLE, "--body-file", "-", data=body).rstrip().rsplit("/", 1)[-1])
    else:
        num = issue["number"]
        gh("issue", "edit", str(num), "-R", REPO, "--body-file", "-", data=body)
        if problems and issue["state"] == "CLOSED":
            gh("issue", "reopen", str(num), "-R", REPO)

    if problems:
        marker = f"<!-- kdash:{wf}:{today} -->"
        text = (f"**{wf}**, {today}: {len(problems)} problem{'s' if len(problems) != 1 else ''} ([run]({run}))\n\n"
                + "\n".join(f"- `{p}`" for p in problems) + f"\n\n{marker}")
        # only the comments touched since midnight here: GitHub lists the oldest first, and past 100 the day's comment is off the page
        since = dt.datetime.combine(dt.date.fromisoformat(today), dt.time(), ZoneInfo("America/New_York")).astimezone(dt.timezone.utc)
        comments = json.loads(gh("api", f"repos/{REPO}/issues/{num}/comments?per_page=100&since={since:%Y-%m-%dT%H:%M:%SZ}"))
        mine = next((c for c in comments if marker in c["body"] and c["user"]["login"] == BOT_USER), None)  # not someone else's copy of the marker
        if mine:
            gh("api", "-X", "PATCH", f"repos/{REPO}/issues/comments/{mine['id']}", "-f", f"body={text}")
        else:
            gh("issue", "comment", str(num), "-R", REPO, "--body-file", "-", data=text)
        print(f"report: {wf}: {len(problems)} problems posted to issue #{num}")
    elif all_ok and issue and issue["state"] == "OPEN":
        gh("issue", "comment", str(num), "-R", REPO, "--body", f"All clear: every workflow's latest run is clean ({wf}, {today}). Closing.")
        gh("issue", "close", str(num), "-R", REPO)
        print(f"report: all clean; closed issue #{num}")
    else:
        print(f"report: {wf} clean")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # noqa: BLE001 - reporting must never fail the data run
        print(f"report: couldn't post to GitHub ({type(e).__name__}: {e})")
