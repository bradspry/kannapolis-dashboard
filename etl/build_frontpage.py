"""The News tab's front page: one list of stories from every news widget, with the same story from several
newsrooms merged into one (its sources all credited).

Reads the other steps' output (compass.json, alerts.json, news.json), so it runs after them. Merging uses
build_alerts' headline matching. Each story keeps who published it, its first source's headline, summary and
picture, and simple facts the page ranks by (site/js/sections/frontpage.js): dates, how many newsrooms, original
reporting, about Kannapolis, a picture, a column, a topic. No story text is written here: headlines and summaries
are the newsrooms' own.
"""
from __future__ import annotations

import json
import re

from build_alerts import same_story
from common import OUT, log, write_json

TOPICS = [  # first match wins; the page shows it as the story's section label
    ("Public Safety", r"\b(police|deput\w*|sheriff|stabb\w*|shoot\w*|shot|fire marshal|house fire|fire\b|crash\w*|wanted|suspect|arrest\w*|killed|dies|death)"),
    ("City Hall", r"\b(council|mayor|city manager|rezoning|zoning|bond|referendum|commission\w*|election|budget|attorney|ordinance|director|retire\w*|promot\w*)"),
    ("Schools", r"\b(school\w*|student\w*|principal|teacher\w*|elementary|high school|tutor\w*)"),
    ("Business", r"\b(industrial|business\w*|restaurant\w*|opens|acquir\w*|pays \$|investment|company|bakery|burrito\w*|store)"),
    ("Holidays", r"\b(christmas|holiday\w*|parade|lights|tree lighting|thanksgiving)"),
    ("Getting Around", r"\b(road\w*|highway|bridge|traffic|ncdot|transit|close\w* overnight)"),
    ("Community", r"\b(honor\w*|celebrat\w*|foundation|nonprofit\w*|award\w*|volunteer\w*|choir|church|veteran\w*|long leaf)"),
]
SERVICE = re.compile(r"\b(closed|closure|closing|delay\w*|holiday schedule|boil|outage|water|road|street|trash|recycling|weather)\b", re.I)
COLUMN = re.compile(r"^(Friday Five)\b", re.I)


def topic(text: str) -> str | None:
    return next((name for name, pat in TOPICS if re.search(pat, text, re.I)), None)


def main() -> None:
    def load(name):
        p = OUT / name
        return json.loads(p.read_text()) if p.exists() else {}
    compass, alerts, city = load("compass.json"), load("alerts.json"), load("news.json")
    stories: list[dict] = []

    def add(item: dict, sources: list[dict]) -> None:
        match = next((s for s in stories if same_story(s, {**item, "links": sources})), None)
        if match:
            have = {x["outlet"] for x in match["links"]}
            match["links"] += [x for x in sources if x["outlet"] not in have]
            match["date"] = min(match["date"], item["date"])
            match["updated"] = max(match["updated"], item["date"])
            match["kinds"] = sorted(set(match["kinds"]) | set(item["kinds"]))
            match["service"] = match["service"] or item["service"]
            match["dek"] = match["dek"] or item["dek"]
            if not match.get("image") and item.get("image"):
                match.update(image=item["image"], focus=item.get("focus"), image_from=item.get("image_from"))
            return
        stories.append({**item, "links": sources, "updated": item["date"]})

    # Original reporting first: its headline, summary, picture and byline lead a merged story.
    for p in compass.get("posts", []):
        add({"title": p["title"], "date": p["date"], "dek": p.get("subtitle") or "", "image": p.get("image"), "focus": p.get("focus"), "byline": p.get("byline"),
             "kinds": ["reporting"], "kannapolis": bool(p.get("kannapolis")), "column": p.get("column") or bool(COLUMN.match(p["title"])), "service": False},
            [{"outlet": compass.get("name", "The Cabarrus Compass"), "url": p["url"], "title": p["title"], "widget": "compass"}])
    for s in alerts.get("stories", []):
        add({"title": s["title"], "date": s["date"], "dek": s.get("excerpt") or "", "image": s.get("image"), "focus": s.get("focus"), "image_from": s.get("image_from"), "byline": None,
             "kinds": ["press"], "kannapolis": True, "column": False, "service": False},
            [{**l, "widget": "alerts"} for l in s["links"]])
    for n in city.get("items", []):
        add({"title": n["title"], "date": n["date"], "dek": n.get("snippet") or "", "image": None, "byline": None,
             "kinds": ["city"], "kannapolis": True, "column": False, "service": bool(SERVICE.search(n["title"]))},
            [{"outlet": "City of Kannapolis", "url": n["url"], "title": n["title"], "widget": "news"}])
    for i, s in enumerate(stories):
        s["id"] = f"s{i}"
        s["topic"] = topic(f"{s['title']} {s['dek'][:160]}")
    stories.sort(key=lambda s: s["updated"], reverse=True)
    merged = sum(len(s["links"]) > 1 for s in stories)
    log(f"frontpage: {len(stories)} stories ({merged} told by more than one newsroom)")
    write_json("frontpage.json", {"stories": stories})


if __name__ == "__main__":
    main()
