"""Restaurant inspection grades in Kannapolis (Food & Drink tab; Brad, Dec. 6, 2026).

Source: North Carolina's public inspection lookup (CDP, public.cdpehs.com), the "Sanitation Inspection Ratings Lookup"
the Cabarrus Health Alliance links from its Environmental Health page; Cabarrus County is ESTTST_CTY=13. The page's own
CSV button (Export to CSV) is used, with its City filter set to KANNAPOLIS: one page load and one export a day, as a
person would download it. No robots.txt (checked Dec. 6, 2026). The state's DPH Data Portal has dashboards of the same
data but no download.

Kept: places that serve food (restaurants, food stands, mobile food, push carts, meat markets); not child care, group
homes, pools, tattoo artists or schools. For each: its inspections (date, score, grade), newest first. The individual
inspection reports open only inside the lookup (no address of their own), so the widget links the lookup.
"""
from __future__ import annotations

import csv
import datetime as dt
import html
import http.cookiejar
import io
import math
import re
import time
import urllib.parse
import urllib.request

from common import USER_AGENT, log, write_json

URL = "https://public.cdpehs.com/NCENVPBL/ESTABLISHMENT/ShowESTABLISHMENTTablePage.aspx?ESTTST_CTY=13"
FOOD = {"1": "Restaurant", "2": "Food stand", "3": "Food truck", "4": "Push cart", "30": "Meat market"}


def export(city: str = "KANNAPOLIS") -> str:
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    headers = {"User-Agent": USER_AGENT}
    page = op.open(urllib.request.Request(URL, headers=headers), timeout=60).read().decode("utf-8", "replace")
    form = {}
    for m in re.finditer(r"<input[^>]*>", page):  # the form as the page has it
        tag = m.group(0)
        name = re.search(r'name="([^"]+)"', tag)
        kind = (re.search(r'type="([^"]+)"', tag) or [None, "text"])[1]
        if name and kind not in ("image", "submit", "button", "checkbox"):
            form[html.unescape(name.group(1))] = html.unescape((re.search(r'value="([^"]*)"', tag) or [None, ""])[1])
    for m in re.finditer(r'<select[^>]*name="([^"]+)"[^>]*>(.*?)</select>', page, re.S):
        sel = re.search(r'<option[^>]*selected="selected"[^>]*value="([^"]*)"', m.group(2))
        form[html.unescape(m.group(1))] = html.unescape(sel.group(1)) if sel else ""
    form["ctl00$PageContent$PREMISE_CITYFilter"] = city
    form["ctl00$PageContent$CSVButton1.x"], form["ctl00$PageContent$CSVButton1.y"] = "8", "8"  # the Export to CSV button
    time.sleep(2)
    req = urllib.request.Request(URL, data=urllib.parse.urlencode(form).encode(),
                                 headers={**headers, "Content-Type": "application/x-www-form-urlencoded", "Referer": URL})
    with op.open(req, timeout=120) as r:
        if "csv" not in (r.headers.get("Content-Disposition") or "").lower():
            raise RuntimeError("the lookup didn't return its CSV export (did the page change?)")
        return r.read().decode("utf-8-sig", "replace")


def title(s: str) -> str:
    """'HARDEES  - 1645' -> 'Hardees - 1645'; keeps short all-caps words (BBQ, LLC) as they are."""
    s = re.sub(r"\s+", " ", s).strip()
    keep = {"BBQ", "LLC", "II", "III", "KFC", "IHOP", "USA", "NC", "AJ", "JJ", "BJ", "TJ", "CC", "DQ", "CVS", "YMCA"}
    return " ".join(w if w in keep else w.capitalize() if not re.match(r"^\d", w) else w.lower() for w in s.split(" "))


def main() -> None:
    try:
        reader = csv.DictReader(io.StringIO(export()), strict=True)
        required = ("Establishment Type", "State ID#", "Premises Name", "Premise Address 1",
                    "Premise Address 2", "Premise ZIP", "Inspection Date", "Final Score", "Grade")
        if any((reader.fieldnames or []).count(field) != 1 for field in required):
            raise ValueError("missing or duplicate inspection columns")
        rows = list(reader)
        if any(None in row or None in row.values() for row in rows):
            raise ValueError("incomplete inspection export")
    except Exception as e:
        log(f"inspections: couldn't read the lookup ({e}); keeping the last file")
        return
    histories: dict[str, list] = {}
    skipped = 0
    for r in rows:
        kind = (r.get("Establishment Type") or "").split(" - ")[0].strip()
        if kind not in FOOD:
            continue
        try:
            when = dt.datetime.strptime(r["Inspection Date"], "%m/%d/%Y").date().isoformat()
            score = float(r["Final Score"]) if r["Final Score"].strip() else None
            sid = r["State ID#"].strip()
            if not sid or not r["Premises Name"].strip() or (score is not None and not math.isfinite(score)):
                raise ValueError("invalid inspection row")
        except ValueError:
            skipped += 1
            continue
        inspection = {"date": when, "score": score, "grade": r["Grade"] if r["Grade"] in ("A", "B", "C") else None}
        histories.setdefault(sid, []).append((inspection, kind, r))
    if not histories:
        log("inspections: no readable food inspections; keeping the last file")
        return
    if skipped:
        log(f"inspections: couldn't read {skipped} food inspection rows")
    out = []
    for sid, history in histories.items():
        history.sort(key=lambda entry: entry[0]["date"], reverse=True)
        shown = [entry for entry in history if entry[0]["score"]][:6] or history[:1]
        # Take the name and address from the same row as the displayed grade,
        # not the first CSV row or a more recent unscored record.
        _, kind, row = shown[0]
        address = " ".join(x for x in (row["Premise Address 1"], row["Premise Address 2"]) if x)
        out.append({"id": sid, "name": title(row["Premises Name"]), "address": title(address),
                    "zip": row["Premise ZIP"], "kind": FOOD[kind], "inspections": [e[0] for e in shown]})
    out.sort(key=lambda p: p["inspections"][0]["date"], reverse=True)
    log(f"inspections: {len(rows)} Kannapolis inspections in the export, {len(out)} places that serve food")
    write_json("inspections.json", {"source": URL, "places": out})


if __name__ == "__main__":
    main()
