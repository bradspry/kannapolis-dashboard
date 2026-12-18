"""Area news: Kannapolis stories from local TV stations and the Salisbury Post, via Brad's Google Alert.

Adapted from kspider (kspider/sources/googlealerts.py). The alert ("Kannapolis") is a private Atom feed; its
address is GOOGLE_ALERTS_FEED in .env or a GitHub Actions secret. Picked automatically, by these rules only:
  - from an approved outlet (OUTLETS), and about Kannapolis: the city in the headline, or a Kannapolis dateline;
  - crime stories are included (Brad, 2026-11-29: "let's include crime and see how it goes"); set LEAVE_OUT_CRIME
    to leave out headlines with crime words (CRIME);
  - the same story from several outlets becomes one item listing each outlet (headlines within two days of each
    other that share most of their words or three or more, within three days, or two or more within a day).
The feed holds about the 20 newest hits; stories are kept 30 days from run to run.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import os
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from functools import lru_cache
from zoneinfo import ZoneInfo

from common import OUT, USER_AGENT, Thumbs, face_focus, log, write_json

# Approved by Brad, 2026-11-29 (the Independent Tribune is left out on purpose; the Charlotte Business Journal and the Charlotte Observer added);
# WFAE, Spectrum News 1, Axios Charlotte and The Charlotte Ledger added 2026-12-09.
OUTLETS = {
    "salisburypost.com": "Salisbury Post",
    "wbtv.com": "WBTV",
    "wsoctv.com": "WSOC-TV",
    "wcnc.com": "WCNC",
    "qcnews.com": "Queen City News",
    "bizjournals.com/charlotte": "Charlotte Business Journal",  # the site carries every city's edition: Charlotte's only
    "charlotteobserver.com": "Charlotte Observer",
    # Added by Brad, 2026-12-09: regional newsrooms that sometimes report on Kannapolis.
    "wfae.org": "WFAE",
    "spectrumlocalnews.com/nc": "Spectrum News 1",  # the site carries every state's edition: North Carolina's only
    "axios.com/local/charlotte": "Axios Charlotte",  # Axios Local's Charlotte edition only
    "charlotte.axios.com": "Axios Charlotte",
    "thecharlotteledger.com": "The Charlotte Ledger",
}
CRIME = re.compile(r"\b(stab\w*|shoot\w*|shot|gun\w*|kill\w*|murder\w*|homicide|slay\w*|arrest\w*|charged|charges|"
                   r"suspect\w*|wanted|manhunt|assault\w*|robb\w*|burglar\w*|kidnap\w*|abduct\w*|carjack\w*|"
                   r"accused|steal\w*|stole\w*|theft|indict\w*|convicted|sentenced|jail\w*|prison|inmate|deputies search|police search|"
                   r"armed|drugs?|fentanyl|trafficking|sex offender|missing|amber alert|silver alert)\b", re.I)
LEAVE_OUT_CRIME = False
DAYS = 30
A = "{http://www.w3.org/2005/Atom}"
ZONE = ZoneInfo("America/New_York")
SUFFIX = re.compile(r"\s*[|–—-]\s*(wfae( 90\.7)?|spectrum news( 1)?|axios charlotte|axios|the charlotte ledger|charlotte observer|charlotte business journal|bizjournals|salisbury post|wbtv|wsoc[- ]?tv|wsoc|wcnc(\.com)?|qcnews(\.com)?|queen city news|fox 46.*)\s*$", re.I)


def plain(s: str | None) -> str:
    return re.sub(r"\s+", " ", html.unescape(html.unescape(re.sub(r"<[^>]+>", "", s or "")))).strip()


JUNK = re.compile(r"(Updated:|\bResize|Live Streams|Most Read|AdChoices|Ad Choices|Sign Up|Newsletters|Subscribe|First Alert|Click here|Stream Now|Tracking the Tropics)", re.I)


def excerpt(text: str) -> str:
    """Google's excerpt, or "" when it is page furniture (a "Most Read" list, a video player, an update stamp on
    another story) rather than the story's own words."""
    return "" if JUNK.search(text) else text


