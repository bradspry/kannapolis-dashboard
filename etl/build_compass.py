"""The Cabarrus Compass: Chris Miller's local news site for Cabarrus County, from its RSS feed.

Adapted from kspider (kspider/sources/cabarruscompass.py), which read the same feed with feedparser; the feed is
plain RSS 2.0, so this uses only the standard library. The feed carries the 20 newest posts; earlier ones are kept
from the last run for 90 days (kspider's window), so the list doesn't shrink between busy and quiet weeks.
Each post: headline, subtitle (the feed's description), byline, date, link and its picture (as a small thumbnail).
"""
from __future__ import annotations

import datetime as dt
import email.utils
import html
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

from common import MANUAL, OUT, USER_AGENT, Thumbs, face_crop, face_focus, log, write_json

DAYS = 90
NS = {"dc": "http://purl.org/dc/elements/1.1/", "content": "http://purl.org/rss/1.0/modules/content/"}
ET_ZONE = ZoneInfo("America/New_York")


def fetch(url: str, retries: int = 3) -> bytes:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"couldn't read {url}: {last}")


def text(s: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s or ""))).strip()


def parse(xml: bytes) -> list[dict]:
    posts = []
    channel = ET.fromstring(xml).find("channel")
    if channel is None:
        raise ValueError("no RSS channel")
    items = channel.findall("item")
    for it in items:
        title, url = text(it.findtext("title")), (it.findtext("link") or "").strip()
        if not title or not url:
            continue
        try:
            when = email.utils.parsedate_to_datetime(it.findtext("pubDate") or "")
            if when.tzinfo is None:  # RSS -0000 is UTC, not the build machine's timezone
                when = when.replace(tzinfo=dt.timezone.utc)
            when = when.astimezone(dt.timezone.utc)
            day = when.astimezone(ET_ZONE).date().isoformat()
        except (ValueError, OverflowError):
            continue
        enc = it.find("enclosure")
        image = enc.get("url") if enc is not None and (enc.get("type") or "").startswith("image") else None
        body = text(it.findtext("content:encoded", namespaces=NS))
        posts.append((when, {
            "title": title,
            "url": url,
            "date": day,
            "source_time": int(when.timestamp()),
            "subtitle": text(it.findtext("description")),
            "byline": text(it.findtext("dc:creator", namespaces=NS)),
            "image": (image or "").strip() or None,
            # Kannapolis in the headline, subtitle or story: the widget can show just those
            "kannapolis": bool(re.search(r"\bKannapolis\b", f"{it.findtext('title')} {it.findtext('description')} {body}", re.I)),
        }))
    if len(items) != len(posts):
        log(f"compass: couldn't read {len(items) - len(posts)} of {len(items)} feed entries")
    # Newest copy first. With equal timestamps use the most complete copy,
    # then a stable tie-break, so feed order never decides the saved fields.
    def rank(pair):
        when, p = pair
        details = (p["subtitle"], p["byline"], p["image"] or "")
        return when, p["url"], sum(map(bool, details)), p["title"], details, p["kannapolis"]
    return [p for _, p in sorted(posts, key=rank, reverse=True)]


def saved_posts(data: dict) -> list[dict]:
    """Salvage in-window candidates one at a time. A bad row must not claim a URL."""
    if not isinstance(data, dict) or not isinstance(data.get("posts"), list):
        raise ValueError("expected a Compass posts list")
    rows = []
    for p in data["posts"]:
        if not isinstance(p, dict) or not all(isinstance(p.get(k), str) and p[k].strip() for k in ("url", "title", "date")):
            continue
        try:
            if dt.datetime.fromisoformat(p["date"]).date().isoformat() != p["date"]:
                continue
        except ValueError:
            continue
        # Only use a sub-day ordering key consistent with this post's local
        # publication day. Otherwise apply the existing date-only fallback.
        stamp = p.get("source_time")
        if "source_time" in p:
            try:
                exact = type(stamp) is int and dt.datetime.fromtimestamp(stamp, ET_ZONE).date().isoformat() == p["date"]
            except (OSError, ValueError, OverflowError):
                exact = False
            if not exact:
                p.pop("source_time")
        for key in ("subtitle", "byline"):
            if not isinstance(p.get(key), str):
                p[key] = ""
        if not isinstance(p.get("kannapolis"), bool):
            p["kannapolis"] = bool(re.search(r"\bKannapolis\b", f"{p['title']} {p['subtitle']}", re.I))
        if not isinstance(p.get("image"), str):
            p["image"] = None
        rows.append(p)
    if len(rows) != len(data["posts"]):
        log(f"compass: couldn't read {len(data['posts']) - len(rows)} of {len(data['posts'])} saved posts")
    return rows


def main() -> None:
    info = json.loads((MANUAL / "compass.json").read_text())
    prev = OUT / "compass.json"
    old = saved_posts(json.loads(prev.read_text())) if prev.exists() else []
    try:
        new = parse(fetch(info["feed"]))
    except Exception as e:  # keep the last list
        log(f"compass: couldn't read the feed ({e}); keeping the last {len(old)} posts")
        new = []
    if not new and not old:
        raise RuntimeError("no Cabarrus Compass posts")
    cutoff = (dt.datetime.now(ET_ZONE).date() - dt.timedelta(days=DAYS)).isoformat()
    hidden = {h["url"] for h in info.get("hide", [])}

    def order(post):
        # Older saved posts have only the local day. Leave their original
        # within-day order alone until the feed supplies an exact time.
        stamp = post.get("source_time")
        if type(stamp) is not int:
            return post["date"], -1, ""
        return post["date"], stamp, post["url"]

    # A partial or replayed feed isn't necessarily newer than the archive.
    # New rows come first so equal publication times still allow corrections.
    chosen = {}
    for p in new + old:
        url = p["url"]
        if url in hidden or p["date"] < cutoff:
            continue
        if url not in chosen or order(p) > order(chosen[url]):
            chosen[url] = p
    posts = sorted(chosen.values(), key=order, reverse=True)
    th = Thumbs("compass", width=480)
    focus = {p["image"]: p["focus"] for p in old if p.get("image") and p.get("focus")}  # found on an earlier run (no face: look again; it is quick)
    for p in posts:
        p["image"] = th.get(p.get("image"))
        if p["image"] and p["image"].startswith("thumbs/"):  # where the faces are, for cropping (common.face_focus)
            p["focus"] = focus[p["image"]] if p["image"] in focus else face_focus(OUT / p["image"])
        # A column (Friday Five): its columnist's name, and a headshot cut from the column's picture.
        col = next((c for c in info.get("columns", []) if re.search(c["match"], p["title"])), None)
        if col and p["image"] and p["image"].startswith("thumbs/"):
            mug = p["image"].replace("thumbs/compass-", "thumbs/compass-mug-")
            if (OUT / mug).exists() or face_crop(OUT / p["image"], OUT / mug):
                th.used.add(mug.split("/", 1)[1])
                p["column"] = {"name": col["name"], "columnist": col["columnist"], "photo": mug}
            else:
                p["column"] = {"name": col["name"], "columnist": col["columnist"]}
    th.prune()
    log(f"compass: {len(new)} posts in the feed, {len(posts)} kept ({sum(p['kannapolis'] for p in posts)} mention Kannapolis)")
    write_json("compass.json", {**{k: v for k, v in info.items() if k != "hide"}, "posts": posts})


if __name__ == "__main__":
    main()
