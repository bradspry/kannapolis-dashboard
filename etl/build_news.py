"""City of Kannapolis news, scraped from kannapolisnc.gov/news (no API).

Adapted from kspider (github.com/bradspry/kannapolis-news-wire) using the stdlib HTMLParser.
Each article is a <div class='article'> with articleHeadline / articleAuthor (date) / articleEntry.
"""
from __future__ import annotations

import datetime as dt
import re
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser

from common import USER_AGENT, log, write_json

URL = "https://www.kannapolisnc.gov/news"
UA = USER_AGENT  # the City site accepts an honest, identifying User-Agent (checked 2026-11-18)
MAX_ITEMS = 100


def fetch(retries: int = 3) -> str:
    last: Exception | None = None
    for attempt in range(retries):
        if attempt:
            time.sleep(5 * attempt)
        try:
            req = urllib.request.Request(URL, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:
            last = e
    raise RuntimeError(f"Kannapolis news fetch failed: {last}")


RELEASE = re.compile(r"^https?://(?:www\.)?kannapolisnc\.gov/news/ID/(\d+)(?=[/?#]|$)", re.I)


class NewsParser(HTMLParser):
    """Collect the headline, publication date and teaser for one release."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.items: list[dict] = []
        self.cur: dict | None = None
        self.depth = 0          # div depth inside the current article
        self.field: str | None = None
        self.field_depth = 0
        self.heading = None
        self.link = None
        self.link_text = ""
        self.found_heading = False

    def finish_link(self):
        if self.link and self.cur is not None:
            url, heading = self.link
            title = self.link_text
            # Keep a usable fallback on cards without articleHeadline.
            # A photo or a caption linking to another release can come first.
            if title.strip() and (not self.cur["url"] or (heading and not self.found_heading)):
                self.cur.update(url=url, title=title)
                self.found_heading = heading
        self.link = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        classes = (a.get("class") or "").split()
        if self.cur is None:
            if tag == "div" and "article" in classes:
                self.cur = {"title": "", "url": "", "date": "", "snippet": ""}
                self.depth = 1
            return
        # A span inside a headline span may close before the link starts.
        if self.heading and self.heading[0] == tag:
            self.heading = (tag, self.heading[1] + 1)
        elif not self.heading and "articleHeadline" in classes:
            self.heading = (tag, 1)
            if self.link and tag != "a":  # a link can wrap the headline, too
                self.link = (self.link[0], True)
        if tag == "div":
            self.depth += 1
            if "articleAuthor" in classes or "articleEntry" in classes:
                self.finish_link()
                self.field = "date" if "articleAuthor" in classes else "snippet"
                self.field_depth = self.depth
        if tag == "a" and self.field is None:
            self.finish_link()
            try:
                url = urllib.parse.urljoin(URL, (a.get("href") or "").strip())
            except ValueError:
                return
            if RELEASE.match(url):
                self.link = (url, bool(self.heading))
                self.link_text = ""
        if tag in ("div", "p", "br", "li") and self.field == "snippet":
            self.cur["snippet"] += " "

    def handle_endtag(self, tag):
        if self.heading and self.heading[0] == tag:
            remaining = self.heading[1] - 1
            self.heading = (tag, remaining) if remaining else None
        if tag == "a":
            self.finish_link()
        if tag != "div" or self.cur is None:
            return
        if self.field and self.depth == self.field_depth:
            self.field = None
        self.depth -= 1
        if self.depth == 0:
            self.finish_link()
            self.items.append(self.cur)
            self.cur = None

    def handle_data(self, data):
        if self.cur is None:
            return
        if self.link:
            self.link_text += data
        elif self.field:
            self.cur[self.field] += data


def parse_date(text: str) -> str | None:
    try:
        return dt.datetime.strptime(text.strip(), "%m/%d/%Y").date().isoformat()
    except ValueError:
        return None


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


ARTICLE_START = re.compile(r"""<div\b[^>]*?\sclass\s*=\s*['"](?:[^'"]*\s)?article(?:\s[^'"]*)?['"][^>]*>""", re.I)


def published_markup(page: str) -> str:
    """Ignore editorial comments and inert templates before splitting cards."""
    parts = []
    start = depth = 0
    # Title and textarea content is text too: an example mentioning a
    # template element there does not open or close a real template.
    markers = r"<!--.*?-->|<(?P<raw>script|style|title|textarea)(?=[\s>])[^>]*>.*?</(?P=raw)\s*>|</?template\b[^>]*>"
    for marker in re.finditer(markers, page, re.I | re.S):
        if not depth:
            parts.append(page[start:marker.start()])
        if marker[0].startswith("</"):
            depth = max(0, depth - 1)
        elif not marker["raw"] and not marker[0].startswith("<!--"):
            depth += 1
        start = marker.end()
    if not depth:
        parts.append(page[start:])
    return "".join(parts)


def parse(page: str) -> list[dict]:
    """Parse each article chunk on its own: the site truncates teasers mid-markup, which
    leaves unclosed tags that would otherwise swallow every following article."""
    found = []
    for chunk in ARTICLE_START.split(published_markup(page))[1:]:
        p = NewsParser()
        p.feed("<div class='article'>" + chunk)
        p.close()
        p.finish_link()
        if p.cur is not None:  # article never closed cleanly; keep what we have
            p.items.append(p.cur)
        found.extend(p.items[:1])
    return found


def main():
    # An archive and a featured card can repeat the same City release or
    # use different slugs. Prefer a dated, complete copy before the item cap.
    def edition(row):
        snippet = row["snippet"] or ""
        complete = bool(snippet) and not snippet.endswith("…")
        return row["date"] or "", complete, len(snippet), row["title"], snippet, row["url"]

    releases = {}
    for it in parse(fetch()):
        title, url = clean(it["title"]), it["url"].strip()
        if not title or not url:
            continue
        number = int(RELEASE.match(url)[1])
        date = parse_date(it["date"])
        snippet = re.sub(r"\s*\.{3,}$", "…", clean(it["snippet"]))
        row = {"title": title, "url": url, "date": date, "snippet": snippet or None}
        if number not in releases or edition(row) > edition(releases[number]):
            releases[number] = row
    if not releases:
        raise RuntimeError("No articles found; the City's news page layout may have changed.")
    # The City lists higher release IDs first within each date.
    ids = sorted(releases, key=lambda n: (releases[n]["date"] or "", n), reverse=True)
    items = [releases[n] for n in ids[:MAX_ITEMS]]
    log(f"news: {len(items)} articles, newest {items[0]['date']}, oldest {items[-1]['date']}")
    write_json("news.json", {"source": URL, "items": items})


if __name__ == "__main__":
    main()
