"""The Gem Theatre (Kannapolis's historic single-screen cinema): what's showing and coming soon.

Adapted from kannapolis-movies (github.com/bradspry/kannapolis-movies, movies_combined.py), which
used Playwright; the Gem's pages are plain HTML, so this uses only the standard library.

Primary source: gem-theatre.com/Tickets, which lists every film as
  <h3><img src="poster"> November 19 - December 2 | Title (PG-13)</h3> <p>description…</p>
Fallback: the Now-Playing page ("Now Showing: Title (PG-13)", or the older
"Title (PG-13) is Now Showing at The Gem") plus Coming-Soon (same h3 format as Tickets).
Daily showtimes live in a third-party ticketing app, so the dashboard links there instead.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json

BASE = "https://gem-theatre.com"
PAGES = {"tickets": f"{BASE}/Tickets", "now": f"{BASE}/Movies/Now-Playing", "soon": f"{BASE}/Movies/Coming-Soon"}
MONTHS = {m: i for i, m in enumerate(["january", "february", "march", "april", "may", "june", "july", "august",
                                       "september", "october", "november", "december"], 1)}


def fetch(url: str, retries: int = 3) -> str:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(4 * attempt)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:
            last = e
    raise RuntimeError(f"Gem Theatre fetch failed ({url}): {last}")


def text(fragment: str) -> str:
    fragment = re.sub(r"<br\s*/?>", "\n", fragment, flags=re.I)
    clean = html.unescape(re.sub(r"<[^>]+>", " ", fragment)).replace("\u200b", "").replace("\xa0", " ")  # zero-width and non-breaking spaces
    return "\n".join(line.strip() for line in clean.splitlines() if line.strip()).replace("  ", " ")


def month(name: str) -> int | None:
    """'December', 'Dec' or 'Sept' -> 12, 12, 9 (the theatre abbreviates some listings: 'Dec. 17- Jan. 6')."""
    name = name.lower()
    return MONTHS.get(name) or next((n for full, n in MONTHS.items() if len(name) >= 3 and full.startswith(name)), None)


def parse_range(raw: str, today: dt.date) -> tuple[str | None, str | None]:
    """Resolve a listing's printed year first, otherwise infer the nearest start."""
    m = re.fullmatch(
        r"\s*([A-Za-z]+)\.?\s+(\d{1,2})(?:(?:\s*,\s*|\s+)(\d{4}))?\s*[-–—]\s*"
        r"(?:([A-Za-z]+)\.?\s+)?(\d{1,2})(?:(?:\s*,\s*|\s+)(\d{4}))?\s*", raw)
    if not m:
        return None, None
    first, d1, y1, last, d2, y2 = m.groups()
    m1, m2 = month(first), month(last or first)
    if not m1 or not m2:
        return None, None
    rollover = int(m2 < m1)
    try:
        if y1 or y2:
            year = int(y1) if y1 else int(y2) - rollover
        else:
            # Rank the years before validating the actual day. A non-leap
            # neighbor must neither break a leap year nor steal its listing.
            day = 28 if m1 == 2 and int(d1) == 29 else int(d1)
            years = range(max(1, today.year - 1), min(9999, today.year + 1) + 1)
            year = min(years, key=lambda y: abs((dt.date(y, m1, day) - today).days))
        start = dt.date(year, m1, int(d1))
        end = dt.date(int(y2) if y2 else year + rollover, m2, int(d2))
    except ValueError:
        return None, None
    if end < start:
        return None, None
    return start.isoformat(), end.isoformat()


def split_title(raw: str) -> tuple[str, str | None]:
    m = re.match(r"^(?P<title>.+?)\s*\((?P<rating>(?:G|PG|PG-13|R|NC-17|NR|Not Rated|Unrated))\)\s*$", raw.strip())
    return (m.group("title").strip(), m.group("rating")) if m else (raw.strip(), None)


def parse_listings(page: str, today: dt.date) -> list[dict]:
    """Every <h3>"dates | Title (Rating)"</h3> with its poster and the paragraphs after it."""
    blocks = re.split(r"(?=<h3[\s>])", page, flags=re.I)
    films = []
    for b in blocks[1:]:
        hm = re.match(r"<h3[^>]*>(.*?)</h3>(.*)", b, flags=re.S | re.I)
        if not hm:
            continue
        head = text(hm.group(1)).replace("\n", " ")
        if "|" not in head:
            continue
        dates, title_part = head.split("|", 1)
        title, rating = split_title(title_part)
        start, end = parse_range(dates, today)
        poster = re.search(r'<img[^>]+src="([^"]+)"', hm.group(1))
        body = re.split(r"<h3[\s>]|Movies and movie times are subject to change", hm.group(2), maxsplit=1, flags=re.I)[0]
        lines = [l for l in text(body).splitlines() if l]
        note = next((l for l in lines if l.lower().startswith("please note")), None)
        desc = [l for l in lines if l != note]
        films.append({
            "title": title, "rating": rating, "dates": dates.strip(), "start": start, "end": end,
            "description": " ".join(desc) if desc else None,
            "schedule": [l for l in desc if re.match(r"^\d{1,2}(:\d\d)?\s*[ap]\.?m\.?", l, re.I)] or None,
            "note": note.replace("Please note:", "").strip() if note else None,
            "poster": (poster.group(1) if poster.group(1).startswith("http") else BASE + poster.group(1)) if poster else None,
        })
    return films


