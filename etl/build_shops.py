"""Shopping tab: local shops' featured products and notices, read daily from each shop's home page. Hours, address,
links, the About blurb and any dated event are a machine-parsed snapshot in data/manual/<id>.json.

  ellestique  Elle's Tique, 109 West Ave (ellestique.com): the New Arrivals carousel and the announcement bar
  sweetest    Sweetest Beginnings, 349-B Copperfield Blvd, Concord (shopsweetestbeginnings.com): the home page's featured
              product cards, then a mix from its collections (new arrivals, baby, women's, for mom, gifts, books, for
              dad; Christmas in November and December), one page each
  cardiacs    CARDIACS Sports & Memorabilia, 133 West Ave (thecardiacs.com): Just Released, notices, and any posted
              holiday hours (which become the shop's special hours)
  cookcattle  Cook Cattle Farm, 1331 Old Concord/Salisbury Rd, Concord (cookcattlefarm.com): its GrazeCart store page
              (/store; schema.org Product markup), in stock and signature items first
  jems        3 Jems Boutique, 147 West Ave (3jemsboutique.com): the Sister's Picks of the Week (each sister's
              favorites, with whose pick it is) and the announcement bar
  ktownmerch  K-Town Connection Merch (ktownconnection-shop.fourthwall.com): the podcast's online shop on Fourthwall, its
              home page's product tiles (name, price, picture, whether it's available); online only, no hours
  oldarmormerch Old Armor Merch (oldarmorbeer.net/merch): Old Armor Beer Company's Wix store, its product gallery (name,
              price, picture); the brewery is at 211 West Ave
  lennon      Lennon Boutique, 143 West Ave (lennonboutique.com): the home page's New Arrivals grid (Shopify "Debut" theme);
              its collection pages answer automated clients with 429, so they aren't read
  marketplace Marketplace on Main, 118 S Main St (118marketplaceonmain.com): a vintage mall; only its posted hours are checked
  halfmoon    Half-Moon Outfitters, 119 West Ave (halfmoonoutfitters.com): the home page's featured products and announcement
              bar, for all the chain's stores; its Locations page, to check the Kannapolis store's posted hours
  douglas      Douglas Vineyards, 7696 Freeze Rd (douglasvineyardswines.com): only its posted address and hours are checked
  venividivici Veni Vidi Vici Cafe, 804 N Main St (venividivicicafe.com): only its posted hours and address are checked
  foxfire     Foxfire Lanes, 225 Security St (foxfirelanes.com; an Entertainment widget): its posted hours, prices per game and
              free-games offer are checked against the snapshot (the home and Hours & Prices pages)
  skateland   Skateland of Kannapolis, 311 Brookdale St (skatekann.com; an Entertainment widget): its sessions and prices are
              checked against the snapshot, and any notice on its schedule page is passed on (the home and Hours/Schedule pages)
  surcee      Surcee Scents, 818 S Main St (surceescents.com; a candle studio, by appointment): its Wix store's All Products
              pages (up to 4, 12 products each: candles, gift sets, home fragrance, accessories; price and sale price),
              shown as a mix of kinds
  falls       Falls Jewelers, 131 West Ave (fallsjewelers.com; Punchmark): the Kannapolis store's contact page (hours check;
              Sundays marked "Holiday Hours" become special hours), and the Falls Signature Collection's product pages
              (schema.org Product markup; only what's in stock at the store), their addresses from the sitemap once a week
  spicetea    The Spice & Tea Exchange of Kannapolis, 102 S Main St: its store-locator page (hours check, holiday hours,
              which become special hours), then a mix from the chain's collections (teas, spices, seasonings & rubs,
              holiday blends in November and December, salts, gifts), one page each, read gently (they answered 429 before)

Sold-out products are left out: a shop shows only what can be bought now.

Politeness: one request a day per shop, for one page (the home page, or a shop's store page; Half-Moon's Locations page and Foxfire's Hours & Prices page and Skateland's Hours/Schedule page too; Falls Jewelers' signature product pages, about 18, 2 seconds apart as its robots.txt asks, and its sitemap weekly) (robots.txt allows it), with the kdash User-Agent.
Lennon's products.json and collection pages answer automated clients with "429", so those aren't used. The Spice &
Tea Exchange's collection pages did too, but answered normally on Dec. 5, 2026, so, like Sweetest Beginnings', they're
read gently (one page each, 3 seconds apart, and none more that day after a 429). Sweetest Beginnings' collection pages answered 429 on Nov. 25, 2026 but normally since, so they're
read gently (one page each, 3 seconds apart, and none more that day after a 429). If a page can't be read, that shop's last products are kept."""
from __future__ import annotations

import html
import itertools
import json
import random
import re
import time
import urllib.error
import urllib.request

from common import MANUAL, OUT, USER_AGENT, Thumbs, log, write_json


def text(s: str) -> str:
    s = re.sub(r"<(script|style)\b.*?</\1>", " ", s or "", flags=re.S | re.I)  # code isn't text
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", s))).strip()


def absolute(site: str, u: str) -> str:
    u = html.unescape(u)
    return "https:" + u if u.startswith("//") else site + u if u.startswith("/") else u


