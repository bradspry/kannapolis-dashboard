"""School district lines for the Schools tab's map: Kannapolis City, Cabarrus County and Rowan-Salisbury Schools, the
three districts that serve the city. Each boundary is the U.S. Census Bureau's (TIGERweb, Unified School Districts,
current vintage), which the Census Bureau keeps from the boundaries North Carolina reports. Trimmed to the country
around Kannapolis and simplified for the web; the city limits are the current ones (boundaries.geojson, Cabarrus
County GIS). Also works out how much of the city lies in each district, and how much of Kannapolis City Schools'
district lies outside the city."""
from __future__ import annotations

import json
import math
import urllib.parse
import urllib.request

from common import OUT, USER_AGENT, log, write_json

SERVICE = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/School/MapServer/0"
DISTRICTS = [  # id, Census GEOID, color (the district's own, as on its calendar and board widgets)
    ("kcs", "3702430", "#13914a"),
    ("ccs", "3700530", "#0f5e8c"),
    ("rss", "3704050", "#d9622b"),
]
MARGIN = 0.035  # degrees of country shown around the city limits (about 2 miles)


def get(url: str) -> dict:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def sqmi(geom) -> float:
    """Area in square miles, by a local equal-area-enough projection (latitude-corrected degrees)."""
    from shapely.ops import transform
    k = math.cos(math.radians(geom.centroid.y))
    return transform(lambda x, y: (x * k * 69.172, y * 68.703), geom).area


def rounded(geom, places: int = 5) -> dict:
    from shapely.geometry import mapping
    g = mapping(geom)
    r = lambda c: [round(c[0], places), round(c[1], places)]
    if g["type"] == "Polygon":
        return {"type": "Polygon", "coordinates": [[r(c) for c in ring] for ring in g["coordinates"]]}
    return {"type": "MultiPolygon", "coordinates": [[[r(c) for c in ring] for ring in poly] for poly in g["coordinates"]]}


def main() -> None:
    # shapely is imported here, not at the top: run_all imports every step, and only the data refresh installs it.
    from shapely.geometry import box, shape
    from shapely.ops import unary_union
    meta = get(f"{SERVICE}?f=json")
    vintage = meta.get("description", "").split(";")[-1].strip()  # "January 1, 2026 vintage"
    city = shape(next(f for f in json.loads((OUT / "boundaries.geojson").read_text())["features"]
                      if f["properties"]["year"] == "current")["geometry"]).buffer(0)
    x0, y0, x1, y1 = city.bounds
    frame = box(x0 - MARGIN, y0 - MARGIN, x1 + MARGIN, y1 + MARGIN)
    city_area = sqmi(city)
    out = []
    for slug, geoid, color in DISTRICTS:
        q = urllib.parse.urlencode({"where": f"GEOID='{geoid}'", "outFields": "GEOID,NAME,LOGRADE,HIGRADE", "outSR": 4326, "f": "geojson"})
        feats = get(f"{SERVICE}/query?{q}").get("features") or []
        if len(feats) != 1:
            raise RuntimeError(f"school districts: {geoid} returned {len(feats)} features")
        p, geom = feats[0]["properties"], shape(feats[0]["geometry"]).buffer(0)
        in_city = geom.intersection(city)
        out.append({
            "id": slug, "name": p["NAME"], "geoid": geoid, "color": color, "grades": f"{p['LOGRADE']}–{p['HIGRADE']}",
            "city_sqmi": round(sqmi(in_city), 1), "city_pct": round(100 * sqmi(in_city) / city_area),
            "outside_city_sqmi": round(sqmi(geom.difference(city)), 1) if slug == "kcs" else None,
            "geometry": rounded(geom.intersection(frame).simplify(0.0001, preserve_topology=True)),
        })
    covered = sqmi(unary_union([shape(d["geometry"]) for d in out]).intersection(city))
    if abs(covered - city_area) > 0.2:
        raise RuntimeError(f"school districts cover {covered:.1f} of the city's {city_area:.1f} square miles")
    log("school districts: " + ", ".join(f"{d['name']} {d['city_pct']}% of the city" for d in out))
    write_json("school_districts.json", {"source": SERVICE, "vintage": vintage, "city_sqmi": round(city_area, 1), "districts": out})


if __name__ == "__main__":
    main()
