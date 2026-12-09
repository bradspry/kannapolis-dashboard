"""Kannapolis Pickers (Shopping): vintage and antique Kannapolis things for sale on eBay, from eBay's Browse API
(item_summary/search, an application token from EBAY_CLIENT_ID and EBAY_CLIENT_SECRET in .env or the Deploy
workflow's secrets). Two searches, newest listings first: "kannapolis" with vintage words (postcards, photos, slides,
the decades), and "cannon mills" with vintage words. A listing must name Kannapolis (or Cannon Mills) in its title;
reproductions, custom-made things and new merchandise
(unless its title says it's old) are left out, and so are near-twins: the same subject listed again (only the newest
shows).

eBay's API License Agreement: displayed listings may be no more than six hours older than eBay's, the page must say how
old they are, and listings no longer on eBay must be dropped. So this runs at every build (the Deploy workflow, every
15 minutes, like the NCDOT incidents), pickers.json is never committed (.gitignore), photos are eBay's own (linked,
not copied), and the widget hides listings more than six hours old (site/js/sections/pickers.js)."""
from __future__ import annotations

import base64
import datetime as dt
import json
import os
import re
import urllib.parse
import urllib.request

from common import load_dotenv, log, write_json, USER_AGENT

API = "https://api.ebay.com"
VINTAGE = "vintage,antique,vtg,postcard,photo,slide,1940s,1950s,1960s,1970s,1980s"
SEARCHES = [  # (section, query, the word a title must have, how many to show)
    ("kannapolis", f"kannapolis ({VINTAGE})", "kannapolis", 96),
    ("cannon", "\"cannon mills\" (vintage,antique,vtg)", "cannon mills", 48),
]
# New things (shirts, caps) count only when the title says they're old: unused vintage is listed "NOS" or "deadstock".
OLD = re.compile(r"\b(vintage|vtg|antique|nos|deadstock|new old stock|19\d\d|\d0'?s)\b", re.I)
# Near-identical things crowd out the finds: only the newest one or few of each kind are shown (Brad, Dec. 2, 2026: "too many
# intimidators hats"). (what, how many, the words its title must have)
LIMITS = [("Intimidators hats", 1, (re.compile(r"\bintimidators?\b", re.I),
                                   re.compile(r"\b(hats?|caps?|snap ?backs?|strap ?backs?|fitted|59 ?fifty|beanies?|visors?)\b", re.I)))]
# Near-twins (Brad, Dec. 6, 2026: the same City Lake postcard four times): listings of the same subject show once, the
# newest. A title's subject is its words less the ones every listing shares (the place, "postcard", "vintage") and
# catalog codes ("C387"). Same kind (postcard, photo...) and at least two subject words in common that are half the
# shorter subject: twins. Other things: twins when they share 60% of their subject words.
COMMON = set("""kannapolis north carolina nc n.c. cannon mills mill vintage vtg antique old postcard postcards post card cards
    photo photograph press original linen chrome unposted posted view views the of and in a an with for from to on at by
    real rppc rare lot nos usa made inc co company""".split())
KINDS = [("postcard", re.compile(r"\b(post ?cards?|rppc)\b", re.I)), ("photo", re.compile(r"\b(photos?|photographs?|press photo)\b", re.I)),
         ("ad", re.compile(r"\b(print ad|ad|advertisement)\b", re.I)), ("slide", re.compile(r"\bslides?\b", re.I))]


def subject(t: str) -> tuple[str, set[str]]:
    kind = next((k for k, pat in KINDS if pat.search(t)), "other")
    words = {w for w in re.findall(r"[a-z0-9']+", t.lower().replace("mt.", "mt")) if w not in COMMON and len(w) > 2
             and not re.fullmatch(r"[a-z]?\d+[a-z]?", w)}  # "c387", "a453", sizes and years
    return kind, words


def twins(a: tuple[str, set[str]], b: tuple[str, set[str]]) -> bool:
    (ka, wa), (kb, wb) = a, b
    if not wa or not wb:
        return False
    both = len(wa & wb)
    if ka == kb != "other":
        return both >= 2 and both * 2 >= min(len(wa), len(wb))
    return both / len(wa | wb) >= 0.6


