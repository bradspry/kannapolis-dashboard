"""Obituaries: the newest posted by Kannapolis' four funeral homes, with their services (News tab; Brad, Dec. 6, 2026),
and Kannapolis roots (Brad, Dec. 9, 2026): people with ties here whose obituaries come from other funeral homes, kept
only when a sentence in the obituary shows the tie (connection(), quoted on the card): Wilkinson's (Concord) and
Gordon's (Mt. Pleasant) newest, screened daily; the Google Alert's obituary hits (obit_hits.json from build_alerts.py),
whose funeral home pages are screened the same way, Legacy.com's posted as leads ("needs a look") since Legacy refuses
this reader; and a hand-kept list (data/manual/obits_roots.json). Hartsell's, Lyerly's and Summersett's sites refuse it.

  whitleys  Whitley's Funeral Home (whitleysfuneralhome.com; Tukios)
  ladys     Lady's Funeral Home & Crematory (ladysfuneralhome.com; Tukios)
  clark     Clark Funeral Home, 923 Indiana St (clarkfuneralhomeinc.com; Tribute Archive)
  brown     Brown's Kannapolis Mortuary (brownkannapolismortuary.net; Tribute Archive)

Clark's and Brown's sites are behind Cloudflare and answer this reader 403 (Dec. 6, 2026), so they're linked, not read.

Where the newest come from: Tukios sites list their obituaries by script, but their obituary sitemaps list every one,
newest first (checked Dec. 6, 2026), so the first 15 addresses there; Tribute Archive sites' Listings page shows the 10
newest in the page. Each obituary's own page is then read once (2 seconds apart) and kept in obits.json: its name,
dates of birth and death, town, picture, and services (visitation, funeral, burial: when and where). Pages already read
aren't read again unless the sitemap says they've changed since (services are often added a day or two later), so a
day costs each site its sitemap or listing page and only the new or changed obituaries.

Kept: deaths in the last 45 days, or with a service still ahead. Nothing is written about anyone that the funeral home
didn't post; the widget links each name to the funeral home's page. robots.txt: Whitley's and Lady's turn away AI
crawlers by name (GPTBot, ClaudeBot and others) and allow everyone else; this reader is the dashboard's own
(kdash-open-data-etl, not an AI crawler). Clark's and Brown's allow everyone but /pax/.
"""
from __future__ import annotations

import datetime as dt
import html
import json
import re
import time
import urllib.parse
import urllib.request

from common import MANUAL, OUT, USER_AGENT, Thumbs, kannapolis_today, log, write_json

HOMES = [
    {"id": "whitleys", "name": "Whitley's Funeral Home", "site": "https://www.whitleysfuneralhome.com", "kind": "tukios", "list": "/obituary-sitemap.xml", "obits": "/obituaries"},
    {"id": "ladys", "name": "Lady's Funeral Home", "site": "https://www.ladysfuneralhome.com", "kind": "tukios", "list": "/obituary-sitemap.xml", "obits": "/obituaries"},
    # Tribute Archive sites, behind Cloudflare: they answer the reader 403 (Dec. 6, 2026), so they're links only, not
    # read ("ta" would read them: set kind back to "ta" if they ever let automated readers in)
    {"id": "clark", "name": "Clark Funeral Home", "site": "https://www.clarkfuneralhomeinc.com", "kind": "link", "list": "/listings", "obits": "/listings"},
    {"id": "brown", "name": "Brown's Kannapolis Mortuary", "site": "https://www.brownkannapolismortuary.net", "kind": "link", "list": "/listings", "obits": "/listings"},
    # Nearby homes, read only for Kannapolis roots (Brad, Dec. 9, 2026): an obituary is kept only if a sentence in it ties
    # the person to Kannapolis (connection() below). Same Tukios sitemaps; robots.txt as Whitley's and Lady's.
    {"id": "wilkinson", "name": "Wilkinson Funeral Home", "site": "https://www.wilkinsonfuneralhome.com", "kind": "tukios", "list": "/obituary-sitemap.xml", "obits": "/obituaries", "roots_only": True, "town": "Concord"},
    {"id": "gordon", "name": "Gordon Funeral Home & Crematory", "site": "https://www.gordonfuneralhome.com", "kind": "tukios", "list": "/obituary-sitemap.xml", "obits": "/obituaries", "roots_only": True, "town": "Mt. Pleasant"},
]
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
MON = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
WEEKDAYS = {"monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"}
WEEKDAYS.update({day[:3] for day in WEEKDAYS} | {"tues", "thurs"})
KEEP_DAYS = 45
SERVICE_WORDS = r"Visitation|Funeral Service|Funeral|Memorial Service|Memorial|Graveside Service|Graveside|Burial|Interment|Celebration of Life|Homegoing Service|Viewing|Wake|Rosary|Mass|Entombment|Committal"