def outlet(url: str) -> str | None:
    u = urllib.parse.urlparse(url)
    host, path = u.netloc.lower().removeprefix("www."), u.path.lower()
    for key, name in OUTLETS.items():
        dom, _, prefix = key.partition("/")
        if (host == dom or host.endswith("." + dom)) and (not prefix or path.startswith(f"/{prefix}/")):
            return name
    return None


def fetch(url: str, retries: int = 3) -> bytes:
    last = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            last = e
    raise RuntimeError(f"couldn't read the alert feed: {last}")


def hits(xml: bytes) -> list[dict]:
    out = []
    entries = ET.fromstring(xml).findall(f"{A}entry")
    for e in entries:
        href = next((l.get("href") for l in e.findall(f"{A}link")
                     if l.get("rel", "alternate") == "alternate" and l.get("href")), "")
        title = SUFFIX.sub("", plain(e.findtext(f"{A}title")))
        # Atom allows updated without published. Require an offset so a runner's
        # local timezone can never decide which day to assign to the story.
        stamp = e.findtext(f"{A}published") or e.findtext(f"{A}updated") or ""
        try:
            when = dt.datetime.fromisoformat(stamp.strip().replace("Z", "+00:00"))
            url = urllib.parse.parse_qs(urllib.parse.urlparse(href).query).get("url", [href])[0].strip()
            if not when.tzinfo or not title or not urllib.parse.urlparse(url).hostname:
                continue
            day = when.astimezone(ZONE).date().isoformat()
        except (ValueError, OverflowError):
            continue
        out.append((when, {"title": title, "url": url, "date": day,
                           "excerpt": plain(e.findtext(f"{A}content")).removesuffix("...").strip()}))
    if len(entries) != len(out):
        log(f"alerts: couldn't read {len(entries) - len(out)} of {len(entries)} feed entries")
    # Even if the feed changes order, the first publisher leads a same-day story.
    return [h for _, h in sorted(out, key=lambda pair: (pair[0], pair[1]["url"]))]


# Kept by hand: Kannapolis stories the headline/dateline rule misses (Kannapolis named only in the story).
HAND_PICKED = {
    # Brad, Dec. 10, 2026: Cabarrus County Schools also serves Kannapolis, and the $340 million school bond that failed in
    # November 2026 would have funded Kannapolis City Schools too.
    "https://www.charlotteobserver.com/news/local/education/article318477071.html",
}
# Added by hand: stories the alert never carried (Kannapolis isn't named in them), each with the reason. Kept like any hit,
# so they leave after DAYS like the rest.
HAND_ADDED = [
    # Brad, Dec. 12, 2026: Cabarrus students without a permanent home, and Cooperative Christian Ministry (the Crisis Center
    # widget; it serves Kannapolis families) able to meet less than 10% of the need. WSOC-TV, Dec. 11, 2026, 8:21 PM.
    {"title": "Hundreds of students lack permanent housing as need for help surges in Cabarrus County",
     "url": "https://www.wsoctv.com/news/local/hundreds-students-lack-permanent-housing-need-help-surges-cabarrus-county/VWTQWYZW65FU3NKMKEGPIWM3BU/",
     "date": "2026-12-11",
     "excerpt": "Almost 600 Cabarrus County students are spending the holidays without a permanent home, and Cooperative Christian Ministry says its housing programs can serve less than 10% of the need."},
]
HAND_PICKED |= {h["url"] for h in HAND_ADDED}


def keep(h: dict) -> str | None:
    """Why a hit is left out, or None to keep it."""
    if not outlet(h["url"]):
        return "outlet"
    if h["url"] in HAND_PICKED:
        return None
    # In the headline, or a "KANNAPOLIS, N.C." dateline. A mention anywhere in Google's excerpt isn't enough: it is
    # often a "Most Read" sidebar on an unrelated story.
    if not (re.search(r"\b(Kannapolis|K-Town)\b", h["title"], re.I) or re.match(r"\W*KANNAPOLIS\b", h["excerpt"])):
        return "not about Kannapolis"
    if LEAVE_OUT_CRIME and CRIME.search(h["title"]):
        return "crime"
    return None