def now_showing_fallback(page: str) -> dict | None:
    """kannapolis-movies' Now-Playing parse, accepting both heading formats the Gem has used."""
    for raw in re.findall(r'<span[^>]*class="Head"[^>]*>(.*?)</span>', page, flags=re.S):
        raw = text(raw).replace("\n", " ")
        m = (re.match(r"^Now Showing:\s*(?P<t>.+)$", raw) or re.match(r"^(?P<t>.+?)\s*is Now Showing at The Gem$", raw))
        if m:
            title, rating = split_title(m.group("t"))
            return {"title": title, "rating": rating, "dates": None, "start": None, "end": None, "description": None,
                    "schedule": None, "note": None, "poster": None}
    return None


# ---- Trailers and Rotten Tomatoes ---------------------------------------------------------------------------------
# data/manual/gem_films.json lists, per film, chosen by hand: the official trailer from the studio's own YouTube
# channel (a search would also find re-uploads) and the film's Rotten Tomatoes page (titles repeat: /m/hexed is a
# 1993 film). Matched to the listings by title: a film gets `trailer` and `rt`; a special screening of several films
# (Christmas Movie Matinees) gets `extras`, one per film named in its schedule. Trailers are checked with YouTube's
# oEmbed at build time, so one the studio takes down drops off. The Tomatometer is read from the film's page (its
# title and year must match), and the last score is kept if the page can't be read.
def _norm(t: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", t.lower().replace("dr. seuss'", "")).strip()


def _live(url: str) -> bool:
    try:
        req = urllib.request.Request(f"https://www.youtube.com/oembed?format=json&url={urllib.parse.quote(url, safe='')}", headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except Exception:
        return False


def tomatometer(x: dict) -> dict | None:
    """{url, score, reviews} from the film's Rotten Tomatoes page; score None while there are no reviews yet."""
    page = fetch(x["rt"])
    movie = next((d for d in (json.loads(m) for m in re.findall(r'<script type="application/ld\+json">(.*?)</script>', page, re.S) if m.strip().startswith("{"))
                  if isinstance(d, dict) and d.get("@type") == "Movie"), {})
    if _norm(movie.get("name", "")).replace(f" {x['year']}", "") != _norm(x["film"]) or not str(movie.get("dateCreated", "")).startswith(str(x["year"])):
        raise RuntimeError(f"the page is {movie.get('name')!r} ({movie.get('dateCreated')}), not {x['film']} ({x['year']})")
    c = re.search(r'"criticsScore":\{([^}]*)\}', page)
    c = c.group(1) if c else ""
    score, n = re.search(r'"scorePercent":"(\d+)%"', c), re.search(r'"reviewCount":(\d+)', c)
    return {"url": x["rt"], "score": int(score.group(1)) if score else None, "reviews": int(n.group(1)) if n else 0}


def add_extras(films: list[dict], old: dict) -> None:
    path = MANUAL / "gem_films.json"
    extras = json.loads(path.read_text())["films"] if path.exists() else []
    checked: dict[str, bool] = {}
    scores: dict[str, dict | None] = {}

    def extra(x: dict) -> dict:
        out = {"film": x["film"], **({"countdown": True} if x.get("countdown") else {})}
        if x.get("trailer") and checked.setdefault(x["trailer"]["url"], _live(x["trailer"]["url"])):
            out["trailer"] = x["trailer"]
        if x.get("rt"):
            if x["rt"] not in scores:
                try:
                    scores[x["rt"]] = tomatometer(x)
                except Exception as e:
                    scores[x["rt"]] = old.get(x["rt"])
                    log(f"gem: Rotten Tomatoes for {x['film']}: {e}; {'keeping the last score' if scores[x['rt']] else 'no score'}")
            if scores[x["rt"]]:
                out["rt"] = scores[x["rt"]]
        return out

    for f in films:
        mine = [x for x in extras if _norm(x["film"]) == _norm(f["title"])]
        if mine:
            e = extra(mine[0])
            f.update({k: v for k, v in e.items() if k != "film"})
        elif f.get("schedule"):
            lines = " ".join(_norm(x) for x in f["schedule"])
            f["extras"] = [extra(x) for x in extras if f" {_norm(x['film'])} " in f" {lines} "]
        else:
            log(f"gem: no trailer or Rotten Tomatoes page for {f['title']}; add it to data/manual/gem_films.json")
    for u, alive in checked.items():
        if not alive:
            log(f"gem: trailer {u} isn't on YouTube any more; dropped (replace it in data/manual/gem_films.json)")
    log("gem: Tomatometer " + "; ".join(f"{u.rsplit('/', 1)[-1]} {v['score'] if v else '-'}" for u, v in scores.items()))


def main() -> None:
    today = dt.date.today()
    info = json.loads((MANUAL / "gem.json").read_text())
    films = parse_listings(fetch(PAGES["tickets"]), today)
    used = PAGES["tickets"]
    if not films:  # page layout changed: fall back to the two movie pages
        films = parse_listings(fetch(PAGES["soon"]), today)
        now = now_showing_fallback(fetch(PAGES["now"]))
        if now:
            films.insert(0, now)
        used = f"{PAGES['now']} + {PAGES['soon']}"
    if not films:
        raise RuntimeError("No films found on gem-theatre.com; the site layout may have changed.")
    log(f"gem: {len(films)} listings from {used}: " + "; ".join(f"{f['title']} ({f['dates']})" for f in films))
    th = Thumbs("gem", width=360)  # posters come as 2000-4000 px images (one was a 10 MB PNG); shown at most 180 px wide
    for f in films:
        f["poster"] = th.get(f.get("poster"))
    th.prune()
    prev = OUT / "gem.json"  # last scores, kept when Rotten Tomatoes can't be read
    last = {}
    if prev.exists():
        for f in json.loads(prev.read_text()).get("films", []):
            for x in [f, *f.get("extras", [])]:
                if x.get("rt"):
                    last[x["rt"]["url"]] = x["rt"]
    add_extras(films, last)
    write_json("gem.json", {**info, "films": films, "listing_source": used})


if __name__ == "__main__":
    main()
