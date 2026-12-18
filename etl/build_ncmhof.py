"""The North Carolina Music Hall of Fame, in Kannapolis (Brad, Dec. 14, 2026).

Read daily from the Hall's own site (its robots.txt allows all; its public WordPress API):
  - the inductees (/wp-json/wp/v2/portfolio): name, page, photo and the first sentence of the Hall's biography;
  - each inductee's year, from the Hall's year pages (/2009-inductees/ and the like), which the API doesn't give;
  - their photos' smaller copies (/wp-json/wp/v2/media);
  - Apple's 30-second preview for the inductees on a hand-checked list (data/manual/ncmhof.json "apple": name -> the
    Apple track id, each confirmed as the inductee, not a same-name artist), in one lookup (the iTunes Search API);
  - the events calendar (/wp-json/tribe/events/v1/events) and the newest news posts (/wp-json/wp/v2/posts).
Hand-kept in data/manual/ncmhof.json: each inductee's North Carolina place (from the Hall's bios), the 2024-2026
classes the site doesn't list yet (from its announcements), and the visiting details.
"""
from __future__ import annotations

import html
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

from common import MANUAL, OUT, USER_AGENT, kannapolis_today, log, write_json

B = "https://northcarolinamusichalloffame.org"
MAX_PORTFOLIO_PAGES = 40  # six pages in Dec 2026; stop rather than publish an endless partial roster


def get(url: str, tries: int = 3) -> str:
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:  # noqa: BLE001 - the Hall's server is slow at times: try again
            if k == tries - 1:
                raise
            time.sleep(4)
    return ""


def get_json(url: str):
    """A JSON answer, tried again after longer pauses (about 2 minutes in all) when something else comes back: on Dec. 15,
    2026 every one of the Hall's feeds answered empty in the same run, and fine the next day."""
    last: Exception | None = None
    for wait in (0, 15, 40, 60):
        time.sleep(wait)
        try:
            return json.loads(get(url))
        except ValueError as e:
            last = e
    raise RuntimeError(f"not JSON after 4 tries ({last})")


def plain(s: str) -> str:
    s = re.sub(r"\S*\{[^}]*\}", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))  # tags, and the page builder's inline CSS
    return re.sub(r"\s+", " ", s).strip()


def first_sentence(bio: str) -> str | None:
    t = re.sub(r"^.*?\bBiography\b\s*", "", bio)
    t = re.sub(r"^[(\[][^)\]]*(?:Photo|photo)[^)\]]*[)\]]\s*", "", t)  # "(Photo Credit: …)"
    m = re.match(r"(.{30,320}?[a-z0-9”\"')][.!?])(\s|$)", t)
    return m.group(1) if m else None


def years() -> dict[str, int]:
    nav = get(f"{B}/2009-inductees/")
    pages = set(re.findall(rf'href="({re.escape(B)}/(?:portfolio_entries/)?\d{{4}}-inductees(?:-\d)?/)"', nav)) | {f"{B}/portfolio_entries/2024-inductees/"}
    out: dict[str, int] = {}
    for u in sorted(pages):
        y = int(re.search(r"(\d{4})-inductees", u).group(1))
        for slug in re.findall(r"inductee-item/([a-z0-9-]+)/", get(u)):
            out.setdefault(slug, y)
        time.sleep(0.5)
    return out


