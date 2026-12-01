"""School boards and superintendents for the Schools tab: the Kannapolis City, Cabarrus County and Rowan-Salisbury Boards of Education.
Read daily from each district's own website, waiting 5 seconds between requests to a site (each site's robots.txt
Crawl-delay). Each board: its members (name, office, and where the district gives them: email, phone, photo, the year
they began serving), its meetings (date, time, kind, place), minutes, recordings, how to address the board, and its
policy manual. Each district's superintendent from its superintendent page (name, photo, contact), for the district's
calendar widget.

Kannapolis City Schools (kcs.k12.nc.us/board-of-education and its Meeting Dates, Meeting Minutes and Public Comment
pages): members with photos, emails, phones and first year; the next five meetings the Meeting Dates page lists
(meetings already read are kept); every meeting's minutes, linked (the PDFs are under /fs/, which robots.txt keeps
crawlers out of, so they're linked, never fetched). The district's YouTube channel carries no board meetings.

Cabarrus County Schools (cabarrus.k12.nc.us/boe and /minutesarchive): members with photos, emails and the phone each
is listed with (the Education Center's main number); minutes through
the last full school year. Its meeting calendar, agendas, this year's minutes and public participation rules are on
its Diligent Community portal, whose robots.txt turns away all crawlers, so they are hand-kept from the portal's
pages in data/manual/boards.json and linked; recordings from the district's YouTube playlist of board meetings.

Rowan-Salisbury Schools (rssed.org/board-of-education-home, /communications-to-the-board2): members as the board
page's photo caption names them (chair and vice chair marked), the regular schedule, the seats up for election; meeting
dates from the district's linked Google Doc (read as plain text, Google Docs' export); recordings from the board's
Vimeo channel feed. Agendas and minutes are on Simbli (eBoard), which blocks automated readers, so it's linked."""
from __future__ import annotations

import base64
import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, Thumbs, face_crop, log, write_json

_last: dict[str, float] = {}


def get(url: str, delay: float = 5.0) -> str:
    host = urllib.parse.urlsplit(url).netloc
    wait = delay - (time.monotonic() - _last.get(host, 0.0))
    if wait > 0:
        time.sleep(wait)
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=40) as r:
        _last[host] = time.monotonic()
        return r.read().decode("utf-8-sig", "replace")


def text(s: str) -> str:
    return re.sub(r"\s+([,.;])", r"\1", re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s)))).strip()


def clock(s: str) -> str | None:
    """'5:30 p.m.', '6:00 PM' -> '17:30', '18:00'"""
    m = re.search(r"(\d{1,2}):(\d{2})\s*([ap])\.?\s*m", s, re.I)
    return f"{int(m.group(1)) % 12 + (12 if m.group(3).lower() == 'p' else 0):02d}:{m.group(2)}" if m else None


def headshot(th: Thumbs, url: str | None) -> str | None:
    """A square crop around the face, or the plain small copy when no face is found."""
    small = th.get(url) if url else None
    if not small or not small.startswith("thumbs/"):
        return small
    face = small.replace(".jpg", "-face.jpg")
    if (OUT / face).exists() or face_crop(OUT / small, OUT / face, 240):
        th.used.add(face.split("/", 1)[1])
        return face
    return small


def keep_meetings(prev: dict, fresh: list[dict]) -> list[dict]:
    """Meetings read before stay (so the last one held stays on the widget); fresh ones replace them by date."""
    by = {m["date"]: m for m in prev.get("meetings", [])}
    by.update({m["date"]: m for m in fresh})
    return sorted(by.values(), key=lambda m: (m["date"], m.get("time") or ""))


def ordered(members: list[dict]) -> list[dict]:
    rank = lambda t: 0 if re.search(r"^(Board )?Chair", t) else 1 if re.search(r"Vice", t) else 2  # noqa: E731
    return sorted(members, key=lambda m: (rank(m["title"]), m["name"].split()[-1]))


# ---------- Kannapolis City Schools ----------
KCS = "https://www.kcs.k12.nc.us"
KCS_BOARD = f"{KCS}/board-of-education"


def kcs_main(page: str) -> str:
    i = page.find('<main id="fsPageContent"')
    j = page.find("</main>", i)
    if i < 0 or j < 0:
        raise RuntimeError("kcs board: no main content; the page layout may have changed")
    return page[i:j]


