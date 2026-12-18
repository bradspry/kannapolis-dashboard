"""Share-card images (1200x630, Facebook's link-preview size) drawn from the day's data, for the share pages
(build_site.share_pages). Each card is a small HTML page rendered to PNG by headless Chrome: on GitHub's Ubuntu
runners it's preinstalled as google-chrome; locally, Chrome's app or $CHROME. Without Chrome the share page
falls back to the site's generic preview image.

The file name carries the date and the headline number (share/gas-2026-11-26-2.60.png): Facebook caches a link's
preview for weeks, so a new price gets a new image, and a post keeps the card from the day it was shared."""
from __future__ import annotations

import datetime as dt
import html
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from common import log, USER_AGENT

CHROMES = ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
FUEL = ('<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M2.5 21h13M4 10h10"/>'
        '<path d="M14 8h1.5a2 2 0 0 1 2 2v6.5a1.5 1.5 0 0 0 3 0V9.5L18 7"/>')
ORANGE, GOOD, BAD = "#e8562a", "#3fb27f", "#e5484d"
e = lambda s: html.escape(str(s), quote=True)  # noqa: E731


def chrome() -> str | None:
    for c in [os.environ.get("CHROME", "")] + CHROMES:
        if c and (Path(c).exists() or shutil.which(c)):
            return c
    return None


def render(doc: str, out: Path, w: int = 1200, h: int = 630) -> bool:
    exe = chrome()
    if not exe:
        log("share cards: no Chrome found; the share page uses the generic preview")
        return False
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "card.html"
        src.write_text(doc)
        args = [exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", f"--user-data-dir={tmp}/prof", "--virtual-time-budget=5000",
                f"--window-size={w},{h}", f"--screenshot={out}", src.as_uri()]
        if os.environ.get("GITHUB_ACTIONS"):
            args.insert(1, "--no-sandbox")
        try:
            subprocess.run(args, capture_output=True, timeout=90)
        except subprocess.TimeoutExpired:  # a hung Chrome costs the picture, not the deploy
            log("share cards: Chrome failed (timed out after 90 s); the share page uses the generic preview")
            return False
    return out.exists() and out.stat().st_size > 1000


def active_notice(notices: list, today: dt.date) -> dict | None:
    t = today.isoformat()
    return next((n for n in notices or [] if (n.get("show_from") or "") <= t <= n["until"]), None)


def short_addr(a: str) -> str:
    first, _, rest = a.partition(" ")
    return rest if first.isdigit() and rest else a


