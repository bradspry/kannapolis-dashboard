"""Build ONE self-contained file, dist/index.html: CSS, JS modules, data and photos all inlined.

JS modules become data: URLs in an import map ("kdash/<path>"), with relative imports rewritten,
so browsers load them natively; no bundler. Only Plot, MapLibre and map tiles come from the web.
Python 3.9-compatible so serve.py can run it under macOS's built-in Python.
"""
from __future__ import annotations

import base64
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


def module_name(path: str) -> str:
    return f"kdash/{path}"


def rewrite_imports(src: str, path: str) -> str:
    """'./ui.js' inside sections/org.js -> 'kdash/ui.js'."""
    here = posixpath.dirname(path)

    def repl(m: re.Match) -> str:
        target = posixpath.normpath(posixpath.join(here, m.group(3)))
        return f"{m.group(1)}{m.group(2)}{module_name(target)}{m.group(2)}"

    return IMPORT_RE.sub(repl, src)


def data_url(mime: str, raw: bytes) -> str:
    return f"data:{mime};base64,{base64.b64encode(raw).decode()}"


PHOTOS: set[str] = set()  # the photos the page uses, published beside it (dist/photos/) by main()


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


def build() -> str:
    js_dir = SITE / "js"
    modules = sorted(p.relative_to(js_dir).as_posix() for p in js_dir.rglob("*.js"))
    if ENTRY not in modules:
        raise SystemExit(f"missing site/js/{ENTRY}")

    imports = dict(CDN)
    for path in modules:
        if path == ENTRY:
            continue
        code = rewrite_imports((js_dir / path).read_text(), path)
        imports[module_name(path)] = data_url("text/javascript", code.encode())
    entry_code = rewrite_imports((js_dir / ENTRY).read_text(), ENTRY)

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

    html = (SITE / "index.html").read_text()
    head_extra = "\n".join(
        [f'  <link rel="stylesheet" href="{u}" crossorigin>' for u in CDN_CSS]
        + [f"  <style>\n{(SITE / 'style.css').read_text()}\n  </style>",
           f'  <script type="importmap">{script_safe(json.dumps({"imports": imports}))}</script>']
    )
    body_extra = "\n".join([
        f"  <script>window.KDASH_DATA = {script_safe(json.dumps(data, separators=(',', ':')))};</script>",
        f'  <script type="module">\n{script_safe(entry_code)}\n  </script>',
    ])
    html = re.sub(r'\s*<script type="module" src="[^"]*"></script>', "", html)
    html = html.replace("</head>", f"{head_extra}\n</head>", 1)
    html = html.replace("</body>", f"{body_extra}\n</body>", 1)
    return html


BASE_URL = "https://kannapolistalk.com/"
# Shareable tab links with their own link previews (Open Graph tags; Facebook doesn't run the app's JavaScript,
# so ?tab=jobs alone would preview as the home page). Each is a tiny page that forwards to the tab.
SHARE_PAGES = {
    "jobs": {"tab": "jobs", "image": "share/jobs.jpg", "title": "Kannapolis-Area Jobs",
             "description": "Openings at {employers} Kannapolis-area employers in one place, from the City and the schools to Atrium, Lilly and Macy's. "
                            "Includes school bus driver jobs. Updated weekly."},
}


STANDING = {  # slug -> (window it opens while the widget is away, title, description)
    "councilmeeting": ("council", "City Council Meeting",
                       "Kannapolis City Council meetings: watch the latest meeting, and see the next one's agenda and live stream once the City posts them, on Kannapolis Talk."),
    "videos": ("council", "City Council Meeting Videos",
               "Kannapolis City Council: watch the next meeting live or catch up on recordings, and reach every council member, on Kannapolis Talk."),
    "parade": ("events", "Kannapolis Christmas Parade",
               "The Kannapolis Christmas Parade: its date, route and road closures appear once the City announces it; meanwhile, what's on the City's events calendar, on Kannapolis Talk."),
}
RESERVED = {"share", "thumbs", "geo", "photos", "index.html", "jobs.rss"}  # folders the site already uses


