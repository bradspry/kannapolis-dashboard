"""School boards and superintendents for the Schools tab: the Kannapolis City, Cabarrus County and Rowan-Salisbury Boards of Education.
Cabarrus County and Rowan-Salisbury are read daily from each district's own website, waiting 5 seconds between requests to a site (each site's robots.txt
Crawl-delay). Each board: its members (name, office, and where the district gives them: email, phone, photo, the year
they began serving), its meetings (date, time, kind, place), minutes, recordings, how to address the board, and its
policy manual. Each district's superintendent from its superintendent page (name, photo, contact), for the district's
calendar widget.

Kannapolis City Schools: its site's Cloudflare check refuses automated readers (GitHub's servers and
Brad's, Dec. 3, 2026), so nothing is requested there. Its board and superintendent are in data/manual/boards.json, as
read Nov. 30 and Dec. 1, 2026, and updated by hand after a look in a browser.

Cabarrus County Schools (cabarrus.k12.nc.us/boe and /minutesarchive): members with photos and emails; minutes through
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
    """Keep earlier dates. A refreshed day can have both a work session and a business meeting."""
    for m in fresh:
        if dt.date.fromisoformat(m["date"]).isoformat() != m["date"] or not isinstance(m["kind"], str) or not m["kind"].strip():
            raise ValueError("invalid meeting date or kind")
        for field in ("time", "end", "closed"):
            if m.get(field) is not None and not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", m[field]):
                raise ValueError("invalid meeting time")
    days = {m["date"] for m in fresh}
    kept = [m for m in prev.get("meetings", []) if m["date"] not in days]
    # A corrected time for the same kind replaces the earlier listing, as before.
    current = {(m["date"], m["kind"]): m for m in fresh}
    return sorted([*kept, *current.values()], key=lambda m: (m["date"], m.get("time") or "", m["kind"]))


def ordered(members: list[dict]) -> list[dict]:
    rank = lambda t: 0 if re.search(r"^(Board )?Chair", t) else 1 if re.search(r"Vice", t) else 2  # noqa: E731
    return sorted(members, key=lambda m: (rank(m["title"]), m["name"].split()[-1]))


def apply_roster(members: list[dict], r: dict | None, who: str) -> tuple[list[dict], dict | None]:
    """A board change the district's page hasn't caught up with (data/manual/boards.json `roster`): members who left
    come off, new ones go on (no photo or email until the page lists them), and the chair and vice chair are set.
    Applied only while the page still names someone who left; after that the page is current and the roster is ignored."""
    if not r or not any(m["name"] in r["left"] for m in members):
        if r:
            log(f"{who}: the district's page has caught up with the {r['as_of']} board change; the hand-kept roster can be removed")
        return members, None
    out = [m for m in members if m["name"] not in r["left"]]
    out += [{"name": n, "title": "Board Member", "email": None, "phone": None, "photo": None} for n in r["joined"] if n not in {m["name"] for m in out}]
    for m in out:
        m["title"] = "Board Chair" if m["name"] == r["chair"] else "Board Vice Chair" if m["name"] == r["vice_chair"] else "Board Member"
    log(f"{who}: applied the {r['as_of']} board change by hand (the district's page still lists {', '.join(n for n in r['left'] if n in {x['name'] for x in members})})")
    return out, {"as_of": r["as_of"], "source": r["source"], "label": r["source_label"]}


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
    # Since Dec 9, 2026 each member is a two-column block: a portrait, then the name in <strong> with the office
    # (Chair / Vice Chair; none for members) after a <br>, then "Term: … | Email". The alt text describes the photo,
    # not the person, and the page no longer gives each member a phone.
    for src, rest in re.findall(r'<img alt="[^"]*" src="(https://files\.smartsites\.parentsquare\.com/3048/[^"]+)"[^>]*>(?=(.{0,2500}))', page, re.S):
        rest = re.split(r"<img ", rest, maxsplit=1)[0]  # this member's part only
        name = re.search(r"<strong>(.*?)</strong>", rest, re.S)
        if not name or not re.search(r"Term:? ", rest):
            continue
        office = re.search(r"</strong>\s*<br\s*/?>\s*(.*?)</p>", rest, re.S)
        office = text(office.group(1)) if office else ""
        email = re.search(r'mailto:([\w.+-]+@[\w.-]+)"', rest)
        members.append({"name": text(name.group(1)), "title": f"Board {office}" if office in ("Chair", "Vice Chair") else "Board Member",
                        "email": email.group(1).lower() if email else None, "phone": None, "photo": headshot(th, src)})
    if len(members) < 5:
        raise RuntimeError(f"ccs board: only {len(members)} members read from {CCS}/boe; its layout may have changed")
    members, roster_note = apply_roster(members, hand.get("roster"), "ccs board")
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
            "members": ordered(members), "roster_note": roster_note, "meetings": keep_meetings(prev, hand["meetings"]), "minutes": minutes[:40],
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
        m = re.match(r"\s*([A-Z][a-z]+ \d{1,2}, \d{4})(?:\s{2,}|\t)(\S.*?)(?:\s{2,}|\t)(\S.*?)\s*$", line)
        if not m:
            continue
        try:
            date = dt.datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat()
        except ValueError:
            log("rss board: unreadable meeting date; skipping one row")
            continue
        # The status may be in the time column or a label on the meeting kind.
        label = m.group(3).strip()
        kind = re.sub(r"^cancell?ed\s*[:\-–—]\s*|\s*(?:\(cancell?ed\)|[\-–—]\s*cancell?ed)$", "", label, flags=re.I)
        cancelled = "CANCEL" in m.group(2).upper() or kind != label
        if "Work Session" in kind:
            kind = re.sub(r"\s+Meeting$", "", kind)
        meetings.append({"date": date, "kind": kind or label, "time": None if cancelled else clock(m.group(2)),
                         "cancelled": cancelled or None, "place": hand["place"]})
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
    for k in ("ccs", "rss"):
        if k not in out:
            log(f"superintendents: {k}'s page didn't name one; its layout may have changed")
    return out


def main() -> None:
    hand = json.loads((MANUAL / "boards.json").read_text())
    b = hand["kcsboard"]  # kept by hand; "generated" is the day it was last read
    write_json("kcsboard.json", {"generated": b["checked"], **b})
    for slug, fn in (("ccsboard", ccs), ("rssboard", rss)):
        prev_file = OUT / f"{slug}.json"
        prev = json.loads(prev_file.read_text()) if prev_file.exists() else {}
        th = Thumbs(slug, width=240)
        try:
            b = fn(prev, th, hand[slug])
        except Exception as e:  # noqa: BLE001 - one district's site changing leaves the others (and keeps its last copy)
            log(f"{slug}: FAILED ({type(e).__name__}: {e}); keeping the last copy")
            # CCS dates are maintained separately. A roster or minutes outage must not
            # block a correction, or make the saved roster and photos look newly read.
            if slug == "ccsboard" and prev.get("generated"):
                try:
                    fresh = hand[slug]["meetings"]
                    if not fresh:
                        continue
                    meetings = keep_meetings(prev, fresh)
                except (KeyError, TypeError, ValueError, AttributeError):
                    log("ccs board: hand-kept meetings unreadable; keeping the last dates")
                else:
                    if meetings != prev.get("meetings"):
                        log("ccs board: using updated meeting dates with the saved board")
                        write_json("ccsboard.json", {**prev, "meetings": meetings})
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
    sup["kcs"] = {k: v for k, v in hand["kcs_superintendent"].items() if k != "checked"}
    sup = {k: sup.get(k) or prev.get(k) for k in ("kcs", "ccs", "rss") if sup.get(k) or prev.get(k)}
    log("superintendents: " + "; ".join(f"{k} {v['name']}" for k, v in sup.items()))
    write_json("superintendents.json", sup)


if __name__ == "__main__":
    main()