def kcs(prev: dict, th: Thumbs) -> dict:
    page = kcs_main(get(KCS_BOARD))
    members, staff = [], None
    for block in re.split(r'<div class="fsElement fsLayout fsTwoColumnLayout', page)[1:]:
        name = re.search(r"<h2>\s*((?:Mr|Mrs|Ms|Dr)\.?\s+[^<]+?)\s*</h2>", block)
        email = re.search(r"Email:\s*</strong>\s*([\w.+-]+@[\w.-]+)", block)
        if not (name and email):
            continue
        phone = re.search(r"Phone:\s*</strong>\s*([\d-]{12})", block)
        role = re.search(r"<strong>\s*([^<]*?(?:Chair|Member|Specialist)[^<]*?)\s*</strong>", block)
        since = re.search(r"Began serving in (\d{4})", block)
        photo = re.search(r'data-image-sizes="([^"]+)"', block)
        photo_url = None
        if photo:
            sizes = json.loads(html.unescape(photo.group(1)).replace("%22", '"'))
            photo_url = next((s["url"] for s in sizes if s["width"] >= 256), sizes[-1]["url"]) if sizes else None
        m = {"name": re.sub(r"^(Mr|Mrs|Ms|Dr)\.?\s+", "", name.group(1)).strip(), "title": role.group(1).strip() if role else "Board Member",
             "since": int(since.group(1)) if since else None, "email": email.group(1), "phone": phone.group(1) if phone else None,
             "photo": th.get(photo_url) if photo_url else None}
        if "Specialist" in m["title"]:
            staff = m
        else:
            members.append(m)
    if len(members) < 3:
        raise RuntimeError(f"kcs board: only {len(members)} members read from {KCS_BOARD}; its layout may have changed")

    t = text(kcs_main(get(f"{KCS_BOARD}/meeting-dates")))
    day = r"(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday), [A-Z][a-z]+ \d{1,2}, \d{4}"
    meetings = []
    for m in re.finditer(rf"({day}) about .*?(?={day} about|Load More|$)", t):
        seg = m.group(0)
        closed, regular = re.search(r"Closed Session: ([\d:]+ [ap]\.m\.)", seg), re.search(r"Regular Session: ([\d:]+ [ap]\.m\.)", seg)
        where = re.search(r"Location: (.+?)$", seg)
        meetings.append({"date": dt.datetime.strptime(m.group(1).split(", ", 1)[1], "%B %d, %Y").date().isoformat(), "kind": "Regular Meeting",
                         "time": clock(regular.group(1)) if regular else None, "closed": clock(closed.group(1)) if closed else None,
                         "place": where.group(1).strip() if where else None})
    if not meetings:
        raise RuntimeError("kcs board: no meeting dates read; the page layout may have changed")

    page = kcs_main(get(f"{KCS_BOARD}/meeting-minutes"))
    minutes = []
    for panel in re.split(r'<section class="fsElement fsPanel', page)[1:]:
        for href, label in re.findall(r'<a [^>]*href="(/fs/resource-manager/view/[0-9a-f-]+)"[^>]*>(.*?)</a>', panel, re.S):
            d = re.match(r"([A-Z][a-z]+ \d{1,2}, \d{4})(.*)", text(label))
            if d:
                minutes.append({"date": dt.datetime.strptime(d.group(1), "%B %d, %Y").date().isoformat(), "title": d.group(2).strip() or None, "url": KCS + href})
    minutes.sort(key=lambda m: m["date"], reverse=True)

    try:
        page = kcs_main(get(f"{KCS_BOARD}/public-comment"))
        policy = re.search(r'<a [^>]*href="([^"]+)"[^>]*>\s*Policy 2310', page)
        comment = {"paragraphs": [p for p in (text(x) for x in re.findall(r"<p>(.*?)</p>", page, re.S)) if len(p) > 40],
                   "policy": html.unescape(policy.group(1)) if policy else None, "source": f"{KCS_BOARD}/public-comment"}
    except Exception as e:  # noqa: BLE001 - the rest still shows
        log(f"kcs board: public comment page unreadable ({e}); keeping the last copy")
        comment = prev.get("public_comment")
    return {"id": "kcsboard", "district": "Kannapolis City Schools", "name": "Kannapolis City Board of Education", "short": "KCS Board of Education",
            "members": ordered(members), "staff": staff, "meetings": keep_meetings(prev, meetings), "minutes": minutes[:40],
            "minutes_link": f"{KCS_BOARD}/meeting-minutes", "dates_link": f"{KCS_BOARD}/meeting-dates", "public_comment": comment,
            "place": "KCS Administrative Office, 100 Denver Street, Kannapolis", "phone": "704-938-1131",
            "policy_manual": "https://www.boardpolicyonline.com/bl/?b=kannapolis_cs", "source": KCS_BOARD,
            "videos": [], "video_note": "The district doesn't post board meeting recordings."}


