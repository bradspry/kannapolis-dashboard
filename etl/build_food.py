"""Food Resources (City tab, Community): food pantries, meals and food programs for people in need, from the Food tab of
Cabarrus County's Resource Hub (resourcehub.cabarruscounty.us/#food, kept by Cabarrus County DSS). The hub's page
loads its listings with a script, so etl/food_hub.mjs reads it the way a visitor sees it: headless Chrome opens the
page and reads its table, page by page. Read daily.

Each resource keeps the hub's own words (name, categories, details, locations with hours, contacts, websites), sorted:
  kannapolis  a location in Kannapolis
  serves      located in a nearby town, but the hub's own words say it serves Kannapolis ("serving Cabarrus County and
              Kannapolis")
  programs    no street address: phone lines, programs and maps (food stamps help, summer meals for kids)
The widget is about Kannapolis (Brad, Dec. 1, 2026: "focus sources on kannapolis"), so other places in nearby towns
are left out (the hub lists them all). If the page can't be read, the last copy is kept. The hub's
own disclaimer rides along.

Map points (Kannapolis, and the nearby places that serve it): Cabarrus County GIS's address points (OpenData/Addresses: the county's own point
for each address) first, else the U.S. Census Bureau geocoder, kept only when its match has the same house number and
street. Intersections and unmatched addresses stay off the map. Looked up once and kept in food_geo.json (an
address that didn't match is tried again after 30 days)."""
from __future__ import annotations

import datetime as dt
import json
import re
import subprocess
import time
import urllib.parse
import urllib.request
from pathlib import Path

from common import OUT, USER_AGENT, log, write_json
from share_cards import chrome

HUB = "https://resourcehub.cabarruscounty.us/#food"
DISCLAIMER = ("Cabarrus County and Cabarrus County DSS are not responsible for the accuracy of community resource information. "
              "While efforts are made to keep information current, it may change daily.")
NEARBY = ["Concord", "Harrisburg", "Midland", "Mt Pleasant", "Mt. Pleasant", "Mount Pleasant", "China Grove", "Landis", "Salisbury", "Mooresville"]


def town(address: str) -> str | None:
    if re.search(r"\bKannapolis\b|\b2808[13]\b", address, re.I):
        return "Kannapolis"
    return next((t.replace("Mt Pleasant", "Mt. Pleasant").replace("Mount Pleasant", "Mt. Pleasant") for t in NEARBY if re.search(rf"\b{re.escape(t)}\b", address, re.I)), None)


COUNTY = "https://location.cabarruscounty.us/arcgisservices/rest/services/OpenData/Addresses/MapServer/0/query"
CENSUS = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress"
TYPES = {"st", "street", "rd", "road", "ave", "avenue", "blvd", "boulevard", "dr", "drive", "ln", "lane", "pkwy", "parkway", "hwy", "highway", "ct", "cir", "way", "pl", "trl"}
DIRS = {"n", "s", "e", "w", "ne", "nw", "se", "sw", "north", "south", "east", "west"}


def get_json(url: str) -> dict:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as r:
        return json.loads(r.read())


def street_parts(address: str) -> tuple[str, list[str], str | None] | None:
    """'1303 South Cannon Blvd. Kannapolis' -> ('1303', ['CANNON'], 'KANNAPOLIS'): the house number, the street's own
    name words (no direction, no type), and the town if it names one we know."""
    m = re.search(r"\b(\d+)\s+([^,#]+?)(?:\s+(?:#|suite|ste)\b[^,]*)?(?:,|\s+(?=(?:Kannapolis|Concord|Harrisburg|Midland|Mt\.? Pleasant|China Grove|Salisbury|Mooresville)\b)|$)", address, re.I)
    if not m:
        return None
    words = [w.strip(".").lower() for w in m.group(2).split()]
    while words and words[0] in DIRS:
        words = words[1:]
    while len(words) > 1 and words[-1] in DIRS:
        words = words[:-1]
    if len(words) > 1 and words[-1] in TYPES:  # one type word ("Lane St": the street is Lane)
        words = words[:-1]
    while len(words) > 1 and words[-1] in DIRS:
        words = words[:-1]
    if not words:
        return None
    return m.group(1), [w.upper() for w in words], (town(address) or "").upper() or None


# Typos in the hub's addresses, corrected for the map only (the listing keeps the hub's words).
ADDRESS_FIXES = {
    "2532 Ln St": "2532 Lane St",  # Brad, Dec. 1, 2026: "2532 Ln St is Lane Street, Kannapolis"
}


