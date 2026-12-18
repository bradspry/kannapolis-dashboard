"""Build the site in dist/: a small page for the front page and one for each tab (/city/, /food/ …; Brad, Dec. 8, 2026),
all sharing two files in dist/assets/: the code (every module in one file, so a page loads few files: Google's renderer
skips some when there are many) and the day's data (window.KDASH_DATA); the styles are inside each page. Each asset's
name carries a fingerprint of its contents, so a browser keeps it until it changes and a page never mixes one build's
code with another's data.
Only Plot, MapLibre and map tiles come from the web. Python 3.9-compatible so serve.py can run it under macOS's
built-in Python.
"""
from __future__ import annotations

import csv
import hashlib
import json
import posixpath
import re
import shutil
import sys
from datetime import date

from common import DIST, MANUAL, OUT, SITE, log

# Pinned third-party libraries (ES modules from jsDelivr).
CDN = {
    "@observablehq/plot": "https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.19/+esm",
    "maplibre-gl": "https://cdn.jsdelivr.net/npm/maplibre-gl@6.19.0/+esm",
}
CDN_CSS = ["https://cdn.jsdelivr.net/npm/maplibre-gl@6.19.0/dist/maplibre-gl.css"]
ENTRY = "main.js"

IMPORT_RE = re.compile(r"""((?:\bfrom|\bimport)\s*)(["'])(\.{1,2}/[^"']+)\2""")
NS_IMPORT_RE = re.compile(r"""\bimport\s*\*\s*as\s+(\w+)\s+from\s*(["'])([^"']+)\2""")


def rewrite_imports(src: str, path: str) -> str:
    """'./ui.js' inside sections/org.js -> 'kdash/ui.js' (the module's name in the import map)."""
    here = posixpath.dirname(path)
    return IMPORT_RE.sub(lambda m: f"{m.group(1)}{m.group(2)}kdash/{posixpath.normpath(posixpath.join(here, m.group(3)))}{m.group(2)}", src)


PHOTOS: set[str] = set()  # the photos the page uses, published beside it (dist/photos/) by main()


def cdn_shims(sources: dict[str, str]) -> dict[str, str]:
    """{"@observablehq/plot": a small module that loads it from jsDelivr, ...}. If jsDelivr is down or blocked, the shim
    hands out nothing instead of failing, so the page still starts from the day's data and only its charts and maps
    show "couldn't be displayed" (a failed import would stop every module, and leave the page blank). It exports each
    name the code reads from the library: `Plot.barY`, `maplibregl.Marker` (the names it's imported as, or passed on as)."""
    shims = {}
    for name, url in CDN.items():
        imports = [m.group(1) for src in sources.values() for m in NS_IMPORT_RE.finditer(src) if m.group(3) == name]
        if len(imports) != sum(len(re.findall(rf"""\bfrom\s*["']{re.escape(name)}["']""", src)) for src in sources.values()):
            raise SystemExit(f'site/js: import {name} only as `import * as X from "{name}"`, so its shim can see the names used')
        used = sorted({m.group(1) for src in sources.values() for alias in set(imports) for m in re.finditer(rf"\b{alias}\.([A-Za-z_$][\w$]*)", src)})
        shims[name] = (f"const m = await import({json.dumps(url)}).catch((e) => (console.warn({json.dumps(f'{name} unavailable:')}, e), {{}}));\n"
                       f"export const {{ {', '.join(used)} }} = m;\n")
    return shims