def share_pages() -> None:
    import html as H
    import shutil
    src = SITE / "share"
    if src.exists():
        shutil.copytree(src, DIST / "share", dirs_exist_ok=True)
    jobs_file = OUT / "jobs.json"
    n_emp = len(json.loads(jobs_file.read_text())["employers"]) if jobs_file.exists() else 0
    pages = {slug: {**p, "description": p["description"].replace("{employers}", str(n_emp or "dozens of"))} for slug, p in SHARE_PAGES.items()}
    # Every widget: /<window id>/ opens its window, with a picture of the widget (share_cards.widget_shares).
    from share_cards import widget_shares
    for slug, p in widget_shares(DIST).items():
        if slug not in pages and slug not in RESERVED:
            pages[slug] = p
    # Widgets that come and go keep their share page, so a Facebook post's link still works after they step aside:
    # between council meetings /councilmeeting/ opens the council videos (the recording, and the next meeting);
    # after parade night /parade/ opens Upcoming Events until next year's parade is announced.
    for slug, (to, title, desc) in STANDING.items():
        if slug not in pages and to in pages:
            pages[slug] = {**pages[to], "title": title, "description": desc, "window": to}
    # Gas Prices has its own card drawn from today's data (etl/share_cards.py): /gas/ opens the Gas Prices window.
    gas_file = OUT / "gas.json"
    if gas_file.exists():
        from share_cards import gas_share
        g = gas_share(json.loads(gas_file.read_text()), DIST)
        if g:
            pages["gas"] = {**g, "window": "gas"}
    from share_cards import keep_published
    keep_published(DIST, BASE_URL)  # earlier days' pictures, so older Facebook posts keep theirs
    for slug, p in pages.items():
        url, img = f"{BASE_URL}{slug}/", f"{BASE_URL}{p['image']}"
        # Facebook keeps a picture by its address, even through "Scrape Again": a redrawn picture gets a new one.
        if (DIST / p["image"]).is_file():
            img += f"?v={hashlib.sha1((DIST / p['image']).read_bytes()).hexdigest()[:8]}"
        target = f"../#{p['window']}" if p.get("window") else f"../?tab={p['tab']}"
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
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta property="og:image:alt" content="{e(p.get('alt') or f"Kannapolis Talk's civic dashboard: {p['title']}")}" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="canonical" href="{url}" />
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


def main() -> None:
    html = build()
    DIST.mkdir(parents=True, exist_ok=True)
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
    # The build's fingerprint, in the page and beside it (dist/build.txt): a tab left open reloads itself when you
    # come back to it after a newer build is published (site/js/reload.js; Brad, Dec. 6, 2026).
    build_id = hashlib.sha1(html.encode()).hexdigest()[:12]
    html = html.replace("</head>", f'  <meta name="kdash-build" content="{build_id}">\n</head>', 1)
    (DIST / "build.txt").write_text(build_id + "\n")
    # Search engines (Brad, Dec. 8, 2026): crawl everything; the sitemap lists the home page, the one page with the
    # dashboard on it (the widget pages at /gas/ etc. only send visitors on to it, so they're left out).
    (DIST / "robots.txt").write_text("User-agent: *\nAllow: /\n\nSitemap: https://kannapolistalk.com/sitemap.xml\n")
    (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                      f'  <url><loc>https://kannapolistalk.com/</loc><lastmod>{date.today().isoformat()}</lastmod><changefreq>daily</changefreq></url>\n</urlset>\n')
    out = DIST / "index.html"
    out.write_text(html)
    log(f"site: wrote {out.relative_to(DIST.parent)} ({len(html.encode()) / 1024 / 1024:.1f} MB)")
    share_pages()  # after the page is written: the widget pictures are taken from it
    jobs_rss()
    import readme_sources  # keep the README's sources table in step with data/manual/sources.csv
    readme_sources.main()


if __name__ == "__main__":
    main()
    sys.exit(0)