def inductees() -> list[dict]:
    items, seen = [], set()
    for page in range(1, MAX_PORTFOLIO_PAGES + 1):
        if page > 1:
            time.sleep(0.5)
        try:
            j = get_json(f"{B}/wp-json/wp/v2/portfolio?per_page=25&page={page}&_fields=slug,title,link,featured_media,content")
        except urllib.error.HTTPError as e:
            # Only WordPress's explicit end-of-collection response
            # confirms completion after an exact multiple of 25.
            if page > 1 and e.code == 400:
                try:
                    response = json.load(e)
                except (ValueError, OSError):
                    response = None
                if isinstance(response, dict) and response.get("code") == "rest_post_invalid_page_number":
                    return items
            raise
        # The Hall has a permanent roster. Empty results would otherwise
        # look successful once the hand-kept recent classes are appended.
        if not isinstance(j, list) or not j or len(j) > 25:
            raise ValueError("unexpected Hall portfolio page")
        for row in j:
            slug = row.get("slug") if isinstance(row, dict) else None
            if not isinstance(slug, str) or not slug.strip():
                raise ValueError("missing Hall portfolio identifier")
            if slug in seen:
                raise ValueError("repeated Hall portfolio entry")
            seen.add(slug)
        items.extend(j)
        if len(j) < 25:
            return items
    raise ValueError("Hall portfolio exceeded its page limit")


def photos(ids: list[int]) -> dict[int, str]:
    out = {}
    for i in range(0, len(ids), 50):
        chunk = ",".join(map(str, ids[i:i + 50]))
        for m in get_json(f"{B}/wp-json/wp/v2/media?include={chunk}&per_page=50&_fields=id,source_url,media_details"):
            sizes = (m.get("media_details") or {}).get("sizes") or {}
            pick = next((sizes[k]["source_url"] for k in ("medium", "medium_large", "thumbnail") if k in sizes), m.get("source_url"))
            out[m["id"]] = pick
        time.sleep(0.5)
    return out


def song_of(x: dict) -> dict:
    return {"id": x["trackId"], "title": x["trackName"], "artist": x["artistName"], "album": x.get("collectionName"), "year": (x.get("releaseDate") or "")[:4] or None,
            "preview": x["previewUrl"], "url": (x.get("trackViewUrl") or "").split("?")[0] or None}


def itunes(params: dict) -> list[dict]:
    return json.loads(get("https://itunes.apple.com/" + ("lookup?" if "id" in params else "search?") + urllib.parse.urlencode(params))).get("results", [])


def pinned_song(song: dict | None, track_id: int | None) -> dict | None:
    """A cached preview is usable only while the curator still selects that exact track."""
    return song if track_id and isinstance(song, dict) and song.get("id") == track_id else None


def songs(people: list[dict], tracks: dict, old: list[dict]) -> None:
    """p["song"] for each inductee on the hand-checked list (name -> Apple track id), in one lookup; nobody else gets one.
    If Apple doesn't answer, keep only last run's still-selected songs."""
    prev = {p["name"]: pinned_song(p.get("song"), tracks.get(p["name"])) for p in old}
    ids = [str(v) for k, v in tracks.items() if not k.startswith("_")]
    try:
        results = itunes({"id": ",".join(ids), "country": "US"}) if ids else []
        found = {x["trackId"]: song_of(x) for x in results if x.get("previewUrl")}
    except Exception as e:  # noqa: BLE001
        log(f"ncmhof: Apple lookup failed ({e}); keeping the last songs")
        found = None
    for p in people:
        t = tracks.get(p["name"])
        p["song"] = (found.get(t) if found is not None else prev.get(p["name"])) if t else None
    gone = [k for k, v in tracks.items() if not k.startswith("_") and found is not None and v not in found]
    if gone:
        log(f"ncmhof: Apple no longer has the pinned song for {', '.join(gone)}")


