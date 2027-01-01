"""The map under KTV's Doppler radar (channel 14, Local Weather): county and state lines and town names around
Kannapolis, from the Census Bureau's TIGERweb (public domain), drawn ready to use as SVG paths in a box the same shape
as the radar picture. Run by hand (county lines don't move); it writes data/manual/ktv_radar_map.json.

  python3 etl/ktv_radar_map.py
"""
from __future__ import annotations

import json
import urllib.parse
import urllib.request
from pathlib import Path

from common import USER_AGENT

# The radar's box, in degrees (west, south, east, north): Kannapolis in the middle, about 160 by 90 miles. KTV asks
# NOAA for the radar in this same box (EPSG:4326), so the picture and these lines line up.
BBOX = (-82.06, 34.84, -79.18, 36.14)
W, H = 1000, 555  # the drawing's size; the same shape as the box at Kannapolis' latitude
TW = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb"
TOWNS = ["Kannapolis", "Charlotte", "Salisbury", "Statesville", "Mooresville", "Albemarle", "Monroe",
         "Gastonia", "Hickory", "Lexington"]
OUT = Path(__file__).resolve().parent.parent / "data" / "manual" / "ktv_radar_map.json"


def query(url: str, **params) -> dict:
    q = {"f": "geojson", "outSR": "4326", "returnGeometry": "true", **params}
    req = urllib.request.Request(f"{url}/query?{urllib.parse.urlencode(q)}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def xy(lon: float, lat: float) -> tuple[float, float]:
    w, s, e, n = BBOX
    return (lon - w) / (e - w) * W, (n - lat) / (n - s) * H


def path(features: list[dict]) -> str:
    out = []
    for f in features:
        g = f["geometry"]
        polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
        for poly in polys:
            for ring in poly:
                pts = [xy(*p[:2]) for p in ring]
                out.append("M" + "L".join(f"{x:.0f},{y:.0f}" for x, y in pts) + "Z")
    return "".join(out)


def main() -> None:
    env = {"geometry": ",".join(map(str, BBOX)), "geometryType": "esriGeometryEnvelope", "inSR": "4326",
           "spatialRel": "esriSpatialRelIntersects", "maxAllowableOffset": "0.004"}
    counties = query(f"{TW}/State_County/MapServer/1", outFields="NAME", **env)["features"]
    states = query(f"{TW}/State_County/MapServer/0", outFields="NAME", **env)["features"]
    names = ",".join(f"'{t}'" for t in TOWNS)
    places = query(f"{TW}/Places_CouSub_ConCity_SubMCD/MapServer/4", where=f"STATE='37' AND BASENAME IN ({names})",
                   outFields="BASENAME,INTPTLAT,INTPTLON", returnGeometry="false")["features"]
    towns = []
    for p in places:
        a = p["properties"]
        x, y = xy(float(a["INTPTLON"]), float(a["INTPTLAT"]))
        towns.append({"name": a["BASENAME"], "x": round(x), "y": round(y)})
    towns.sort(key=lambda t: TOWNS.index(t["name"]))
    OUT.write_text(json.dumps({
        "_source": "Census Bureau TIGERweb (State_County layers 0 and 1; Incorporated Places layer 4, interior points), "
                   "public domain; made by etl/ktv_radar_map.py",
        "bbox": BBOX, "w": W, "h": H, "counties": path(counties), "states": path(states), "towns": towns,
    }, separators=(",", ":")) + "\n")
    print(f"wrote {OUT.name}: {len(counties)} counties, {len(states)} states, {len(towns)} towns, {OUT.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