def gas_card(g: dict, today: dt.date) -> str:
    """The Price board: the cheapest regular (five), diesel (three) and aviation fuel, week trends, any notice."""
    reg, dsl = g["grades"]["regular"]["stations"], (g["grades"].get("diesel") or {}).get("stations", [])
    av = g.get("aviation") or []
    trend = lambda grade: (g["grades"].get(grade) or {}).get("trend")  # noqa: E731

    def pill(t):
        if not t or t.get("direction") == "steady" or not t.get("delta"):
            return ""
        d = t["delta"]
        col = GOOD if d < 0 else BAD
        return (f'<span class="pill" style="color:{col};background:color-mix(in oklab,{col} 18%,transparent)">'
                f'{"▼" if d < 0 else "▲"} {abs(d) * 100:.1f}¢ this week</span>')

    def row(i, s, size):
        return (f'<div class="row"><span class="p" style="font-size:{size}px{";color:" + ORANGE if i == 0 else ""}">${s["price"]:.2f}</span>'
                f'<span class="n">{e(s["name"])} <span class="sub">{e(short_addr(s["address"]))}</span></span></div>')

    ll = next((a for a in av if "100LL" in (a.get("fuel") or "")), av[0] if av else None)
    ja = next((a for a in av if "Jet" in (a.get("fuel") or "")), None)
    avl = ""
    if ll:
        where = ll.get("airport") or ll.get("airport_name") or ll.get("code") or ""
        avl = (f'<div class="av">✈ <b>Aviation</b> <span class="sub">100LL</span> <b>${ll["price"]:.2f}</b>'
               + (f' · <span class="sub">Jet A</span> <b>${ja["price"]:.2f}</b>' if ja else "") + f' <span class="sub">· {e(where)}</span></div>')
    n = active_notice(g.get("notices"), today)
    tax = ""
    if n:
        # the date, not "ends tomorrow": a shared post keeps this picture for days
        until = dt.date.fromisoformat(n["until"])
        left = "" if f"{until:%b %-d}" in n["short"] else f' <span>· ends {until:%b %-d}</span>'
        tax = f'<div class="tax">⚠ {e(n["short"])}{left}</div>'
    icon = f'<svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{FUEL}</svg>'
    return f"""<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;650;700;800&display=block"><style>
*{{box-sizing:border-box}} html,body{{margin:0;width:1200px;height:630px;overflow:hidden}}
body{{font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;background:#141413;color:#f4f3ef;
 background-image:radial-gradient(900px 520px at 100% 0%,color-mix(in oklab,{ORANGE} 24%,transparent),transparent 62%)}}
.wrap{{position:absolute;inset:0;padding:40px 56px 30px;display:flex;flex-direction:column}} .sub{{color:#cfcdc4;font-weight:500}}
.top{{display:flex;align-items:center;gap:16px}} .chip{{width:64px;height:64px;border-radius:17px;background:{ORANGE};display:grid;place-items:center;box-shadow:0 8px 22px -8px {ORANGE}}}
.t{{font-size:44px;font-weight:800;letter-spacing:-.01em;line-height:1}} .k{{font-size:22px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#cfcdc4;margin-top:6px}}
.cols{{display:grid;grid-template-columns:1.25fr 1fr;gap:44px;margin-top:22px}} .h{{display:flex;justify-content:space-between;align-items:center;font-size:21px;font-weight:650;letter-spacing:.06em;text-transform:uppercase;color:#cfcdc4;margin-bottom:4px}}
.pill{{font-size:20px;font-weight:700;letter-spacing:0;text-transform:none;padding:4px 12px;border-radius:999px}}
.row{{display:grid;grid-template-columns:150px 1fr;align-items:baseline;gap:14px;padding:5px 0;border-top:2px solid #2c2c2a}}
.p{{font-weight:800;font-variant-numeric:tabular-nums}} .n{{font-size:25px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.av{{font-size:23px;margin-top:14px;line-height:1.35}} .tax{{margin-top:auto;padding:10px 18px;border-radius:12px;background:color-mix(in oklab,{BAD} 22%,transparent);border-left:7px solid {BAD};font-size:24px;font-weight:700}}
.tax span{{font-weight:500;opacity:.85}} .foot{{display:flex;justify-content:space-between;font-size:19px;color:#9c9a92;margin-top:12px}} .foot b{{color:#cfcdc4}}
</style><div class="wrap">
<div class="top"><span class="chip">{icon}</span><div><div class="t">Kannapolis Gas Prices</div><div class="k">Cheapest on {today:%A, %B %-d, %Y}</div></div></div>
<div class="cols">
 <div><div class="h">Regular {pill(trend("regular"))}</div>{"".join(row(i, s, 46) for i, s in enumerate(reg[:5]))}</div>
 <div><div class="h">Diesel {pill(trend("diesel"))}</div>{"".join(row(i, s, 40) for i, s in enumerate(dsl[:3]))}{avl}</div>
</div>
{tax}
<div class="foot"><b>Kannapolis Talk</b><span>kannapolistalk.com</span></div>
</div>"""