def fetch(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/xml"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def text(s: str) -> str:
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", s or "", flags=re.S | re.I)
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def lines(page: str) -> list[str]:
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", t))
    return [x.strip() for x in t.split("\n") if x.strip()]


def date(s: str | None) -> str | None:
    """'May 1, 1945' / 'Aug 6, 1938' / 'Sept. 3, 2026' -> ISO."""
    if not s:
        return None
    m = re.search(rf"({MON}) (\d{{1,2}}), (\d{{4}})", s)
    if not m:
        return None
    try:
        return dt.datetime.strptime(f"{m.group(1)[:3]} {m.group(2)} {m.group(3)}", "%b %d %Y").date().isoformat()
    except ValueError:
        return None


def newest(home: dict) -> dict[str, dict]:
    """The newest obituaries' addresses, each with what the list itself says (a Tribute Archive listing: the town and
    the photo, which the obituary's own page doesn't state)."""
    page = fetch(home["site"] + home["list"])
    if home["kind"] == "tukios":
        out = {}
        for block in re.findall(r"<url>(.*?)</url>", page, flags=re.S):
            loc = re.search(r"<loc>(https?://[^<]+/obituaries/[^<]+)</loc>", block)
            mod = re.search(r"<lastmod>([^<]+)</lastmod>", block)
            if loc and loc.group(1) not in out:
                out[loc.group(1)] = {"modified": mod.group(1).strip()[:10] if mod else None}
            if len(out) == 15:
                break
        return out
    out = {}
    for row in page.split('<div class="row pad-light">')[1:13]:
        a = re.search(r'href="(/obituary/[^"#?]+)"', row)
        if not a:
            continue
        img = re.search(r"background-image:url\((https://[^)]+/obituaries/photos/[^)]+)\)", row)
        city = re.search(r'class="obit-city[^"]*">([^<]*)<', row)
        out[home["site"] + a.group(1)] = {"photo": img.group(1) if img else None, "town": city.group(1).strip().rstrip(",") if city and city.group(1).strip() else None}
    return out


def services(L: list[str], died: str | None = None) -> list[dict]:
    """Service blocks: a heading (Visitation, Funeral Service...), then its date, time and place lines. One Tukios
    template splits the date over lines with no year ("December" / "4" / "Friday"): the year is the first one on or
    after the death."""
    out = []
    for k, line in enumerate(L):
        if not re.fullmatch(rf"(?:{SERVICE_WORDS})", line, re.I):
            continue
        block = []
        for row in L[k + 1:k + 9]:
            if re.fullmatch(rf"(?:{SERVICE_WORDS})", row, re.I):
                break  # Never borrow a date, time or place from the next service.
            block.append(row)
        d = next((date(x) for x in block[:3] if date(x)), None)
        if not d and died and len(block) > 1 and re.fullmatch(MONTHS, block[0]) and re.fullmatch(r"\d{1,2}", block[1]):
            try:
                anchor = dt.date.fromisoformat(died)
                month, day = dt.datetime.strptime(block[0], "%B").month, int(block[1])
                year = anchor.year + int((month, day) < (anchor.month, anchor.day))
                d = dt.date(year, month, day).isoformat()
            except ValueError:
                continue
            block = block[2:]
            if block and block[0].lower().rstrip(".") in WEEKDAYS:
                block = block[1:]
        if not d:
            continue
        when = next((x for x in block[:4] if re.search(r"\d{1,2}(:\d\d)?\s*[ap]\.?m", x, re.I)), None)
        rest = [x for x in block if not date(x) and x != when and not re.fullmatch(rf"(?:{SERVICE_WORDS})", x, re.I)]
        place = rest[0] if rest and len(rest[0]) < 80 and not re.search(r"get directions|add to calendar|\(eastern", rest[0], re.I) else None
        item = {"kind": line.title() if line.isupper() else line, "date": d}
        if when:
            item["time"] = re.sub(r"\s*\(Eastern time\)", "", when).strip()
        if place:
            item["place"] = place
        if not any((x["kind"], x["date"], x.get("time")) == (item["kind"], item["date"], item.get("time")) for x in out):
            out.append(item)  # the page repeats its services (for the calendar links); the first, with its place
    return out


def read_obit(home: dict, url: str, listed: dict | None = None, page: str | None = None) -> dict | None:
    page = page or fetch(url)
    listed = listed or {}
    L = lines(page)
    photo, born, died, town, name = None, None, None, None, None
    if home["kind"] == "tukios":
        # Every Tukios template carries: og:title "Carolyn Brindle Obituary Nov 30, 2026 - Lady's Funeral Home", the
        # schema.org page name "Reba Smith Hannah Obituary - Concord", and the dates line "Aug 6, 1938 — Dec 3, 2026"
        og = re.search(r'<meta property="og:title" content="([^"]+)"', page)
        ot = html.unescape(og.group(1)) if og else ""
        m = re.match(rf"(.+?) Obituary(?: ({MON} \d{{1,2}}, \d{{4}}))?", ot)
        if m:
            name, died = m.group(1).strip(), date(m.group(2))
        span = re.search(rf"({MON} \d{{1,2}}, \d{{4}})\s*(?:—|–|-|&mdash;)\s*({MON} \d{{1,2}}, \d{{4}})", text(page))
        if span:
            born, died = date(span.group(1)), died or date(span.group(2))
        t = re.search(r'"name":\s*"[^"]*Obituary - ([^"]+)"', page)
        town = html.unescape(t.group(1)).strip() if t else None
        img = re.search(r'"primaryImageOfPage":\s*\{[^}]*"url":\s*"([^"]+)"', page)
        photo = img.group(1) if img else None
    else:
        k = next((i for i, x in enumerate(L) if x == "Official Obituary of"), None)
        if k is not None:
            name = L[k + 1]
            span = " ".join(L[k + 2:k + 6])
            ds = re.findall(rf"(?:{MONTHS}) \d{{1,2}}, \d{{4}}", span)
            if len(ds) >= 2:
                born, died = date(ds[0]), date(ds[1])
            elif ds:
                died = date(ds[0])
        photo, town = listed.get("photo"), listed.get("town")
    if not name or not died:
        return None
    age = None
    if born:
        b, d = dt.date.fromisoformat(born), dt.date.fromisoformat(died)
        age = d.year - b.year - ((d.month, d.day) < (b.month, b.day))
    return {"name": html.unescape(name), "born": born, "died": died, "age": age, "town": re.sub(r",?\s*(NC|N\.C\.|North Carolina)$", "", (town or "").replace("Kannpolis", "Kannapolis").strip()).rstrip(",") or None,
            "home": home["id"], "url": url, "photo": photo, "services": services(L, died)}


# A Kannapolis connection (Brad, Dec. 9, 2026), for obituaries from funeral homes outside Kannapolis: the first sentence
# that says the person lived, was born, grew up or worked here (Cannon Mills, A.L. Brown High...). Not a connection:
# the county's hospice and its address are in Kannapolis (5003 Hospice Lane, 28081), so donation lines and "died at
# Tucker Hospice House in Kannapolis" are left out; in a sample of 30 Concord and Mt. Pleasant obituaries every bare
# "Kannapolis" was one of those.
CONN = re.compile(
    r"\b(?:of|from|in|native of|born in|grew up in|raised in|lived in|resident of|resided in|moved to|moved back to|"
    r"home in|made (?:his|her|their) home in|settled in|returned to|retired to)\s+(?:the\s+)?(?:city of\s+)?Kannapolis\b"
    r"|\bCannon Mills?\b|\bFieldcrest(?:[- ]Cannon)?\b|\bPillowtex\b|\bA\.\s?L\.\s?Brown\b|\bKannapolis (?:City Schools|High School|Senior High)\b"
    r"|\bJ\.\s?W\.\s?Cannon High\b", re.I)
NOT_CONN = re.compile(r"hospice|hospital|medical center|in lieu|memorials?|donations?|may be (?:made|sent)|passed away at|died at|"
                      r"died peacefully at|funeral home|chapel|cemetery|28081|28083|lane,|"
                      # about someone else, or the funeral, not the person's life (Dec. 9, 2026: "survived by… his father, of
                      # Kannapolis", "a funeral service will be held… in Kannapolis") or the page's own buttons
                      r"surviv\w*|cherish|preceded|left behind|grandchild\w*|services? (?:will|was|is)|will be held|officiat\w*|"
                      r"visitation|interment|burial|send flowers|plant a tree|in loving memory", re.I)
SENT = re.compile(r"(?<=[.!?])(?<![A-Z]\.)(?<!Mr\.)(?<!Dr\.)(?<!St\.)(?<!Jr\.)(?<!Sr\.)(?<!Mrs\.)(?<!Ms\.)(?<!Rev\.)\s+(?=[A-Z\"“])")


def connection(page_text: str) -> str | None:
    for sentence in SENT.split(page_text):
        sentence = sentence.strip()
        if 20 < len(sentence) < 400 and CONN.search(sentence) and not NOT_CONN.search(sentence):
            return sentence
    return None


# Kannapolis family (Brad, Dec. 11, 2026: "having a relative in Kannapolis is good enough"): for an obituary from a
# funeral home outside Kannapolis with no tie of its own, the survivors' line naming someone here ("his brother, John
# Propst of Kannapolis"). Quoted whole when short; a long survivors list is cut to its Kannapolis part(s).
FAMILY = re.compile(r"\bsurviv\w*|\bcherish|\bleaves?\b|\bleft (?:to|behind)\b", re.I)
HERE = re.compile(r"\b(?:of|in|from)\s+(?:the\s+)?Kannapolis\b|\(\s*Kannapolis\s*\)|,\s*Kannapolis\b(?!\s*,?\s*(?:NC|N\.C\.|North Carolina)?\s*\d)", re.I)
KIN = re.compile(r"\b(?:wife|husband|spouse|sons?|daughters?|brothers?|sisters?|mother|father|parents|children|child|"
                 r"grand\w+|great-grand\w+|nieces?|nephews?|aunts?|uncles?|cousins?|step\w+|\w+-in-law|siblings?)\b", re.I)
NOT_FAMILY = re.compile(r"hospice|hospital|in lieu|memorials?|donations?|may be (?:made|sent)|funeral home|chapel|cemetery|"
                        r"visitation|interment|burial|will be held|28081|28083", re.I)


def family_tie(page_text: str) -> str | None:
    for sentence in SENT.split(page_text):
        sentence = sentence.strip()
        if 20 < len(sentence) < 1500 and FAMILY.search(sentence) and KIN.search(sentence) and HERE.search(sentence) and not NOT_FAMILY.search(sentence):
            if len(sentence) <= 300:
                return sentence
            part = "; ".join(p.strip(" ,") for p in sentence.split(";") if HERE.search(p))
            if len(part) > 300:  # one long comma list: the words around the first "of Kannapolis"
                at = HERE.search(part).start()
                part = part[max(0, at - 200):at + 60]
                part = part[part.find(" ") + 1:] if at > 200 else part
                part = part[:part.rfind(" ")] if len(part) == at - max(0, at - 200) + 60 else part
            return f"…{part}…"
    return None


# Kannapolis life (Brad, Dec. 9, 2026): for the Kannapolis homes' own obituaries, the first sentence with a life tie here
# (born, raised or grew up here, a school, the mills, a church, work), quoted on the card. Plain residence ("of
# Kannapolis", "at her home in Kannapolis") is left out: every local obituary says that.
LIFE = re.compile(r"\b(born|raised|grew up|native|graduat\w*|educated|school\w*|Cannon Mills?|Fieldcrest|Pillowtex|church|"
                  r"congregation|member of|worked|retired|career|employ\w*|taught|coached)\b", re.I)


def life_tie(page_text: str) -> str | None:
    for sentence in SENT.split(page_text):
        sentence = sentence.strip()
        if 20 < len(sentence) < 400 and CONN.search(sentence) and not NOT_CONN.search(sentence) and LIFE.search(sentence):
            return sentence
    return None


ROOTS = MANUAL / "obits_roots.json"


def read_roots(url: str, entry: dict, *, page: str | None = None) -> dict | None:
    """An obituary of someone with Kannapolis roots, from another funeral home's page: its schema.org data (a Person with
    name, birth and death dates and picture; an Event for each service). Town and the Kannapolis connection come from
    the hand-kept entry, as the obituary states them."""
    if page is None:  # Hand-kept entries do not have a page yet.
        page = fetch(url)
    person, events = None, []
    dec = json.JSONDecoder()
    for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>', page, re.S):
        try:
            d, _ = dec.raw_decode(m.group(1).strip())
        except ValueError:
            continue
        if d.get("@type") == "Person":
            person = d
        elif d.get("@type") == "Event":
            events.append(d)
    if not person:
        # a Tukios site (Hayworth-Miller, Winston-Salem) has no Person data: read it like Whitley's and Lady's pages
        o = read_obit({"id": "roots", "kind": "tukios"}, url, page=page) if 'content="Tukios' in page or "tukioswebsites.com" in page else None
        if not o:
            return None
        # the page's own place name is the chapel's ("Silas Creek Chapel"), not the person's town: only the entry's
        return {**o, "town": entry.get("town"), "home": "roots", "home_name": entry["home_name"],
                "home_site": entry.get("home_site"), "roots": entry.get("roots"), "tie": entry.get("tie", "roots")}
    def day(s):
        s = (s or "").strip()
        for fmt in ("%B %d, %Y", "%m/%d/%Y %I:%M:%S %p", "%m/%d/%Y"):
            try:
                return dt.datetime.strptime(s, fmt)
            except ValueError:
                pass
        return None
    born, died = day(person.get("birthDate")), day(person.get("deathDate"))
    if not died:
        return None
    age = None
    if born:
        age = died.year - born.year - ((died.month, died.day) < (born.month, born.day))
    svc = []
    for e in events:
        when = day(e.get("startDate"))
        if when:
            t = when.strftime("%-I:%M %p").replace(":00 ", " ") if when.hour or when.minute else None
            svc.append({"kind": html.unescape(e.get("name") or "Service"), "date": when.date().isoformat(), "time": t,
                        "place": html.unescape((e.get("location") or {}).get("name") or "") or None})
    return {"name": html.unescape(person.get("name") or ""), "born": born.date().isoformat() if born else None,
            "died": died.date().isoformat(), "age": age, "town": entry.get("town"), "home": "roots",
            "home_name": entry["home_name"], "home_site": entry.get("home_site"), "roots": entry.get("roots"), "tie": entry.get("tie", "roots"),
            "url": url, "photo": person.get("image"), "services": sorted(svc, key=lambda x: x["date"])}


def main() -> None:
    prev = OUT / "obits.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    known = {o["url"]: o for o in old.get("obits", [])}
    screened = old.get("screened", {})  # nearby homes' obituaries already checked for a Kannapolis connection: url -> modified
    leads_seen = set(old.get("leads_seen", []))
    today = kannapolis_today()
    for home in HOMES:
        if home["kind"] == "link":
            continue
        try:
            urls = newest(home)
        except Exception as e:  # keep what we have
            log(f"obits: {home['name']}: couldn't read the list ({e})")
            continue
        if home.get("roots_only"):  # only new or changed pages not already screened (or kept)
            urls = {u: v for u, v in urls.items() if screened.get(u) != (v.get("modified") or "") or u in known}
        new = [u for u in urls if u not in known]
        # a page changed since it was read (services are often posted a day or two after the obituary): read it again
        changed = [u for u in urls if u in known and urls[u].get("modified") and urls[u]["modified"] != known[u].get("modified")]
        for u in new + changed:
            time.sleep(2)
            try:
                page = fetch(u)
                conn = None
                if home.get("roots_only"):
                    screened[u] = urls[u].get("modified") or ""
                    conn, kind = connection(text(page)), "roots"
                    if not conn:
                        conn, kind = family_tie(text(page)), "family"
                    if not conn:
                        continue  # no Kannapolis connection: not shown
                o = read_obit(home, u, urls[u], page=page)
            except Exception as e:
                log(f"obits: {home['name']}: couldn't read {u} ({e})")
                continue
            if o and home.get("roots_only"):
                o.update(home="roots", home_name=home["name"], home_site=home["site"], roots=conn, tie=kind)
                log(f"obits: Kannapolis {kind}: {o['name']} ({home['name']})")
            elif o:
                t = text(page)
                o["life"], o["life_checked"] = life_tie(t), True
                o["kannapolis"] = o.get("town") == "Kannapolis" or bool(connection(t)) or bool(family_tie(t))
            if o:
                o["first_seen"] = known[u]["first_seen"] if u in known and known[u].get("first_seen") else today.isoformat()
                o["modified"] = urls[u].get("modified")
                known[u] = o
            else:
                log(f"obits: {home['name']}: no name or date of death found on {u}")
        log(f"obits: {home['name']}: {len(urls)} newest, {len(new)} new, {len(changed)} changed and read again")
        time.sleep(1)
    # Kannapolis life for local obituaries read before it existed: each page read once more, 2 seconds apart
    local_ids = {h["id"] for h in HOMES if not h.get("roots_only")}
    # and whether each is a Kannapolis person (town Kannapolis, or any sentence tying them here, such as "at her home in
    # Kannapolis"), so the widget can list them first (Brad, Dec. 9, 2026: Kannapolis first, everyone kept)
    for o in [o for o in known.values() if o.get("home") in local_ids and "kannapolis" not in o and o["died"] >= (today - dt.timedelta(days=KEEP_DAYS)).isoformat()]:
        if o.get("town") == "Kannapolis" or o.get("life"):
            o["kannapolis"] = True
            continue
        time.sleep(2)
        try:
            t = text(fetch(o["url"]))
            o["life"], o["life_checked"] = life_tie(t), True
            o["kannapolis"] = bool(connection(t))
        except Exception as e:  # noqa: BLE001
            log(f"obits: couldn't check {o['url']} for a Kannapolis life line ({e})")
    # Kannapolis roots (hand-kept list): each page read once, then kept like the others
    roots = json.loads(ROOTS.read_text()).get("obits", []) if ROOTS.exists() else []
    for entry in roots:
        u = entry["url"]
        if u in known:
            known[u].update({k: entry.get(k) for k in ("town", "roots", "home_name", "home_site")}, tie=entry.get("tie", "roots"))
            continue
        try:
            # a funeral home that refuses this reader (Noble & Kelsey): the entry carries the page's own details, copied
            # from Brad's saved copy of it
            o = {**{k: entry.get(k) for k in ("name", "born", "died", "age", "town", "home_name", "home_site", "roots", "photo", "services")},
                 "home": "roots", "tie": entry.get("tie", "roots"), "url": u} if entry.get("died") else read_roots(u, entry)
        except Exception as e:  # noqa: BLE001
            log(f"obits: couldn't read the Kannapolis-roots obituary {u} ({e})")
            continue
        if o:
            o["first_seen"] = today.isoformat()
            known[u] = o
            log(f"obits: Kannapolis {o.get('tie', 'roots')}: {o['name']} ({entry['home_name']})")
        else:
            log(f"obits: no name or date of death found on {u}")
    # The Google Alert's obituary hits (build_alerts.py saves them to obit_hits.json): a funeral home's own page is read
    # and kept if it shows a Kannapolis connection; one this reader can't open (Legacy.com refuses it) becomes a lead,
    # posted once to the Harvester problems issue for Brad to send the funeral home's link (data/manual/obits_roots.json).
    hits_file = OUT / "obit_hits.json"
    our_hosts = {urllib.parse.urlparse(h["site"]).netloc.lower().removeprefix("www.") for h in HOMES}
    def who(name: str) -> str:  # first and last name: Legacy adds or drops middle names ("Judith Pierce Charles")
        w = re.sub(r"[^a-z ]", "", name.lower().replace("jr", "").replace("sr", "")).split()
        return f"{w[0]} {w[-1]}" if len(w) >= 2 else " ".join(w)
    known_people = {who(o["name"]) for o in known.values()}
    for hit in json.loads(hits_file.read_text()).get("hits", []) if hits_file.exists() else []:
        u = hit["url"]
        host = urllib.parse.urlparse(u).netloc.lower().removeprefix("www.")
        named = re.match(r"(.+?) Obituary\b", hit["title"])
        if u in known or u in screened or u in leads_seen or host in our_hosts or (named and who(named.group(1)) in known_people):
            continue  # already shown, already checked, or a funeral home this step reads anyway
        if host.endswith("legacy.com"):
            leads_seen.add(u)
            log(f"obits: possible Kannapolis-roots obituary to check, \"{hit['title']}\" ({hit['date']}): Legacy.com can't be read, "
                f"so send its funeral home's own link; needs a look ({u})")
            continue
        time.sleep(2)
        try:
            page = fetch(u)
        except Exception as e:  # noqa: BLE001
            leads_seen.add(u)
            log(f"obits: possible Kannapolis-roots obituary to check, \"{hit['title']}\": its page couldn't be read ({e}); needs a look ({u})")
            continue
        screened[u] = ""
        conn, kind = connection(text(page)), "roots"
        if not conn:
            conn, kind = family_tie(text(page)), "family"
        if not conn:
            continue
        site = re.search(r'<meta property="og:site_name" content="([^"]+)"', page)
        entry = {"home_name": html.unescape(site.group(1)) if site else host, "home_site": f"https://{urllib.parse.urlparse(u).netloc}",
                 "town": None, "roots": conn, "tie": kind}
        try:
            # Read the record from the very version that established a local tie.
            o = read_roots(u, entry, page=page)
        except Exception:  # noqa: BLE001
            o = None
        if o:
            o["first_seen"] = today.isoformat()
            known[u] = o
            log(f"obits: Kannapolis {kind} (from the Google Alert): {o['name']} ({entry['home_name']})")
        else:
            leads_seen.add(u)
            log(f"obits: possible Kannapolis-roots obituary to check, \"{hit['title']}\": a connection, but no name and dates this reader can use; needs a look ({u})")
    since = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    keep = [o for o in known.values() if o["died"] >= since or any(s["date"] >= today.isoformat() for s in (o.get("services") or []))]
    for o in keep:  # pages read before the town was tidied
        if o.get("town"):
            o["town"] = re.sub(r",?\s*(NC|N\.C\.|North Carolina)$", "", o["town"]).strip() or None
    keep.sort(key=lambda o: (o["died"], o.get("first_seen", "")), reverse=True)
    th = Thumbs("obits", width=240)
    for o in keep:
        o["thumb"] = th.get(o.get("photo")) if o.get("photo") else None
    th.prune()
    write_json("obits.json", {"homes": [{k: h[k] for k in ("id", "name", "site", "obits")} for h in HOMES if not h.get("roots_only")],
                              "obits": keep, "screened": screened, "leads_seen": sorted(leads_seen)})


if __name__ == "__main__":
    main()
