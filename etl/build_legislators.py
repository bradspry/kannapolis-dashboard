"""State legislators for Kannapolis, by county: the NC House and Senate members whose districts include part of
Kannapolis, shown under Cabarrus and Rowan by the counties their districts cover. Members from the North Carolina
General Assembly's own member lists (ncleg.gov/Members/MemberList/H and /S, the current session); which districts
include Kannapolis, and each one's share of the city's land area, from the Census Bureau's state legislative district
to place relationship files for the district plans in use (tab20_sldl<PLAN>20_place20_st37.txt, sldu likewise).

Each list gives a member's name, party, district, the counties the district covers, Raleigh office and phone; the
member's biography page (ncleg.gov/Members/Biography/<chamber>/<id>) adds terms served and occupation, and the
member's official photo (/Members/MemberImage/<chamber>/<id>/Low), saved as a small copy (common.Thumbs). Members
marked "Resigned" are left out. Emails on ncleg.gov are hidden behind Cloudflare's email protection, so they are
not read; each member links to their ncleg.gov contact page instead. ncleg.gov asks crawlers to wait 2 seconds
between requests (robots.txt), and this does. When the 2027-2028 session begins, the lists change over by themselves.
Read daily."""
from __future__ import annotations

import datetime as dt
import html
import re
import time
import urllib.request

from common import USER_AGENT, Thumbs, log, write_json

BASE = "https://www.ncleg.gov"
PLACE = "3735200"  # Kannapolis city (Census place GEOID)
PLAN = 2024  # the Census files for the district plans used in the 2024 elections (the 2025-2026 session)
CENSUS = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_{kind}{plan}20_place20_st37.txt"
COUNTIES = ("Cabarrus", "Rowan")
CHAMBER = {"H": "House", "S": "Senate"}
PARTY = {"R": "Republican", "D": "Democrat", "U": "Unaffiliated", "L": "Libertarian"}
_last = 0.0


def get(path: str) -> str:
    global _last
    wait = 2.0 - (time.monotonic() - _last)  # robots.txt: Crawl-delay: 2
    if wait > 0:
        time.sleep(wait)
    last: Exception | None = None
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(BASE + path, headers={"User-Agent": USER_AGENT}), timeout=40) as r:
                _last = time.monotonic()
                return r.read().decode("utf-8", "replace")
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"ncleg.gov {path} failed: {last}")


def text(fragment: str) -> str:
    t = html.unescape(re.sub(r"(?s)<(script|style).*?</\1>|<[^>]+>", " | ", fragment))
    return re.sub(r"(\s*\|\s*)+", " | ", re.sub(r"\s+", " ", t))


def members(ch: str) -> tuple[list[dict], str | None]:
    page = get(f"/Members/MemberList/{ch}")
    session = re.search(r"(\d{4}-\d{4}) Session", text(page))
    out, seen = [], set()
    # Bound each profile before extracting contact fields. Otherwise an incomplete
    # row can borrow a phone number from a differently formatted next link.
    profiles = list(re.finditer(
        rf"""<a\b[^>]*\shref\s*=\s*["']?(?:{re.escape(BASE)})?/Members/Biography/{ch}/(\d+)(?=[\s'"/?>#])""",
        page, re.I,
    ))
    for i, profile in enumerate(profiles):
        mid = profile.group(1)
        end = profiles[i + 1].start() if i + 1 < len(profiles) else len(page)
        t = text(page[profile.start():min(end, profile.start() + 6000)])
        m = re.search(r"\| ([^|]+?) \| \(([A-Z])\) \|(.*?)District (\d+) \|(.*?)\| Office \| : ([^|]+?) \|.*?Phone \| : ([^|]+?) \|", t)
        if not m or mid in seen:
            continue
        seen.add(mid)
        note = m.group(3).strip(" |")
        counties = [c.strip() for c in re.split(r"[|,]", m.group(5)) if c.strip()]
        out.append({"id": f"{ch}{mid}", "chamber": CHAMBER[ch], "title": "Representative" if ch == "H" else "Senator",
                    "name": m.group(1).strip(), "party": PARTY.get(m.group(2), m.group(2)), "district": int(m.group(4)), "counties": counties,
                    "office": m.group(6).strip(), "phone": m.group(7).strip(), "note": note or None,
                    "page": f"{BASE}/Members/Biography/{ch}/{mid}", "contact": f"{BASE}/Members/ContactMember/{ch}/{mid}",
                    "bills": f"{BASE}/Members/IntroducedBills/{ch}/{mid}", "committees": f"{BASE}/Members/Committees/{ch}/{mid}",
                    "_photo": f"{BASE}/Members/MemberImage/{ch}/{mid}/Low"})
    if not out:
        raise RuntimeError(f"legislators: no members parsed from the {CHAMBER[ch]} list; its layout may have changed")
    return out, session.group(1) if session else None


