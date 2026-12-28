"""Works Cited: every source in data/manual/sources.csv as a bibliography, for people and for programs.

Dec. 26, 2026: "is it practical to turn the entire About the Data page into an useful Works Cited page, which
people could download the entire biblography"; "I want students and researchers to be able to download it, and
possibly robots". Written into dist/ at each build (build_site calls main), so a source added to sources.csv shows
everywhere the same day:

  dist/works-cited/index.html   the page, set like a paper's Works Cited, MLA showing and APA and Chicago ready
                                (<template>s), structured data (schema.org JSON-LD) for search engines
  dist/works-cited/sheet.html   the same sheet alone, for the About the Data window to load
  dist/works-cited/sheet.js     the sheet's controls (a copy of site/js/sheet.js)
  dist/works-cited/files/       downloads for each kind (all, web, data, docs, news, media, code, pictures):
                                .ris (Zotero, EndNote, Mendeley), .bib (BibTeX), .json (CSL-JSON), .csv, and per style
                                .rtf (Word keeps the italics and hanging indents) and .txt
  dist/works-cited.json, dist/works-cited.csv   everything, at fixed addresses for programs

Citations are formatted here only; the page's script just shows, filters and copies them. Titles are kept as each
publisher wrote them (APA's sentence case would mangle names like Kannapolis). No dates yet: most sources carry
none, and MLA and Chicago allow leaving them out (APA writes n.d.).
"""
from __future__ import annotations

import csv
import html as H
import io
import json
import re
import shutil
import subprocess
from datetime import date, datetime

from common import DIST, MANUAL, OUT, SITE, log, sun_theme_script

BASE = "https://kannapolistalk.com/"
KINDS = [  # (id, label), the order of the Show menu; pictures sit in their own section at the sheet's end. Data feeds split
    # into APIs, maps, RSS feeds and data files, and books and papers out of web pages (Dec. 26, 2026: "it seems
    # like there are more source types ... what about APIs?"); keep in step with WC_KINDS and kindOf in site/js/clusters.js
    ("web", "Web pages"), ("api", "APIs"), ("maps", "Maps & GIS"), ("feeds", "RSS feeds"), ("files", "Data files"),
    ("docs", "Documents"), ("books", "Books & papers"), ("news", "News & posts"), ("media", "Video & audio"), ("code", "Code"),
    ("pictures", "Pictures & logos")]
KIND_LABEL = dict(KINDS)
STYLES = [("mla", "MLA"), ("apa", "APA"), ("chicago", "Chicago")]
HEAD = {"mla": "Works Cited", "apa": "References", "chicago": "Bibliography"}  # each style's own name for the list

# ---- dates (Dec. 26, 2026: "do all this": the second pass) ----
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
MLA_MON = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."]
DATE = re.compile(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})\b")
# a date that isn't when the work came out: when we read or saved it, a death, a swearing-in, a release still to come,
# an event's day, the minutes of an earlier meeting
NOT_PUB = re.compile(r"(read|saved from a browser,|died|sworn in|arriving|effective|took effect|ended|minutes of|provided to the dashboard,"
                     r"|sunday,|monday,|tuesday,|wednesday,|thursday,|friday,|saturday,|and|by hand,?)\s*$", re.I)


def published(title: str) -> date | None:  # noqa: C901
    """The date a work came out, when its title says (a news story's day, an ordinance adopted, a calendar revised);
    never for a site's pages, which have none."""
    if re.search(r"\b(pages|website|home page)\b", title, re.I):
        return None
    for m in DATE.finditer(title):
        if NOT_PUB.search(title[max(0, m.start() - 30):m.start()]):
            continue
        try:
            return date(int(m.group(3)), MONTHS.index(next(x for x in MONTHS if x.lower().startswith(m.group(1)[:3].lower()))) + 1, int(m.group(2)))
        except (ValueError, StopIteration):
            continue
    return None


# our own asides in a title (what pages we read, how we got it, "provided to the dashboard"): fine in sources.csv, odd
# in a bibliography; a title's own words in parentheses ("adopted June 22, 2026", "NC ID 01-80-065") stay
ASIDE = re.compile(r"\b(home|page|pages|read|saved|kept|link|links|picked|chosen|provided|item \d|through|via|from the|copies|by hand|dashboard"
                   r"|announcement|menu|social|logo|about us|contact|api|feed|export|the site|list|listing|shown|crop|photo of|portrait)\b|;", re.I)


