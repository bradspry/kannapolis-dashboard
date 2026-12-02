"""District lines for the legislators windows' map: the NC House and Senate districts that include part of Kannapolis
(the members in legislators.json), and the Cabarrus and Rowan county lines, from the U.S. Census Bureau's TIGERweb
(State Legislative Districts for the same plan legislators.json uses, and Counties). Whole districts, simplified for
the web, so the map shows where each one goes beyond the city. Runs after the legislators step; the city limits come
from boundaries.geojson."""
from __future__ import annotations

import json
import urllib.parse
import urllib.request

from common import OUT, USER_AGENT, log, write_json

LEG = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Legislative/MapServer"
CTY = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer"
COUNTIES = {"Cabarrus": "37025", "Rowan": "37159"}
# One color per district, in the order the districts are listed (House, then Senate); each also carries its name.
COLORS = ["#2f6fb0", "#c2562f", "#3a8f5c", "#8a5fb8", "#b8862f", "#3f8f99"]


def get(url: str) -> dict:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=60) as r:
        return json.loads(r.read())


def layer(service: str, name: str) -> int:
    ids = [l["id"] for l in get(f"{service}?f=json")["layers"] if l["name"] == name]
    if not ids:
        raise RuntimeError(f"legislative map: TIGERweb has no layer named {name!r}")
    return ids[0]


def query(service: str, lid: int, where: str, fields: str) -> list[dict]:
    q = urllib.parse.urlencode({"where": where, "outFields": fields, "outSR": 4326, "f": "geojson",
                                "maxAllowableOffset": 0.0001, "geometryPrecision": 5})
    return get(f"{service}/{lid}/query?{q}").get("features") or []


def main() -> None:
    L = json.loads((OUT / "legislators.json").read_text())
    plan, members = L["plan"], sorted(L["members"].values(), key=lambda m: (m["chamber"] != "House", m["district"]))
    out, i = [], 0
    for chamber, kind in (("House", "Lower"), ("Senate", "Upper")):
        field = "SLDL" if kind == "Lower" else "SLDU"
        ms = [m for m in members if m["chamber"] == chamber]
        if not ms:
            continue
        lid = layer(LEG, f"{plan} State Legislative Districts - {kind}")
        feats = query(LEG, lid, f"STATE='37' AND {field} IN ({','.join(repr(f'{m['district']:03d}') for m in ms)})", f"{field},NAME")
        by = {int(f["properties"][field]): f for f in feats}
        for m in ms:
            f = by.get(m["district"])
            if not f:
                raise RuntimeError(f"legislative map: no {plan} {chamber} District {m['district']} in TIGERweb")
            out.append({"chamber": chamber, "district": m["district"], "member": m["id"], "color": COLORS[i % len(COLORS)], "geometry": f["geometry"]})
            i += 1
    lid = layer(CTY, "Counties")
    counties = [{"name": n, "geometry": f["geometry"]} for n, g in COUNTIES.items()
                for f in query(CTY, lid, f"GEOID='{g}'", "GEOID,NAME")]
    if len(counties) != len(COUNTIES):
        raise RuntimeError(f"legislative map: found {len(counties)} of {len(COUNTIES)} counties")
    log("legislative map: " + ", ".join(f"{d['chamber']} {d['district']}" for d in out) + f" ({plan} plan); counties {', '.join(COUNTIES)}")
    write_json("legislative_map.json", {"plan": plan, "source": f"{LEG}/{layer(LEG, f'{plan} State Legislative Districts - Lower')}",
                                        "counties_source": f"{CTY}/{lid}", "districts": out, "counties": counties})


if __name__ == "__main__":
    main()
