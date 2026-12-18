"""Kannapolis's members of Congress: North Carolina's two U.S. senators and the U.S. representatives whose districts
include part of Kannapolis. All from official sources, read daily:
- which districts: the Census Bureau's congressional district to place relationship file for the current Congress
  (tab20_cd119<yy>_place20_st37.txt: each district's share of Kannapolis's land area);
- representatives: the House Clerk's member data (clerk.house.gov/xml/lists/MemberData.xml: name, party, Washington
  office and phone, when elected and sworn in, committee assignments with their names) and official photos
  (clerk.house.gov/images/members/<bioguide>.jpg); each website from house.gov's directory (house.gov/representatives);
- senators: the Senate's contact list (senate.gov/general/contact_information/senators_cfm.xml: name, party, office,
  phone, contact form, website, class); portraits from each senator's own site, picked by hand (data/manual/federal.json).
The Bioguide's photos are not used: its robots.txt turns away all but search engines. When a new Congress begins, the
Clerk's and the Senate's lists change over by themselves; the district file is the Census Bureau's for the Congress
named in CONGRESS."""
from __future__ import annotations

import datetime as dt
import json
import re
import urllib.request
from xml.etree import ElementTree as ET

from common import MANUAL, OUT, USER_AGENT, Thumbs, face_crop, log, write_json

CONGRESS = 119  # the Census Bureau's district file; new Congresses get new district files
CENSUS = f"https://www2.census.gov/geo/docs/maps-data/data/rel2020/cd-sld/tab20_cd{CONGRESS}20_place20_st37.txt"
CLERK = "https://clerk.house.gov/xml/lists/MemberData.xml"
HOUSE_DIR = "https://www.house.gov/representatives"
SENATE = "https://www.senate.gov/general/contact_information/senators_cfm.xml"
PARTY = {"R": "Republican", "D": "Democrat", "I": "Independent", "L": "Libertarian"}


