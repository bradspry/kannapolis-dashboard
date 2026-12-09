"""Obituaries: the newest posted by Kannapolis' four funeral homes, with their services (News tab; Brad, Dec. 6, 2026).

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
import urllib.request

from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json

HOMES = [
    {"id": "whitleys", "name": "Whitley's Funeral Home", "site": "https://www.whitleysfuneralhome.com", "kind": "tukios", "list": "/obituary-sitemap.xml", "obits": "/obituaries"},
    {"id": "ladys", "name": "Lady's Funeral Home", "site": "https://www.ladysfuneralhome.com", "kind": "tukios", "list": "/obituary-sitemap.xml", "obits": "/obituaries"},
    # Tribute Archive sites, behind Cloudflare: they answer the reader 403 (Dec. 6, 2026), so they're links only, not
    # read ("ta" would read them: set kind back to "ta" if they ever let automated readers in)
    {"id": "clark", "name": "Clark Funeral Home", "site": "https://www.clarkfuneralhomeinc.com", "kind": "link", "list": "/listings", "obits": "/listings"},
    {"id": "brown", "name": "Brown's Kannapolis Mortuary", "site": "https://www.brownkannapolismortuary.net", "kind": "link", "list": "/listings", "obits": "/listings"},
]
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
MON = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?"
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
        block = L[k + 1:k + 9]
        d = next((date(x) for x in block[:3] if date(x)), None)
        split = None
        if not d and died and len(block) > 1 and re.fullmatch(MONTHS, block[0]) and re.fullmatch(r"\d{1,2}", block[1]):
            y = int(died[:4])
            try:
                cand = dt.date(y, dt.datetime.strptime(block[0], "%B").month, int(block[1]))
                d = (cand if cand.isoformat() >= died else cand.replace(year=y + 1)).isoformat()
                split = block[:3]
            except ValueError:
                d = None
        if not d:
            continue
        if split:
            block = [x for x in block if x not in split]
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


def read_obit(home: dict, url: str, listed: dict | None = None) -> dict | None:
    page = fetch(url)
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


ROOTS = MANUAL / "obits_roots.json"


def read_roots(url: str, entry: dict) -> dict | None:
    """An obituary of someone with Kannapolis roots, from another funeral home's page: its schema.org data (a Person with
    name, birth and death dates and picture; an Event for each service). Town and the Kannapolis connection come from
    the hand-kept entry, as the obituary states them."""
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
        return None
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
            "home_name": entry["home_name"], "home_site": entry.get("home_site"), "roots": entry.get("roots"),
            "url": url, "photo": person.get("image"), "services": sorted(svc, key=lambda x: x["date"])}


def main() -> None:
    prev = OUT / "obits.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    known = {o["url"]: o for o in old.get("obits", [])}
    today = dt.date.today()
    for home in HOMES:
        if home["kind"] == "link":
            continue
        try:
            urls = newest(home)
        except Exception as e:  # keep what we have
            log(f"obits: {home['name']}: couldn't read the list ({e})")
            continue
        new = [u for u in urls if u not in known]
        # a page changed since it was read (services are often posted a day or two after the obituary): read it again
        changed = [u for u in urls if u in known and urls[u].get("modified") and urls[u]["modified"] != known[u].get("modified")]
        for u in new + changed:
            time.sleep(2)
            try:
                o = read_obit(home, u, urls[u])
            except Exception as e:
                log(f"obits: {home['name']}: couldn't read {u} ({e})")
                continue
            if o:
                o["first_seen"] = known[u]["first_seen"] if u in known and known[u].get("first_seen") else today.isoformat()
                o["modified"] = urls[u].get("modified")
                known[u] = o
            else:
                log(f"obits: {home['name']}: no name or date of death found on {u}")
        log(f"obits: {home['name']}: {len(urls)} newest, {len(new)} new, {len(changed)} changed and read again")
        time.sleep(1)
    # Kannapolis roots (hand-kept list): each page read once, then kept like the others
    roots = json.loads(ROOTS.read_text()).get("obits", []) if ROOTS.exists() else []
    for entry in roots:
        u = entry["url"]
        if u in known:
            known[u].update({k: entry.get(k) for k in ("town", "roots", "home_name", "home_site")})
            continue
        try:
            o = read_roots(u, entry)
        except Exception as e:  # noqa: BLE001
            log(f"obits: couldn't read the Kannapolis-roots obituary {u} ({e})")
            continue
        if o:
            o["first_seen"] = today.isoformat()
            known[u] = o
            log(f"obits: Kannapolis roots: {o['name']} ({entry['home_name']})")
        else:
            log(f"obits: no name or date of death found on {u}")
    since = (today - dt.timedelta(days=KEEP_DAYS)).isoformat()
    keep = [o for o in known.values() if o["died"] >= since or any(s["date"] >= today.isoformat() for s in o.get("services", []))]
    for o in keep:  # pages read before the town was tidied
        if o.get("town"):
            o["town"] = re.sub(r",?\s*(NC|N\.C\.|North Carolina)$", "", o["town"]).strip() or None
    keep.sort(key=lambda o: (o["died"], o.get("first_seen", "")), reverse=True)
    th = Thumbs("obits", width=240)
    for o in keep:
        o["thumb"] = th.get(o.get("photo")) if o.get("photo") else None
    th.prune()
    write_json("obits.json", {"homes": [{k: h[k] for k in ("id", "name", "site", "obits")} for h in HOMES], "obits": keep})


if __name__ == "__main__":
    main()