def fetch(site: str, path: str = "/") -> str:
    req = urllib.request.Request(site + path, headers={"User-Agent": USER_AGENT, "Accept": "text/html"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode("utf-8", "replace")


# ---------- Elle's Tique (Shopify theme with product-item cards) ----------

def parse_ellestique(page: str, site: str) -> tuple[list[dict], list[str]]:
    out, seen = [], set()
    for block in page.split('class="featured-collection-slider__product')[1:]:
        a = re.search(r'<h4[^>]*product-item__product-title[^>]*>\s*<a href="([^"]+)">(.*?)</a>', block, re.S)
        if not a or "/collections/new-arrivals" not in a.group(1):
            continue
        url = absolute(site, a.group(1))
        if url in seen:
            continue
        seen.add(url)
        prices = re.findall(r'<span class="product-item__price[^"]*">\s*(\$[\d,.]+)', block)
        was = re.search(r'<s(?:\s[^>]*)?>\s*(\$[\d,.]+)', block)  # struck-through "was" price, on sale items
        img = re.search(r'<img[^>]*class="image__img"[^>]*src="([^"]+)"', block)
        sizes = re.search(r'product-item__swatch-count">\s*([^<]+?)\s*<', block)
        out.append({"name": text(a.group(2)), "url": url, "price": prices[0] if prices else None, "was": was.group(1) if was else None,
                    "sizes": sizes.group(1) if sizes else None, "sold_out": bool(re.search(r"sold[ -]out", block, re.I)),
                    # Shopify's CDN resizes on request: 400 px wide is plenty for a tile or the window's grid
                    "image": absolute(site, img.group(1)).replace("width=320", "width=400") if img else None})
    notes = []
    for m in re.finditer(r'class="announcement-bar__item[^"]*"[^>]*>(.*?)</div>', page, re.S):
        t = text(m.group(1))
        if t and t not in notes:
            notes.append(t)
    m = re.search(r"Hours:\s*(.*?)(?:Read more|</)", text(page))
    if m and m.group(1).strip() != "Mon: Closed Tues-Fri: 11AM-6PM Sat: 10AM-6PM Sun: 1PM-4PM":
        log(f"shops: Elle's Tique's posted hours changed ({m.group(1).strip()!r}); update data/manual/ellestique.json")
    return out, notes


# ---------- 3 Jems Boutique (Shopify "Virgo" theme: featured-collection sections of product-item cards) ----------

def parse_jems(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Each "SISTER'S PICKS OF THE WEEK!" section ("Jenna's Favs" …): its products, marked with whose pick."""
    out, seen = [], set()
    for sec in page.split('class="shopify-section virgo-featured-collection"')[1:]:
        head = re.search(r'section__heading-subtitle">(.*?)</span>\s*(.*?)\s*</h2>', sec, re.S)
        if not head or "PICKS" not in text(head.group(1)).upper():
            continue
        who = re.match(r"(\w+)'s Favs", text(head.group(2)))
        for block in sec.split('class="product-item ')[1:]:
            a = re.search(r'<h2 class="product-title">\s*<a href="([^"]+)"[^>]*>(.*?)</a>', block, re.S)
            if not a:
                continue
            url = absolute(site, a.group(1))
            if url in seen:
                continue
            seen.add(url)
            price = re.search(r'product-price--current">\s*(\$[\d,.]+)', block)
            was = re.search(r'product-price--compare">\s*(\$[\d,.]+)', block)
            img = re.search(r'<img class="fitted-image" src="([^"]+)"', block)
            out.append({"name": text(a.group(2)), "url": url, "price": price.group(1) if price else None, "was": was.group(1) if was else None,
                        "sold_out": bool(re.search(r"sold[ -]?out", block, re.I)), "by": who.group(1) if who else None,
                        "image": absolute(site, img.group(1)).replace("_600x600", "_400x400") if img else None})
    # One from each sister in turn, so a small tile shows all three
    groups = {}
    for x in out:
        groups.setdefault(x["by"], []).append(x)
    out = [x for row in __import__("itertools").zip_longest(*groups.values()) for x in row if x]
    notes = [t for m in re.finditer(r'class="announcement__text[^"]*">(.*?)</div>', page, re.S) if (t := text(m.group(1)))]
    if "Wednesday 8pm" not in text(page):  # hours and address are on other pages (data/manual/jems.json)
        log("shops: 3 Jems Boutique's new-arrivals time changed on its home page; update notes_static in data/manual/jems.json")
    return out, [n[:1].upper() + n[1:] for n in notes]


# ---------- Sweetest Beginnings (Shopify theme with <product-card> elements) ----------

def parse_sweetest(page: str, site: str) -> tuple[list[dict], list[str]]:
    out, seen = [], set()
    for block in page.split('class="product-card ')[1:]:
        block = block.split("</product-card>")[0]
        a = re.search(r'<a href="((?:/collections/[^"/]+)?/products/[^"]+)"[^>]*class="product-card-title"[^>]*>(.*?)</a>', block, re.S)
        if not a:
            continue
        url = absolute(site, re.sub(r"^/collections/[^/]+", "", a.group(1)))  # a collection's link, as the product's own
        if url in seen:
            continue
        seen.add(url)
        price = re.search(r'<ins>\s*<span class="amount[^"]*">\s*(\$[\d,.]+)', block) or re.search(r'class="amount[^"]*">\s*(\$[\d,.]+)', block)
        was = re.search(r'<del>\s*<span class="amount[^"]*">\s*(\$[\d,.]+)', block)
        img = re.search(r'<img[^>]*product-primary-image[^>]*data-srcset="([^" ]+)', block) or re.search(r'<img[^>]*data-srcset="([^" ]+)', block)
        vendor = re.search(r'product-card-vendor"><a[^>]*>(.*?)</a>', block, re.S)
        out.append({"name": text(a.group(2)), "url": url, "price": price.group(1) if price else None, "was": was.group(1) if was else None,
                    "vendor": text(vendor.group(1)) if vendor else None,
                    "sold_out": bool(re.search(r'badge[^"]*sold|>\s*Sold out\s*<', block, re.I)),
                    "image": absolute(site, img.group(1)) if img else None})
    notes = []
    t = text(page)
    if "SAME DAY SHIPPING" in t:
        notes.append("Same-day shipping on orders placed before 1 PM (not Sundays)")
    m = re.search(r"Come see our new space and say hello\.\s*(.*?)\s*(\d+-?[A-Z]? [A-Z][a-z]+ Blvd[^J]*?)\s+Join", t)
    if m and "349-B Copperfield" not in m.group(2):
        log(f"shops: Sweetest Beginnings' posted address changed ({m.group(2)!r}); update data/manual/sweetest.json")
    if m and m.group(1).strip() != "Monday to Saturday 10a - 6p":
        log(f"shops: Sweetest Beginnings' posted hours changed ({m.group(1).strip()!r}); update data/manual/sweetest.json")
    return out, notes


SWEETEST_MIX = [  # (collection, tag): one of each in turn, after the home page's featured products (Brad, Dec. 5, 2026: "more product variety")
    ("new-arrivals", "New"), ("baby-clothing", "Baby"), ("maternity-clothes", "Women's"), ("for-mom", "For mom"),
    ("gifts", "Gift"), ("christmas", "Christmas"), ("books-for-littles", "Book"), ("for-dad", "For dad")]


def parse_sweetest_mix(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Sweetest Beginnings, for variety: the home page's featured products (and its notices), then its collections, one
    page each, 3 seconds apart, stopping for the day at a 429 (robots.txt allows collection pages; they answered 429 on
    Nov. 25, 2026, and normally on Dec. 5), mixed one from each in turn and tagged. Christmas only
    in November and December. A product shows once, and only the first of near-twins ("Bamboo Pajama Set - Darling
    Bows" and "- Hedgehog Patchwork")."""
    featured_, notes = parse_sweetest(page, site)
    month = time.localtime().tm_mon
    groups = [featured_]
    for handle, tag in SWEETEST_MIX:
        if handle == "christmas" and month not in (11, 12):
            continue
        time.sleep(3)
        try:
            found, _ = parse_sweetest(fetch(site, f"/collections/{handle}"), site)
        except urllib.error.HTTPError as e:
            log(f"shops: Sweetest Beginnings: /collections/{handle} answered {e.code}" + ("; asked to slow down, so no more collections today" if e.code == 429 else ""))
            if e.code == 429:  # rate limited (as these pages were on Nov. 25, 2026): stop, don't retry
                break
            continue
        except Exception as e:  # one collection missing doesn't cost the rest
            log(f"shops: Sweetest Beginnings: couldn't read /collections/{handle} ({e})")
            continue
        groups.append([{**x, "note": tag} for x in found])
    seen, kinds, out = set(), set(), []
    for row in itertools.zip_longest(*groups):
        for x in row:
            if not x or x["url"] in seen:
                continue
            words = re.sub(r"\(.*?\)|[^a-z ]", " ", x["name"].lower()).split()
            keys = {x["name"].split(" - ")[0].strip().lower(), " ".join(words[:4])}  # what it is, before its color or print
            if keys & kinds:
                continue
            seen.add(x["url"]); kinds |= keys; out.append(x)
    return out, notes


# ---------- CARDIACS Sports & Memorabilia (Shopify theme with product-item cards) ----------

MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"


def clock24(s: str) -> str:
    """'10 AM' / '7:30 PM' -> '10:00' / '19:30'."""
    m = re.match(r"(\d{1,2})(?::(\d{2}))?\s*([AP])M", s.strip(), re.I)
    hh, mm, ap = int(m.group(1)), int(m.group(2) or 0), m.group(3).upper()
    return f"{(hh % 12) + (12 if ap == 'P' else 0):02d}:{mm:02d}"


def parse_special(t: str) -> list[dict]:
    """Posted holiday hours ("November 26, 2026 THANKSGIVING DAY — CLOSED", "November 27, 2026 Open 10 AM–7 PM")."""
    import datetime as dt
    out = []
    for m in re.finditer(rf"({MONTHS}) (\d{{1,2}}), (\d{{4}})\s+(.{{0,60}}?)(?=(?:{MONTHS}) \d{{1,2}}, \d{{4}}|Free shipping|Two NC|$)", t):
        date = dt.datetime.strptime(f"{m.group(1)} {m.group(2)} {m.group(3)}", "%B %d %Y").date().isoformat()
        what = m.group(4).strip()
        hrs = re.search(r"Open\s+(\d{1,2}(?::\d{2})?\s*[AP]M)\s*[–-]\s*(\d{1,2}(?::\d{2})?\s*[AP]M)", what, re.I)
        if hrs:
            out.append({"date": date, "open": clock24(hrs.group(1)), "close": clock24(hrs.group(2))})
        elif re.search(r"\bCLOSED\b", what, re.I):
            label = re.sub(r"\s*[—–-]?\s*CLOSED.*", "", what, flags=re.I).strip().title().replace(" Day", " Day")
            out.append({"date": date, "closed": True, **({"label": label} if label else {})})
    return out


def parse_cardiacs(page: str, site: str) -> tuple[list[dict], list[str], list[dict]]:
    i = page.find("Just Released")
    section = page[i:] if i >= 0 else page
    section = re.split(r"<h2\b", section[len("Just Released"):], maxsplit=1)[0]  # up to the next section's heading
    out, seen = [], set()
    for block in section.split('class="product-item ')[1:]:
        a = re.search(r'<a href="(/products/[^"]+)"[^>]*class="product-item__title[^"]*"[^>]*>(.*?)</a>', block, re.S)
        if not a:
            continue
        url = absolute(site, a.group(1))
        if url in seen:
            continue
        seen.add(url)
        price = re.search(r'Sale price</span>\s*(\$[\d,.]+)', block) or re.search(r'class="price[^"]*">.*?(\$[\d,.]+)', block, re.S)
        was = re.search(r'Regular price</span>\s*(\$[\d,.]+)', block)
        img = re.search(r'class="product-item__primary-image"', block) and re.search(r'srcset="[^"]*?(//[^" ]+width=400)', block)
        out.append({"name": text(a.group(2)), "url": url, "price": price.group(1) if price else None, "was": was.group(1) if was else None,
                    "sold_out": bool(re.search(r">\s*Sold out\s*<", block, re.I)),
                    "image": absolute(site, img.group(1)) if img else None})
    t = text(page)
    notes = []
    m = re.search(r"Free (?:standard |economy )?shipping on all orders over \$\d+", t, re.I)
    if m:
        notes.append(m.group(0))
    m = re.search(r"Bring a new, unwrapped toy to our [^.]*\.", t)
    if "Toys for Tots" in t and m:
        notes.append(f"Toys for Tots: {m.group(0)}")
    return out, notes, parse_special(t)


# ---------- Cook Cattle Farm (GrazeCart store page with schema.org Product markup) ----------

def parse_cookcattle(page: str, site: str) -> tuple[list[dict], list[str]]:
    out = []
    for block in page.split('itemtype="https://schema.org/Product"')[1:]:
        block = block.split("</section>")[0]
        url = re.search(r'itemid="([^"]+)"', block)
        name = re.search(r'itemprop="name">\s*(.*?)\s*</h3>', block, re.S)
        if not (url and name):
            continue
        img = re.search(r'<img src="([^"]+)"[^>]*itemprop="image"', block)
        price = re.search(r'itemprop="price" content="([\d.]+)"', block)
        unit = re.search(r'productListing__price_unit">\s*([^<]+?)\s*<', block)
        avail = re.search(r'itemprop="availability" href="https://schema.org/(\w+)"', block)
        p = f"${float(price.group(1)):,.2f}" + (unit.group(1).rstrip(".") if unit else "") if price else None
        out.append({"name": text(name.group(1)), "url": url.group(1), "price": p, "was": None,
                    "sold_out": bool(avail and avail.group(1) != "InStock"), "image": img.group(1) if img else None})
    return out, []


def featured(items: list[dict], words: list[str]) -> list[dict]:
    """In stock first, then the shop's signature items (data/manual feature words, in order; each a word or a pattern,
    like "Dayvault.*Shirt"), then the rest."""
    def rank(a: dict) -> tuple:
        hit = next((i for i, w in enumerate(words) if re.search(w, a["name"], re.I)), len(words))
        return (a.get("sold_out", False), hit)
    return sorted(items, key=rank)


# ---------- The Spice & Tea Exchange of Kannapolis (its store-locator page; Shopify) ----------

HOLIDAYS = {"thanksgiving day": None, "thanksgiving": None, "christmas eve": (12, 24), "christmas day": (12, 25), "christmas": (12, 25),
            "new year's eve": (12, 31), "new year's day": (1, 1), "independence day": (7, 4), "july 4th": (7, 4)}


def holiday_date(phrase: str, today) -> str | None:
    """'Thanksgiving Day' / 'December 12th' / 'January 1st 2027' -> the next such date (from 60 days ago on)."""
    import datetime as dt
    p = phrase.lower().strip()
    m = re.match(rf"({MONTHS.lower()})\s+(\d{{1,2}})(?:st|nd|rd|th)?(?:\s+(\d{{4}}))?$", p)
    for year in (today.year, today.year + 1):
        if m:
            y = int(m.group(3)) if m.group(3) else year
            d = dt.date(y, [x.lower() for x in MONTHS.split("|")].index(m.group(1)) + 1, int(m.group(2)))
        elif p.startswith("thanksgiving"):
            nov1 = dt.date(year, 11, 1)
            d = nov1 + dt.timedelta(days=(3 - nov1.weekday()) % 7 + 21)  # 4th Thursday
        elif p in HOLIDAYS:
            d = dt.date(year, *HOLIDAYS[p])
        else:
            return None
        if m and m.group(3) or d >= today - dt.timedelta(days=60):
            return d.isoformat()
    return None


def parse_holiday_hours(t: str) -> list[dict]:
    """'Holiday Hours: Closed all day on Thanksgiving Day, December 12th open 10am-9pm for the Holiday Parade, ...'"""
    import datetime as dt
    m = re.search(r"Holiday Hours:\s*(.*?)(?:\.\s|\.$|Street View|Store information)", t)
    if not m:
        return []
    body = re.sub(r"(\d)(?:st|nd|rd|th)?,\s*(\d{4})", r"\1 \2", m.group(1))  # "January 1st, 2027" keeps its year
    today, out = dt.date.today(), []
    date_re = rf"(Thanksgiving(?: Day)?|Christmas Eve|Christmas Day|New Year's (?:Eve|Day)|(?:{MONTHS}) \d{{1,2}}(?:st|nd|rd|th)?(?: \d{{4}})?)"
    for part in body.split(","):
        dm = re.search(date_re, part, re.I)
        if not dm:
            continue
        date = holiday_date(re.sub(r"(st|nd|rd|th)\b", "", dm.group(1)) if re.match(MONTHS, dm.group(1)) else dm.group(1), today)
        if not date:
            continue
        hrs = re.search(r"open\s+(\d{1,2}(?::\d{2})?\s*[ap]m)\s*[-–]\s*(\d{1,2}(?::\d{2})?\s*[ap]m)", part, re.I)
        why = re.search(r"\bfor the ([A-Z][\w' ]+)", part)
        named = {"01-01": "New Year's Day", "07-04": "Independence Day", "12-24": "Christmas Eve", "12-25": "Christmas Day", "12-31": "New Year's Eve"}
        label = why.group(1).strip() if why else (dm.group(1).title() if not re.match(MONTHS, dm.group(1)) else named.get(date[5:]))
        if hrs:
            out.append({"date": date, "open": clock24(hrs.group(1).upper()), "close": clock24(hrs.group(2).upper()), **({"label": label} if label else {})})
        elif re.search(r"\bclosed\b", part, re.I):
            out.append({"date": date, "closed": True, **({"label": label} if label else {})})
    return out


SPICETEA_MIX = [("teas", "Tea"), ("spices", "Spice"), ("seasonings-blends-rubs", "Seasoning & rub"),
                ("seasonings-blends-rubs-holiday-spice-blends", "Holiday blend"), ("salts", "Salt"), ("gifts", "Gift")]


def parse_spicetea_collection(page: str, tag: str) -> list[dict]:
    """One of the chain's Shopify collection pages: each product card's name, price, picture, and whether its shown
    size is available (the card's selected-variant JSON); sold out is marked, and left out later."""
    chunks, out = page.split('class="product-inner"'), []
    for k in range(1, len(chunks)):
        card, before = chunks[k], chunks[k - 1].rsplit("</product-form>", 1)[-1]
        a = re.search(r'<h3 class="product-title">\s*<a href="(/products/[^"?#]+)">(.*?)</a>', card, re.S)
        if not a:
            continue
        imgs = [m for m in re.findall(r'src="(//www\.spiceandtea\.com/cdn/shop/(?:files|products)/[^"?]+\.(?:jpe?g|png|webp)\?v=\d+)', before[-8000:]) if "favicon" not in m]
        img = imgs[0] if imgs else None  # the card's own picture (not the page's favicon, before the first card)
        price = re.search(r'price-item--regular">\s*(\$[\d,.]+)', card)
        var = re.search(r'data-selected-variant>\s*(\{.*?\})\s*</script>', card, re.S)
        avail = json.loads(var.group(1)).get("available") if var else None
        out.append({"name": text(a.group(2)), "price": price.group(1) if price else None, "url": "https://www.spiceandtea.com" + a.group(1),
                    "image": "https:" + html.unescape(img) + "&width=600" if img else None, "note": tag,
                    "sold_out": avail is False or None})
    return out


def parse_spicetea(page: str, site: str) -> tuple[list[dict], list[str], list[dict]]:
    t = text(page)
    m = re.search(r"Store Operation Hours\s*(.*?)\s*×", t)
    posted = m.group(1).strip() if m else None
    if posted and posted != "Monday 11:00 AM - 06:00 PM Tuesday 11:00 AM - 06:00 PM Wednesday 11:00 AM - 06:00 PM Thursday 11:00 AM - 06:00 PM Friday 11:00 AM - 06:00 PM Saturday 10:00 AM - 06:00 PM Sunday 11:00 AM - 06:00 PM":
        log(f"shops: The Spice & Tea Exchange's posted hours changed ({posted!r}); update data/manual/spicetea.json")
    if "102 S. Main Street" not in t:
        log("shops: The Spice & Tea Exchange's posted address changed; update data/manual/spicetea.json")
    # Products (Brad, Dec. 5, 2026): the chain's collections, one page each, 3 seconds apart, stopping for the day at a 429
    # (they answered 429 before; normally on Dec. 5), one from each in turn. They're the chain's online shop: the
    # Kannapolis store carries the same line, but which jars are on its shelves isn't posted.
    month, groups = time.localtime().tm_mon, []
    for handle, tag in SPICETEA_MIX:
        if "holiday" in handle and month not in (11, 12):
            continue
        time.sleep(3)
        try:
            found = [x for x in parse_spicetea_collection(fetch(site, f"/collections/{handle}"), tag) if not x["sold_out"]]
        except urllib.error.HTTPError as e:
            log(f"shops: The Spice & Tea Exchange: /collections/{handle} answered {e.code}" + ("; asked to slow down, so no more today" if e.code == 429 else ""))
            if e.code == 429:
                break
            continue
        except Exception as e:
            log(f"shops: The Spice & Tea Exchange: couldn't read /collections/{handle} ({e})")
            continue
        random.Random(f"{time.strftime('%Y-%m-%d')}{handle}").shuffle(found)  # a different few each day
        groups.append(found)
    seen, out = set(), []
    for row in itertools.zip_longest(*groups):
        for x in row:
            if x and x["url"] not in seen:
                seen.add(x["url"]); out.append(x)
    return out[:24], [], parse_holiday_hours(t)


# ---------- K-Town Connection Merch (a Fourthwall store: product-tile cards on its home page) ----------

def parse_ktownmerch(page: str, site: str) -> tuple[list[dict], list[str]]:
    root = re.match(r"https?://[^/]+", site).group(0)
    out, seen = [], set()
    for tile in page.split('<div data-testid="product" class="product-tile"')[1:]:
        a = re.search(r'<a href="(/[^"]+/products/[^"?#]+)"', tile)
        name = re.search(r'class="tile__heading[^"]*"[^>]*>(.*?)</', tile, re.S) or re.search(r'class="tile__title[^"]*"[^>]*>(.*?)</', tile, re.S)
        price = re.search(r'tile__price[^"]*"[^>]*>\s*(\$[\d,.]+)', tile)
        img = re.search(r'<img\s+src="([^"]+)"', tile)
        if not a or a.group(1) in seen:
            continue
        seen.add(a.group(1))
        if not name:  # the name is the tile's text before its price
            t = re.sub(r"\s+", " ", text(tile.split("tile__prices")[0].split(">", 1)[-1]))
            name_text = t.strip()
        else:
            name_text = text(name.group(1))
        short = re.sub(r"^Ktown Connection\s+", "", name_text, flags=re.I)  # the widget already says whose shop it is
        out.append({"name": short[0].upper() + short[1:] if short else name_text, "price": price.group(1) if price else None, "url": root + a.group(1),
                    "image": html.unescape(img.group(1)) if img else None,
                    "sold_out": 'data-product-available="false"' in tile[:300]})
    return out, []


def parse_oldarmormerch(page: str, site: str) -> tuple[list[dict], list[str]]:
    """A Wix store's product gallery: each product-item-root's link, name, price, and its picture (the full-size image
    on Wix's media server, asked for at 600 x 800 instead of the page's blurred placeholder)."""
    out, seen = [], set()
    for tile in page.split('data-hook="product-item-root"')[1:]:
        a = re.search(r'href="(https?://[^"]+/product-page/[^"?#]+)"', tile)
        name = re.search(r'data-hook="product-item-name">(.*?)</', tile, re.S)
        price = re.search(r'data-wix-price="(\$[\d,.]+)"', tile)
        uri = re.search(r'&quot;uri&quot;:&quot;([^&]+)&quot;', tile)
        if not a or not name or a.group(1) in seen:
            continue
        seen.add(a.group(1))
        img = f"https://static.wixstatic.com/media/{uri.group(1)}/v1/fill/w_600,h_800,al_c,q_85/{uri.group(1)}" if uri else None
        out.append({"name": text(name.group(1)), "price": price.group(1) if price else None, "url": a.group(1), "image": img,
                    "sold_out": "out of stock" in text(tile[:4000]).lower() or None})
    return out, []


def parse_surcee(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Surcee Scents' Wix store, its All Products category (12 to a page, so up to 4 pages, a second apart): every product
    with its sale price and the price before ("was"). Then a mix, one of each kind in turn (candles, gift sets, home
    fragrance, candles on sale, accessories and favors), so a tile shows more than candles (Brad, Dec. 5, 2026). Candles
    named for home lead theirs (Cannon, Santal 704, My Hometown, Mistletoe On Main)."""
    out, seen, n = [], set(), 1
    total = int((re.search(r'"totalCount":(\d+)', page) or [0, 48])[1])
    while True:
        for tile in page.split('data-hook="product-item-root"')[1:]:
            a = re.search(r'href="(https?://[^"]+/product-page/[^"?#]+)"', tile)
            name = re.search(r'data-hook="product-item-name">(.*?)</', tile, re.S)
            if not a or not name or a.group(1) in seen:
                continue
            seen.add(a.group(1))
            price = re.search(r'data-wix-price="(\$[\d,.]+)"', tile)
            was = re.search(r'data-wix-original-price="(\$[\d,.]+)"', tile)
            uri = re.search(r'&quot;uri&quot;:&quot;([^&]+)&quot;', tile)
            out.append({"name": text(name.group(1)), "price": price.group(1) if price else None, "url": a.group(1),
                        "was": was.group(1) if was and price and was.group(1) != price.group(1) else None,
                        "image": f"https://static.wixstatic.com/media/{uri.group(1)}/v1/fill/w_600,h_800,al_c,q_85/{uri.group(1)}" if uri else None,
                        "sold_out": "out of stock" in text(tile[:4000]).lower() or None})
        n += 1
        if len(out) >= total or n > 4:
            break
        time.sleep(1)
        page = fetch(site, f"/category/all-products?page={n}")

    def kind(x: dict) -> tuple[int, str | None]:
        nm, cost = x["name"], float((x["price"] or "$0").strip("$").replace(",", ""))
        if re.search(r"trimmer|packaging|wedding", nm, re.I):
            return 4, "Wedding favors" if "wedding" in nm.lower() else "Accessory"
        if re.search(r"diffuser|spray|wax melt", nm, re.I):
            return 2, "Home fragrance"
        if "(" not in nm and cost >= 40:
            return 1, "Gift set"
        return (3, "On sale") if x["was"] else (0, None)
    home = ("Cannon", "Santal 704", "My Hometown", "Mistletoe On Main")
    groups: dict[int, list[dict]] = {}
    for x in sorted(out, key=lambda x: next((i for i, w in enumerate(home) if x["name"].startswith(w)), len(home))):
        k, note = kind(x)
        groups.setdefault(k, []).append({**x, "note": note} if note else x)
    if 4 in groups:  # favors and the wick trimmer before a $4 gift tube
        groups[4].sort(key=lambda x: -float((x["price"] or "$0").strip("$").replace(",", "")))
    mix = [x for row in itertools.zip_longest(*(groups[k] for k in sorted(groups))) for x in row if x]
    return mix, []


def parse_lennon(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Shopify's Debut theme: the home page's New Arrivals grid of product-card items (name, price, a struck "was"
    price on sale, sold out, and the picture, asked for 400 px wide from Shopify's CDN); the announcement bar."""
    out, seen = [], set()
    sec = page.split('<h2>New Arrivals</h2>', 1)[-1] if '<h2>New Arrivals</h2>' in page else page
    for card in sec.split('class="grid-view-item product-card')[1:]:
        a = re.search(r'href="(/collections/[^"/]+/products/[^"?#]+|/products/[^"?#]+)"', card)
        name = re.search(r'product-card__title[^>]*>(.*?)</div>', card, re.S)
        if not a or not name or a.group(1) in seen:
            continue
        seen.add(a.group(1))
        price = re.search(r'price-item--regular">\s*(\$[\d,.]+)', card)
        sale = re.search(r'price-item--sale">\s*(\$[\d,.]+)', card)
        was = re.search(r'<s class="price-item price-item--regular">\s*(\$[\d,.]+)', card)
        dl = re.search(r'<dl class="price([^"]*)"', card)
        flags = dl.group(1) if dl else ""
        img = re.search(r'data-src="(//[^"]+)"', card)
        out.append({"name": text(name.group(1)), "url": absolute(site, a.group(1)),
                    "price": (sale.group(1) if "on-sale" in flags and sale else price.group(1) if price else None),
                    "was": was.group(1) if "on-sale" in flags and was else None, "sold_out": "sold-out" in flags,
                    "image": absolute(site, img.group(1).replace("{width}", "400")) if img else None})
        if len(out) >= 24:
            break
    notes = []
    for m in re.finditer(r'class="announcement-bar[^"]*"[^>]*>(.*?)</(?:div|p|a)>', page, re.S):
        t = text(m.group(1))
        if t and t not in notes:
            notes.append(t[0] + t[1:].lower() if t.isupper() else t)  # "FREE SHIPPING ON ORDERS OVER $100!" -> "Free shipping on orders over $100!"
    return out, notes


def parse_marketplace(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Marketplace on Main (a vintage mall, Wix): no products online; checks that the posted hours are still the snapshot's."""
    m = re.search(r"Opening Hours\s*(.{0,40}?)\s*118marketplace@", text(page))
    if not m or m.group(1).strip() != "Mon-Sun 10 to 7":
        log(f"shops: Marketplace on Main's posted hours changed ({m.group(1) if m else 'not found'!r}); update data/manual/marketplace.json")
    return [], []


def parse_halfmoon(page: str, site: str) -> tuple[list[dict], list[str]]:
    """The home page's featured collections (grid-product cards), one from each in turn so a small tile shows a mix;
    the announcement bar; and the Kannapolis hours on the Locations page, checked against the snapshot's."""
    groups, seen = [], set()
    for sec in page.split('data-section-type="collection-template"')[1:]:
        group = []
        for card in sec.split('<div class="grid-product__content">')[1:]:
            a = re.search(r'<a href="([^"?#]*/products/[^"?#]+)', card)
            name = re.search(r'grid-product__title[^"]*">(.*?)</div>', card, re.S)
            if not a or not name or a.group(1) in seen:
                continue
            seen.add(a.group(1))
            block = re.search(r'grid-product__price">(.*?)</div>', card, re.S)
            p = text(re.sub(r'<span class="grid-product__price--original">.*?</span>', " ", block.group(1), flags=re.S)) if block else ""
            price = re.search(r"(?:from )?\$[\d,.]+", p, re.I)
            was = re.search(r'grid-product__price--original">\s*(\$[\d,.]+)', card)
            img = re.search(r"(//\S+_540x\.\S+)", card)
            group.append({"name": text(name.group(1)), "url": absolute(site, a.group(1)), "price": price.group(0).replace(".00", "") if price else None,
                          "was": was.group(1).replace(".00", "") if was else None, "sold_out": bool(re.search(r">\s*Sold out\s*<", card, re.I)),
                          "image": absolute(site, img.group(1)) if img else None})
        groups.append(group)
    out = [x for row in itertools.zip_longest(*groups) for x in row if x]
    notes = []
    for m in re.finditer(r'class="announcement-text">(.*?)</span>(?:\s*<span class="announcement-link-text">(.*?)</span>)?', page, re.S):
        a, b = text(m.group(1)).replace("FREE STANDARD SHIPPING", "Free standard shipping").replace("FREE", "free"), text(m.group(2) or "")
        t = f"{a} · {b.rstrip('.')}" if b else a
        if t and t not in notes:
            notes.append(t)
    try:
        m = re.search(r"KANNAPOLIS, NORTH CAROLINA\s*(.*?)\s*Get Directions", text(fetch(site, "/pages/locations")), re.I)
        if not m or m.group(1) != "Hours of Operation: Monday-Saturday: 10am-9pm Sunday: 11am-6pm 119 West Avenue Kannapolis, NC 28081 kannapolis@halfmoonoutfitters.com 704-647-7701":
            log(f"shops: Half-Moon Outfitters' Kannapolis details changed ({m.group(1) if m else 'not found'!r}); update data/manual/halfmoon.json")
    except Exception as e:
        log(f"shops: couldn't check Half-Moon Outfitters' Locations page ({e})")
    return out, notes


def parse_douglas(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Douglas Vineyards (WordPress): no products on its own site (the store is on Vinoshipper, only linked); checks that
    the home page's address and hours are still the snapshot's."""
    t = re.sub(r"\s+", " ", text(page)).replace("\u2013", "-")
    m = re.search(r"Location / Contact (.*?) Hours (.*?) Last Call", t)
    if not m or m.group(1) != "7696 Freeze Rd. Kannapolis, NC 28081 704-939-6260 info@douglasvineyardswines.com" \
            or m.group(2) != "Fridays 11am - 6pm Saturdays 11am - 6pm Sundays 1pm - 5pm":
        log(f"shops: Douglas Vineyards' posted address or hours changed ({m.groups() if m else 'not found'!r}); update data/manual/douglas.json")
    return [], []


def parse_venividivici(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Veni Vidi Vici Cafe (Weebly): no products online; checks that the posted hours and address are still the snapshot's."""
    t = re.sub(r"\s+", " ", text(page).replace("\u200b", " "))
    m = re.search(r"Business Hours (.*?) Contact Info Location: (.*?) USA", t)
    if not m or m.group(1) != "Monday - Wednesday 8:30 AM - 5:00 PM Thursday 12:00 PM - 5:00 PM Friday 8:30 AM - 5:00 PM Saturday 8:00 AM - 4:00 PM Sunday Closed" or m.group(2) != "804 N Main Street Kannapolis, NC 28081":
        log(f"shops: Veni Vidi Vici Cafe's posted hours or address changed ({m.groups() if m else 'not found'!r}); update data/manual/venividivici.json")
    return [], []


FOXFIRE_HOURS = ("Sunday 1pm-10:30pm (no lanes due to league 5:15pm-8:30pm) Monday 11am-10pm (limited lanes due to league 5:15pm-9:15pm.) "
                 "Tuesday 9am-10pm (No lanes due to league 5:15-8:30) Wednesday 11am-10pm (limited lanes due to league 6:15-9:30) "
                 "Thursday 11 am-10pm (No lanes due to league 5:15pm - 8:30pm) Friday 9 am-12 am Saturday 9 am-12 am")


def parse_foxfire(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Foxfire Lanes (DNN): checks that the home page's hours and the free-games offer, and the Hours & Prices page's price
    per game, are still the snapshot's. A change puts a note on the widget until data/manual/foxfire.json is updated."""
    t, changed = text(page), []
    if FOXFIRE_HOURS.lower() not in t.lower():
        changed.append("hours")
    if 'ONE FREE GAME OF BOWLING, FOR EACH "A" LISTED' not in t.upper():
        changed.append("free games for A's")
    time.sleep(3)
    p = text(fetch(site, "/Basic-Info/Hours-Prices"))
    found = [float(x) for x in re.findall(r"\$(\d+\.\d\d)", p[p.find("SUNDAY"):p.find("SHOE RENTAL IS")])]
    snap = json.loads((MANUAL / "foxfire.json").read_text())
    if found != [r[k] for day in "0123456" for r in snap["prices"][day] for k in ("adult", "kid", "league")] or "SHOE RENTAL IS $5.00" not in p:
        changed.append("prices")
    if changed:
        log(f"shops: Foxfire Lanes changed its {', '.join(changed)}; update data/manual/foxfire.json")
    return [], [f"Foxfire has changed its {' and '.join(changed)} since this was read. Check its website or call."] if changed else []


# ---------- Falls Jewelers (Punchmark: product pages carry schema.org Product markup) ----------

# The store's categories (the second part of a product's address), grouped; one piece from each group a day, in this order.
FALLS_GROUPS = [("Diamond earrings", ["diamond-earrings"]), ("Silver bracelets", ["silver-bracelets"]),
                ("Engagement rings", ["propose-today-engagement-rings", "semi-mount-engagement-rings"]),
                ("Gold", ["gold-chains", "gold-earrings", "gold-pendantscharms", "gold-rings"]), ("Silver charms", ["silver-pendantscharms"]),
                ("Diamond necklaces", ["diamond-necklaces", "diamond-pendants"]), ("Colored stones", ["colored-stone-earrings", "colored-stone-rings"]),
                ("Men's", ["mens-jewelry-and-accessories"]), ("Silver earrings", ["silver-earrings"]), ("Diamond rings", ["diamond-rings"]),
                ("Wedding bands", ["womens-wedding-bands"]), ("Silver necklaces", ["silver-necklaces", "silver-chains"]),
                ("Diamond bracelets", ["diamond-bracelets"]), ("Pearls", ["pearl-earrings"]), ("Silver rings", ["silver-rings"])]
# Pieces in the stores' own cases carry their point-of-sale category as the name ("Silver Pendant/Charm", "Diamond Band"),
# and an SKU starting 001- (the Concord store) or 002- (Kannapolis); suppliers' catalog pieces have descriptive names.
FALLS_STORE_NAMES = set("""silver-pendantcharm silver-bracelet sterling-silver-bracelet silver-necklace sterling-silver-ring sterling-silver-earrings
    sterling-silver-necklace sterling-silver-chain diamond-necklace diamond-pendant diamond-band diamond-bracelet diamond-earrings diamond-studs
    diamond-hoops diamond-fashion-earrings diamond-fashion-ring diamond-engagement-ring diamond-ring diamond-semi-mount diamond-tennis-bracelet
    diamond-bangle gold-chain gold-charm earrings chain fashion-ring mens-accessories""".split())


FALLS_THUMBS = Thumbs("falls", width=480)  # the same copies main() makes, so each picture is fetched once


def good_picture(thumb: str | None) -> bool:
    """A picture worth showing (Brad, Dec. 5, 2026: not the earrings on a gray stand, not a tiny piece in a big white frame):
    its corners white, the piece (everything not near-white) filling at least a fourteenth of it, and not in two far-apart specks. Without Pillow, or
    without a local copy, every picture passes."""
    if not thumb or not thumb.startswith("thumbs/"):
        return True
    try:
        from PIL import Image, ImageStat
        im = Image.open(OUT / thumb).convert("L")
    except Exception:
        return True
    w, h = im.size
    corners = [im.crop(b) for b in ((0, 0, 10, 10), (w - 10, 0, w, 10), (0, h - 10, 10, h), (w - 10, h - 10, w, h))]
    if sum(ImageStat.Stat(c).mean[0] for c in corners) / 4 < 238:
        return False
    box = im.point(lambda v: 255 if v < 225 else 0).getbbox()
    if not box or (box[2] - box[0]) * (box[3] - box[1]) < w * h / 14:  # a plain band: about a tenth; the tiny studs: 2%
        return False
    # and not two small earrings far apart (they span a big box but leave most of it empty): across the box, the
    # piece shows in most columns (a good picture: 88% or more; the far-apart drops: 26%)
    ink = im.point(lambda v: 255 if v < 225 else 0).crop(box)
    cols = ink.resize((ink.width, 1), Image.BOX)
    return sum(1 for x in range(cols.width) if cols.getpixel((x, 0)) > 0) >= 0.6 * cols.width


def product_image(images) -> str | None:
    """schema.org/image may be one URL or ImageObject, or an ordered list of them."""
    for item in images if isinstance(images, list) else [images]:
        candidates = (item.get("contentUrl"), item.get("url")) if isinstance(item, dict) else (item,)
        for url in candidates:
            if isinstance(url, str) and url.strip():
                return url.strip()
    return None


def falls_piece(site: str, u: str, check_picture: bool = True) -> dict | None:
    """One product page: its schema.org Product, if the piece is in a store's case ("Item is in stock"; not sold out, not
    "Ships in ... days" from a supplier) and priced (not "Call for Price"). Every piece shown, the hand-picked ones too, is
    read this way every day, so a sold-out piece drops off the next day. The name: the point-of-sale category plus the description, tidied."""
    p = fetch(site, u[len(site):])
    m = re.search(r'<script type="application/ld\+json" id="page-schema-graph">(.*?)</script>', p, re.S)
    d = next((x for x in json.loads(m.group(1)).get("@graph", []) if x.get("@type") == "Product"), None) if m else None
    # Sold out: the page says so ("This item is no longer in stock"), though its schema.org markup still says InStock
    if not d or "Item is in stock" not in p or "no longer in stock" in p or not float(d["offers"]["price"] or 0):
        return None
    name, desc = re.sub(r"^Falls (?:Jewelers )?", "", html.unescape(d["name"])), text(re.sub(r"<br\s*/?>", " | ", d.get("description") or ""))
    lab = re.match(r"14K([WY]) .*Lab-Grown Diamond (Semi-Mount|Wedding Band)\W+([\d.]+) CTW", name)
    ctw = re.search(r"Weight: ([\d.]+)\s*CTW", desc)
    metal = re.match(r"(?:Lady's|Gent's|Men's)\s+(?:(White|Yellow|Rose|Two Tone)\s+)?(\d+) Karat", desc)  # "Lady's White 18 Karat Stackable Fashion"
    first = re.sub(r"^(?:Lady's|Gent's)\s+", "", re.sub(r"\s+(Length|Size|With|Ring Size)\b.*", "", desc.split(" | ")[0])).strip()
    if lab:  # "14KW Falls Signature Lab-Grown Diamond Semi-Mount - 0.28 CTW" -> "0.28 ct lab-grown semi-mount, 14K white gold"
        name = f"{lab[3]} ct lab-grown {'semi-mount' if lab[2] == 'Semi-Mount' else 'band'}, 14K {'white' if lab[1] == 'W' else 'yellow'} gold"
    elif ctw:  # "Diamond Necklace" + "Weight: 0.13 CTW" -> "Diamond Necklace, 0.13 ct"
        name = f"{name}, {ctw[1]} ct"
    elif metal:  # "Fashion Ring" + "Lady's White 18 Karat ..." -> "Fashion Ring, 18K white gold"
        name = f"{name}, {metal[2]}K {(metal[1] or 'yellow').lower()} gold".replace("two tone gold", "two-tone gold")
    elif re.match(r"^[A-Z][\w ]*:", first):  # a spec line ("Metal: 14K white gold"): the category name, with the metal
        metal_line = re.search(r"Metal: ([^|]+)", desc)
        name = f"{name}, {metal_line[1].strip()}" if metal_line else name
    elif code := re.match(r"(\d+)K([WYRG])\s+(.+)", first):  # the register's shorthand: "14KY 1.10 Dia Pear Cluster Jackets (PRODUCT IS YELLOW GOLD)"
        rest = re.sub(r"\s*\([A-Z ]+\)", "", code[3])  # "(PRODUCT IS YELLOW GOLD)": a note to staff
        carats = re.match(r"([\d.]+)\s+(?=Dia\b)", rest)
        rest = rest[carats.end():] if carats else rest
        for short, word in (("Dia", "Diamond"), ("Dbl", "Double"), ("SM", "Small"), ("Lg", "Large"), ("Med", "Medium")):
            rest = re.sub(rf"\b{short}\b", word, rest)
        color = {"W": "white ", "Y": "yellow ", "R": "rose ", "G": ""}[code[2]]
        name = f"{rest}, {carats[1]} ct" if carats else f"{rest}, {code[1]}K {color}gold"  # -> "Diamond Pear Cluster Jackets, 1.10 ct"
    elif 10 <= len(first) <= 70 and not first.islower():  # "Sterling Silver Historical Kannapolis Charm/Pendant" -> "Historical Kannapolis Charm"
        name = re.sub(r"^Sterling Silver (?=Historical)|/Pendant$", "", first)
    price = float(d["offers"]["price"])
    image = product_image(d.get("image"))
    if check_picture:
        image = FALLS_THUMBS.get(image)
        if not good_picture(image):
            log(f"shops: Falls Jewelers: passed over {u} (its picture: not on white, or the piece is tiny in it)")
            return None
    return {"name": name, "price": f"${price:,.2f}".replace(".00", ""), "url": u, "image": image,
            "store": {"001": "Concord", "002": "Kannapolis"}.get(str(d.get("sku", ""))[:3])}


def parse_falls(page: str, site: str) -> tuple[list[dict], list[str], list[dict]]:
    """Falls Jewelers. `page` is the Kannapolis store's contact page: its posted hours are checked against the snapshot, and
    while Sundays are marked "Holiday Hours" the next two Sundays become special hours. Products: the store's own cases,
    by category (Brad, Dec. 5, 2026: variety from the store's categories). The category pages load their products by
    script, so the addresses come from the sitemap (10 MB; read once a week, kept in falls_catalog.json), where each
    product's address names its category. Each day, in a draw that changes daily: the hand-picked pieces (`featured_pieces`,
    the Historical Kannapolis charm), a Falls Signature necklace and earrings (the store's own designs), then one piece
    from each category group, up to 4 tries each, a Kannapolis-store piece first. Product pages 2 seconds apart (robots.txt's
    Crawl-delay): about 40 a day."""
    import datetime as dt
    t = text(page)
    hours = re.search(r"Store Hours\s*(.*?)\s*Call Kannapolis", t)
    posted = hours.group(1) if hours else None
    plain = re.sub(r"\s*\(Holiday Hours\)", "", posted or "")
    if plain != "Sat: 10:00am - 6:00pm Sun: 12:00pm - 5:00pm Mon: Closed Tue-Fri: 10:00am - 6:00pm":
        log(f"shops: Falls Jewelers' Kannapolis hours changed ({posted!r}); update data/manual/falls.json")
    special, today = [], dt.date.today()
    if posted and re.search(r"Sun: 12:00pm - 5:00pm \(Holiday Hours\)", posted):
        sun = today + dt.timedelta(days=(6 - today.weekday()) % 7)
        special = [{"date": (sun + dt.timedelta(weeks=w)).isoformat(), "open": "12:00", "close": "17:00", "label": "Holiday hours"} for w in range(2)]
    if "131 West Avenue" not in t:
        log("shops: Falls Jewelers' Kannapolis address changed; update data/manual/falls.json")

    cache = OUT / "falls_catalog.json"
    old = json.loads(cache.read_text()) if cache.exists() else {}
    if not old.get("store") or old.get("read", "") < (today - dt.timedelta(days=7)).isoformat():
        time.sleep(2)
        found = re.findall(r"<loc>(https://www\.fallsjewelers\.com/jewelry-details/([^/<]+)/([^/<]+)/\d+)</loc>", fetch(site, "/sitemap.xml"))
        store: dict[str, list[str]] = {}
        for u, cat, slug in found:
            if slug in FALLS_STORE_NAMES:
                store.setdefault(cat, []).append(u)
        old = {"source": f"{site}/sitemap.xml", "read": today.isoformat(), "store": store,
               "signature": list(dict.fromkeys(u for u, _, slug in found if "falls" in slug and "signature" in slug))}
        write_json("falls_catalog.json", old)
    rng = random.Random(today.isoformat())  # a different draw each day, the same all day
    info = json.loads((MANUAL / "falls.json").read_text())
    skip = set(info.get("skip_pieces", []))  # pieces Brad passed over (a poor picture), never drawn

    def first_in_stock(urls: list[str], tries: int, prefer_here: bool = True) -> dict | None:
        """The first piece in stock among a few, a Kannapolis one if any of them is."""
        got = None
        for u in [u for u in urls if u not in skip][:tries]:
            time.sleep(2)
            x = falls_piece(site, u)
            if x and (x["store"] == "Kannapolis" or not prefer_here):
                return x
            got = got or x
        return got

    picks = []
    for f in info.get("featured_pieces", []):  # chosen by hand (Brad), shown first while in stock; {url, image}: our own picture
        u, own = (f["url"], f.get("image")) if isinstance(f, dict) else (f, None)
        time.sleep(2)
        picks += [{**x, "image": own or x["image"]} for x in [falls_piece(site, u, check_picture=False)] if x]  # Brad's own picks: as they are
    for x in picks:
        x["note"] = "Kannapolis" if "kannapolis" in x["name"].lower() else "Featured"
    sig = {}
    for u in old.get("signature", []):
        sig.setdefault(re.sub(r"/\d+$", "", u).rsplit("/", 1)[1], []).append(u)
    signature = [x for x in (first_in_stock(sig[k], 3, False) for k in [k for k in sig if "necklace" in k] + [k for k in sig if "earrings" in k][:1]) if x]
    for x in signature:
        x["note"] = "Falls Signature"
    rows = []
    for label, cats in FALLS_GROUPS:
        urls = [u for c in cats for u in old["store"].get(c, [])]
        rng.shuffle(urls)
        x = first_in_stock(urls, 6)
        if x:
            rows.append({**x, "note": label if x["store"] != "Concord" else f"{label} · Concord store"})
    seen, mix = set(), []
    for x in [*picks, *signature[:1], *rows[:3], *signature[1:], *rows[3:]]:
        if x["url"] not in seen:
            seen.add(x["url"])
            mix.append({k: v for k, v in x.items() if k != "store"})
    return mix, [], special


def parse_skateland(page: str, site: str) -> tuple[list[dict], list[str]]:
    """Skateland (WordPress; its markup splits words, "S kate rental"): checks the Hours/Schedule page's sessions, admission and skate rental against the snapshot, and
    passes on any notice posted there (a holiday closing) except the old one the snapshot names."""
    snap = json.loads((MANUAL / "skateland.json").read_text())
    time.sleep(3)
    t = text(fetch(site, "/hoursschedule/"))
    days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
    clock = lambda h, m, ap: f"{int(h) % 12 + (12 if ap.lower() == 'p' else 0):02d}:{m}"  # noqa: E731
    found = []
    for m in re.finditer(r"(\w+day):?\s+(\d+):\s*(\d\d) ([ap])m\s*[–-]\s*(\d+):\s*(\d\d) ([ap])m\s+Adm\. \$([\d.]+)", t, re.I):
        found.append({"day": days.index(m[1]), "open": clock(m[2], m[3], m[4]), "close": clock(m[5], m[6], m[7]), "price": float(m[8])})
    notes = []
    if found != snap["sessions"] or not re.search(rf"S\s*kate rental is\s*\$\s*{snap['rental']}\.00", t, re.I):
        log(f"shops: Skateland changed its sessions or prices ({found}); update data/manual/skateland.json")
        notes.append("Skateland has changed its schedule or prices since this was read. Check its website or call.")
    n = re.search(r"No exceptions\s*\.\s*(.*?)\s*S\s*kate rental", t, re.I)
    if n and n.group(1) and snap["ignore_notice"] not in n.group(1):
        notes.append(f"Skateland says: {n.group(1)[:300]}")
    return [], notes


PARSERS = {"douglas": parse_douglas, "falls": parse_falls, "skateland": parse_skateland, "surcee": parse_surcee, "foxfire": parse_foxfire, "ellestique": parse_ellestique, "jems": parse_jems, "sweetest": parse_sweetest_mix, "cardiacs": parse_cardiacs, "cookcattle": parse_cookcattle, "spicetea": parse_spicetea, "ktownmerch": parse_ktownmerch, "oldarmormerch": parse_oldarmormerch, "lennon": parse_lennon, "marketplace": parse_marketplace, "halfmoon": parse_halfmoon, "venividivici": parse_venividivici}


def ktown_for(info: dict) -> list[dict]:
    """The K-Town Connection episodes listed for this shop (`ktown_episodes`: YouTube links, chosen by hand, never
    guessed), newest first, with titles and thumbnails from the podcast widget's data (the ktown step runs first)."""
    ids = {re.sub(r".*[?&]v=([\w-]+).*", r"\1", u) for u in info.get("ktown_episodes") or []}
    path = OUT / "ktown.json"
    if not ids or not path.exists():
        return []
    data = json.loads(path.read_text())
    episodes = data.get("episodes") if isinstance(data, dict) else None
    matches = []
    for e in episodes if isinstance(episodes, list) else []:
        # build_ktown also emits podcast-only episodes with video: null.
        # They aren't candidates for these hand-picked video links.
        video = e.get("video") if isinstance(e, dict) else None
        if not isinstance(video, dict) or not isinstance(video.get("id"), str) or video["id"] not in ids:
            continue
        if not all(isinstance(field, str) and field.strip()
                   for field in (e.get("title"), e.get("published"), video.get("url"))):
            continue
        matches.append({"ep": e.get("ep"), "title": e["title"], "date": e["published"], "url": video["url"],
                        "thumb": video.get("thumb"), "summary": e.get("summary", "")})
    return sorted(matches, key=lambda e: e["date"], reverse=True)


STATIC_SNAPSHOTS = ["bktea", "putthaus", "girlgrind", "southerntea"]  # shops written straight from data/manual (no page carries their menu as text)


def main() -> None:
    for sid, parse in PARSERS.items():
        info = json.loads((MANUAL / f"{sid}.json").read_text())
        special = None
        try:
            items, notes, *rest = parse(fetch(info["site"], info.get("products_path", "/")), info["site"])
            if info.get("feature"):
                items = featured(items, info["feature"])
            for a in items:  # notes and links chosen by hand for one product (data/manual item_notes, keyed by its address)
                extra = next((v for k, v in (info.get("item_notes") or {}).items() if a.get("url", "").rstrip("/").endswith(k)), None)
                if extra:
                    a.update({"note": extra.get("note"), "url": extra.get("url") or a["url"]})
            special = rest[0] if rest else None
            if not items and not info.get("no_products"):
                raise RuntimeError("no products found on the home page (did the theme change?)")
            gone = sum(bool(a.get("sold_out")) for a in items)
            items = [a for a in items if not a.get("sold_out")]  # sold out: not shown at all (Brad, Dec. 5, 2026)
            if gone:
                log(f"shops: {info['name']}: {gone} sold out, left out")
            log(f"shops: {info['name']}: {len(items)} products, {len(notes)} notices")
        except Exception as e:  # keep yesterday's
            prev = OUT / f"{sid}.json"
            old = json.loads(prev.read_text()) if prev.exists() else {}
            items, notes = old.get("arrivals", []), old.get("notes", [])
            special = [x for x in old.get("special", []) if x not in info.get("special", [])] or None
            log(f"shops: {info['name']}: couldn't read the home page ({e}); keeping the last {len(items)} products")
        if special:  # posted holiday hours join the snapshot's; a posted date wins
            dates = {x["date"] for x in special}
            info["special"] = sorted([x for x in info.get("special", []) if x["date"] not in dates] + special, key=lambda x: x["date"])
        notes = list(dict.fromkeys([*info.get("notes_static", []), *notes]))  # the snapshot's standing notes, then the page's
        # Product photos: small copies (Cook Cattle Farm's are 3000-5000 px phone photos, about 2 MB each)
        th = Thumbs(sid, width=480)
        items = [{**a, "image": th.get(a.get("image"))} for a in items]
        th.prune()
        write_json(f"{sid}.json", {**info, "arrivals": items, "notes": notes, "ktown": ktown_for(info)})
    for sid in STATIC_SNAPSHOTS:
        write_json(f"{sid}.json", json.loads((MANUAL / f"{sid}.json").read_text()))


if __name__ == "__main__":
    main()
