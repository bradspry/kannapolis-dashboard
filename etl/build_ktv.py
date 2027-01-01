"""KTV, Kannapolis Talk Television (Dec. 20, 2026): the videos already on the site as cable channels, each a
playlist running on a clock so everyone tuning in sees the same thing, in a '90s cable TV look (a scrolling guide
channel, a wood-grain cable box with channel keys; site/js/sections/ktv.js). This builds the lineup from the data the
other widgets already read, so it runs after them:

  2  KTV Guide (drawn in the browser)
  3  Earnhardt: vintage Dale Earnhardt from NASCAR's own YouTube channel, in a hand-set order (data/manual/ktv_earn.json)
  4  K-Town Connection: every episode (ktown.json)
  5  Government: the latest City Council meetings, the latest Cabarrus Commissioners meeting, the City's how-to video;
     City Council's live stream takes the channel over while a meeting is on (videos.json)
  6  Schools: the latest Cabarrus County Schools and Rowan-Salisbury Schools board meetings
  7  Religion: Kannapolis churches' own Sunday services, in church-name order (data/manual/ktv_church.json)
  8  Kannapolis on TV: TV features about Kannapolis places that their widgets cite
  9  Hometown Music: Kameron Marlowe's newest videos and George Clinton's (his Tiny Desk concert, then his newest
     full concerts), from their widgets' YouTube feeds (marlowe.json, clinton.json), with the North Carolina Music
     Hall of Fame's newest videos between them (ncmhof.json); color bars if all are empty
  10 The Gem: the trailer for what's showing, then what's next in date order (gem.json)
  11 Swap 'N Shop: the Shopping tab's things for sale as an old cable classified-ads text channel
  12 Historical Moments: Cabarrus County's own local history series, from its YouTube playlist, then H. Lee Waters'
     1941 film of Kannapolis from Duke University Libraries (data/manual/ktv_hist.json)
  13 A.L. Brown Wonders: Wonders football from Scott "Friday Nights in K-Town" Boggs' YouTube channel: full games
     (1989-2008), the classic TV-13 Headliners shows and the Big Green Machine band (data/manual/ktv_wond.json)
  14 Local Weather: a '90s cable weather text channel, drawn in the browser from the live National Weather Service
     forecast the Weather widget reads (weather.js) (13 until Dec 31, 2026, when Wonders and weather swapped)
  The Test Pattern (RCA's Indian-head card) is off the air for now; TEST_PATTERN is kept to put it back on.

A channel needs each video's running time. It's read once per video, from the video's public YouTube page
(lengthSeconds; whether its owner allows playing it on other sites) or Vimeo's public oEmbed, and kept in ktv.json
for the next run. Rowan County's Vimeo videos play only on the county's own site, so they aren't on KTV.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import time
import urllib.request
from zoneinfo import ZoneInfo

from common import MANUAL, OUT, USER_AGENT, log, write_json

TZ = ZoneInfo("America/New_York")
EPOCH = "2026-01-01T00:00:00-05:00"  # every channel's playlist has run on a loop since this moment
GUIDE = 2


def song(title: str) -> str:
    """'Kameron Marlowe - Never Said Goodbye (Official Audio)' -> 'Never Said Goodbye'; a live one keeps (Live)."""
    t = re.split(r"\s[-–]\s", title, maxsplit=1)[-1]
    live = bool(re.search(r"\blive\b", t, re.I))
    t = re.sub(r"\s*[|(].*$", "", t).replace("“", "").replace("”", "").replace('"', "").strip() or title
    return f"{t} (live)" if live else t


def read(name: str) -> dict:
    p = OUT / f"{name}.json"
    try:
        return json.loads(p.read_text())
    except (OSError, ValueError):
        log(f"ktv: {name}.json missing or unreadable; its channel is thinner this run")
        return {}


def yt_id(url: str | None) -> str | None:
    m = re.search(r"(?:v=|youtu\.be/|embed/|shorts/|live/)([A-Za-z0-9_-]{11})", url or "")
    return m.group(1) if m else None


def vm_id(url: str | None) -> str | None:
    m = re.search(r"vimeo\.com/(?:video/)?(\d{6,})", url or "")
    return m.group(1) if m else None


def get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "en-US"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


class Lookup:
    """Running times, carried from the last ktv.json; a video not seen before is read once."""

    def __init__(self) -> None:
        self.known: dict = read("ktv").get("known", {}) if (OUT / "ktv.json").exists() else {}
        self.used: dict = {}
        self.fetched = 0

    def __call__(self, host: str, vid: str) -> dict:
        key = f"{host}:{vid}"
        info = self.known.get(key)
        if not info or not info.get("dur") and not info.get("restricted") and info.get("tries", 0) < 3:
            info = {"tries": (info or {}).get("tries", 0) + 1}
            try:
                if host == "vimeo":
                    o = json.loads(get(f"https://vimeo.com/api/oembed.json?url=https://vimeo.com/{vid}"))
                    info["dur"] = o.get("duration")
                    if o.get("domain_status_code") == 403:  # its owner lets it play only on their own site
                        info["restricted"] = True
                else:
                    page = get(f"https://www.youtube.com/watch?v={vid}")
                    m = re.search(r'"lengthSeconds":"(\d+)"', page)
                    info["dur"] = int(m.group(1)) if m and int(m.group(1)) else None
                    if '"playableInEmbed":false' in page:
                        info["restricted"] = True
                self.fetched += 1
                time.sleep(0.6)
            except Exception as e:  # noqa: BLE001
                log(f"ktv: couldn't read the running time of {key}: {e}")
        self.used[key] = info
        return info


def nice(d: str | None) -> str:
    return dt.date.fromisoformat(d).strftime("%b %-d, %Y") if d else ""


# ---- 11 Swap 'N Shop. Cable systems once ran a text channel of classified ads: white capitals on blue, magenta and teal
# bars, a page every few seconds, a phone number under each ad (the owner's reference: "Swap 'N Shop Text Channel -
# Cablevision of Downers Grove, IL 1984", Mark Davis on YouTube; it aired after the ads at first, dropped Dec. 21 so the channel is all ours). KTV's ads are real things for
# sale from the Shopping tab's widgets, as those widgets read them from each shop's own website: up to two from one shop a
# page, its address or phone under them, shops taking turns in name order. eBay's vintage Kannapolis listings (the
# Pickers widget) are added in the browser, only while they're fresh enough to show.
PAGE = 8  # seconds a page stays up
EBAY_PAGES = 8
PER_SHOP = 6  # items a shop gets, newest first, three pages
SHOPS = ["ellestique", "jems", "lennon", "sweetest", "halfmoon", "cardiacs", "cookcattle", "spicetea", "editions", "provisions",
         "bktea", "eatcakes", "ktownmerch", "oldarmormerch", "surcee", "falls"]


# ---- 14 Local Weather: the old cable weather channel's text pages (current conditions, the local forecast, the
# extended forecast, any warnings) with music under them, drawn in the browser from the National Weather Service's
# live forecast for Kannapolis, the same one the Weather widget shows.
def radar_map() -> dict:
    """The map under the Doppler radar page: county and state lines and town names (Census TIGERweb), made once by
    etl/ktv_radar_map.py. The radar itself is NOAA's national mosaic, fetched by the browser for the same box."""
    m = json.loads((MANUAL / "ktv_radar_map.json").read_text())
    m.pop("_source", None)
    return m


