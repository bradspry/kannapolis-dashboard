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
import io
import json
import re
import time
import urllib.request
import xml.etree.ElementTree as ET

from common import OUT, USER_AGENT, kannapolis_today, log, write_json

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
            if getattr(e, "code", None) in (404, 410):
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
    heading = re.search(r"<h1\b[^>]*>(.*?)</h1\s*>", page, re.I | re.S)
    if not heading:
        return None
    # A venue or the description may repeat the headline verbatim.
    # Anchor the block to its heading, not the last line matching the title.
    title = " ".join(lines(heading[1]))
    if not title:
        return None
    dates = re.findall(r"[A-Z][a-z]{2,8}\.? \d{1,2},? \d{4}", " ".join(lines(page[:heading.start()])[-2:]))
    start = day(dates[0]) if dates else None
    if not start:
        return None
    end = day(dates[-1]) if len(dates) > 1 else start
    tail = lines(page[heading.end():])
    venue = tail[0] if tail else ""
    rest = tail[1:59]
    stop = next((k for k, x in enumerate(rest) if x in ("Admission", "Time")), None)
    if not venue or venue in ("Admission", "Time", "Visit Website") or not stop:
        return None  # a venue alone or an unfinished block is not evidence of a move
    address = re.sub(r"\s+,", ",", " ".join(rest[:stop])).strip()
    # The municipality, not the venue or a street name, determines locality.
    # A tag around Kannapolis in "Kannapolis Highway, Concord" can split the
    # street into several lines, so compare the reconstructed address.
    local = bool(re.search(r"\bKannapolis(?:,?\s+(?:NC|North Carolina|28\d{3})\b|[,.]?$)", address, re.I))
    if not local and re.search(r"\d", address) and not re.search(r"\b(?:NC|North Carolina|28\d{3})\b", address, re.I):
        return None  # a partial street without a clear town is not a confirmed move
    adm = rest[rest.index("Admission") + 1] if "Admission" in rest else None
    k = rest.index("Time") if "Time" in rest else len(rest)
    a = rest.index("Admission") + 2 if "Admission" in rest else 0
    about = " ".join(rest[a:k])  # a link inside a sentence splits it into lines: "at", "Atrium Health Ballpark", "!"
    tm = rest[k + 1] if k + 1 < len(rest) else ""
    t0, t1 = (tm.split("-") + [""])[:2] if "-" in tm else (tm, "")
    site = re.search(r'href="([^"]+)"[^>]*>\s*Visit Website', page)
    return {"title": title, "url": url, "start": start.isoformat(), "end": end.isoformat(), "venue": venue,
            "address": address or None, "kannapolis": local,
            "from": clock(t0), "to": clock(t1), "admission": adm, "about": re.sub(r"\s+([!.,])", r"\1", about)[:600] or None,
            "website": html.unescape(site[1]) if site and "explorecabarrus.com" not in site[1] else None}


def revision(value: str) -> dt.datetime:
    stamp = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    return stamp if stamp.tzinfo else stamp.replace(tzinfo=dt.timezone.utc)


def add_sitemap(text: str, pages: dict[str, str]) -> bool:
    """Read complete rows even when a sibling is missing; flag incomplete maps before cache pruning."""
    # Stream complete URL elements: a truncated final row must not hide
    # the complete ones, or authorize deletion of events not seen yet.
    rows, depth, partial = [], 0, False
    try:
        for phase, node in ET.iterparse(io.StringIO(text), events=("start", "end")):
            kind = node.tag.rsplit("}", 1)[-1]
            if phase == "start":
                depth += 1
                if depth == 1:
                    if kind not in ("url", "urlset"):
                        raise ValueError("expected an events sitemap")
                    row_depth = 1 if kind == "url" else 2
                continue
            if depth == row_depth:
                if kind == "url":
                    rows.append(node)
                else:
                    partial = True
            depth -= 1
    except ET.ParseError:
        if not rows:
            raise
        partial = True
    for row in rows:
        url = (row.findtext("{*}loc") or "").strip()
        modified = (row.findtext("{*}lastmod") or "").strip()
        if not url.startswith(SITE + "/events/"):
            partial = True
            continue
        try:
            stamp = revision(modified)
        except ValueError:
            partial = True
            continue
        # An event can straddle two maps during an update. Compare instants, not local clocks.
        if url not in pages or (stamp, modified) > (revision(pages[url]), pages[url]):
            pages[url] = modified
    return bool(rows) and not partial


def main() -> None:
    path = OUT / "explore.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    checked: dict = old.get("checked", {})  # url -> [lastmod, in Kannapolis?]
    kept = {e["url"]: e for e in old.get("events", [])}
    today = kannapolis_today()
    since = (today - dt.timedelta(days=120)).isoformat()
    pages, unread, complete = {}, False, 0
    for sm in SITEMAPS:
        try:
            if not add_sitemap(get(sm), pages):
                log(f"explore: couldn't read all entries in {sm}")
                unread = True
            else:
                complete += 1
        except Exception as e:  # noqa: BLE001
            if getattr(e, "code", None) == 404 and sm != SITEMAPS[0]:
                continue  # the second sitemap may not exist
            log(f"explore: couldn't read {sm} ({e})")
            unread = True
    if not pages.keys() - {SITE + "/events/"}:
        raise RuntimeError("no event pages in Explore Cabarrus' sitemaps")
    todo = []
    for u, m in sorted(pages.items()):
        if u == SITE + "/events/" or m[:10] < since:  # the archive isn't an event
            continue
        try:
            if u in checked and revision(checked[u][0]) >= revision(m):
                continue
        except (TypeError, IndexError, KeyError, ValueError, AttributeError):
            pass  # missing or invalid saved revision: try this page again
        todo.append((u, m))
    for n, (u, m) in enumerate(todo):
        if n:
            time.sleep(1)
        try:
            e = event(u, get(u))
            if e is None:
                raise ValueError("incomplete event listing")
        except Exception as ex:  # noqa: BLE001 - try that page again tomorrow
            if getattr(ex, "code", None) == 410:  # Gone, unlike a transient read failure
                kept.pop(u, None)
                checked.pop(u, None)
                continue
            log(f"explore: couldn't read {u}: {ex}")
            continue
        here = e["kannapolis"]
        checked[u] = [m, here]
        if here:
            kept[u] = e
        else:
            kept.pop(u, None)
    # A missing optional second map is normal, but not confirmation
    # that an event formerly listed there was withdrawn.
    if complete == len(SITEMAPS):
        kept = {u: e for u, e in kept.items() if u in pages}
    yesterday = (today - dt.timedelta(days=1)).isoformat()
    events = sorted((e for e in kept.values() if e["end"] >= yesterday), key=lambda e: (e["start"], e["from"] or "", e["url"]))
    if not unread:  # a sitemap that couldn't be read still has its pages: keep what's known of them
        checked = {u: v for u, v in checked.items() if u in pages}
    park = [e for e in events if VENUE.lower() in e["venue"].lower()]
    log(f"explore: {len(todo)} event pages read; {len(events)} upcoming in Kannapolis, {len(park)} at {VENUE}: " + "; ".join(f"{e['start']} {e['title']}" for e in park[:6]))
    write_json("explore.json", {"source": f"{SITE}/events/", "events": events, "checked": checked})
    write_json("ballpark.json", {"source": f"{SITE}/events/", "venue": VENUE, "events": park})


if __name__ == "__main__":
    main()
