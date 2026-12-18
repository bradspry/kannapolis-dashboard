"""Events in Kannapolis from Explore Cabarrus, the county's visitors bureau (explorecabarrus.com; robots.txt allows
everything): for Upcoming Events (build_events.py merges them with the City's calendar; Brad, Dec. 5, 2026) and, those
at Atrium Health Ballpark, for the Cannon Ballers widget (the team posts its non-game events only on social media). Its events sitemap gives every event page with the date it
last changed; only pages new or changed in the last 120 days are read (a second apart), and a page already read is read
again only when it changes, so a normal day is a few requests. Each page gives the date, title, venue, admission, time
and description as text, and its venue's address; those in Kannapolis are kept, from yesterday on. Writes
explore.json (Kannapolis) and ballpark.json (Atrium Health Ballpark)."""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.request

from common import OUT, USER_AGENT, log, write_json

SITE = "https://www.explorecabarrus.com"
SITEMAPS = ["/events-sitemap.xml", "/events-sitemap2.xml"]
VENUE = "Atrium Health Ballpark"
MONTHS = {m: i + 1 for i, m in enumerate(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"])}


def get(path: str, retries: int = 3) -> str:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            req = urllib.request.Request(path if path.startswith("http") else SITE + path, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            if getattr(e, "code", None) == 404:
                raise  # not there: trying again won't help
            last = e
    raise RuntimeError(f"{path} after {retries} tries: {last}")


def lines(page: str) -> list[str]:
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", t))
    return [x.strip() for x in t.split("\n") if x.strip() and x.strip() != "​"]


def day(s: str) -> dt.date | None:
    m = re.match(r"([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}),? (\d{4})", s)
    return dt.date(int(m[3]), MONTHS[m[1]], int(m[2])) if m and m[1] in MONTHS else None


def clock(s: str) -> str | None:
    m = re.match(r"(\d{1,2})(?::(\d\d))?\s*([ap])m", s.strip(), re.I)
    return f"{int(m[1]) % 12 + (12 if m[3].lower() == 'p' else 0):02d}:{m[2] or '00'}" if m else None


def event(url: str, page: str) -> dict | None:
    """The event block: '<date>' (or '<date> - <date>'), the title, the venue and its address, Admission, the
    description, Time, 'Visit Website'. None when the page isn't laid out that way."""
    L = lines(page)
    title = html.unescape((re.search(r"<h1[^>]*>(.*?)</h1>", page, re.S) or [None, ""])[1])
    title = re.sub(r"<[^>]+>|\s+", " ", title).strip()
    at = [i for i, x in enumerate(L) if title and x == title]
    if not at:
        return None
    i = at[-1]
    dates = re.findall(r"[A-Z][a-z]{2,8}\.? \d{1,2},? \d{4}", " ".join(L[max(0, i - 2):i]))
    start = day(dates[0]) if dates else None
    if not start:
        return None
    end = day(dates[-1]) if len(dates) > 1 else start
    venue = L[i + 1] if i + 1 < len(L) else ""
    rest = L[i + 2:i + 60]
    addr = rest[:next((k for k, x in enumerate(rest) if x in ("Admission", "Time")), 8)]  # "1", "Cannon Baller Way", "Kannapolis", ",", "North Carolina", "28081"
    adm = rest[rest.index("Admission") + 1] if "Admission" in rest else None
    k = rest.index("Time") if "Time" in rest else len(rest)
    a = rest.index("Admission") + 2 if "Admission" in rest else 0
    about = " ".join(rest[a:k])  # a link inside a sentence splits it into lines: "at", "Atrium Health Ballpark", "!"
    tm = rest[k + 1] if k + 1 < len(rest) else ""
    t0, t1 = (tm.split("-") + [""])[:2] if "-" in tm else (tm, "")
    site = re.search(r'href="([^"]+)"[^>]*>\s*Visit Website', page)
    return {"title": title, "url": url, "start": start.isoformat(), "end": end.isoformat(), "venue": venue,
            "address": re.sub(r"\s+,", ",", " ".join(addr)).strip() or None, "kannapolis": "Kannapolis" in addr or "Kannapolis" in venue,
            "from": clock(t0), "to": clock(t1), "admission": adm, "about": re.sub(r"\s+([!.,])", r"\1", about)[:600] or None,
            "website": html.unescape(site[1]) if site and "explorecabarrus.com" not in site[1] else None}


def main() -> None:
    path = OUT / "explore.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    checked: dict = old.get("checked", {})  # url -> [lastmod, in Kannapolis?]
    kept = {e["url"]: e for e in old.get("events", [])}
    today = dt.date.today()
    since = (today - dt.timedelta(days=120)).isoformat()
    pages, unread = [], False
    for sm in SITEMAPS:
        try:
            pages += re.findall(r"<loc>(.*?)</loc>\s*<lastmod>(.*?)</lastmod>", get(sm))
        except Exception as e:  # noqa: BLE001
            if getattr(e, "code", None) == 404 and sm != SITEMAPS[0]:
                continue  # the second sitemap may not exist
            log(f"explore: couldn't read {sm} ({e})")
            unread = True
    if not pages:
        raise RuntimeError("no event pages in Explore Cabarrus' sitemaps")
    todo = [(u, m) for u, m in pages if m[:10] >= since and checked.get(u, [None])[0] != m]
    for n, (u, m) in enumerate(todo):
        if n:
            time.sleep(1)
        try:
            e = event(u, get(u))
        except Exception as ex:  # noqa: BLE001 - try that page again tomorrow
            log(f"explore: {u}: {ex}")
            continue
        here = bool(e and e["kannapolis"])
        checked[u] = [m, here]
        if here:
            kept[u] = e
        else:
            kept.pop(u, None)
    events = sorted((e for e in kept.values() if e["end"] >= (today - dt.timedelta(days=1)).isoformat()), key=lambda e: (e["start"], e["from"] or ""))
    if not unread:  # a sitemap that couldn't be read still has its pages: keep what's known of them
        checked = {u: v for u, v in checked.items() if any(u == p for p, _ in pages)}
    park = [e for e in events if VENUE.lower() in e["venue"].lower()]
    log(f"explore: {len(todo)} event pages read; {len(events)} upcoming in Kannapolis, {len(park)} at {VENUE}: " + "; ".join(f"{e['start']} {e['title']}" for e in park[:6]))
    write_json("explore.json", {"source": f"{SITE}/events/", "events": events, "checked": checked})
    write_json("ballpark.json", {"source": f"{SITE}/events/", "venue": VENUE, "events": park})


if __name__ == "__main__":
    main()