def bio(m: dict) -> None:
    t = text(get(m["page"].removeprefix(BASE)))
    terms = re.search(r"Terms in (?:House|Senate): \| ([\d.]+) \( ([\d.]+) in (House|Senate) \)", t)
    occ = re.search(r"Occupation: \| ([^|]+?) \|", t)
    if terms:
        m["terms"] = float(terms.group(1)) if "." in terms.group(1) else int(terms.group(1))
        other = float(terms.group(2)) if "." in terms.group(2) else int(terms.group(2))
        m["terms_other"] = other or None
    m["occupation"] = occ.group(1).strip() if occ else None


def kannapolis_districts(kind: str) -> dict[int, float]:
    """{district number: share of Kannapolis's land area} for sldl (House) or sldu (Senate)."""
    with urllib.request.urlopen(urllib.request.Request(CENSUS.format(kind=kind, plan=PLAN), headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        rows = [l.split("|") for l in r.read().decode("utf-8-sig", "replace").splitlines()]
    ix = {k: i for i, k in enumerate(rows[0])}
    geo = next(k for k in rows[0] if k.startswith(f"GEOID_{kind.upper()}"))
    mine = [r for r in rows[1:] if r[ix["GEOID_PLACE_20"]] == PLACE]
    total = sum(int(r[ix["AREALAND_PART"]]) for r in mine)
    if not total:
        raise RuntimeError(f"legislators: Kannapolis not found in the Census {kind} file")
    return {int(r[ix[geo]][2:]): round(int(r[ix["AREALAND_PART"]]) / total, 3) for r in mine}


def main() -> None:
    th = Thumbs("legislators", width=240)
    found, sessions = [], set()
    for ch in CHAMBER:
        ms, session = members(ch)
        sessions.add(session)
        ours = kannapolis_districts("sldl" if ch == "H" else "sldu")
        for m in ms:
            if m["district"] in ours and set(m["counties"]) & set(COUNTIES) and not re.search(r"resigned|deceased", m["note"] or "", re.I):
                found.append({**m, "share": ours[m["district"]]})
        missing = set(ours) - {m["district"] for m in found if m["chamber"] == CHAMBER[ch]}
        if missing:
            log(f"legislators: no current {CHAMBER[ch]} member listed for district(s) {sorted(missing)} (vacant?)")
    for m in found:
        try:
            bio(m)
        except Exception as e:  # noqa: BLE001 - the list's facts still show
            log(f"legislators: no biography for {m['name']} ({e})")
        m["photo"] = th.get(m.pop("_photo"))
    th.prune()
    found.sort(key=lambda m: (m["chamber"] != "House", m["district"]))
    by_county = {c: [m["id"] for m in found if c in m["counties"]] for c in COUNTIES}
    for c, ids in by_county.items():
        log(f"legislators: {c}: " + ", ".join(f"{m['title'][:3]}. {m['name']} ({m['district']})" for m in found if m["id"] in ids))
    write_json("legislators.json", {"session": " / ".join(sorted(s for s in sessions if s)) or None, "counties": by_county,
                                    "members": {m["id"]: m for m in found}, "source": f"{BASE}/Members/MemberList/H",
                                    "districts_source": CENSUS.format(kind="sldl", plan=PLAN), "plan": PLAN,
                                    "find": "https://www.ncleg.gov/FindYourLegislators", "generated": dt.date.today().isoformat()})


if __name__ == "__main__":
    main()