def locate(address: str) -> dict | None:
    """[lon, lat] for an address: Cabarrus County's address point, else a Census match with the same number and street."""
    for bad, good in ADDRESS_FIXES.items():
        address = address.replace(bad, good)
    parts = street_parts(address)
    if not parts:
        return None
    num, name, place = parts
    q = urllib.parse.urlencode({"where": f"addressnum={int(num)} AND road_name LIKE '{name[0].replace(chr(39), '')}%'", "outFields": "FullStreetName,City",
                                "outSR": 4326, "returnGeometry": "true", "f": "json"})
    err = False
    try:
        feats = get_json(f"{COUNTY}?{q}").get("features") or []
    except Exception:  # noqa: BLE001
        feats, err = [], True
    feats = [f for f in feats if all(w in (f["attributes"]["FullStreetName"] or "").upper() for w in name[:2])
             and (not place or (f["attributes"]["City"] or "").upper() == place or place == "MT. PLEASANT")]
    if len(feats) >= 1 and len({(round(f["geometry"]["x"], 4), round(f["geometry"]["y"], 4)) for f in feats}) == 1:
        g = feats[0]["geometry"]
        return {"lon": round(g["x"], 6), "lat": round(g["y"], 6), "via": "Cabarrus County GIS"}
    a = address[re.search(r"\d", address).start():]
    if not re.search(r"\b(NC|North Carolina)\b", a):
        a += ", NC"
    try:
        ms = get_json(f"{CENSUS}?{urllib.parse.urlencode({'address': a, 'benchmark': 'Public_AR_Current', 'format': 'json'})}")["result"]["addressMatches"]
    except Exception:  # noqa: BLE001
        ms, err = [], True
    for m in ms:  # the Census geocoder can "match" another street (416 Martin Luther King Jr Ave -> 416 Kingfield Dr): check
        if m["matchedAddress"].split()[0] == num and all(w in m["matchedAddress"].upper() for w in name[:2]):
            return {"lon": round(m["coordinates"]["x"], 6), "lat": round(m["coordinates"]["y"], 6), "via": "U.S. Census geocoder"}
    return {"error": True} if err else None  # a lookup that couldn't be made isn't "no match"


def geocode(groups: dict) -> None:
    """Puts lon/lat on each Kannapolis and nearby location (from the cache, or looked up)."""
    path = OUT / "food_geo.json"
    cache = {k: v for k, v in (json.loads(path.read_text()) if path.exists() else {}).items() if isinstance(v, dict)}  # not write_json's "generated"
    today, looked = dt.date.today(), 0
    for g in ("kannapolis", "serves"):
        for r in groups[g]:
            for loc in r["locations"]:
                c = cache.get(loc["address"])
                if c is None or (c.get("none") and (today - dt.date.fromisoformat(c["tried"])).days >= 30):
                    found = locate(loc["address"])
                    if found and found.get("error"):  # not cached as "none", so the next run asks again
                        log(f"food: couldn't look up {loc['address']}; trying again next run")
                        c = c or {"none": True}
                    else:
                        c = cache[loc["address"]] = found or {"none": True, "tried": today.isoformat()}
                    looked += 1
                    time.sleep(0.3)
                if not c.get("none"):
                    loc.update(lon=c["lon"], lat=c["lat"])
    placed = sum(1 for g in ("kannapolis", "serves") for r in groups[g] for l in r["locations"] if "lat" in l)
    total = sum(len(r["locations"]) for g in ("kannapolis", "serves") for r in groups[g])
    log(f"food: map points for {placed} of {total} locations ({looked} looked up)")
    write_json("food_geo.json", dict(sorted(cache.items())))


def main() -> None:
    exe = chrome()
    if not exe:
        log("food: no Chrome; keeping the last food.json")
        return
    try:
        raw = subprocess.run(["node", str(Path(__file__).with_name("food_hub.mjs")), exe], capture_output=True, text=True, timeout=240, check=True).stdout
        page = json.loads(raw)
    except Exception as e:  # noqa: BLE001 - the page changed or didn't load: keep yesterday's
        log(f"food: couldn't read the Resource Hub ({type(e).__name__}: {str(e)[:200]}); keeping the last food.json")
        return
    m = re.search(r"of (\d+)", page.get("footer") or "")
    if not page["resources"] or (m and int(m.group(1)) != len(page["resources"])):
        log(f"food: read {len(page['resources'])} resources but the hub says {page.get('footer')!r}; keeping the last food.json")
        return
    groups = {"kannapolis": [], "serves": [], "programs": []}
    for r in page["resources"]:
        for loc in r["locations"]:
            if loc.get("label") and re.match(r"\d", loc["label"]) and not re.match(r"\d", loc["address"]):  # the hub's entry has them swapped
                loc["label"], loc["address"] = loc["address"], loc["label"]
            loc["town"] = town(loc["address"])
        towns = {l["town"] for l in r["locations"]}
        if "Kannapolis" in towns:
            groups["kannapolis"].append(r)
        elif towns - {None}:
            if re.search(r"\bserv\w*\b[^.]*\bKannapolis\b", r["details"], re.I):
                groups["serves"].append(r)
        elif not r["locations"] or all(not re.search(r"\d", l["address"]) for l in r["locations"]):
            groups["programs"].append(r)  # no street address: a program, phone line or map
    geocode(groups)
    kept = sum(len(v) for v in groups.values())
    log(f"food: {len(page['resources'])} resources on the hub; Kannapolis {len(groups['kannapolis'])}, serving Kannapolis from nearby "
        f"{len(groups['serves'])}, programs {len(groups['programs'])}; {len(page['resources']) - kept} elsewhere left out")
    write_json("food.json", {"source": HUB, "disclaimer": DISCLAIMER, "total": len(page["resources"]), **groups,
                             "apply": "https://epass.nc.gov/", "logo": "photos/local/jobs/cabarrus.png",  # the county's, also on its jobs widget
                             "read": dt.date.today().isoformat()})


if __name__ == "__main__":
    main()