WORDS = re.compile(r"[a-z0-9']+")
STOP = {"the", "a", "an", "of", "in", "on", "for", "to", "and", "at", "with", "is", "as", "by", "from", "kannapolis", "kannapolis'", "nc",
        "year", "years", "old", "new", "after", "says", "said"}  # "9-year-old" and "12-year-old" aren't the same story


def stem(w: str) -> str:
    """Crude: stabbed, stabbing and stab match; fires and fire match."""
    for end in ("ing", "ed", "es", "s"):
        if w.endswith(end) and len(w) - len(end) >= 3:
            w = w[: -len(end)]
            break
    return w[:-1] if len(w) > 3 and w[-1] == w[-2] else w


# The same headline and URL are compared many times while merging feeds.
@lru_cache(maxsize=512)
def words(t: str) -> frozenset[str]:
    return frozenset(stem(w) for w in WORDS.findall(t.lower()) if w not in STOP and not w.isdigit())


@lru_cache(maxsize=512)
def page_key(url: str) -> tuple[str, str]:
    """An outlet's story by its own address, without the section path: Queen City News files one story under two
    sections (/news/heartwarming-news/<slug>/ and /news/u-s/north-carolina/kannapolis/<slug>/), each headlined
    differently."""
    u = urllib.parse.urlparse(url)
    parts = [p for p in u.path.split("/") if p]
    return (u.netloc.lower().removeprefix("www."), parts[-1] if parts else url)


def same_story(story: dict, h: dict) -> bool:
    """h tells the same story as any headline already in `story`: the same outlet's page (page_key); never another page
    from an outlet the story already has; within a day, two or more words in common
    (outlets word the same news differently: "stabbing suspect" and "man accused of stabbing woman"); within three
    days (a weekly paper runs it later), three or more, or most of the shorter headline's words."""
    hl = h.get("links") or [{"outlet": outlet(h["url"]), "url": h["url"]}]
    pages = {page_key(l["url"]) for l in story["links"] if l.get("url")}
    if any(page_key(l["url"]) in pages for l in hl if l.get("url")):
        return True
    if {l["outlet"] for l in story["links"]} & {l["outlet"] for l in hl}:
        return False  # an outlet's second page is a new development ("search for suspect", then "man arrested")
    d = dt.date.fromisoformat(h["date"])
    days = min(abs((dt.date.fromisoformat(story[k]) - d).days) for k in ("date", "updated") if story.get(k))
    if days > 3:  # no headline rule below applies beyond the three-day window
        return False
    wh = words(h["title"])
    for t in [story["title"], *(l["title"] for l in story["links"])]:
        wt = words(t)
        shared = len(wt & wh)
        if wt and wh and ((days <= 1 and shared >= 2) or (days <= 3 and (shared >= 3 or shared / min(len(wt), len(wh)) >= 0.6))):
            return True
    return False


# ---- Pictures the outlets provide for others to show ---------------------------------------------------------
# Only a picture the outlet itself publishes for syndication: the featured image its WordPress API gives for the
# story (Salisbury Post, Queen City News: looked up by the story's own address), or the picture on the story's item
# in the station's RSS feed (WBTV, WSOC-TV, WCNC: the feeds hold recent stories only, so a story is matched while
# it's there). Never taken from the article page itself. Saved as a small thumbnail, with where the faces are.
WP_API = {"salisburypost.com": "https://www.salisburypost.com", "qcnews.com": "https://www.qcnews.com"}
RSS = {"wbtv.com": "https://www.wbtv.com/arc/outboundfeeds/rss/?outputType=xml",
       "wsoctv.com": "https://www.wsoctv.com/arc/outboundfeeds/rss/?outputType=xml",
       "wcnc.com": "https://www.wcnc.com/feeds/syndication/rss/news/local"}


def host_of(url: str) -> str:
    return urllib.parse.urlparse(url).netloc.lower().removeprefix("www.")