def gas_share(g: dict, dist: Path, today: dt.date | None = None) -> dict | None:
    """Draw today's gas card into dist/share/ and return the share page's title, description and image path."""
    if today is None:  # the day in Kannapolis: GitHub's runners are on UTC, so an evening build would say tomorrow
        from zoneinfo import ZoneInfo
        today = dt.datetime.now(ZoneInfo("America/New_York")).date()
    reg = g["grades"]["regular"]["stations"]
    if not reg:
        return None
    c = reg[0]
    dsl = (g["grades"].get("diesel") or {}).get("stations", [])
    av = g.get("aviation") or []
    name = f"share/gas-{today.isoformat()}-{c['price']:.2f}.png"
    ok = render(gas_card(g, today), dist / name)
    n = active_notice(g.get("notices"), today)
    desc = [f"Cheapest regular ${c['price']:.2f} at {c['name']}"]
    if dsl:
        desc.append(f"diesel ${dsl[0]['price']:.2f} at {dsl[0]['name']}")
    ll = next((a for a in av if "100LL" in (a.get("fuel") or "")), None)  # av is sorted by price, so av[0] may be Jet A
    if ll:
        desc.append(f"100LL avgas ${ll['price']:.2f}")
    text = ", ".join(desc) + ". " + (f"{n['short']}. " if n else "") + "The cheapest stations, a map and the week's trend, updated daily."
    log(f"share cards: gas {'drew ' + name if ok else 'no card'}")
    return {"title": f"Gas in Kannapolis: ${c['price']:.2f} regular at {c['name']}", "description": text,
            "image": name if ok else "share/home.jpg", "alt": f"Today's cheapest gas in Kannapolis: ${c['price']:.2f} regular at {c['name']}"}


# ---- Every widget: a share page with a picture of the widget itself -----------------------------------------
# The page has a card view (os.js cardMode): ?cards lists the windows with today's reason for each, and
# ?card=<id> draws the site's name over that widget's tile, 1200x630. etl/share_shots.mjs (Node) drives headless
# Chrome through them, waiting for each widget's maps to draw, from the built page served on a local port so
# its maps and files load as they do online. Takes a few minutes, so it runs on GitHub (the deploy) or when
# KDASH_CARDS=1; the local preview skips it.
SKIP_WIDGETS = {"gas"}  # has its own card (gas_share)


def describe(w: dict) -> str | None:
    """A widget's own sentence for its share page (Brad, Dec. 10, 2026: every widget page said the same generic line)."""
    import json
    f = Path(__file__).resolve().parent.parent / "data" / "manual" / "share_descriptions.json"
    own = json.loads(f.read_text()).get(w["id"]) if f.exists() else None
    if own or not w["id"].startswith("job-"):
        return own
    # A job widget: the employer's own line (Federal, State Jobs) or its place, from jobs.json
    jf = Path(__file__).resolve().parent.parent / "data" / "generated" / "jobs.json"
    emp = next((e for e in json.loads(jf.read_text()).get("employers", []) if f"job-{e.get('slug')}" == w["id"]), {}) if jf.exists() else {}
    if emp.get("subtitle"):
        return f"{emp['subtitle']}, updated daily."
    where = emp.get("where") or ""
    where = f" ({where})" if where and where.split(",")[0] not in w["title"] else ""  # not "City of Kannapolis (Kannapolis)"
    return f"Current job openings at {w['title']}{where}, read from the employer's own job listings."