# ---------- Cabarrus County Schools ----------
CCS = "https://www.cabarrus.k12.nc.us"
CCS_PLAYLIST = "PLC9l3bAWkCyitTzhInQ1jR99Dz1eiIJLi"


def youtube(playlist: str, match: str) -> list[dict]:
    ns = {"a": "http://www.w3.org/2005/Atom", "media": "http://search.yahoo.com/mrss/", "yt": "http://www.youtube.com/xml/schemas/2015"}
    root = ET.fromstring(get(f"https://www.youtube.com/feeds/videos.xml?playlist_id={playlist}", delay=1))
    out = []
    for e in root.findall("a:entry", ns):
        title = e.findtext("a:title", "", ns)
        if not re.search(match, title, re.I):
            continue
        vid = e.findtext("yt:videoId", "", ns)
        d = re.search(r"([A-Z][a-z]+\.? \d{1,2}, \d{4})", title)
        date = None
        if d:
            for fmt in ("%B %d, %Y", "%b. %d, %Y", "%b %d, %Y"):
                try:
                    date = dt.datetime.strptime(d.group(1).replace("Sept.", "Sep."), fmt).date().isoformat()
                    break
                except ValueError:
                    pass
        kind = re.search(r"(Business Meeting|Work Session|Planning Session|Legislative Meeting|Budget Work Session|Public Hearing)", title, re.I)
        out.append({"id": vid, "title": title.strip(), "date": date or e.findtext("a:published", "", ns)[:10], "kind": kind.group(1).title() if kind else "Meeting",
                    "posted": e.findtext("a:published", "", ns)[:10], "url": f"https://www.youtube.com/watch?v={vid}", "thumb": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"})
    return sorted(out, key=lambda v: v["date"], reverse=True)


def ccs(prev: dict, th: Thumbs, hand: dict) -> dict:
    page = get(f"{CCS}/boe")
    members = []
    for alt, src, rest in re.findall(r'<img alt="([^"]+?, Board [^"]+)" src="([^"]+)"[^>]*>(?=(.{0,1500}))', page, re.S):
        rest = re.split(r'<img alt="[^"]+, Board ', rest, maxsplit=1)[0]  # this member's part only
        name, title = alt.split(", ", 1)
        email = re.search(r'mailto:([\w.+-]+@[\w.-]+)"', rest)
        phone = re.search(r"\(\d{3}\) \d{3}-\d{4}", rest)
        members.append({"name": name.strip(), "title": title.strip(), "email": email.group(1).lower() if email else None,
                        "phone": phone.group(0) if phone else None, "photo": headshot(th, src)})
    if len(members) < 5:
        raise RuntimeError(f"ccs board: only {len(members)} members read from {CCS}/boe; its layout may have changed")
    page = get(f"{CCS}/minutesarchive")
    minutes = []
    for href, label in re.findall(r'<a[^>]+href="(https://files\.smartsites\.parentsquare\.com/3048/[^"]+\.pdf)"[^>]*>(.*?)</a>', page, re.S):
        d = re.match(r"(\d{2}) (\d{2}) (\d{4}) (.+)", text(label))
        if d:
            minutes.append({"date": f"{d.group(3)}-{d.group(1)}-{d.group(2)}", "title": re.sub(r"\s*(Meeting )?Minutes\s*$", "", re.sub(r"\s+pdf$", "", d.group(4))).strip(), "url": href})
    minutes = sorted({m["url"]: m for m in minutes}.values(), key=lambda m: m["date"], reverse=True)
    try:
        videos = youtube(CCS_PLAYLIST, r"board|boe")
    except Exception as e:  # noqa: BLE001
        log(f"ccs board: YouTube playlist unreadable ({e}); keeping the last list")
        videos = prev.get("videos", [])
    return {"id": "ccsboard", "district": "Cabarrus County Schools", "name": "Cabarrus County Board of Education", "short": "CCS Board of Education",
            "members": ordered(members), "meetings": keep_meetings(prev, hand["meetings"]), "minutes": minutes[:40],
            "minutes_link": f"{CCS}/minutesarchive", "minutes_note": hand["minutes_note"], "dates_link": hand["dates_link"], "agenda_link": hand["agenda_link"],
            "public_comment": hand["public_comment"], "place": hand["place"], "phone": "(704) 260-5600", "clerk_email": hand.get("clerk_email"),
            "policy_manual": f"{CCS}/2731_2", "source": f"{CCS}/boe", "videos": videos[:12],
            "video_link": f"https://www.youtube.com/playlist?list={CCS_PLAYLIST}", "live_link": "https://www.youtube.com/@cabcoschools/live"}


# ---------- Rowan-Salisbury Schools ----------
RSS = "https://www.rssed.org"
RSS_DATES = "https://docs.google.com/document/d/1Gp7PTECDNQ2e0s5Uj_IU12-BeL5xVCXG"


def rss(prev: dict, th: Thumbs, hand: dict) -> dict:
    page = get(f"{RSS}/board-of-education-home")
    t = text(re.sub(r"(?s)<(script|style)\b.*?</\1>", " ", page))
    cap = re.search(r"RSS Board of Education ((?:(?!RSS Board of Education).)+?) The Rowan-Salisbury Board of Education is made up", t)
    if not cap:
        raise RuntimeError("rss board: no member caption on the board page; its layout may have changed")
    members = []
    for part in re.findall(r"(?:Dr\. )?[A-Z][a-z]+ [A-Z][\w'-]+(?: \((?:Chair|Vice-Chair)\))?", cap.group(1)):
        office = re.search(r"\((Chair|Vice-Chair)\)", part)
        members.append({"name": re.sub(r"\s*\(.*?\)", "", part).strip(), "title": "Board Chair" if office and office.group(1) == "Chair" else "Board Vice Chair" if office else "Board Member"})
    if len(members) != 7:
        raise RuntimeError(f"rss board: read {len(members)} names from the caption, expected 7: {cap.group(1)}")
    # Phones, seats, areas and terms from the board's Simbli page (hand-kept: Simbli blocks automated readers), matched
    # by name; a member the district's page names who isn't in the hand-kept list shows without them.
    extra = hand.get("members", {})
    for m in members:
        x = extra.get(re.sub(r"^Dr\. ", "", m["name"]))
        if x:
            m.update({k: v for k, v in x.items() if v is not None})
        else:
            log(f"rss board: {m['name']} isn't in data/manual/boards.json's Simbli list; update it from the board's Simbli page")
    photo = re.search(r'<img[^>]+src="(https://files\.smartsites\.parentsquare\.com/7521/[^"]+)"[^>]*>(?:(?!<img).){0,800}?Kathy Sanborn', page, re.S)
    sched = re.search(r"(The Rowan-Salisbury Board of Education typically meets .+?business meetings are held every fourth Monday at [\d:]+ [ap]\.m\.)", t)
    terms = re.findall(r"Term expires in (\d{4}): (.+?)(?= Term expires| For more information|$)", t)
    comment_page = get(f"{RSS}/communications-to-the-board2")
    i = comment_page.find("Rules:")
    if i < 0:
        raise RuntimeError("rss board: no rules on the Communications to the Board page; its layout may have changed")
    rules = [text(x) for x in re.findall(r"<(?:p|li)[^>]*>(.*?)</(?:p|li)>", comment_page[i:], re.S)]
    rules = [r for r in rules if len(r) > 20 and not r.startswith("Rules")]
    j = next((k for k, r in enumerate(rules) if re.search(r"courteous", r)), len(rules) - 1)
    meetings = []
    for line in get(f"{RSS_DATES}/export?format=txt", delay=1).splitlines():
        m = re.match(r"\s*([A-Z][a-z]+ \d{1,2}, \d{4})\s{2,}(\S.*?)\s{2,}(\S.*?)\s*$", line)
        if not m:
            continue
        cancelled = "CANCEL" in m.group(2).upper()
        meetings.append({"date": dt.datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat(), "kind": re.sub(r"\s+Meeting$", "", m.group(3).strip()) if "Work Session" in m.group(3) else m.group(3).strip(),
                         "time": None if cancelled else clock(m.group(2)), "cancelled": cancelled or None, "place": hand["place"]})
    if not meetings:
        raise RuntimeError("rss board: no meeting dates in the district's Google Doc; its layout may have changed")
    videos = []
    try:
        root = ET.fromstring(get("https://vimeo.com/rssboe/videos/rss", delay=1))
        for it in root.iter("item"):
            title, link = it.findtext("title", ""), it.findtext("link", "")
            d = re.match(r"(\d{4})-(\d{1,2})-(\d{1,2})", title)
            thumb = it.find("{http://search.yahoo.com/mrss/}content/{http://search.yahoo.com/mrss/}thumbnail")
            if d:
                videos.append({"title": title, "date": f"{d.group(1)}-{int(d.group(2)):02d}-{int(d.group(3)):02d}", "url": link,
                               "thumb": thumb.get("url") if thumb is not None else None, "posted": dt.datetime.strptime(it.findtext("pubDate", "")[:16], "%a, %d %b %Y").date().isoformat()})
    except Exception as e:  # noqa: BLE001
        log(f"rss board: Vimeo feed unreadable ({e}); keeping the last list")
        videos = prev.get("videos", [])
    return {"id": "rssboard", "district": "Rowan-Salisbury Schools", "name": "Rowan-Salisbury Board of Education", "short": "RSS Board of Education",
            "members": ordered(members), "group_photo": th.get(photo.group(1)) if photo else None, "schedule": sched.group(1) if sched else None,
            "terms": [{"year": int(y), "seats": s.strip()} for y, s in terms], "meetings": keep_meetings(prev, meetings),
            "minutes": [], "minutes_link": "https://simbli.eboardsolutions.com/SB_Meetings/SB_MeetingListing.aspx?S=800",
            "agenda_link": "https://simbli.eboardsolutions.com/SB_Meetings/SB_MeetingListing.aspx?S=800", "dates_link": RSS_DATES,
            "public_comment": {"paragraphs": [hand["comment_time"], *rules[: j + 1]], "source": f"{RSS}/communications-to-the-board2"}, "place": hand["place"],
            "staff": hand.get("staff"), "simbli": hand.get("simbli"),
            "policy_manual": "https://boardpolicyonline.com/bl/?b=rowan_salisbury_new", "source": f"{RSS}/board-of-education-home",
            "videos": sorted(videos, key=lambda v: v["date"], reverse=True)[:12], "video_link": "https://vimeo.com/rssboe"}


# ---------- Superintendents ----------
def superintendents(th: Thumbs) -> dict:
    """Each district's superintendent, from the district's own superintendent page: name, photo (a face crop), when
    sworn in where the page says, a phone or email the page gives (else the district office's main number)."""
    out = {}
    page = kcs_main(get(f"{KCS}/our-district/superintendent"))
    name = re.search(r"((?:Dr|Mr|Mrs|Ms)\.\s+[A-Z][\w.]*(?:\s+[A-Z][\w.'-]*){1,3})\s*(?:&nbsp;|\s|<[^>]+>)*Superintendent\s*-\s*Kannapolis City Schools", html.unescape(page))
    photo = re.search(r'data-image-sizes="([^"]+)"', page)
    url = None
    if photo:
        sizes = json.loads(html.unescape(photo.group(1)).replace("%22", '"'))
        url = next((x["url"] for x in sizes if x["width"] >= 512), sizes[-1]["url"]) if sizes else None
    if name:
        # The page's photo is a candid one (TB1_9055.jpg); while it's still up, show KCS's official portrait instead,
        # from the district's Facebook post (https://www.facebook.com/share/p/1CB1EvrE4q/), kept by hand.
        photo = "photos/schools/kcs-superintendent.jpg" if url and "TB1_9055" in url else headshot(th, url)
        out["kcs"] = {"name": text(name.group(1)), "photo": photo, "phone": "704-938-1131", "page": f"{KCS}/our-district/superintendent"}
        # Email: the staff directory's Superintendent entry (search by last name; the page writes each address reversed)
        last = text(name.group(1)).split()[-1]
        q = urllib.parse.urlencode({"const_search_role_ids": 1, "const_search_last_name": last})
        try:
            d = html.unescape(get(f"{KCS}/our-district/our-staff?{q}"))
            m = re.search(r"Titles:\s*(?:<[^>]+>|\s)*Superintendent\b.*?insertEmail\([^,]+,\s*\"([^\"]+)\",\s*\"([^\"]+)\"", d, re.S)
            if m:
                out["kcs"].update(email=f"{m.group(2)[::-1]}@{m.group(1)[::-1]}",
                                  note="Email from the district's staff directory; the phone is the district office's main number.")
            else:
                log("superintendents: kcs's staff directory didn't list the superintendent's email; its layout may have changed")
        except Exception as e:  # noqa: BLE001
            log(f"superintendents: kcs staff directory unreadable ({e})")
    page = get(f"{CCS}/5133_3")
    name = re.search(r"Superintendent:\s*((?:Dr|Mr|Mrs|Ms)\.\s+[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*)?)", text(page))
    about = get(f"{CCS}/5130_3")
    photo = re.search(r'<img alt="Picture of [^"]*" src="([^"]+)"', about)
    sworn = re.search(r"sworn in as Superintendent of Cabarrus County Schools on ([A-Z][a-z]+ \d{1,2})(?:st|nd|rd|th)?, (\d{4})", text(about))
    if name:
        out["ccs"] = {"name": name.group(1), "photo": headshot(th, photo.group(1)) if photo else None, "phone": "704-260-5600",
                      "since": dt.datetime.strptime(f"{sworn.group(1)} {sworn.group(2)}", "%B %d %Y").date().isoformat() if sworn else None, "page": f"{CCS}/5130_3"}
        # Email: the address behind the Office of the Superintendent page's "Contact Superintendent" form (base64 in the link)
        mail = re.search(r'data-email="([A-Za-z0-9+/=]+)"[^>]*>\s*Contact Superintendent', page)
        if mail:
            out["ccs"].update(email=base64.b64decode(mail.group(1)).decode(),
                              note="Email: the address the district's Contact Superintendent form sends to; the phone is the district office's main number.")
        else:
            log("superintendents: ccs's page had no Contact Superintendent address; its layout may have changed")
    page = get(f"{RSS}/superintendent")
    t = text(re.sub(r"(?s)<(script|style)\b.*?</\1>", " ", page))
    name = re.search(r"About the Superintendent ((?:Dr|Mr|Mrs|Ms)\.\s+[A-Z][\w.'-]*(?:\s+[A-Z][\w.'-]*){1,2})", t)
    email = re.search(r'mailto:(superintendent@[\w.-]+)"', page)
    photo = re.search(r'<img[^>]+src="(https://files\.smartsites\.parentsquare\.com/7521/[^"]*headshot[^"]*)"', page, re.I)
    if name:
        out["rss"] = {"name": name.group(1), "photo": headshot(th, html.unescape(photo.group(1))) if photo else None,
                      "email": email.group(1) if email else None, "page": f"{RSS}/superintendent"}
    for k in ("kcs", "ccs", "rss"):
        if k not in out:
            log(f"superintendents: {k}'s page didn't name one; its layout may have changed")
    return out


def main() -> None:
    hand = json.loads((MANUAL / "boards.json").read_text())
    for slug, fn in (("kcsboard", kcs), ("ccsboard", ccs), ("rssboard", rss)):
        prev_file = OUT / f"{slug}.json"
        prev = json.loads(prev_file.read_text()) if prev_file.exists() else {}
        th = Thumbs(slug, width=240)
        try:
            b = fn(prev, th) if slug == "kcsboard" else fn(prev, th, hand[slug])
        except Exception as e:  # noqa: BLE001 - one district's site changing leaves the others (and keeps its last copy)
            log(f"{slug}: FAILED ({type(e).__name__}: {e}); keeping the last copy")
            continue
        for v in b["videos"][:6]:  # the previews shown: small copies (the feeds' images are up to 960px wide)
            if v.get("thumb") and not v["thumb"].startswith("thumbs/"):
                v["thumb"] = th.get(v["thumb"]) or v["thumb"]
        th.prune()
        today = dt.date.today().isoformat()
        nxt = next((m for m in b["meetings"] if m["date"] >= today and not m.get("cancelled")), None)
        log(f"{slug}: {len(b['members'])} members ({', '.join(m['name'] for m in b['members'])}); next meeting {nxt['date'] if nxt else 'none listed'}; "
            f"{len(b['minutes'])} minutes; {len(b['videos'])} recordings")
        write_json(f"{slug}.json", b)
    prev_file = OUT / "superintendents.json"
    prev = json.loads(prev_file.read_text()) if prev_file.exists() else {}
    th = Thumbs("supt", width=360)
    try:
        sup = superintendents(th)
        th.prune()
    except Exception as e:  # noqa: BLE001
        log(f"superintendents: FAILED ({type(e).__name__}: {e}); keeping the last copy")
        sup = {}
    sup = {k: sup.get(k) or prev.get(k) for k in ("kcs", "ccs", "rss") if sup.get(k) or prev.get(k)}
    log("superintendents: " + "; ".join(f"{k} {v['name']}" for k, v in sup.items()))
    write_json("superintendents.json", sup)


if __name__ == "__main__":
    main()