def feed_pictures(wanted: set[str]) -> dict[str, str]:
    """{story url: picture url} from the stations' RSS feeds."""
    out = {}
    for dom, url in RSS.items():
        if dom not in wanted:
            continue
        try:
            xml = fetch(url).decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001
            log(f"alerts: couldn't read {dom}'s feed ({e})")
            continue
        for item in re.findall(r"<item>(.*?)</item>", xml, re.S):
            link = re.search(r"<link>\s*(?:<!\[CDATA\[)?([^<\]]+)", item)
            pic = re.search(r'<(?:media:content|media:thumbnail|enclosure)[^>]*url="([^"]+)"', item)
            if link and pic:
                out[link.group(1).strip().split("?")[0]] = html.unescape(pic.group(1))
    return out


def wp_picture(url: str) -> str | None:
    """The story's featured image, or None when it has none. Raises when the site couldn't be asked, so a timeout
    isn't taken for "no picture"."""
    base = WP_API.get(host_of(url))
    if not base:
        return None
    slug = urllib.parse.urlparse(url).path.rstrip("/").rsplit("/", 1)[-1]
    if not slug:
        return None
    r = json.loads(fetch(f"{base}/wp-json/wp/v2/posts?slug={urllib.parse.quote(slug)}&_embed=wp:featuredmedia&_fields=link,_embedded,_links"))
    try:
        media = (r[0].get("_embedded") or {}).get("wp:featuredmedia") or [] if r else []
        return media[0].get("source_url") if media and isinstance(media[0], dict) else None
    except Exception:  # noqa: BLE001
        return None


def add_pictures(stories: list[dict]) -> None:
    wanted = {host_of(l["url"]) for s in stories if not s.get("image") and not s.get("image_checked")
              for l in s["links"]}
    feeds = feed_pictures(wanted)
    th = Thumbs("alerts", width=480)
    unasked = 0
    for s in stories:
        if s.get("image"):
            th.get(s["image"])  # keep its thumbnail
            continue
        if s.get("image_checked"):
            continue
        missed = False
        for l in s["links"]:
            try:
                src = feeds.get(l["url"].split("?")[0]) or wp_picture(l["url"])
            except Exception:  # noqa: BLE001
                src, missed = None, True  # couldn't ask: ask again next run
            if src:
                s["image"], s["image_from"] = th.get(src), l["outlet"]
                if s["image"].startswith("thumbs/"):
                    s["focus"] = face_focus(OUT / s["image"])
                break
        else:
            unasked += missed
            if not missed and not any(host_of(l["url"]) in RSS for l in s["links"]):  # WordPress: asked once; a feed may still list it
                s["image_checked"] = True
    th.prune()
    if unasked:
        log(f"alerts: couldn't look up the outlet's picture for {unasked} stories; asking again next run")
    log(f"alerts: {sum(1 for s in stories if s.get('image'))} of {len(stories)} stories have the outlet's picture")


OBIT = re.compile(r"obituar", re.I)


def wp_hits() -> list[dict]:
    """When the alert can't be read: the WordPress outlets' own search for "Kannapolis", as alert hits, so the same
    rules (keep, same_story) pick from them."""
    out = []
    for dom, base in WP_API.items():
        try:
            posts = json.loads(fetch(f"{base}/wp-json/wp/v2/posts?search=Kannapolis&per_page=20&_fields=link,title,date,excerpt"))
        except Exception as e:  # noqa: BLE001
            log(f"alerts: couldn't read {OUTLETS[dom]}'s WordPress search ({e})")
            continue
        for p in posts if isinstance(posts, list) else []:
            try:
                title, url = SUFFIX.sub("", plain(p["title"]["rendered"])), p["link"].strip()
                day = dt.date.fromisoformat(p["date"][:10]).isoformat()  # the site's own (Eastern) date
                text = plain(p.get("excerpt", {}).get("rendered")).removesuffix("[…]").strip()
            except (KeyError, TypeError, AttributeError, ValueError):
                continue
            if title and urllib.parse.urlparse(url).hostname:
                out.append((p["date"], {"title": title, "url": url, "date": day, "excerpt": text}))
    return [h for _, h in sorted(out, key=lambda pair: (pair[0], pair[1]["url"]))]