WEATHER = {"host": "cg", "id": "wx", "title": "Kannapolis weather from the National Weather Service", "dur": 3600, "meta": "National Weather Service"}

# ---- Test Pattern (off the air for now; Dec 21, 2026: weather took 13): the RCA Indian-head test card, introduced in 1939, shown by stations across North America when no
# program was on until color TV made it obsolete in the 1960s (Wikipedia, "Indian-head test pattern"). The picture is
# Wikimedia Commons' "RCA Indian Head Test Pattern.svg" (public domain: published without a copyright notice,
# PD-US-no notice), drawn at 1024x768 into site/photos/ktv/. A still, an hour at a time, so the guide and banner work.
# To put it back on, give it a channel with "loop": [TEST_PATTERN]; ktv.js still plays stills, with static and a tone.
TEST_PATTERN = {"host": "still", "id": "indianhead", "title": "RCA Indian-head test pattern (1939)", "gl": "Test Pattern", "dur": 3600, "src": "photos/ktv/indian-head-test-pattern.jpg",
                "meta": "RCA Indian-head test pattern, 1939"}


def swap_pages() -> list[dict]:
    def where(d: dict) -> str:
        a = (d.get("address_short") or d.get("address") or "").split(",")
        street = a[0].strip()
        town = a[1].strip() if len(a) > 1 else "Kannapolis"
        if d.get("online") or not street:
            site = re.sub(r"^https?://(www\.)?", "", d.get("site") or d.get("shop_url") or "").split("/")[0]
            return f"ONLINE: {site}" if site else ""
        bits = [street + ("" if town.lower() == "kannapolis" else f", {town}")]
        if d.get("phone"):
            bits.append(re.sub(r"^\((\d{3})\)\s*", r"\1-", d["phone"]))
        return " · ".join(bits)

    shops = []
    for sid in SHOPS:
        d = read(sid)
        if not d:
            continue
        things = []
        for x in d.get("arrivals") or []:
            if x.get("sold_out") or not x.get("price") or not x.get("name"):
                continue
            p = x["price"] + (f" (WAS {x['was']})" if x.get("was") else "")
            things.append({"t": x["name"], "p": p, "u": x.get("url")})
        for b in d.get("books") or []:
            if b.get("price") and b.get("title"):
                things.append({"t": f"{b['title']}, by {b['author']}" if b.get("author") else b["title"], "p": b["price"], "u": b.get("url")})
        for key in ("sandwiches", "favorites"):
            for x in d.get(key) or []:
                if x.get("price") and x.get("name"):
                    things.append({"t": x["name"] + (f", {x['what'].lower()}" if x.get("what") else ""), "p": x["price"]})
        if isinstance(d.get("featured"), dict) and d["featured"].get("price"):
            things.append({"t": d["featured"]["name"], "p": d["featured"]["price"]})
        things = [{k: v for k, v in t.items() if v} for t in things[:PER_SHOP]]
        if things:
            name = d.get("name") or d.get("short") or sid
            # up to three to a page, spread evenly so no page is left with one when two could share (Dec. 22, 2026:
            # "there is more room for another item or so")
            n = -(-len(things) // 3)
            cut = [round(i * len(things) / n) for i in range(n + 1)]
            shops.append((name.lower(), [{"shop": name, "w": sid, "call": where(d), "ads": things[cut[i]:cut[i + 1]]} for i in range(n)]))
    shops.sort()
    pages: list[dict] = []
    for r in range(max((len(p) for _, p in shops), default=0)):  # one page from each shop a round
        pages += [p[r] for _, p in shops if r < len(p)]
    out: list[dict] = []
    for i, p in enumerate(pages):
        if i % 10 == 0:
            out.append({"slate": "notice" if i % 20 else "title"})
        out.append(p)
    return out


def main() -> None:
    now = dt.datetime.now(TZ)
    today = now.date().isoformat()
    look = Lookup()

    def item(url, title, date=None, meta=None, gl=None, skip=0):
        host = "vimeo" if "vimeo.com" in (url or "") else "youtube"
        vid = vm_id(url) if host == "vimeo" else yt_id(url)
        if not vid:
            return None
        info = look(host, vid)
        if info.get("restricted") or not info.get("dur") or (date and date > today):
            return None  # can't play here, no running time yet, or a scheduled stream that hasn't happened
        it = {"host": host, "id": vid, "title": title, "dur": info["dur"] - skip}
        if skip:
            it["skip"] = skip  # starts this far in (seconds): the player begins there, and the schedule counts from there
        if meta:
            it["meta"] = meta
        if gl:
            it["gl"] = gl
        return it

    def keep(xs):
        return [x for x in xs if x]

    # ---- 5 Government
    V = read("videos")
    council = keep(item(v["url"], f"City Council · {nice(v.get('date'))}", v.get("date"), "Regular meeting") for v in V.get("videos", []))
    C = read("commissioners")
    cab = keep(item(m["video"]["url"], f"Cabarrus Commissioners · {m['video'].get('kind') or m.get('kind')} · {nice(m['date'])}", m["date"], m.get("kind"))
               for m in C.get("meetings", []) if isinstance(m.get("video"), dict))
    U = read("utility")
    howto = keep(item(a["action"]["url"], "How to pay at the City's kiosk", None, "City of Kannapolis")
                 for a in U.get("ways", []) if isinstance(a.get("action"), dict) and "youtu" in a["action"].get("url", ""))
    up = []
    for m in read("meetings").get("meetings", []):
        if "council" in (m.get("category") or m.get("title") or "").lower() and m["start"][:10] >= today and not m.get("canceled"):
            up.append({"when": m["start"][:16], "what": f"City Council · {m['title']}", "note": "Streams on the City's YouTube"})
    for m in C.get("meetings", []):
        if m["date"] >= today and not m.get("canceled"):
            up.append({"when": f"{m['date']}T{m.get('time') or '18:00'}", "what": f"Cabarrus Commissioners · {m['kind']}", "note": "Recorded for YouTube"})
    up = sorted(up, key=lambda x: x["when"])[:6]
    live = [{"start": v["start"][:16], "id": yt_id(v["url"]), "title": v["title"]} for v in V.get("videos", [])
            if v.get("start") and v["start"][:10] >= today and yt_id(v.get("url"))]

    # ---- 6 Schools
    def board(name, label):
        B = read(name)
        vids = B.get("videos") or [m["video"] for m in B.get("meetings", []) if isinstance(m.get("video"), dict)]
        vids = sorted(vids, key=lambda v: v.get("date") or "", reverse=True)
        return keep(item(v["url"], f"{label} · {v.get('kind') or 'Board meeting'} · {nice(v.get('date'))}", v.get("date"), v.get("kind") or "Board meeting") for v in vids)

    ccs, rss = board("ccsboard", "Cabarrus County Schools"), board("rssboard", "Rowan-Salisbury Schools")

    # ---- 4 K-Town Connection
    K = read("ktown")
    ktown = keep(item(e["video"]["url"], e["title"], (e.get("published") or "")[:10] or None, f"Episode {e['ep']}" if e.get("ep") else "Episode")
                 for e in K.get("episodes", []) if isinstance(e.get("video"), dict))

    # ---- 10 The Gem: what's showing first, then what's next in date order (each matinee gone after its day)
    G = read("gem")
    mon = {m: i for i, m in enumerate(["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}

    def day_of(text):
        m = re.search(r"(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})", text or "")
        if not m:
            return None
        mo = mon[m.group(1).lower()]
        y = now.year + (1 if mo < now.month - 6 else 0)
        return f"{y}-{mo:02d}-{int(m.group(2)):02d}"

    trailers = []
    for f in G.get("films", []):
        if f.get("trailer"):
            when = re.sub(r"\s*-\s*", " – ", (f.get("dates") or "").replace(".", ""))
            last = f.get("end") or day_of(re.split(r"[-–]", when)[-1])
            if not (last and last < today):
                showing = not f.get("start") or f["start"] <= today
                meta = " · ".join(x for x in ["Now showing" if showing else f"Coming {when}", f.get("rating"), when if showing else None] if x)
                it = item(f["trailer"]["url"], f["title"], None, meta, f["title"])
                if it:
                    trailers.append(("0" if showing else f.get("start") or "9", it))
        for x in f.get("extras") or []:
            if not x.get("trailer"):
                continue
            line = next((l for l in f.get("schedule") or [] if x["film"].lower() in l.lower()), "")
            day = day_of(line)
            if day and day < today:
                continue
            tm = re.match(r"\s*([\d:]+)\s*([ap])\.?m", line)
            at = ("noon" if tm.group(1) == "12" and tm.group(2) == "p" else f"{tm.group(1)} {tm.group(2).upper()}M") if tm else ""
            pretty = dt.date.fromisoformat(day).strftime("%a, %b %-d") if day else ""
            meta = f"{f['title'].rstrip('s')} · {pretty}{' at ' + at if at else ''}" if day else f["title"]
            it = item(x["trailer"]["url"], x["film"], None, meta, f"{x['film']} ({dt.date.fromisoformat(day).strftime('%b %-d')})" if day else x["film"])
            if it:
                trailers.append((day or "9", it))
    gem = [it for _, it in sorted(trailers, key=lambda t: t[0])]
    # after the trailers, the TV feature about the Gem that its widget cites (moved here from channel 8: Dec. 21, 2026)
    for f, place in (("gem", "The Gem"),):
        t = (OUT / f"{f}.json").read_text() if (OUT / f"{f}.json").exists() else ""
        for m in re.finditer(r'\{[^{}]*"channel":\s*"[^"]+"[^{}]*\}', t):
            o = json.loads(m.group(0))
            if "youtu" in o.get("url", ""):
                gem.append(item(o["url"], o["title"], o.get("date"), f"{o['channel']} · {place}"))
                break
    gem = keep(gem)

    # ---- 8 Kannapolis on TV: Kannapolis news videos from the area's newsrooms (build_newsvideos.py watches their YouTube
    # feeds; Dec. 21, 2026), newest first, then the TV features about Kannapolis places that their widgets cite (the Gem's is on 10)
    ontv = [item(v["url"], v["title"], None, f"{v['outlet']} · {nice(v['date'])}", f"{v['outlet']}: {v['title']}")
            for v in read("newsvideos").get("videos", [])] if (OUT / "newsvideos.json").exists() else []
    for f, place in (("made", "Old Armor Beer Company"), ("jems", "3 Jems Boutique")):  # the Gem's is on channel 10
        t = (OUT / f"{f}.json").read_text() if (OUT / f"{f}.json").exists() else ""
        for m in re.finditer(r'\{[^{}]*"channel":\s*"[^"]+"[^{}]*\}', t):
            o = json.loads(m.group(0))
            if "youtu" in o.get("url", ""):
                ontv.append(item(o["url"], o["title"], o.get("date"), f"{o['channel']} · {place}"))
                break
    # WSOC-TV's "Main Street Carolina" on Christmas in downtown Kannapolis (Dec 21, 2026)
    ontv.append(item("https://www.youtube.com/watch?v=vT2655Ymfno", "Main Street Carolina: Christmas in Kannapolis stands the test of time", None,
                     "WSOC-TV · Downtown Kannapolis", "WSOC-TV: Christmas in Kannapolis"))
    # and Cabarrus County's broadcast of the Kannapolis Christmas Parade (Dec 21, 2026), from where his link starts it
    ontv.append(item("https://www.youtube.com/watch?v=8wBWNYDi8ns", "The 88th Annual Kannapolis Christmas Parade (2026)", None,
                     "Cabarrus County (CabCoTV) · Downtown Kannapolis", "Kannapolis Christmas Parade 2026", skip=491))
    ontv = keep(ontv)

    # ---- 7 Religion: in church-name order, so no church comes first by our choice
    CHU = json.loads((MANUAL / "ktv_church.json").read_text())
    church = keep(item(x["url"], f"{x['church']} · {x['title']}", x["date"], f"{x['church']} · {nice(x['date'])}" + (f" · {x['at']}" if x.get("at") else ""))
                  for x in sorted(CHU["services"], key=lambda x: x["church"].lower()))
    # ---- 9 Hometown Music: Marlowe's songs in threes, a George Clinton set between them, and between those a video from
    # the North Carolina Music Hall of Fame, here in Kannapolis (Dec 21, 2026: its YouTube channel's newest; a
    # series in parts, like "Eddie Ray: Against All Odds", stays together, in part order)
    MA, CL, HF = read("marlowe"), read("clinton"), read("ncmhof")
    yt = lambda i: f"https://www.youtube.com/watch?v={i}"
    songs = keep(item(yt(v["id"]), v["title"], None, "Kameron Marlowe", "Kameron Marlowe: " + song(v["title"])) for v in MA.get("videos", [])[:9])
    songs = [s for s in songs if s["dur"] >= 90]  # songs, not a short announcement
    sets = []
    if (fv := CL.get("featured_video")) and fv.get("id"):
        sets.append(item(yt(fv["id"]), fv.get("title") or "George Clinton: NPR Music Tiny Desk Concert", None, "George Clinton", "George Clinton: Tiny Desk Concert"))
    sets += [item(yt(v["id"]), v["title"], None, "George Clinton", "George Clinton live: " + v["title"].split(" - ", 1)[-1]) for v in CL.get("videos", [])[:2]]
    sets = keep(sets)
    hof, series = [], {}
    for v in HF.get("videos", []):
        name = re.split(r"\s+-\s+PART\s+\d+", v["title"], flags=re.I)[0] if re.search(r"PART\s+\d+", v["title"], re.I) else None
        if name and name in series:
            series[name].append(v); continue
        slot = [v]; hof.append(slot)
        if name: series[name] = slot
    part = lambda v: int(m.group(1)) if (m := re.search(r"PART\s+(\d+)", v["title"], re.I)) else 0
    hof = [s for s in (keep(item(yt(v["id"]), v["title"], v["date"], "North Carolina Music Hall of Fame",
                                 "NC Music Hall of Fame: " + re.sub(r"^NC Music Hall of Fame\s+|\s*\|.*$|\s+-\s+\d{4} North Carolina Music Hall of Fame Inductee$", "", v["title"]))
                            for v in sorted(slot, key=part)) for slot in hof) if s]
    hof = [[x for x in s if x["dur"] >= 60] for s in hof]  # not a 30-second promo
    hof = [s for s in hof if s]
    music = []
    for i in range(max(len(songs) // 3 + (len(songs) % 3 > 0), len(sets), len(hof))):
        music += songs[i * 3:i * 3 + 3] + sets[i:i + 1] + (hof[i] if i < len(hof) else [])
    # ---- 3 Earnhardt: Kannapolis' own, vintage NASCAR footage in the file's order
    EARN = json.loads((MANUAL / "ktv_earn.json").read_text())
    earn = keep(item(x["url"], x["title"], None, "NASCAR", x.get("gl")) for x in EARN["videos"])
    # ---- 12 History: Cabarrus County's Historical Moments, in the playlist's order
    HIST = json.loads((MANUAL / "ktv_hist.json").read_text())
    hist = keep(item(x["url"], x["title"], None, x.get("meta", "Cabarrus County (CabCoTV)"), x.get("gl")) for x in HIST["videos"])
    # ---- 13 Wonders: A.L. Brown football from Scott Boggs' channel, in season order
    WOND = json.loads((MANUAL / "ktv_wond.json").read_text())
    wond = keep(item(x["url"], x["title"], None, "Scott Boggs · Friday Nights in K-Town", x.get("gl")) for x in WOND["videos"])
    swap = swap_pages()
    swap_loop = keep([{"host": "cg", "id": "swap", "title": "What's for sale in Kannapolis shops", "dur": PAGE * (len(swap) + EBAY_PAGES),
                       "meta": "The shops' own websites"} if swap else None])
    church_up = [{"when": x["when"], "what": f"{x['church']} · {x['title']}", "note": "Streams live on its YouTube channel"}
                 for x in CHU.get("upcoming", []) if x["when"][:10] >= today]

    channels = [
        {"id": "earn", "num": 3, "call": "EARN", "name": "Dale Earnhardt", "loop": earn},
        {"id": "ktown", "num": 4, "call": "KTWN", "name": "K-Town Connection", "loop": ktown},
        {"id": "gov", "num": 5, "call": "GOVT", "name": "Government", "loop": council[:2] + cab[:1] + howto, "coming": up, "live": live},
        {"id": "schools", "num": 6, "call": "SCHL", "name": "Schools", "loop": ccs[:2] + rss[:2]},
        {"id": "church", "num": 7, "call": "REL", "name": "Religion", "loop": church, "coming": church_up},
        {"id": "ontv", "num": 8, "call": "NEWS", "name": "Kannapolis on TV", "loop": ontv},
        {"id": "music", "num": 9, "call": "TUNE", "name": "Hometown Music", "loop": music, **({} if music else {"soon": "Kameron Marlowe and George Clinton: coming soon"})},
        {"id": "gem", "num": 10, "call": "GEM", "name": "The Gem", "loop": gem},
        {"id": "swap", "num": 11, "call": "SWAP", "name": "Swap 'N Shop", "loop": swap_loop, "pages": swap},
        {"id": "hist", "num": 12, "call": "HIST", "name": "Historical Moments", "loop": hist},
        {"id": "wond", "num": 13, "call": "WOND", "name": "A.L. Brown Wonders", "loop": wond},
        {"id": "wx", "num": 14, "call": "WX", "name": "Local Weather", "loop": [WEATHER], "radar": radar_map()},
    ]
    for c in channels:
        if not c["loop"] and not c.get("soon"):
            log(f"ktv: channel {c['num']} ({c['name']}) has nothing to play this run")
    write_json("ktv.json", {"generated": now.isoformat(timespec="minutes"), "epoch": EPOCH, "guide": GUIDE, "channels": channels,
                            "known": look.used})
    print(f"ktv: {sum(len(c['loop']) for c in channels)} videos on {len(channels)} channels; {look.fetched} running times read")


if __name__ == "__main__":
    main()