def widget_shares(dist: Path, today: dt.date | None = None) -> dict:
    """{window id: {title, window, description, image, alt}} for every widget with a tile; pictures in dist/share/w/."""
    if not (os.environ.get("GITHUB_ACTIONS") or os.environ.get("KDASH_CARDS")):
        return {}
    exe, node = chrome(), shutil.which("node")
    if not exe or not node:
        log(f"share cards: no {'Chrome' if not exe else 'Node'} found; no widget share pages")
        return {}
    if today is None:
        from zoneinfo import ZoneInfo
        today = dt.datetime.now(ZoneInfo("America/New_York")).date()
    import functools
    import http.server
    import json
    import threading

    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

    out_dir = dist / "share" / "w"
    out_dir.mkdir(parents=True, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(dist)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        r = subprocess.run([node, str(Path(__file__).with_name("share_shots.mjs")), exe, f"http://127.0.0.1:{srv.server_address[1]}/index.html",
                            str(out_dir), today.isoformat(), ",".join(sorted(SKIP_WIDGETS))], capture_output=True, text=True, timeout=1200)
    except subprocess.TimeoutExpired:  # a hung Chrome costs the pictures, not the deploy
        log("share cards: the picture script failed (timed out after 20 min); no widget share pages")
        return {}
    finally:
        srv.shutdown()
    try:
        res = json.loads(r.stdout)
    except ValueError:
        log(f"share cards: the picture script failed ({(r.stderr or '').strip()[-300:]}); no widget share pages")
        return {}
    pages, missing, gone = {}, [], set(res.get("gone", []))
    if gone:
        log(f"share cards: {', '.join(sorted(gone))} drew no tile today (stepped aside); their pages fall back")
    for w in res["widgets"]:
        if w["id"] in SKIP_WIDGETS or w["id"] in gone:
            continue
        img = res["shots"].get(w["id"])
        lead = f"{w['reason'].rstrip('.')}. " if w.get("reason") else ""
        about = w.get("description") or describe(w)  # a window's extra page (a crossword puzzle) brings its own
        if not about:
            missing.append(w["id"])
            about = f"{w['title']} on Kannapolis Talk, the civic dashboard for Kannapolis, NC, from official sources and updated daily."
        size = res.get("sizes", {}).get(w["id"]) if img else None
        pages[w["id"]] = {"title": w["title"], "window": w.get("hash") or w["id"], "image": img or "share/home.jpg", "size": size or [1200, 630],
                          "description": f"{lead}{about}",
                          "alt": (w.get("alt") or f"The {w['title']} widget on Kannapolis Talk") if img else None}
    log(f"share cards: {len(res['shots'])} of {len(pages)} widget pictures")
    if missing:
        log(f"share cards: no description in data/manual/share_descriptions.json for {', '.join(missing)} (generic line used)")
    return pages


# ---- Keep earlier days' pictures ------------------------------------------------------------------------------
# A Facebook post keeps the picture address it was shared with (gas-2026-11-27-2.67.png), and Facebook fetches it
# again later; each deploy starts from an empty dist/, so without this yesterday's post goes blank. The site
# lists its dated pictures in share/published.json; each deploy brings back the ones still within KEEP_DAYS from
# the live site, then writes the list again with today's added.
KEEP_DAYS = {"share/gas-": 30, "share/w/": 14, "share/t/": 14}  # prices go stale quickly; widget pictures are ~7 MB a day
_DATED = __import__("re").compile(r"(\d{4}-\d{2}-\d{2})")
_PICTURE = __import__("re").compile(r"share/(gas-[0-9.-]+\.png|[wt]/[A-Za-z0-9._-]+\.jpg)")  # the names this file writes: no other folder, no ".."


def _keep(path: str, today: dt.date) -> bool:
    days = next((n for pre, n in KEEP_DAYS.items() if path.startswith(pre)), None)
    m = _DATED.search(path)
    return bool(days and m and (today - dt.date.fromisoformat(m.group(1))).days <= days)


def keep_published(dist: Path, base_url: str, today: dt.date | None = None) -> None:
    import concurrent.futures
    import json
    import urllib.request
    if today is None:
        from zoneinfo import ZoneInfo
        today = dt.datetime.now(ZoneInfo("America/New_York")).date()
    get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30).read()  # noqa: E731
    try:
        listed = json.loads(get(f"{base_url}share/published.json"))
    except Exception as e:  # first deploy with the list, or the site is down: keep what's here
        log(f"share cards: no published list from the site ({e}); keeping only this build's pictures")
        listed = []
    # only names of the shape this file writes, so a bad list can't place a file outside dist/share/
    missing = [p for p in listed if isinstance(p, str) and _PICTURE.fullmatch(p) and _keep(p, today) and not (dist / p).exists()]

    def fetch(p: str) -> bool:
        try:
            (dist / p).parent.mkdir(parents=True, exist_ok=True)
            (dist / p).write_bytes(get(f"{base_url}{p}"))
            return True
        except Exception:
            return False
    with concurrent.futures.ThreadPoolExecutor(16) as ex:
        got = sum(ex.map(fetch, missing))
    if missing:
        log(f"share cards: brought back {got} of {len(missing)} earlier pictures")
    have = sorted(str(f.relative_to(dist)) for f in (dist / "share").rglob("*") if f.is_file() and _keep(str(f.relative_to(dist)), today))
    (dist / "share" / "published.json").write_text(json.dumps(have, indent=0))