def save_obit_hits(got: list[dict]) -> None:
    """The alert's obituaries (Brad, Dec. 9, 2026: Kannapolis-connected people's obituaries): every hit whose address or
    title says obituary, from any site, kept 60 days in obit_hits.json for build_obits.py, which reads the funeral
    home's own page for a Kannapolis connection (Legacy.com's become leads for Brad). They aren't news stories here."""
    path = OUT / "obit_hits.json"
    saved = json.loads(path.read_text()).get("hits", []) if path.exists() else []
    cutoff = (dt.datetime.now(ZONE).date() - dt.timedelta(days=60)).isoformat()
    by_url = {h["url"]: h for h in saved if h["date"] >= cutoff}
    previous = len(by_url)
    for h in got:
        if h["date"] >= cutoff and OBIT.search(h["url"] + " " + h["title"]):
            by_url.setdefault(h["url"], {k: h[k] for k in ("title", "url", "date")})
    write_json("obit_hits.json", {"hits": list(by_url.values())})
    if len(by_url) > previous:
        log(f"alerts: {len(by_url) - previous} obituary hit(s) saved for the Obituaries step")


def main(seed: list[dict] | None = None) -> None:
    """seed: earlier hits from the same alert (kspider's saved copies), merged in once to start the list."""
    prev = OUT / "alerts.json"
    stories = []
    for s in json.loads(prev.read_text()).get("stories", []) if prev.exists() else []:  # one story saved twice: keep the first
        if not any(page_key(l["url"]) == page_key(m["url"]) for t in stories for l in t["links"] for m in s["links"]):
            stories.append(s)
    feed = os.environ.get("GOOGLE_ALERTS_FEED", "").strip()
    new, dropped, got = [], {}, []
    if not feed:
        log("alerts: GOOGLE_ALERTS_FEED not set; keeping the last list")
        got = wp_hits()  # obituary leads stay the alert's only
    else:
        try:
            got = hits(fetch(feed))
            save_obit_hits(got)
        except Exception as e:  # keep the last list
            log(f"alerts: couldn't read the alert feed ({type(e).__name__}); keeping the last list")
            got = wp_hits()
    for h in [*got, *(seed or []), *HAND_ADDED]:
        why = keep(h)
        if why:
            dropped[why] = dropped.get(why, 0) + 1
        else:
            new.append(h)
    new.sort(key=lambda h: h["date"])  # oldest first: a story's first outlet leads it
    known = {l["url"] for s in stories for l in s["links"]}
    for h in new:
        if h["url"] in known:
            continue
        link = {"outlet": outlet(h["url"]), "url": h["url"], "title": h["title"]}
        match = next((s for s in stories if same_story(s, h)), None)
        if match:
            if all(l["outlet"] != link["outlet"] for l in match["links"]):
                match["links"].append(link)
                match.pop("image_checked", None)  # a new outlet can supply a picture
            match["excerpt"] = match.get("excerpt") or excerpt(h["excerpt"])  # another outlet's words when the first had none
        else:
            stories.append({"title": h["title"], "date": h["date"], "excerpt": excerpt(h["excerpt"]), "links": [link]})
        known.add(h["url"])
    cutoff = (dt.datetime.now(ZONE).date() - dt.timedelta(days=DAYS)).isoformat()
    stories = sorted((s for s in stories if s["date"] >= cutoff), key=lambda s: s["date"], reverse=True)
    if not stories and not prev.exists():
        raise RuntimeError("no area news stories yet")
    add_pictures(stories)
    log(f"alerts: {len(new)} new hits kept; left out {dropped or 'none'}; {len(stories)} stories")
    write_json("alerts.json", {"outlets": list(OUTLETS.values()), "days": DAYS, "stories": stories})


if __name__ == "__main__":
    main()