def short_title(t: str, pub: date | None = None) -> str:
    def drop(m):
        inner = m.group(1).strip()
        # an aside, or the date the citation now gives in its own place ("Facebook post, Dec. 14, 2026", "adopted June 22, 2026")
        return "" if (DATE.fullmatch(inner) or ASIDE.search(inner) or (pub and DATE.search(inner) and published(inner) == pub)) else m.group(0)
    return re.sub(r"\s{2,}", " ", re.sub(r"\s*\(([^()]*)\)", drop, t)).strip(" ;,") or t


def drop_pub(t: str, pub: str) -> str:
    """"City of Kannapolis: Kirk Beard Appointed…" by the City of Kannapolis: the publisher is in the citation already."""
    if pub and t.lower().startswith(pub.lower() + ": ") and len(t) > len(pub) + 12:
        rest = t[len(pub) + 2:]
        return rest[:1].upper() + rest[1:]
    return t


def added_dates() -> dict[str, date]:
    """Each hand-kept source: the day its row in sources.csv was added, or last pointed at a new URL (git history,
    oldest first). Not "last changed": a cleanup of every title would date them all to that day. A shallow copy has no
    history; then no date rather than a wrong one (the deploy fetches it whole)."""
    try:
        if subprocess.run(["git", "rev-parse", "--is-shallow-repository"], capture_output=True, text=True, cwd=MANUAL).stdout.strip() != "false":
            return {}
        out = subprocess.run(["git", "log", "--reverse", "--format=@@%at", "-p", "-U0", "--", "sources.csv"],
                             capture_output=True, text=True, cwd=MANUAL, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        return {}
    dates, urls, t = {}, {}, None
    for line in out.splitlines():
        if line.startswith("@@") and line[2:].isdigit():
            t = date.fromtimestamp(int(line[2:]))
        elif line.startswith("+") and not line.startswith("+++") and t:
            try:
                row = next(csv.reader([line[1:]]))
            except (csv.Error, StopIteration):
                continue
            if len(row) >= 5 and row[0] != "id":
                sid, url = row[0], row[4].strip()
                if urls.get(sid) != url:
                    urls[sid], dates[sid] = url, t
    return dates


AUTO = re.compile(r"\b(read|checked|refreshed)\b[^.;]*\b(daily|weekly|hourly|every|each)\b|\blive\b", re.I)


def read_dates(r: dict) -> list[date]:
    """For a source the site reads on a schedule: when its widget's data was last built from it (a failed read leaves
    the old file, and its old date, in place)."""
    if not AUTO.search(r["used_for"]):
        return []
    out = []
    for w in r["widgets"].split():
        f = OUT / f"{w}.json"
        try:
            g = json.loads(f.read_text()).get("generated") if f.is_file() else None
        except (OSError, ValueError):
            g = None
        if isinstance(g, str) and re.match(r"\d{4}-\d\d-\d\d", g):
            out.append(date.fromisoformat(g[:10]))
    return out


mla_d = lambda d: f"{d.day} {MLA_MON[d.month - 1]} {d.year}"  # noqa: E731
long_d = lambda d: f"{MONTHS[d.month - 1]} {d.day}, {d.year}"  # noqa: E731


def kind_of(fmt: str) -> str:
    """sources.csv's ~70 format names folded into eleven plain kinds (the first rule that fits)."""
    f = fmt.lower()
    has = lambda *w: any(x in f for x in w)  # noqa: E731
    if f.startswith(("png", "jpeg", "jpg", "svg", "image", "gif", "webp", "photograph")):
        return "pictures"
    if f.startswith(("pdf", "spreadsheet", "text file", "google doc")):
        return "docs"
    if f.startswith(("book", "journal article", "encyclopedia", "historical directory", "regulatory filing")):
        return "books"
    if f.startswith(("news", "facebook post", "social media post", "social post", "message", "email", "blog post", "personal communication")):
        return "news"
    if f.startswith(("video", "live audio", "audio", "podcast")):
        return "media"
    if f.startswith(("python", "code")):
        return "code"
    if has("arcgis", "topojson", "geojson", "wms", "map tiles", "map data"):
        return "maps"
    if has("rss", "atom"):
        return "feeds"
    if has("api", "json", "web service", "seismic network"):
        return "api"
    if f.startswith(("csv", "xml", "gtfs", "icalendar", "data")):
        return "files"
    return "web"


def footnotes() -> list[dict]:
    """The sheet's Footnotes (Dec. 26, 2026: "I think these things need to become footnotes in the bibliography";
    "change section title from Notes to Footnotes"):
    what was About the Data's "Things to know", each tied to the sources it's about; the budget's own notes come from
    budget.json (its first, "adopted, not actual", is the fourth here)."""
    census = ["acs_2024", "census_reporter", "census_api"]
    budgets = ["fy27_ordinance", "fy27_budget", "fy26_budget"]
    notes = [
        ("Two counties", "Kannapolis sits in both Cabarrus and Rowan counties. Property, growth and zoning cover the Cabarrus part only; "
                         "Census and budget figures cover the whole city.", ["gis_parcels", "gis_historical", "gis_municipal", "gis_zoning", *census]),
        ("Survey estimates", "Census figures are five-year American Community Survey estimates and carry margins of error.", census),
        ("Nominal dollars", "Dollar amounts are not adjusted for inflation.", [*budgets, "acfr_2025"]),
        ("Adopted, not actual", "Budget figures are adopted budgets, not year-end spending.", budgets)]
    try:
        extra = [n for n in json.loads((OUT / "budget.json").read_text()).get("notes", []) if not n.startswith("Budget figures are adopted")]
    except (OSError, ValueError):
        extra = []
    for n in extra:  # the ordinance's own arithmetic, or the funds' totals
        notes.append(("A printed total" if "ordinance" in n.lower() else "Fund totals", n, ["fy27_ordinance"] if "ordinance" in n.lower() else ["fy27_ordinance", "fy27_budget"]))
    return [{"n": i + 1, "title": t, "text": x, "ids": ids} for i, (t, x, ids) in enumerate(notes)]


def records() -> list[dict]:
    with open(MANUAL / "sources.csv", newline="") as fh:
        rows = list(csv.DictReader(fh))
    out, added, today = [], added_dates(), date.today()
    for r in rows:
        title, pub, url = r["title"].strip(), r["publisher"].strip(), r["url"].strip()
        url = re.sub(r"[?&](ver|v)=[^&#]*$", "", url)  # a cache-buster ("?ver=6anrD8L…"): the same document without it
        if not (title and url):
            continue
        seen = [d for d in [added.get(r["id"]), *read_dates(r)] if d and d <= today]
        pdate = published(title)
        pdate = pdate if pdate and pdate <= today else None  # a release still to come has no date yet
        out.append({"id": r["id"], "title": drop_pub(short_title(title, pdate), pub), "full_title": title, "publisher": pub, "format": r["format"].strip(), "url": url,
                    "note": r["used_for"].strip(), "kind": kind_of(r["format"]), "fn": [],
                    "published": pdate, "accessed": max(seen) if seen else None})
    for f in footnotes():
        for r in out:
            if r["id"] in f["ids"]:
                r["fn"].append(f["n"])
    return out


# ---- the three styles: (html, plain text, rtf) for one source ----
e = lambda s: H.escape(s, quote=True)  # noqa: E731
bare = lambda u: re.sub(r"^https?://(www\.)?", "", u).rstrip("/")  # noqa: E731  MLA drops the https://
end = lambda s: s if s.endswith((".", "?", "!")) else s + "."  # noqa: E731  no doubled period after a title that ends in one
APA_DESC = {"api": "Data set", "maps": "Data set", "files": "Data set", "feeds": "Data set", "pictures": "Image", "media": "Video", "code": "Computer software"}  # APA's [description]


def rtf_esc(s: str) -> str:
    s = s.replace("\\", "\\\\").replace("{", "\\{").replace("}", "\\}")
    return "".join(c if ord(c) < 128 else f"\\u{ord(c) if ord(c) < 32768 else ord(c) - 65536}?" for c in s)


def cite(r: dict, style: str) -> tuple[str, str, str]:
    t, p, u, pub, acc = r["title"], r["publisher"], r["url"], r["published"], r["accessed"]
    if style == "mla":  # MLA 9: title first when the organization is author and publisher; its date; the URL; Accessed
        tail = (f" {p}," if p else "") + (f" {mla_d(pub)}," if pub else "") + f" {bare(u)}." + (f" Accessed {mla_d(acc)}." if acc else "")
        parts = [("i", end(t)), ("", tail)]
    elif style == "apa":  # APA 7: group author, (date) or (n.d.), title in italics, [description], a retrieval date for a page that changes
        desc = APA_DESC.get(r["kind"], "")
        if r["kind"] == "media" and "audio" in r["format"].lower():
            desc = "Audio"
        when = f"({pub.year}, {MONTHS[pub.month - 1]} {pub.day})" if pub else "(n.d.)"
        where = f" Retrieved {long_d(acc)}, from {u}" if (acc and not pub and r["kind"] in ("web", "api", "maps", "feeds", "files")) else f" {u}"
        parts = [("", f"{end(p)} {when}. " if p else f"{when}. "), ("i", t), ("", (f" [{desc}]." if desc else ".") + where)]
    else:  # Chicago 17, bibliography: organization. "Title." Medium, date. Accessed date. URL.
        parts = [("", f"{end(p)} " if p else ""), ("", f"\u201c{end(t)}\u201d"),
                 ("", f" {r['format']}" + (f", {long_d(pub)}" if pub else "") + "." + (f" Accessed {long_d(acc)}." if acc else "") + f" {u}.")]
    html = "".join(f"<i>{e(s)}</i>" if k == "i" else e(s) for k, s in parts)
    text = "".join(s for _, s in parts)
    rtf = "".join(f"{{\\i {rtf_esc(s)}}}" if k == "i" else rtf_esc(s) for k, s in parts)
    return html, text, rtf


def sort_key(r: dict, style: str) -> tuple:
    strip = lambda s: re.sub(r"^(the|a|an)\s+", "", re.sub(r"^[^\w]+", "", s.lower()))  # noqa: E731
    return (strip(r["title"]), strip(r["publisher"])) if style == "mla" else (strip(r["publisher"] or r["title"]), strip(r["title"]))


def letter(r: dict, style: str) -> str:
    c = sort_key(r, style)[0][:1].upper()
    return c if c.isalpha() else "#"


# ---- files for programs ----
RIS_TYPE = {"web": "ELEC", "api": "DATA", "maps": "MAP", "feeds": "ELEC", "files": "DATA", "books": "BOOK", "docs": "GEN", "news": "NEWS", "media": "VIDEO", "code": "COMP", "pictures": "ART"}
CSL_TYPE = {"web": "webpage", "api": "dataset", "maps": "map", "feeds": "webpage", "files": "dataset", "books": "book", "docs": "document", "news": "article-newspaper", "media": "motion_picture",
            "code": "software", "pictures": "graphic"}


FN = {}


def fn_text(r: dict) -> str:
    """The footnotes a source carries, as words, for the program files."""
    if not FN:
        FN.update({f["n"]: f for f in footnotes()})
    return " ".join(f"Note: {FN[n]['title']}. {FN[n]['text']}" for n in r["fn"])


def ris(rs: list[dict]) -> str:
    out = []
    for r in rs:
        t = RIS_TYPE[r["kind"]]
        if r["kind"] == "media" and "audio" in r["format"].lower():
            t = "SOUND"
        out += [f"TY  - {t}", f"TI  - {r['title']}"] + ([f"AU  - {r['publisher']}", f"PB  - {r['publisher']}"] if r["publisher"] else []) \
            + ([f"PY  - {r['published'].year}", f"DA  - {r['published']:%Y/%m/%d}"] if r["published"] else []) \
            + ([f"Y2  - {r['accessed']:%Y/%m/%d}"] if r["accessed"] else []) \
            + [f"UR  - {r['url']}", f"M3  - {r['format']}"] + ([f"N1  - Used for: {r['note']}"] if r["note"] else []) + ([f"N1  - {fn_text(r)}"] if r["fn"] else []) + [f"ID  - {r['id']}", "ER  - ", ""]
    return "\r\n".join(out)


def bib(rs: list[dict]) -> str:
    esc = lambda s: re.sub(r"([&%$#_])", r"\\\1", s).replace("~", r"\textasciitilde{}")  # noqa: E731
    out = []
    for r in rs:
        key = re.sub(r"[^A-Za-z0-9_-]", "", r["id"]) or "source"
        f = [f"  title = {{{esc(r['title'])}}}", f"  url = {{{r['url']}}}", f"  howpublished = {{{esc(r['format'])}}}"]
        if r["published"]:
            f += [f"  date = {{{r['published'].isoformat()}}}", f"  year = {{{r['published'].year}}}"]
        if r["accessed"]:
            f.append(f"  urldate = {{{r['accessed'].isoformat()}}}")
        if r["publisher"]:
            f[:0] = [f"  author = {{{{{esc(r['publisher'])}}}}}", f"  publisher = {{{esc(r['publisher'])}}}"]  # double braces: an organization, not a person's name
        if r["note"] or r["fn"]:
            f.append(f"  note = {{{esc(' '.join(x for x in [('Used for: ' + r['note']) if r['note'] else '', fn_text(r)] if x))}}}")
        out.append(f"@misc{{{key},\n" + ",\n".join(f) + "\n}\n")
    return "\n".join(out)


def csl(rs: list[dict]) -> list[dict]:
    out = []
    for r in rs:
        c = {"id": r["id"], "type": CSL_TYPE[r["kind"]], "title": r["title"], "URL": r["url"], "medium": r["format"]}
        if r["published"]:
            c["issued"] = {"date-parts": [[r["published"].year, r["published"].month, r["published"].day]]}
        if r["accessed"]:
            c["accessed"] = {"date-parts": [[r["accessed"].year, r["accessed"].month, r["accessed"].day]]}
        if r["publisher"]:
            c["author"] = [{"literal": r["publisher"]}]
            c["publisher"] = r["publisher"]
        if r["note"] or r["fn"]:
            c["note"] = " ".join(x for x in [f"Used for: {r['note']}" if r["note"] else "", fn_text(r)] if x)
        out.append(c)
    return out


def csv_text(rs: list[dict]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["id", "title", "publisher", "format", "kind", "url", "published", "accessed", "used_for", "notes"])
    for r in rs:
        w.writerow([r["id"], r["title"], r["publisher"], r["format"], KIND_LABEL[r["kind"]], r["url"], r["published"] or "", r["accessed"] or "", r["note"], fn_text(r)])
    return buf.getvalue()


def used_notes(rs: list[dict]) -> list[dict]:
    return [f for f in footnotes() if any(f["n"] in r["fn"] for r in rs)]


def rtf_doc(rs: list[dict], style: str, kind: str) -> str:
    # Times 12 pt, double-spaced, half-inch hanging indent: the last pages of a paper; the footnotes where each style
    # puts them (MLA and Chicago before the list, APA after), each note's first line indented
    heading = HEAD[style] + (f": {KIND_LABEL[kind]}" if kind != "all" else "")
    cent = lambda t, b=False: r"\pard\sl480\slmult1\qc " + (r"{\b " if b else "") + rtf_esc(t) + ("}" if b else "") + r"\par\pard\sl480\slmult1"  # noqa: E731
    fns = used_notes(rs)
    notes = [cent("Footnotes", style == "apa")] + [r"\fi720 " + (f"{{\\super {f['n']}}} " if style == "apa" else f"{f['n']}. ") + rtf_esc(f["text"]) + r"\par" for f in fns] if fns else []
    works = [cent(heading, style == "apa")] + [r"\li720\fi-720 " + cite(r, style)[2] + "".join(f"{{\\super {n}}}" for n in r["fn"]) + r"\par"
                                               for r in sorted(rs, key=lambda r: sort_key(r, style))]
    body = works + notes  # at the end in every style, as on the page
    return "\n".join([r"{\rtf1\ansi\deff0{\fonttbl{\f0 Times New Roman;}}\f0\fs24\sl480\slmult1", *body]) + "\n}\n"


def txt_doc(rs: list[dict], style: str, kind: str) -> str:
    heading = HEAD[style] + (f": {KIND_LABEL[kind]}" if kind != "all" else "")
    works = heading + "\n\n" + "\n\n".join(cite(r, style)[1] + "".join(f" [{n}]" for n in r["fn"]) for r in sorted(rs, key=lambda r: sort_key(r, style)))
    fns = used_notes(rs)
    notes = ("Footnotes\n\n" + "\n\n".join(f"{f['n']}. {f['text']}" for f in fns)) if fns else ""
    parts = [works, notes]
    return "\n\n\n".join(x for x in parts if x) + "\n"


# ---- the sheet ----
def sheet_body(rs: list[dict], style: str) -> str:
    """One style's sheet: the works, then Pictures & logos, each in order with a letter in the margin where it changes."""
    def items(group: list[dict]) -> str:
        out, last = [], None
        for r in sorted(group, key=lambda r: sort_key(r, style)):
            L = letter(r, style)
            if L != last:
                out.append(f'<li class="wc-letter" data-letter="{L}" aria-hidden="true">{L}</li>')
                last = L
            h_, _, _ = cite(r, style)
            note = f'<span class="wc-note">Used for: {e(r["note"])}</span>' if r["note"] else ""
            sup = "".join(f'<sup class="wc-fn"><a href="#wc-note-{n}" aria-label="Note {n}">{n}</a></sup>' for n in r["fn"])
            out.append(f'<li class="wc-item" data-kind="{r["kind"]}" data-letter="{L}"><span class="wc-cite">{h_}</span>{sup}{note}'
                       f'<button class="wc-copy" type="button" aria-label="Copy this citation">Copy</button></li>')
        return "".join(out)
    works = [r for r in rs if r["kind"] != "pictures"]
    pics = [r for r in rs if r["kind"] == "pictures"]
    n_pub = len({r["publisher"] for r in rs if r["publisher"]})
    lists = (f'<h2 class="wc-head">{HEAD[style]}</h2><p class="wc-count" aria-live="polite">{len(rs)} works from {n_pub} publishers</p>'
             f'<ol class="wc-list" data-part="works">{items(works)}</ol>'
             f'<h3 class="wc-sub" data-part="pictures">Pictures and Logos</h3><ol class="wc-list" data-part="pictures">{items(pics)}</ol>')
    # the footnotes as each style sets them (at the end in every style; MLA and Chicago number them "1." full size, APA
    # with a bold heading and a superscript number), each note's first line indented, no headings of their own
    num = (lambda n: f'<sup class="wc-fnum">{n}</sup>') if style == "apa" else (lambda n: f'<span class="wc-fnum">{n}.</span>')
    notes = (f'<section class="wc-notes wc-notes-{style}" aria-label="Footnotes"><h3 class="wc-sub">Footnotes</h3><ol>'
             + "".join(f'<li id="wc-note-{f["n"]}">{num(f["n"])} {e(f["text"])}</li>' for f in footnotes()) + "</ol></section>")
    return lists + notes  # at the end in every style (Dec. 26, 2026: "I understand MLA and Chicago likes Footnotes at top, but I don't")


def sheet(rs: list[dict]) -> str:
    """The desk (style tabs, Show, search, downloads) and the paper, MLA showing; APA and Chicago in <template>s."""
    counts = {k: sum(r["kind"] == k for r in rs) for k, _ in KINDS}
    show = "".join(f'<option value="{k}">{e(lbl)} ({counts[k]})</option>' for k, lbl in KINDS if counts[k])
    tabs = "".join(f'<button class="wc-tab" type="button" role="tab" data-style="{s}" aria-selected="{str(s == "mla").lower()}">{lbl}</button>' for s, lbl in STYLES)
    dl = [("rtf", "Word (.rtf)", True), ("txt", "Plain text", True), ("ris", "Zotero · EndNote · Mendeley (.ris)", False),
          ("bib", "BibTeX (.bib)", False), ("json", "CSL-JSON", False), ("csv", "Spreadsheet (.csv)", False)]
    downloads = "".join(f'<a class="wc-dl" data-ext="{x}" data-styled="{int(st)}" href="/works-cited/files/all{"-mla" if st else ""}.{x}" download>{lbl}</a>' for x, lbl, st in dl)
    templates = "".join(f'<template data-style="{s}">{sheet_body(rs, s)}</template>' for s, _ in STYLES if s != "mla")
    return f"""<div class="wc" data-style="mla" data-total="{len(rs)}">
  <div class="wc-desk">
    <div class="wc-tools">
      <label class="wc-show">Show <select class="wc-kind" aria-label="Show which sources"><option value="all">All sources ({len(rs)})</option>{show}</select></label>
      <input class="wc-search" type="search" placeholder="Search titles and publishers" aria-label="Search the sources">
    </div>
    <div class="wc-dls"><span class="wc-dl-h">Download <b class="wc-dl-what">all {len(rs)}, MLA</b>:</span> {downloads}
      <button class="wc-dl wc-print" type="button">Print or save as PDF</button></div>
  </div>
  <div class="wc-tabs" role="tablist" aria-label="Citation style">{tabs}</div>
  <div class="wc-paper">
    <nav class="wc-az" aria-label="Jump to a letter"></nav>
    <div class="wc-body">{sheet_body(rs, "mla")}</div>
    <p class="wc-none" hidden>Nothing matches.</p>
  </div>
  {templates}
</div>"""


def page(rs: list[dict], body: str) -> str:
    n_pub = len({r["publisher"] for r in rs if r["publisher"]})
    desc = (f"Every source behind Kannapolis Talk, the citizen-run Kannapolis, NC dashboard: {len(rs)} works from {n_pub} publishers, "
            "in MLA, APA or Chicago style, to copy or download for Zotero, EndNote, BibTeX or Word.")
    ld = {"@context": "https://schema.org", "@type": "Dataset", "name": "Kannapolis Talk: Works Cited",
          "description": desc, "url": f"{BASE}works-cited/", "isAccessibleForFree": True,
          "license": "https://www.gnu.org/licenses/gpl-3.0.html", "creator": {"@type": "Organization", "name": "Kannapolis Talk", "url": BASE},
          "dateModified": date.today().isoformat(), "spatialCoverage": "Kannapolis, North Carolina",
          "distribution": [{"@type": "DataDownload", "encodingFormat": m, "contentUrl": f"{BASE}{p}"} for m, p in
                           [("application/vnd.citationstyles.csl+json", "works-cited.json"), ("text/csv", "works-cited.csv"),
                            ("application/x-research-info-systems", "works-cited/files/all.ris"), ("application/x-bibtex", "works-cited/files/all.bib")]],
          "citation": [{"@type": "CreativeWork", "name": r["title"], "url": r["url"], **({"publisher": {"@type": "Organization", "name": r["publisher"]}} if r["publisher"] else {}),
                        **({"datePublished": r["published"].isoformat()} if r["published"] else {})} for r in rs]}
    css = (SITE / "sheet.css").read_text()
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Works Cited | Kannapolis Talk</title>
<meta name="description" content="{e(desc)}" />
<link rel="canonical" href="{BASE}works-cited/" />
<link rel="icon" href="/favicon.ico" sizes="48x48" />
<link rel="icon" href="/icons/icon.svg" type="image/svg+xml" />
<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
<link rel="alternate" type="application/vnd.citationstyles.csl+json" href="/works-cited.json" title="Works Cited as CSL-JSON" />
<link rel="alternate" type="text/csv" href="/works-cited.csv" title="Works Cited as CSV" />
<meta property="og:title" content="Works Cited | Kannapolis Talk" />
<meta property="og:description" content="{e(desc)}" />
<meta property="og:url" content="{BASE}works-cited/" />
{sun_theme_script()}
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False).replace("</", "<\\/")}</script>
<style>
  :root {{ color-scheme: light dark; --bg: #f3f1ec; --text: #0b0b0b; --muted: #52514e; --link: #1c5cab; --desk: #e7e4dc; }}
  :root[data-theme="dark"] {{ color-scheme: dark; --bg: #121211; --text: #eeeeec; --muted: #b5b3ad; --link: #6aa7ff; --desk: #1d1c1a; }}
  :root[data-theme="light"] {{ color-scheme: light; }}
  @media (prefers-color-scheme: dark) {{ :root:not([data-theme]) {{ --bg: #121211; --text: #eeeeec; --muted: #b5b3ad; --link: #6aa7ff; --desk: #1d1c1a; }} }}
  body {{ margin: 0; background: var(--bg); color: var(--text); font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }}
  main {{ max-width: 860px; margin: 0 auto; padding: 24px 16px 64px; }}
  a {{ color: var(--link); }}
  .home {{ display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--text); font-weight: 700; }}
  .home img {{ width: 36px; height: 36px; border-radius: 9px; }}
  /* the way back (Dec. 26, 2026: "there is no button back"): the tab pages' Home pill, in About's neon pair, at the top only (Dec. 28: "They should stay at top");
     from the site it goes back to where you were (the Works Cited window), from anywhere else to Home */
  .pg-back {{ position: relative; z-index: 30; display: inline-flex; align-items: center; gap: 7px; padding: 9px 18px 9px 14px;
    border-radius: 999px; font: 800 16px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; text-decoration: none;
    background: linear-gradient(150deg, #2ec4a6, #5fd6bf); box-shadow: 0 6px 18px -4px rgba(0, 0, 0, .45), 0 0 0 2px rgba(0, 0, 0, .55), 0 0 0 3.5px rgba(255, 255, 255, .5);
    transition: transform .15s ease; }}
  .pg-back:hover {{ transform: translateY(-1px) scale(1.03); }}
  .pg-back:active {{ transform: scale(.97); }}
  .pg-back:focus-visible {{ outline: 3px solid #1c5cab; outline-offset: 2px; }}
  @media (prefers-reduced-motion: reduce) {{ .pg-back {{ transition: none; }} .pg-back:hover, .pg-back:active {{ transform: none; }} }}
  .intro {{ color: var(--muted); margin: 14px 0 18px; }}
  .fine {{ color: var(--muted); font-size: 14px; margin-top: 28px; }}
{css}
</style>
</head>
<body>
<main>
  <a class="pg-back" href="/" aria-label="Home: back to Kannapolis Talk"><span aria-hidden="true">←</span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"/></svg><span>Home</span></a>
  <p class="intro">Every source behind the numbers, names and pictures on Kannapolis Talk. Pick a style, find a source, copy one
    citation or download them all, for Word, Zotero, EndNote, Mendeley or BibTeX.</p>
  {body}
  <p class="fine">The list is free to use under the site's <a href="https://www.gnu.org/licenses/gpl-3.0.html">GPL-3.0</a> license;
    each work belongs to its publisher. Programs can read it whole at <a href="/works-cited.json">/works-cited.json</a> (CSL-JSON)
    or <a href="/works-cited.csv">/works-cited.csv</a>. Updated {date.today().strftime("%B %-d, %Y")}.</p>
</main>
<script>(function(){{var b=document.querySelector(".pg-back"),from=false;try{{from=!!document.referrer&&new URL(document.referrer).origin===location.origin&&history.length>1;}}catch(_){{}}if(!from)return;b.querySelector("span:last-child").textContent="Back";b.querySelector("svg").remove();b.setAttribute("aria-label","Back to where you were");b.addEventListener("click",function(e){{e.preventDefault();history.back();}});}})();</script>
<script type="module">import {{ initSheet }} from "/works-cited/sheet.js"; initSheet(document.querySelector(".wc"));</script>
</body>
</html>
"""


def main() -> None:
    rs = records()
    out = DIST / "works-cited"
    shutil.rmtree(out, ignore_errors=True)
    (out / "files").mkdir(parents=True)
    groups = {"all": rs, **{k: [r for r in rs if r["kind"] == k] for k, _ in KINDS}}
    for k, g in groups.items():
        if not g:
            continue
        (out / "files" / f"{k}.ris").write_text(ris(g))
        (out / "files" / f"{k}.bib").write_text(bib(g))
        (out / "files" / f"{k}.json").write_text(json.dumps(csl(g), ensure_ascii=False, indent=1))
        (out / "files" / f"{k}.csv").write_text(csv_text(g))
        for s, _ in STYLES:
            (out / "files" / f"{k}-{s}.rtf").write_text(rtf_doc(g, s, k))
            (out / "files" / f"{k}-{s}.txt").write_text(txt_doc(g, s, k))
    body = sheet(rs)
    (out / "sheet.html").write_text(body)
    (out / "index.html").write_text(page(rs, body))
    shutil.copy2(SITE / "js" / "sheet.js", out / "sheet.js")
    shutil.copy2(out / "files" / "all.json", DIST / "works-cited.json")
    shutil.copy2(out / "files" / "all.csv", DIST / "works-cited.csv")
    log(f"works cited: {len(rs)} works, page and {len(list((out / 'files').iterdir()))} download files in dist/works-cited/")


if __name__ == "__main__":
    main()