SKIP = re.compile(r"\b(reproduction|repro|reprint|custom|replica print)\b", re.I)  # "Replica of Mt. Vernon" is a real Kannapolis building


def token(cid: str, secret: str) -> str:
    req = urllib.request.Request(f"{API}/identity/v1/oauth2/token", data=urllib.parse.urlencode(
        {"grant_type": "client_credentials", "scope": "https://api.ebay.com/oauth/api_scope"}).encode(), headers={
        "Authorization": "Basic " + base64.b64encode(f"{cid}:{secret}".encode()).decode(), "Content-Type": "application/x-www-form-urlencoded", "User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())["access_token"]


def search(tok: str, q: str, offset: int) -> dict:
    u = f"{API}/buy/browse/v1/item_summary/search?" + urllib.parse.urlencode({"q": q, "sort": "newlyListed", "limit": 200, "offset": offset})
    req = urllib.request.Request(u, headers={"Authorization": f"Bearer {tok}", "X-EBAY-C-MARKETPLACE-ID": "EBAY_US", "User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


def money(p: dict | None) -> str | None:
    if not p or p.get("currency") != "USD":
        return None
    v = float(p["value"])
    return f"${v:,.0f}" if v == int(v) else f"${v:,.2f}"


def listing(i: dict) -> dict:
    auction = "AUCTION" in (i.get("buyingOptions") or []) and "FIXED_PRICE" not in (i.get("buyingOptions") or [])
    img = (i.get("image") or (i.get("thumbnailImages") or [{}])[0] or {}).get("imageUrl")
    return {"id": i["legacyItemId"], "title": " ".join(i["title"].split()), "url": f"https://www.ebay.com/itm/{i['legacyItemId']}",
            "image": re.sub(r"/s-l\d+\.", "/s-l300.", img) if img else None,
            "price": money(i.get("currentBidPrice") if auction else i.get("price")) , "auction": auction or None,
            "ends": i.get("itemEndDate") if auction else None, "listed": (i.get("itemCreationDate") or "")[:10] or None,
            "condition": i.get("condition")}


def main() -> None:
    load_dotenv()
    cid, secret = os.environ.get("EBAY_CLIENT_ID", "").strip(), os.environ.get("EBAY_CLIENT_SECRET", "").strip()
    if not (cid and secret):
        log("pickers: EBAY_CLIENT_ID / EBAY_CLIENT_SECRET not set; no eBay listings this build")
        return
    tok, seen, out, shown, passed = token(cid, secret), set(), {}, {}, 0
    for section, q, must, keep in SEARCHES:
        found, subjects, total, offset = [], [], 0, 0
        while len(found) < keep:
            d = search(tok, q, offset)
            total = d.get("total", 0)
            for i in d.get("itemSummaries") or []:
                t = i.get("title", "")
                new = (i.get("condition") or "").lower().startswith("new")
                if must in t.lower() and not SKIP.search(t) and (not new or OLD.search(t)) and i.get("legacyItemId") and i["legacyItemId"] not in seen:
                    seen.add(i["legacyItemId"])
                    kind = next(((what, n) for what, n, words in LIMITS if all(w.search(t) for w in words)), None)
                    if kind:
                        shown[kind[0]] = shown.get(kind[0], 0) + 1
                        if shown[kind[0]] > kind[1]:
                            passed += 1
                            continue
                    sub = subject(t)
                    if any(twins(sub, x) for x in subjects):  # newest first: an older twin of one already shown
                        passed += 1
                        continue
                    subjects.append(sub)
                    found.append(listing(i))
            offset += 200
            if offset >= total or not d.get("itemSummaries"):
                break
        out[section] = {"total": total, "search": f"https://www.ebay.com/sch/i.html?{urllib.parse.urlencode({'_nkw': q, '_sop': 10})}", "items": found[:keep]}
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    log("pickers: " + "; ".join(f"{k} {len(v['items'])} shown of {v['total']}" for k, v in out.items()) + f"; {passed} look-alikes passed over")
    write_json("pickers.json", {"fetched": now.isoformat().replace("+00:00", "Z"), "source": "eBay Browse API", **out})


if __name__ == "__main__":
    main()
