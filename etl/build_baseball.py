"""Kannapolis Cannon Ballers 2027 schedule, machine-parsed from the team's printed schedule (an image PDF), and the
team's news.

Checks: 132 games, 66 home / 66 away, one game per day, all inside the 2027 season,
and every home game has a start time.

News (Brad, Dec. 9, 2026): the team's official news feed on MiLB.com (RSS), read with the dashboard's own User-Agent
(MiLB's robots.txt doesn't bar it). Kept: items the team posted or that name it, the 6 newest game recaps and up to 8 announcements and features, newest first (the feed
also carries others' statements, like a Coastal Plain League notice about Mooresville's Moor Park). Each keeps its headline,
one-line summary, date, byline, link and photo (a small thumbnail); game recaps are marked, so the window can tell
them from announcements. If the feed can't be read, the last copy is kept."""
from __future__ import annotations

import csv
import datetime as dt
import email.utils
import html
import json
import re
import urllib.request
import xml.etree.ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json

NEWS_FEED = "https://www.milb.com/kannapolis/feeds/news/rss.xml"
NEWS_RECAPS, NEWS_OTHER = 6, 8  # the newest game recaps, and every announcement or feature (up to 8)
DC = "{http://purl.org/dc/elements/1.1/}"
RECAP = re.compile(r"\b(wins?|loss(es)?|defeat\w*|victory|shut ?out|falls?|fell|sweep\w*|series|walk-?off|rout\w*|"
                   r"beat\w*|tops?|edges?|rall(y|ies)|homers?|runs?|innings?)\b", re.I)
NOT_RECAP = re.compile(r"\b(announce\w*|schedule|statement|profile|journey|player of the week|coming)\b", re.I)
TEAM = re.compile(r"\b(Kannapolis|Cannon Ballers|Ballers)\b")


def _plain(s: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def news() -> list[dict] | None:
    """The team's newest news items, or None if the feed can't be read (the caller keeps the last copy)."""
    try:
        req = urllib.request.Request(NEWS_FEED, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=30) as r:
            root = ET.fromstring(r.read())
    except Exception as e:  # noqa: BLE001
        log(f"baseball: couldn't read the team news feed ({e}); keeping the last copy")
        return None
    th = Thumbs("baseball", width=480)
    out = []
    for it in root.find("channel").findall("item"):
        title, summary = _plain(it.findtext("title")), _plain(it.findtext("description"))
        byline = _plain(it.findtext(DC + "creator"))
        if not title or not (TEAM.search(byline) or TEAM.search(f"{title} {summary}")):
            continue  # someone else's notice the team passed along
        pub = it.findtext("pubDate")
        img = it.find("image")
        out.append({
            "title": title, "summary": summary, "byline": byline, "url": (it.findtext("link") or "").strip(),
            "date": email.utils.parsedate_to_datetime(pub).date().isoformat() if pub else None,
            "recap": bool(RECAP.search(title)) and not NOT_RECAP.search(title),
            "image": th.get(img.get("href")) if img is not None and img.get("href") else None,
        })
    out.sort(key=lambda n: n["date"] or "", reverse=True)
    recaps = [n for n in out if n["recap"]][:NEWS_RECAPS]
    other = [n for n in out if not n["recap"]][:NEWS_OTHER]
    out = sorted(recaps + other, key=lambda n: n["date"] or "", reverse=True)
    th.prune()
    log(f"baseball: {len(out)} team news items ({sum(not n['recap'] for n in out)} not game recaps)")
    return out


def main() -> None:
    info = json.loads((MANUAL / "cannonballers.json").read_text())
    with (MANUAL / "cannonballers_2027.csv").open(newline="") as f:
        games = list(csv.DictReader(f))
    dates = [g["date"] for g in games]
    home = [g for g in games if g["home"] == "home"]
    problems = []
    if len(games) != 132: problems.append(f"{len(games)} games (expected 132)")
    if len(home) != 66: problems.append(f"{len(home)} home games (expected 66)")
    if len(set(dates)) != len(dates): problems.append("two games on one date")
    if any(g["opponent"] not in info["teams"] for g in games): problems.append("unknown opponent code")
    if any(not g["time"] for g in home): problems.append("home game without a time")
    if not all(dt.date(2027, 4, 1) <= dt.date.fromisoformat(d) <= dt.date(2027, 9, 30) for d in dates): problems.append("date outside the season")
    if problems:
        raise ValueError("Cannon Ballers schedule: " + "; ".join(problems))
    items = news()
    if items is None:
        prev = OUT / "baseball.json"
        items = json.loads(prev.read_text()).get("news", []) if prev.exists() else []
    write_json("baseball.json", {**info, "news_feed": NEWS_FEED, "news": items,
                                 "games": [{"date": g["date"], "home": g["home"] == "home", "opp": g["opponent"],
                                            "time": g["time"] or None, "note": g["note"] or None} for g in games]})


if __name__ == "__main__":
    main()
