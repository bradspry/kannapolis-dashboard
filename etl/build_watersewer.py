"""City Water & Sewer: the hand-checked snapshot in data/manual/watersewer.json (water quality report, wastewater
collections report, rates, services) plus a weekly look at the City's Water & Sewer page for newer reports.

The reports are PDFs published once a year with tables that change layout, so their numbers are transcribed by
hand (see the manual file's _source). This step reads the page's report links: when a newer Water Quality Report
or Wastewater Collections Report is posted, the widget says so and links to it until the snapshot is updated.
If the page can't be read, the snapshot is published as is.

It also reads the official compliance record: EPA's ECHO report for the system (PWSID NC0180065), which carries the
violations North Carolina (DEQ's Public Water Supply Section, enforcing the federal Safe Drinking Water Act) records,
with the State's actions on each. If ECHO can't be read, the last record read is kept."""
from __future__ import annotations

import datetime as dt
from html.parser import HTMLParser
import json
import re
import urllib.parse
import urllib.request

from common import MANUAL, OUT, USER_AGENT, log, write_json

class ReportLinks(HTMLParser):
    """Read anchor text, including nested labels and entity-escaped links."""

    def __init__(self, url: str):
        super().__init__()
        self.url = url
        self.links = []
        self.href = ""
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = (dict(attrs).get("href") or "").strip()
            self.parts = []
        elif tag == "br" and self.href:
            self.parts.append(" ")

    def handle_data(self, data):
        if self.href:
            self.parts.append(data)

    def handle_endtag(self, tag):
        if tag != "a" or not self.href:
            return
        href, self.href = self.href, ""
        if href.startswith("#"):
            return
        try:
            target = urllib.parse.urljoin(self.url, href)
            parsed = urllib.parse.urlsplit(target)
        except ValueError:
            return
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            label = " ".join("".join(self.parts).split())
            self.links.append((label, urllib.parse.quote(target, safe=":/?#[]@!$&'()*+,;=%")))


def page_links(url: str) -> list[tuple[str, str]]:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        page = r.read().decode("utf-8", "ignore")
    links = ReportLinks(url)
    links.feed(page)
    links.close()
    return links.links


def newer_reports(info: dict, links: list[tuple[str, str]]) -> list[dict]:
    """Reports on the page newer than the snapshot's: a Water Quality Report for a later year, a Wastewater
    Collections Report for a later fiscal year."""
    found = []
    q, ww = [], []
    for label, href in links:
        if m := re.match(r"(20\d\d) (?:Annual )?(?:Drinking )?Water Quality Report\b", label, re.I):
            q.append((int(m[1]), href))
        if m := re.search(r"\bWastewater (?:Annual Collections|Collections System Annual) Report FY "
                          r"(20\d\d)\s*[-–—]\s*(\d{4}|\d{2})\b", label, re.I):
            year = int(m[1])
            if m[2] in (str(year + 1), str(year + 1)[-2:]):
                ww.append((f"{year}-{str(year + 1)[-2:]}", href))
    if q and max(q)[0] > info["quality"]["year"]:
        y, h = max(q)
        found.append({"what": f"{y} Water Quality Report", "url": h})
    if ww and max(ww)[0] > info["sewer"]["fy"]:
        fy, h = max(ww)
        found.append({"what": f"Wastewater Collections Report FY {fy}", "url": h})
    return found


PWSID = "NC0180065"
ECHO_API = f"https://echodata.epa.gov/echo/dfr_rest_services.get_dfr?p_id={PWSID}&output=JSON"
ECHO_PAGE = f"https://echo.epa.gov/detailed-facility-report?fid={PWSID}"


def mdy(s: str | None) -> str | None:
    """ECHO's "04/28/2026" -> "2026-04-28"."""
    try:
        return dt.datetime.strptime(s.strip(), "%m/%d/%Y").date().isoformat() if isinstance(s, str) else None
    except ValueError:
        return None