def inline_photos(obj):
    """'photos/...jpg' paths in data stay paths, with a fingerprint (?v=) so a changed photo isn't served stale: the
    photos are published as files beside the page and load as their widgets draw, instead of riding inside the page
    (Brad, Dec. 6, 2026: they were 10 MB of its 15, and the widgets waited 6 to 8 seconds for them)."""
    if isinstance(obj, dict):
        return {k: inline_photos(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [inline_photos(v) for v in obj]
    if isinstance(obj, str) and obj.startswith("photos/") and obj.endswith((".jpg", ".jpeg", ".png", ".svg")):
        f = SITE / obj
        if f.exists():
            PHOTOS.add(obj)
            return f"{obj}?v={hashlib.sha1(f.read_bytes()).hexdigest()[:8]}"
    return obj


def script_safe(text: str) -> str:
    """Make text safe to place inside a <script> element."""
    return text.replace("</", "<\\/").replace("<!--", "<\\!--")


def fingerprint(raw: bytes) -> str:
    return hashlib.sha1(raw).hexdigest()[:10]


def build() -> tuple[str, dict[str, bytes]]:
    """The page (without its per-page title and description) and the shared files it loads, {path under dist/: bytes}."""
    js_dir = SITE / "js"
    modules = sorted(p.relative_to(js_dir).as_posix() for p in js_dir.rglob("*.js"))
    if ENTRY not in modules:
        raise SystemExit(f"missing site/js/{ENTRY}")
    # All the code in one file (Brad, Dec. 8, 2026: Google's renderer fetched only about half of 101 separate files,
    # so the dashboard never started for it). The file carries each module's source; when it runs it hands them to the
    # browser as an import map ("kdash/os.js" -> the module), then starts kdash/main.js. Relative imports are renamed
    # to those names; the code is otherwise as written.
    sources = {f"kdash/{path}": rewrite_imports((js_dir / path).read_text(), path) for path in modules}
    sources.update(cdn_shims(sources))  # Plot and MapLibre: each a shim that loads it from jsDelivr (cdn_shims)
    loader = ("(() => {\n"
              f"  const src = {json.dumps(sources, separators=(',', ':'))};\n"
              "  const imports = {};\n"
              "  for (const [name, code] of Object.entries(src)) imports[name] = URL.createObjectURL(new Blob([code], { type: \"text/javascript\" }));\n"
              "  const map = document.createElement(\"script\");\n"
              "  map.type = \"importmap\"; map.textContent = JSON.stringify({ imports });\n"
              "  document.head.append(map);\n"
              "  const start = document.createElement(\"script\");\n"
              f"  start.type = \"module\"; start.textContent = 'import \"kdash/{ENTRY}\";';\n"
              "  document.head.append(start);\n"
              "})();\n").encode()
    app_path = f"assets/app-{fingerprint(loader)}.js"
    assets = {app_path: loader}

    data = {}
    for f in sorted(OUT.glob("*.json")) + sorted(OUT.glob("*.geojson")):
        data[f.name] = inline_photos(json.loads(f.read_text()))
    if not data:
        log("site: warning — no data in data/generated/; run the other steps first")
    # About the Data lists every source in data/manual/sources.csv: read it at every build, so a source added
    # today shows today (the budget step that also carries it runs weekly).
    if "budget.json" in data:
        with open(MANUAL / "sources.csv", newline="") as fh:
            data["budget.json"]["sources"] = {r["id"]: {**{k: r[k] for k in ("title", "publisher", "format", "url", "used_for")},
                                                        "widgets": r["widgets"].split()} for r in csv.DictReader(fh)}
    layout = MANUAL / "home_layout.json"  # default home-screen arrangement ("Save as default")
    if layout.exists():
        data["home_layout.json"] = json.loads(layout.read_text())
    data_js = f"window.KDASH_DATA = {json.dumps(data, separators=(',', ':'))};\n".encode()
    data_path = f"assets/data-{fingerprint(data_js)}.js"
    assets[data_path] = data_js

    html = (SITE / "index.html").read_text()
    # Every page sits at the site root's level for its links and pictures ("photos/…", "share/…"), /city/ included.
    html = html.replace('<meta charset="utf-8" />', '<meta charset="utf-8" />\n  <base href="/" />', 1)
    head_extra = "\n".join(
        [f'  <link rel="stylesheet" href="{u}" crossorigin>' for u in CDN_CSS]
        # The styles ride inside each page (Brad, Dec. 8, 2026: Google's renderer skipped the separate stylesheet and drew
        # the page unstyled); about 63 KB compressed.
        + [f"  <style>\n{(SITE / 'style.css').read_text()}\n  </style>"]
        # the data first, then the code (both wait for the page to be read, and run in this order)
        + [f'  <script defer src="/{data_path}"></script>', f'  <script defer src="/{app_path}"></script>']
    )
    html = re.sub(r'\s*<script type="module" src="[^"]*"></script>', "", html)
    html = html.replace("</head>", f"{head_extra}\n</head>", 1)
    return html, assets


BASE_URL = "https://kannapolistalk.com/"
# Each tab's own page (Brad, Dec. 8, 2026): the dashboard opening on that tab, with its own title, description and
# link preview, for search engines and sharing. Slugs match site/js/tabs.js; descriptions name the tab's widgets.
TAB_PAGES = {
    "city": {"tab": "city", "image": "share/city.jpg", "title": "Kannapolis City Services & Government",
             "description": "Kannapolis, NC city services and government in one place: trash and recycling pickup, utility bills, water and drought, "
                            "police and fire, City Council and county commissioners, the budget, growth, and food and housing help."},
    "news": {"tab": "news", "image": "share/news.jpg", "title": "Kannapolis News",
             "description": "Kannapolis, NC news in one place: local headlines, the Cabarrus Compass, City announcements and public notices, obituaries, "
                            "and tonight's night sky, updated through the day."},
    "schools": {"tab": "schools", "image": "share/schools.jpg", "title": "Kannapolis-Area Schools",
                "description": "Kannapolis City, Cabarrus County and Rowan-Salisbury schools: district calendars and days off, school board meetings "
                               "and members, students experiencing homelessness, and school jobs, including bus drivers."},
    "food": {"tab": "food", "image": "share/food.jpg", "title": "Kannapolis Food & Drink",
             "description": "Eat and drink in Kannapolis, NC: local coffee, bubble tea, burgers, a deli, a brewery and an Irish pub, restaurant "
                            "inspection grades, and free food help from pantries and suppers."},
    "entertainment": {"tab": "fun", "image": "share/entertainment.jpg", "title": "Things to Do in Kannapolis",
                      "description": "Things to do in Kannapolis, NC: events, the Christmas Parade, The Gem and Swanee theatres, Cannon Ballers baseball, "
                                     "parks, the library, a local podcast, mini golf, skating and more."},
    "jobs": {"tab": "jobs", "image": "share/jobs.jpg", "title": "Kannapolis-Area Jobs",
             "description": "Openings at {employers} Kannapolis-area employers in one place, from the City and the schools to Atrium, Lilly and Macy's. "
                            "Includes school bus driver jobs. Updated daily."},
    "transportation": {"tab": "transportation", "image": "share/transportation.jpg", "title": "Getting Around Kannapolis",
                       "description": "Getting around Kannapolis, NC: today's gas prices, Amtrak trains, Rider buses and paratransit, the downtown shuttle, "
                                      "road work and traffic incidents, flights and commuting."},
    "shopping": {"tab": "shopping", "image": "share/shopping.jpg", "title": "Shop Local in Kannapolis",
                 "description": "Shop local in Kannapolis, NC: downtown boutiques and gifts, books and yarn, candles, jewelry, spices and tea, sports cards, "
                                "a 200-vendor market and more, with hours and what's new."},
}
# Widgets whose share page moved so a tab could have the address (site/js/share.js SHARE_SLUG).
SHARE_SLUG = {"food": "food-resources", "news": "city-news"}


# A standing page's picture while its widget is away: the widget's last good one, saved in site/share/w/ (Brad, Dec. 13,
# 2026: posts about the parade kept showing it after parade night). Without one it shows the window it opens.
STANDING_PICTURE = {"parade": "share/w/parade-2026-12-12.jpg", "parade-roads": "share/w/parade-roads-2026-12-12.jpg"}
STANDING = {  # slug -> (window it opens while the widget is away: the first of these there is; title, description)
    "councilmeeting": ("council", "Upcoming City Council Meeting",
                       "Kannapolis City Council meetings: watch the latest meeting, and see the next one's agenda and live stream once the City posts them, on Kannapolis Talk."),
    "videos": ("council", "City Council Meeting Videos",
               "Kannapolis City Council: watch the next meeting live or catch up on recordings, and reach every council member, on Kannapolis Talk."),
    "parade-roads": ("events", "Parade Road Closures",
                     "Which downtown Kannapolis streets close for the Christmas Parade, and when; after parade night, what's on the City's events calendar, on Kannapolis Talk."),
    # after parade night, the parade in pictures: RomanDA Photography's galleries (Brad, Dec. 13, 2026), else the events
    "parade": (("romanda", "events"), "Kannapolis Christmas Parade",
               "The Kannapolis Christmas Parade in pictures: hundreds of photos from parade night by RomanDA Photography, with prints and downloads; "
               "the next parade's date, route and road closures appear once the City announces it, on Kannapolis Talk."),
}
# Widgets with a full page of their own for search engines (Brad, Dec. 16, 2026), instead of a page that only sends
# visitors on: those that gather many sources or public records and restate no single official page (the middle path:
# no obituaries, news, gas or one-agency pages). Dec. 16 also: the City tab's data and analysis widgets. Each is the dashboard with that widget's window open, its own search
# title and description (stable words people search for; the link preview keeps the day's timely one) and its share picture.
# The jobs board and the shops already have theirs: the /jobs/ and /shopping/ tabs.
WIDGET_PAGES = {
    "events": {"title": "Kannapolis Events Calendar",
               "description": "Upcoming events in Kannapolis, NC in one list, from the City's events calendar and Explore Cabarrus: dates, times "
                              "and places, updated daily."},
    "inspections": {"title": "Kannapolis Restaurant Inspection Grades",
                    "description": "Kannapolis, NC restaurant health inspections: this month's inspections and every restaurant's latest grade, from "
                                   "Cabarrus County's public inspection records, updated daily."},
    "kcs": {"title": "Kannapolis City Schools Calendar 2026-27",
            "description": "Kannapolis City Schools calendar: whether there's school today, the next day off, exams, early release and start "
                           "times, from the district's approved 2026-27 calendar."},
    "ccs": {"title": "Cabarrus County Schools Calendar 2026-27",
            "description": "Cabarrus County Schools calendar: whether there's school today, the next day off, exams, early dismissal, breaks "
                           "and bell times, from the district's approved 2026-27 calendar."},
    "rss": {"title": "Rowan-Salisbury Schools Calendar 2026-27",
            "description": "Rowan-Salisbury Schools calendar: whether there's school today, the next day off, early release, e-learning days, "
                           "breaks and bell times, from the district's 2026-27 calendar."},
    # The City tab's data and analysis widgets (Brad, Dec. 16, 2026): the site's own work from the City's PDFs and the
    # County's and Census's data, which no official page presents this way.
    "people": {"title": "Kannapolis, NC Population and Demographics",
               "description": "Who lives in Kannapolis, NC: population growth, age, income, home values and how the city compares with North "
                              "Carolina, from the U.S. Census Bureau's American Community Survey (2020-2024)."},
    "budget": {"title": "City of Kannapolis Budget FY 2026-27",
               "description": "The City of Kannapolis budget explained: where the money comes from and where it goes, from the adopted FY 2026-27 "
                              "budget and the City's audited financial reports."},
    "debt-service": {"title": "City of Kannapolis Debt",
                     "description": "What the City of Kannapolis owes and this year's payments, loan by loan, from the City's latest audited "
                                    "financial report and its FY 2026-27 budget ordinance."},
    "growth": {"title": "Kannapolis, NC Growth and Property Values",
               "description": "How Kannapolis, NC has grown: land, parcels and property values over the years, from Cabarrus County GIS records."},
    "land": {"title": "Kannapolis Zoning Map and Land Use",
             "description": "Kannapolis, NC zoning: acres by land use and zoning district, with an interactive zoning map, from Cabarrus County GIS."},
    "roads": {"title": "Kannapolis Streets: City or NCDOT, and Resurfacing",
              "description": "Which Kannapolis streets the City maintains and which NCDOT does, and the City's 2027 resurfacing list, on one map."},
}
RESERVED = {"share", "thumbs", "geo", "photos", "assets", "icons", "favicon.ico", "manifest.webmanifest", "404.html", "kannapolis-dashboard", "privacy", "index.html", "jobs.rss", *TAB_PAGES}  # addresses the site already uses


def widget_page(html: str, slug: str, p: dict) -> str:
    """A widget's full page (WIDGET_PAGES): the dashboard, its own search title and description, and the share page's
    link preview (picture, and the day's timely description); kdash-open opens the widget's window (os.js openFromHash)."""
    import html as H
    w = WIDGET_PAGES[slug]
    page = tab_page(html, slug, {"title": w["title"], "description": w["description"]})
    e = lambda v: H.escape(v, quote=True)  # noqa: E731
    img = f"{BASE_URL}{p['image']}"
    if (DIST / p["image"]).is_file():
        img += f"?v={hashlib.sha1((DIST / p['image']).read_bytes()).hexdigest()[:8]}"
    page = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + e(p["description"]), page, count=1)
    page = re.sub(r'(<meta property="og:image" content=")[^"]*', lambda m: m.group(1) + img, page, count=1)
    page = re.sub(r'(<meta property="og:image:alt" content=")[^"]*', lambda m: m.group(1) + e(p.get("alt") or f"Kannapolis Talk: {w['title']}"), page, count=1)
    return page.replace("</head>", f'  <meta name="kdash-open" content="{e(p["window"])}">\n</head>', 1)


def share_pages(html: str) -> None:
    import html as H
    import shutil
    src = SITE / "share"
    if src.exists():
        shutil.copytree(src, DIST / "share", dirs_exist_ok=True)
    pages = {}
    # Every widget: /<window id>/ opens its window, with a picture of the widget (share_cards.widget_shares).
    from share_cards import widget_shares
    for wid, p in widget_shares(DIST).items():
        slug = SHARE_SLUG.get(wid, wid)
        if slug not in pages and slug not in RESERVED:
            pages[slug] = p
    # Widgets that come and go keep their share page, so a Facebook post's link still works after they step aside:
    # between council meetings /councilmeeting/ opens the council videos (the recording, and the next meeting);
    # after parade night /parade/ opens RomanDA Photography's parade pictures (or Upcoming Events) until next year's parade is announced.
    for slug, (ways, title, desc) in STANDING.items():
        to = next((w for w in (ways if isinstance(ways, tuple) else (ways,)) if SHARE_SLUG.get(w, w) in pages), None)
        to_slug = SHARE_SLUG.get(to, to)
        if to and slug not in pages and to_slug in pages:
            pages[slug] = {**pages[to_slug], "title": title, "description": desc, "window": to}
            last = STANDING_PICTURE.get(slug)
            if last and (SITE / last).is_file():  # its own last picture, not the window it opens
                pages[slug] = {**pages[slug], "image": last, "size": [1200, 630], "alt": f"The {title} widget on Kannapolis Talk"}
    # Gas Prices has its own card drawn from today's data (etl/share_cards.py): /gas/ opens the Gas Prices window.
    gas_file = OUT / "gas.json"
    if gas_file.exists():
        from share_cards import gas_share
        g = gas_share(json.loads(gas_file.read_text()), DIST)
        if g:
            pages["gas"] = {**g, "window": "gas"}
    from share_cards import keep_published, tab_shares
    keep_published(DIST, BASE_URL)  # earlier days' pictures, so older Facebook posts keep theirs
    # The front page's and each tab page's picture, redrawn daily (share_cards.tab_shares; Brad, Dec. 13, 2026)
    drawn = tab_shares(DIST, {"home": "home", **{slug: p["tab"] for slug, p in TAB_PAGES.items()}})
    for slug, img in drawn.items():
        f = DIST / "index.html" if slug == "home" else DIST / slug / "index.html"
        if f.is_file():
            f.write_text(re.sub(r'(<meta property="og:image" content=")[^"]*', lambda m: m.group(1) + f"{BASE_URL}{img}", f.read_text(), count=1))
    if drawn:
        keep_published(DIST, BASE_URL)  # lists today's tab pictures, so the day's later deploys bring them back
    for slug, p in pages.items():
        url, img = f"{BASE_URL}{slug}/", f"{BASE_URL}{p['image']}"
        # Facebook keeps a picture by its address, even through "Scrape Again": a redrawn picture gets a new one.
        if (DIST / p["image"]).is_file():
            img += f"?v={hashlib.sha1((DIST / p['image']).read_bytes()).hexdigest()[:8]}"
        if slug in WIDGET_PAGES and p.get("window") == slug:  # a full page for search engines, not one that sends visitors on
            (DIST / slug).mkdir(parents=True, exist_ok=True)
            (DIST / slug / "index.html").write_text(widget_page(html, slug, p))
            continue
        target = f"{'../' * (slug.count('/') + 1)}#{p['window']}"  # /crossword/car-town/ is two folders down
        e = lambda v: H.escape(v, quote=True)  # noqa: E731
        page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{e(p['title'])} | Kannapolis Talk</title>
<meta name="description" content="{e(p['description'])}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Kannapolis Talk" />
<meta property="og:title" content="{e(p['title'])}" />
<meta property="og:description" content="{e(p['description'])}" />
<meta property="og:url" content="{url}" />
<meta property="og:image" content="{img}" />
<meta property="og:image:width" content="{p.get('size', [1200, 630])[0]}" />
<meta property="og:image:height" content="{p.get('size', [1200, 630])[1]}" />
<meta property="og:image:alt" content="{e(p.get('alt') or f"Kannapolis Talk's civic dashboard: {p['title']}")}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="{url}" />
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<meta http-equiv="refresh" content="0; url={target}" />
<script>location.replace({json.dumps(target)} + (location.hash && !{json.dumps(target)}.includes("#") ? location.hash : ""));</script>
<style>body{{background:#141414;color:#eee;font:16px system-ui,sans-serif;padding:24px}}a{{color:#6aa7ff}}</style>
</head>
<body><p>Opening <a href="{target}">{e(p['title'])} on Kannapolis Talk</a>…</p></body>
</html>
"""
        (DIST / slug).mkdir(parents=True, exist_ok=True)
        (DIST / slug / "index.html").write_text(page)
    log(f"site: share pages {', '.join(f'/{s}/' for s in pages)}")


def jobs_rss() -> None:
    """dist/jobs.rss (Brad, Dec. 6, 2026): every job the Jobs tab lists, one item each, newest first. A job is dated by
    the day the dashboard first saw it (first_seen); jobs listed before tracking began carry the tracking date. The
    link is the employer's own posting; nothing is added beyond what the Jobs tab shows."""
    import datetime as dt
    import email.utils
    from xml.sax.saxutils import escape
    f = OUT / "jobs.json"
    if not f.exists():
        return
    d = json.loads(f.read_text())
    since = d.get("tracking_since") or d.get("generated")
    sectors = {k: v.get("label", k) for k, v in (d.get("sectors") or {}).items()}
    items = []
    for e in d.get("employers", []):
        for j in e.get("jobs") or []:
            day = j.get("first_seen") or since
            notes = [x for x in (j.get("location"), j.get("department"), j.get("schedule"),
                                 "Part-time" if j.get("part_time") else None, "Evenings" if j.get("evening") else None) if x]
            items.append((day, e["name"], j, sectors.get(e.get("sector"), ""), notes))
    items.sort(key=lambda x: (x[0], x[1]), reverse=True)
    rfc = lambda day: email.utils.format_datetime(dt.datetime.fromisoformat(f"{day}T12:00:00+00:00"))  # noqa: E731
    now = email.utils.format_datetime(dt.datetime.now(dt.timezone.utc))
    out = [f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>Kannapolis Talk: Jobs</title>
<link>{BASE_URL}?tab=jobs</link>
<atom:link href="{BASE_URL}jobs.rss" rel="self" type="application/rss+xml" />
<description>Job openings at {len(d.get("employers", []))} Kannapolis-area employers, read from each employer's own careers site. Newest first.</description>
<language>en-us</language>
<lastBuildDate>{now}</lastBuildDate>
<ttl>120</ttl>"""]
    for day, emp, j, sector, notes in items:
        out.append(f"""<item>
<title>{escape(j["title"])} — {escape(emp)}</title>
<link>{escape(j["url"])}</link>
<guid isPermaLink="true">{escape(j["url"])}</guid>
<pubDate>{rfc(day)}</pubDate>
<description>{escape(" · ".join([emp, *notes]))}</description>
{f"<category>{escape(sector)}</category>" if sector else ""}
</item>""")
    out.append("</channel>\n</rss>\n")
    (DIST / "jobs.rss").write_text("\n".join(out))
    log(f"site: wrote dist/jobs.rss ({len(items)} jobs)")


def tab_page(html: str, slug: str, p: dict) -> str:
    """The front page's markup with this tab's own title, description, address and link preview."""
    import html as H
    e = lambda v: H.escape(v, quote=True)  # noqa: E731
    url, title = f"{BASE_URL}{slug}/", f"{p['title']} | Kannapolis Talk"
    def put(pat: str, val: str) -> None:  # replace what follows the matched opening (group 1), or the whole match
        nonlocal html
        html, n = re.subn(pat, lambda m: (m.group(1) + val) if m.groups() else val, html, count=1, flags=re.S)
        if not n:
            raise RuntimeError(f"tab page /{slug}/: site/index.html has no {pat}")
    put(r"<title>.*?</title>", f"<title>{e(title)}</title>")
    put(r'(<meta name="description" content=")[^"]*', e(p["description"]))
    put(r'(<meta property="og:title" content=")[^"]*', e(title))
    put(r'(<meta property="og:description" content=")[^"]*', e(p["description"]))
    put(r'(<meta property="og:url" content=")[^"]*', url)
    put(r'(<link rel="canonical" href=")[^"]*', url)
    if p.get("image"):
        img = f"{BASE_URL}{p['image']}"
        if (SITE / p["image"]).is_file():
            img += f"?v={fingerprint((SITE / p['image']).read_bytes())[:8]}"
        html = re.sub(r'(<meta property="og:image" content=")[^"]*', lambda m: m.group(1) + img, html, count=1)
        html = re.sub(r'(<meta property="og:image:alt" content=")[^"]*', lambda m: m.group(1) + e(f"Kannapolis Talk: {p['title']}"), html, count=1)
    return html


def main() -> None:
    html, assets = build()
    DIST.mkdir(parents=True, exist_ok=True)
    # The shared files: replaced whole each build (their names change with their contents).
    shutil.rmtree(DIST / "assets", ignore_errors=True)
    for rel, raw in assets.items():
        (DIST / rel).parent.mkdir(parents=True, exist_ok=True)
        (DIST / rel).write_bytes(raw)
    log(f"site: published {len(assets)} shared files to dist/assets/ ({sum(map(len, assets.values())) / 1024 / 1024:.1f} MB)")
    # Published beside the page, loaded only when needed: small copies of hotlinked images (common.Thumbs) and
    # map layers too big to inline (geo/: FEMA flood zones, build_stormwater).
    for sub_dir in ("thumbs", "geo"):
        if (OUT / sub_dir).is_dir():
            shutil.rmtree(DIST / sub_dir, ignore_errors=True)
            shutil.copytree(OUT / sub_dir, DIST / sub_dir)
    shutil.rmtree(DIST / "photos", ignore_errors=True)
    for rel in sorted(PHOTOS):
        (DIST / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SITE / rel, DIST / rel)
    log(f"site: published {len(PHOTOS)} photos to dist/photos/")
    # The site icon (a rotary phone dial) where browsers, phones and Google look for it
    shutil.rmtree(DIST / "icons", ignore_errors=True)
    shutil.copytree(SITE / "icons", DIST / "icons")
    for rel in ("favicon.ico", "manifest.webmanifest", "404.html", "privacy/index.html"):  # 404.html: GitHub Pages shows it for a missing address
        (DIST / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(SITE / rel, DIST / rel)
    # The build's fingerprint, in the page and beside it (dist/build.txt): a tab left open reloads itself when you
    # come back to it after a newer build is published (site/js/reload.js; Brad, Dec. 6, 2026).
    # The front page's link picture carries a version too, as the tab pages' do: Facebook keeps a picture by its address
    home_img = SITE / "share" / "home.jpg"
    if home_img.is_file():
        html = html.replace(f'{BASE_URL}share/home.jpg"', f'{BASE_URL}share/home.jpg?v={hashlib.sha1(home_img.read_bytes()).hexdigest()[:8]}"')
    build_id = hashlib.sha1(html.encode()).hexdigest()[:12]
    html = html.replace("</head>", f'  <meta name="kdash-build" content="{build_id}">\n</head>', 1)
    (DIST / "build.txt").write_text(build_id + "\n")
    out = DIST / "index.html"
    out.write_text(html)
    log(f"site: wrote {out.relative_to(DIST.parent)} ({len(html.encode()) / 1024:.0f} KB)")
    # A page per tab (Brad, Dec. 8, 2026): /city/, /food/ … each opens the dashboard on its tab.
    jobs_file = OUT / "jobs.json"
    n_emp = len(json.loads(jobs_file.read_text())["employers"]) if jobs_file.exists() else 0
    for slug, p in TAB_PAGES.items():
        p = {**p, "description": p["description"].replace("{employers}", str(n_emp or "dozens of"))}
        (DIST / slug).mkdir(parents=True, exist_ok=True)
        (DIST / slug / "index.html").write_text(tab_page(html, slug, p))
    log(f"site: tab pages {', '.join(f'/{s}/' for s in TAB_PAGES)}")
    share_pages(html)  # after the pages are written: the widget pictures are taken from them
    # Search engines (Brad, Dec. 8, 2026): crawl everything; the sitemap lists the front page, the tab pages and the
    # widgets with full pages (WIDGET_PAGES, Dec. 16); the other widget pages at /gas/ etc. only send visitors on.
    (DIST / "robots.txt").write_text("User-agent: *\nAllow: /\n\nSitemap: https://kannapolistalk.com/sitemap.xml\n")
    today = date.today().isoformat()
    urls = [BASE_URL] + [f"{BASE_URL}{slug}/" for slug in TAB_PAGES] + [f"{BASE_URL}{slug}/" for slug in WIDGET_PAGES
                                                                                   if "kdash-open" in ((DIST / slug / "index.html").read_text() if (DIST / slug / "index.html").is_file() else "")]
    (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                      + "".join(f"  <url><loc>{u}</loc><lastmod>{today}</lastmod><changefreq>daily</changefreq></url>\n" for u in urls)
                                      + "</urlset>\n")
    jobs_rss()
    import readme_sources  # keep SOURCES.md in step with data/manual/sources.csv
    readme_sources.main()


if __name__ == "__main__":
    main()
    sys.exit(0)