# ---- Each tab's own picture, redrawn daily ------------------------------------------------------------------
# The front page and the tab pages (/news/, /city/ …) show the dashboard opened on that tab (Brad, Dec. 13, 2026:
# "redraw daily"; they had been pictures saved by hand on Dec. 10). Named for the day (share/t/news-2026-12-13.jpg):
# the first deploy after 6 AM Eastern draws them, and the deploys after it that day bring them back from the site
# (keep_published) instead of drawing again, so a preview changes once a day and Facebook is asked to re-read it once.
def picture_day() -> dt.date:
    from zoneinfo import ZoneInfo
    return (dt.datetime.now(ZoneInfo("America/New_York")) - dt.timedelta(hours=6)).date()


def tab_shares(dist: Path, tabs: dict[str, str], day: dt.date | None = None) -> dict[str, str]:
    """{slug: "share/t/<slug>-<day>.jpg"} for each tab page with today's picture; tabs maps slug to the dashboard's tab id.
    Only on GitHub (the deploy) or with KDASH_CARDS=1; a slug left out keeps its picture saved in site/share/."""
    if not (os.environ.get("GITHUB_ACTIONS") or os.environ.get("KDASH_CARDS")):
        return {}
    day = day or picture_day()
    name = lambda slug: f"share/t/{slug}-{day.isoformat()}.jpg"  # noqa: E731
    (dist / "share" / "t").mkdir(parents=True, exist_ok=True)
    todo = {slug: tab for slug, tab in tabs.items() if not (dist / name(slug)).is_file()}  # today's, brought back: kept
    if todo:
        exe, node = chrome(), shutil.which("node")
        if not exe or not node:
            log(f"share cards: no {'Chrome' if not exe else 'Node'} found; tab pages keep their saved pictures")
        else:
            import functools
            import http.server
            import json
            import threading

            class Quiet(http.server.SimpleHTTPRequestHandler):
                def log_message(self, *a):
                    pass

            srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(dist)))
            threading.Thread(target=srv.serve_forever, daemon=True).start()
            env = {**os.environ, "KDASH_TABS": ",".join(f"{tab}={dist / name(slug)}" for slug, tab in todo.items())}
            try:
                r = subprocess.run([node, str(Path(__file__).with_name("share_shots.mjs")), exe, f"http://127.0.0.1:{srv.server_address[1]}/index.html",
                                    str(dist / "share" / "t"), day.isoformat()], capture_output=True, text=True, timeout=600, env=env)
            except subprocess.TimeoutExpired as e:  # a hung Chrome costs today's pictures, not the deploy
                r = subprocess.CompletedProcess(e.cmd, None, "", "timed out after 10 min")
            finally:
                srv.shutdown()
            try:
                drawn = json.loads(r.stdout).get("tabs", {})
            except ValueError:
                drawn = {}
                log(f"share cards: the tab pictures failed ({(r.stderr or '').strip()[-300:]}); tab pages keep their saved pictures")
            log(f"share cards: drew {len(drawn)} of {len(todo)} tab pictures for {day}")
    have = {slug: name(slug) for slug in tabs if (dist / name(slug)).is_file() and (dist / name(slug)).stat().st_size > 1000}
    kept = [slug for slug in have if slug not in todo]
    if kept:
        log(f"share cards: {len(kept)} tab pictures from earlier today kept")
    return have