def epa_record() -> dict:
    """Drinking water violations on record (SDWIS through ECHO), newest first, each with the State's actions."""
    with urllib.request.urlopen(urllib.request.Request(ECHO_API, headers={"User-Agent": USER_AGENT}), timeout=90) as r:
        res = json.loads(r.read())["Results"]
    # A missing response section is not an explicitly empty violations list.
    sources = res.get("ViolationsEnforcementActions", {}).get("Sources")
    if not isinstance(sources, list) or not sources:
        raise ValueError("no ECHO source records")
    viols = []
    for src in sources:
        if not isinstance(src.get("Violations"), list):
            raise ValueError("no ECHO violations list")
        for v in src["Violations"]:
            if not v:
                raise ValueError("empty ECHO violation row")
            ident = v.get("ViolationID")
            if not ((isinstance(ident, str) and ident.strip()) or (type(ident) is int and ident > 0)):
                # Older enforcement orders need not be tied to a violation.
                # Do not mistake a partial violation for an order-only row.
                detail = ("CompliancePeriodBeginDate", "CompliancePeriodEndDate", "ViolationCategoryDesc")
                if isinstance(v.get("EnforcementActions"), list) and not any(str(v.get(k) or "").strip() for k in detail):
                    continue
                raise ValueError("missing ECHO violation identifier")
            begin = mdy(v.get("CompliancePeriodBeginDate"))
            category = v.get("ViolationCategoryDesc")
            if not begin or not isinstance(category, str) or not category.strip():
                raise ValueError("missing ECHO violation date or category")
            viols.append({"id": ident, "begin": begin, "end": mdy(v.get("CompliancePeriodEndDate")),
                          "rule": v.get("FederalRule"), "category": category, "status": v.get("Status"),
                          "resolved": mdy(v.get("ResolvedDate")),
                          "actions": sorted(({"date": mdy(e.get("EnforcementDate")), "what": e.get("EnforcementActionTypeDesc"), "agency": e.get("Agency")}
                                             for e in v.get("EnforcementActions") or []), key=lambda e: e["date"] or "")})
    extract = next((mdy(x.get("SystemExtractDate")) for x in (res.get("SystemExtractDates") or {}).get("Dates", []) if x.get("EPASystem") == "SDWIS"), None)
    if not extract:
        raise ValueError("missing SDWIS extract date")
    return {"pwsid": PWSID, "url": ECHO_PAGE, "data_as_of": extract, "violations": sorted(viols, key=lambda v: v["begin"] or "", reverse=True)}


def saved_record() -> dict | None:
    """Only a dated record from this same system is a usable fallback."""
    prev = OUT / "watersewer.json"
    if not prev.exists():
        return None
    try:
        record = json.loads(prev.read_text())["epa"]
        if record is None:
            return None
        if record["pwsid"] != PWSID or not isinstance(record["violations"], list):
            raise ValueError
        if dt.date.fromisoformat(record["data_as_of"]).isoformat() != record["data_as_of"]:
            raise ValueError
        for row in record["violations"]:
            if dt.date.fromisoformat(row["begin"]).isoformat() != row["begin"]:
                raise ValueError
            if not isinstance(row["category"], str) or not row["category"].strip() or not isinstance(row["actions"], list):
                raise ValueError
        return record
    except (KeyError, OSError, TypeError, ValueError):
        log("watersewer: couldn't read saved EPA record")
        return None


def main() -> None:
    info = json.loads((MANUAL / "watersewer.json").read_text())
    info.pop("_source", None)
    try:
        links = page_links(info["page"])
        newer = newer_reports(info, links)
        log(f"watersewer: {len(links)} links on the City page; " + (", ".join(n["what"] for n in newer) + " posted" if newer else "no newer reports"))
    except Exception as e:  # keep the snapshot
        newer = []
        log(f"watersewer: couldn't read the City page ({e}); publishing the snapshot")
    previous = saved_record()
    try:
        epa = epa_record()
        if previous and epa["data_as_of"] < previous["data_as_of"]:
            raise ValueError(f"older SDWIS extract from {epa['data_as_of']}")
        log(f"watersewer: EPA record (data as of {epa['data_as_of']}): {len(epa['violations'])} violations on record")
    except Exception as e:  # keep the last record read
        epa = previous
        log(f"watersewer: couldn't read EPA's record ({e}); {'keeping the last one' if epa else 'none published'}")
    write_json("watersewer.json", {**info, "newer": newer, "epa": epa})


if __name__ == "__main__":
    main()