def events() -> list[dict]:
    # Keep the same single 20-show window. A missing or incomplete page
    # must reach main's fallback, not announce an empty calendar.
    limit = 20
    today = kannapolis_today().isoformat()
    page = get_json(f"{B}/wp-json/tribe/events/v1/events?per_page={limit}&start_date={today}")
    rows = page.get("events") if isinstance(page, dict) else None
    if not isinstance(rows, list):
        raise ValueError("missing Hall events list")
    if "total" in page:
        total = str(page["total"])
        if not total.isdecimal() or len(rows) != min(limit, int(total)):
            raise ValueError("incomplete Hall events page")
    if not rows and ("total" not in page or page.get("next_rest_url")
                     or str(page.get("total_pages", 0)) not in ("0", "1")):
        raise ValueError("unconfirmed empty Hall calendar")
    for row in rows:
        date.fromisoformat(row["start_date"][:10])
        if not isinstance(row.get("title"), str) or not row["title"].strip():
            raise ValueError("missing Hall event title")
    return [{"date": e["start_date"][:10], "time": e["start_date"][11:16], "title": html.unescape(e["title"]), "url": e.get("url"),
             "venue": html.unescape((e.get("venue") or {}).get("venue") or "") if isinstance(e.get("venue"), dict) else "",
             "cost": e.get("cost") or None} for e in rows]


def news() -> list[dict]:
    j = get_json(f"{B}/wp-json/wp/v2/posts?per_page=6&_fields=date,title,link")
    return [{"date": p["date"][:10], "title": html.unescape(plain(p["title"]["rendered"])), "url": p["link"]} for p in j]


def main() -> None:
    info = json.loads((MANUAL / "ncmhof.json").read_text())
    prev = OUT / "ncmhof.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    out = {k: v for k, v in info.items() if not k.startswith("_") and k not in ("home", "announced")}
    try:
        yr, items = years(), inductees()
        pics = photos([i["featured_media"] for i in items if i.get("featured_media")])
        people = []
        for i in items:
            name = html.unescape(plain(i["title"]["rendered"]))
            people.append({"name": name, "slug": i["slug"], "year": yr.get(i["slug"]), "url": i["link"], "photo": pics.get(i.get("featured_media")),
                           "blurb": first_sentence(plain(i["content"]["rendered"])), "places": info["home"].get(i["slug"], [])})
        have = {p["name"].lower() for p in people}
        for a in info["announced"]:  # the newest classes, from the Hall's announcements, until its site lists them
            if a["name"].lower() not in have:
                people.append({"name": a["name"], "slug": None, "year": a["year"], "url": a["url"], "photo": None, "blurb": None, "places": a["places"]})
        people.sort(key=lambda p: (-(p["year"] or 0), p["name"]))
        songs(people, info.get("apple", {}), old.get("inductees", []))  # hand-checked: name -> Apple track id
        out["inductees"] = people
        log(f"ncmhof: {len(people)} inductees ({sum(1 for p in people if p['places'])} with a North Carolina place), {len(pics)} photos")
    except Exception as e:  # noqa: BLE001
        log(f"ncmhof: couldn't read the Hall's inductees ({e}); keeping the last copy")
        out["inductees"] = old.get("inductees", [])
        # A directory outage must not undo a changed or removed selection.
        for person in out["inductees"]:
            if person.get("song"):
                person["song"] = pinned_song(person["song"], info.get("apple", {}).get(person["name"]))
    sp = info.get("spotlight") or {}
    if sp.get("song_track"):
        try:
            results = itunes({"id": sp["song_track"], "country": "US"})
            chosen = next((x for x in results if x.get("trackId") == sp["song_track"] and x.get("previewUrl")), None)
            sp["song"] = song_of(chosen) if chosen else None
        except Exception as e:  # noqa: BLE001
            log(f"ncmhof: Apple lookup for {sp['name']}'s song failed ({e})")
            sp["song"] = pinned_song((old.get("spotlight") or {}).get("song"), sp["song_track"])
        out["spotlight"] = sp
    for key, fn in (("events", events), ("news", news)):
        try:
            out[key] = fn()
        except Exception as e:  # noqa: BLE001
            log(f"ncmhof: couldn't read the Hall's {key} ({e}); keeping the last copy")
            out[key] = old.get(key, [])
    if not out.get("inductees"):
        log("ncmhof: no inductees FAILED")
        return
    write_json("ncmhof.json", out)


if __name__ == "__main__":
    main()