def get(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        return r.read().decode("utf-8-sig", "replace")


def roster(url: str) -> ET.Element:
    """A partial response is not a new roster, even if local rows closed before the interruption."""
    try:
        return ET.fromstring(get(url))
    except ET.ParseError as exc:
        raise RuntimeError("federal: incomplete member roster") from exc


def tag(row: ET.Element, name: str) -> str:
    return (row.findtext(".//" + name) or "").strip()


def ordinal(n: int) -> str:
    return f"{n}{'th' if 10 <= n % 100 <= 20 else {1: 'st', 2: 'nd', 3: 'rd'}.get(n % 10, 'th')}"


def districts(geoid: str) -> list[dict]:
    rows = [l.split("|") for l in get(CENSUS).splitlines()]
    head, rows = rows[0], rows[1:]
    ix = {k: i for i, k in enumerate(head)}
    mine = [r for r in rows if r[ix["GEOID_PLACE_20"]] == geoid]
    total = sum(int(r[ix["AREALAND_PART"]]) for r in mine)
    out = [{"district": int(r[ix["GEOID_CD119_20".replace("119", str(CONGRESS))]][2:]), "share": round(int(r[ix["AREALAND_PART"]]) / total, 3)} for r in mine]
    if not out:
        raise RuntimeError(f"federal: no congressional districts for place {geoid} in {CENSUS}")
    return sorted(out, key=lambda d: -d["share"])


def representatives(state: str, wanted: list[dict], th: Thumbs) -> tuple[list[dict], int]:
    xml = roster(CLERK)
    congress = int(tag(xml, "congress-num") or 0)
    if not congress:
        raise RuntimeError("federal: missing Congress in House roster")
    names = {c.get("comcode"): tag(c, "committee-fullname") for c in xml.findall(".//committees/committee")}
    sites = house_sites(state)
    out = []
    for d in wanted:
        sd = f"{state}{d['district']:02d}"
        matches = [m for m in xml.iter("member") if tag(m, "statedistrict") == sd]
        if len(matches) != 1:
            raise RuntimeError(f"federal: expected one House record for {sd}")
        m = matches[0]
        info = m.find(".//member-info")
        if info is None:
            raise RuntimeError(f"federal: missing member data for {sd}")
        bio, name, last = tag(info, "bioguideID"), tag(info, "official-name"), tag(info, "lastname")
        # Preserve an explicit district record with an empty seat, not a missing district.
        if (not bio and info.find(".//lastname") is not None
                and all(label.lower() in ("", "vacant") for label in (name, last))):
            out.append({"id": sd, "chamber": "House", "district": d["district"], "share": d["share"], "vacant": True})
            continue
        if not bio or not name or not last:
            raise RuntimeError(f"federal: incomplete House member for {sd}")
        sworn = next((date for el in info.iter("sworn-date") if re.fullmatch(r"\d{8}", date := el.get("date", ""))), None)
        out.append({"id": bio, "chamber": "House", "title": "Representative", "district": d["district"], "share": d["share"],
                    "name": name, "party": PARTY.get(tag(info, "party"), tag(info, "party")),
                    "office": f"{tag(info, 'office-room')} {tag(info, 'office-building')}", "phone": tag(info, "phone"),
                    "sworn": sworn,
                    "committees": [names.get(code) or code for c in m.iter("committee") if (code := c.get("comcode"))],
                    "website": sites.get(d["district"]), "photo": headshot(th, f"https://clerk.house.gov/images/members/{bio}.jpg"),
                    "page": f"https://clerk.house.gov/members/{bio}"})
    return out, congress


def house_sites(state_name_to_find: str) -> dict[int, str]:
    """Each North Carolina district's website, from house.gov's directory."""
    t = get(HOUSE_DIR)
    i = t.find('id="state-north-carolina"')
    out = {}
    for row in re.findall(r"<tr>(.*?)</tr>", t[i:t.find("</table>", i)], re.S):
        cell = re.search(r"<td[^>]*>\s*(\d+)(?:st|nd|rd|th)\s*</td>", row)
        link = re.search(r'href="(https?://[^"]+)"', row)
        if cell and link:
            out[int(cell.group(1))] = link.group(1)
    return out


def headshot(th: Thumbs, url: str | None) -> str | None:
    """A square crop around the face (official photos come in many shapes: Senate share images are wide), or the
    plain small copy when no face is found."""
    small = th.get(url) if url else None
    if not small or not small.startswith("thumbs/"):
        return small
    face = small.replace(".jpg", "-face.jpg")
    if (OUT / face).exists() or face_crop(OUT / small, OUT / face, 240):
        th.used.add(face.split("/", 1)[1])
        return face
    return small


def senators(state: str, photos: dict, th: Thumbs) -> list[dict]:
    xml = roster(SENATE)
    out = []
    for m in xml.iter("member"):
        if tag(m, "state") != state:
            continue
        bio = tag(m, "bioguide_id")
        if not bio or not tag(m, "last_name") or any(s["id"] == bio for s in out):
            raise RuntimeError(f"federal: incomplete or duplicate Senate member for {state}")
        out.append({"id": bio, "chamber": "Senate", "title": "Senator", "name": f"{tag(m, 'first_name')} {tag(m, 'last_name')}",
                    "party": PARTY.get(tag(m, "party"), tag(m, "party")), "office": tag(m, "address"), "phone": tag(m, "phone"),
                    "contact": tag(m, "email"), "website": tag(m, "website"), "class": tag(m, "class"),
                    "photo": headshot(th, photos.get(bio))})
    if not out or len(out) > 2:
        raise RuntimeError(f"federal: unexpected Senate roster for {state}")
    if len(out) == 1:
        log(f"federal: {len(out)} senators listed for {state}")
    return sorted(out, key=lambda s: s["name"].split()[-1])


def main() -> None:
    info = json.loads((MANUAL / "federal.json").read_text())
    th = Thumbs("federal", width=320)
    ds = districts(info["place_geoid"])
    reps, congress = representatives(info["state"], ds, th)
    sens = senators(info["state"], info["senator_photos"], th)
    th.prune()
    if congress and congress != CONGRESS:
        newer = CENSUS.replace(f"_cd{CONGRESS}20_", f"_cd{congress}20_")
        try:  # the Census Bureau posts a new Congress's district file some months in: a problem only once it's there to switch to
            posted = f"GEOID_CD{congress}_20" in get(newer).split("\n", 1)[0]
        except Exception:  # noqa: BLE001 - not posted yet (404) or not reachable today
            posted = False
        if posted:
            log(f"federal: the House Clerk lists the {ordinal(congress)} Congress and the Census Bureau has posted its district file ({newer}); CONGRESS needs updating")
        else:
            log(f"federal: the House Clerk lists the {ordinal(congress)} Congress, but Kannapolis's districts come from the Census file for the "
                f"{ordinal(CONGRESS)}: check whether a newer district file exists and update CONGRESS")
    log("federal: " + "; ".join(f"NC-{r['district']} ({r['share']:.0%} of Kannapolis): {r.get('name', 'vacant')}" for r in reps)
        + "; senators " + ", ".join(s["name"] for s in sens))
    write_json("federal.json", {"congress": congress, "district_congress": CONGRESS, "representatives": reps, "senators": sens,
                                "find": "https://www.house.gov/representatives/find-your-representative",
                                "generated": dt.date.today().isoformat()})


if __name__ == "__main__":
    main()
