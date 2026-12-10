"""What's being built in Kannapolis, and the City's 2027 street resurfacing (Brad, Dec. 9, 2026).

Development projects: the City Planning Department's development layer, the data behind its "2026 Development in
Kannapolis" story map (storymaps.arcgis.com/stories/0f9c148eae464255a9953cafcfb0c773, linked from the Planning page):
each project's name, address, status, kind, what it adds (the story map's own label, such as "805 Residential Units",
and the unit and square-foot counts) and its rezoning case, with a point at the middle of its outline for the map.
The City's map server (maps.kannapolisnc.gov) asks automated readers to stay out of /arcgis/ in its robots.txt; Brad
made an exception for this one layer (Dec. 9, 2026), as for the weekly job boards: it's read once a week (the Monday
run), with the dashboard's own User-Agent, in one request. Internal notes (the Comments field and the like) are left out.

2027 resurfacing: the City's "Resurfacing2027" layer on ArcGIS Online (the story map's second map), public: the street
segments to be repaved, grouped by street, with their lines for the Streets widget's map. One request.

If either can't be read, the last copy is kept.
"""
from __future__ import annotations

import datetime as dt
import json
import re
import urllib.parse
import urllib.request

from common import OUT, USER_AGENT, log, write_json

STORY = "https://storymaps.arcgis.com/stories/0f9c148eae464255a9953cafcfb0c773"
DEV_LAYER = "https://maps.kannapolisnc.gov/arcgis/rest/services/Planning/Developments/FeatureServer/23"
RESURFACE_LAYER = "https://services6.arcgis.com/U9SsvkRoA6RuruHj/arcgis/rest/services/Resurfacing2027/FeatureServer/31"
DEV_FIELDS = ["ProjectNam", "MainAddress", "Status", "DevelopTyp", "LegendDevType", "StoryMap", "total_unit", "SingFam",
              "townhomes", "multifam", "com_sqft", "SelfStorageUnits", "ReZoningCase", "DateFinished", "last_edited_date"]
STATUS = {"under construction": "Under construction", "almost complete": "Under construction", "complete": "Complete",
          "completed": "Complete", "proposed": "Proposed", "in review": "In review", "approved": "Approved"}


def query(layer: str, fields: list[str] | str, geometry: bool) -> dict:
    params = {"where": "1=1", "outFields": fields if isinstance(fields, str) else ",".join(fields), "returnGeometry": str(geometry).lower(),
              "outSR": 4326, "geometryPrecision": 5, "f": "json"}
    req = urllib.request.Request(f"{layer}/query?{urllib.parse.urlencode(params)}", headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.loads(r.read())
    if "error" in data:
        raise RuntimeError(data["error"].get("message", "error"))
    return data


def num(v) -> int | None:
    try:
        n = int(float(str(v).replace(",", "")))
        return n if n > 0 else None
    except (TypeError, ValueError):
        return None


def clean(s) -> str | None:
    s = re.sub(r"\s+", " ", str(s or "")).strip()
    return None if s.lower() in ("", "n/a", "na", "<null>", "none", "0") else s


def tidy(adds: str | None) -> str | None:
    """The story map's label for what a project adds, in one consistent style (Brad, Dec. 9, 2026): "348 Residential
    Units" -> "348 Homes", "605,000 Commercial Sqft" -> "605,000 Sq Ft of Commercial Space", "18,000SF" -> "18,000 Sq Ft".
    Formatting only: no number or fact changes; project names are left as the City lists them."""
    if not adds:
        return None
    a = re.sub(r"\s*\(proposed\)\s*$", "", adds, flags=re.I)  # the status already says so
    m = re.fullmatch(r"([\d,]+) Residential Units?", a, re.I)
    if m:
        return f"{m.group(1)} Home{'' if m.group(1) == '1' else 's'}"
    m = re.fullmatch(r"([\d,]+) Commercial Sq\.? ?ft", a, re.I)
    if m:
        return f"{m.group(1)} Sq Ft of Commercial Space"
    a = re.sub(r"(\d)\s*(?:SF|sq\.? ?ft)\b", r"\1 Sq Ft", a, flags=re.I)
    a = re.sub(r"\bSingle Family Houses\b", "Single-Family Homes", a)
    return " ".join(w if w.lower() in ("and", "of", "or") else w[:1].upper() + w[1:] for w in a.split())


def middle(geom: dict) -> list[float] | None:
    """The middle of a project's outline (the average of its outer ring's corners): good enough for a dot."""
    rings = geom.get("rings") or []
    if not rings:
        return None
    ring = max(rings, key=len)
    xs, ys = [p[0] for p in ring], [p[1] for p in ring]
    return [round(sum(xs) / len(xs), 5), round(sum(ys) / len(ys), 5)]


def developments() -> dict:
    data = query(DEV_LAYER, DEV_FIELDS, True)
    out, edited = [], 0
    for f in data.get("features", []):
        a = f.get("attributes", {})
        name = clean(a.get("ProjectNam"))
        if not name:
            continue
        status = STATUS.get((clean(a.get("Status")) or "").lower(), clean(a.get("Status")))
        done = a.get("DateFinished")
        edited = max(edited, a.get("last_edited_date") or 0)
        out.append({
            "name": name, "address": clean(a.get("MainAddress")), "status": status,
            "kind": clean(a.get("LegendDevType")), "type": clean(a.get("DevelopTyp")), "adds": tidy(clean(a.get("StoryMap"))),
            "units": num(a.get("total_unit")), "single_family": num(a.get("SingFam")), "townhomes": num(a.get("townhomes")),
            "apartments": num(a.get("multifam")), "sqft": num(a.get("com_sqft")), "storage_units": num(a.get("SelfStorageUnits")),
            "rezoning": clean(a.get("ReZoningCase")),
            "finished": dt.datetime.fromtimestamp(done / 1000, dt.timezone.utc).date().isoformat() if done else None,
            "at": middle(f.get("geometry") or {}),
        })
    order = {"Proposed": 0, "In review": 1, "Approved": 2, "Under construction": 3, "Complete": 4}
    out.sort(key=lambda p: (order.get(p["status"], 5), p["name"].lower()))
    updated = dt.datetime.fromtimestamp(edited / 1000, dt.timezone.utc).date().isoformat() if edited else None
    log(f"development: {len(out)} projects ({sum(p['status'] == 'Under construction' for p in out)} under construction, "
        f"{sum(p['status'] in ('Proposed', 'In review', 'Approved') for p in out)} proposed, in review or approved); last edited {updated}")
    return {"projects": out, "updated": updated}


def resurfacing() -> dict:
    data = query(RESURFACE_LAYER, "street,priority", True)
    streets: dict[str, dict] = {}
    for f in data.get("features", []):
        name = clean((f.get("attributes") or {}).get("street"))
        if not name:
            continue
        s = streets.setdefault(name, {"name": name.title().replace(" Rd", " Rd").replace("'S", "'s"), "segments": 0, "lines": []})
        s["segments"] += 1
        for path in (f.get("geometry") or {}).get("paths", []):
            s["lines"].append([[round(x, 5), round(y, 5)] for x, y in path])
    out = sorted(streets.values(), key=lambda s: s["name"])
    log(f"development: 2027 resurfacing, {sum(s['segments'] for s in out)} segments on {len(out)} streets")
    return {"year": 2027, "streets": out}


def main() -> None:
    prev = OUT / "development.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    try:
        dev = developments()
    except Exception as e:  # noqa: BLE001
        log(f"development: couldn't read the City's development layer ({e}); keeping the last copy")
        dev = {k: old.get(k) for k in ("projects", "updated")}
    try:
        res = resurfacing()
    except Exception as e:  # noqa: BLE001
        log(f"development: couldn't read the 2027 resurfacing layer ({e}); keeping the last copy")
        res = old.get("resurfacing")
    write_json("development.json", {**dev, "resurfacing": res, "story": STORY,
                                    "sources": {"developments": DEV_LAYER, "resurfacing": RESURFACE_LAYER}})


if __name__ == "__main__":
    main()
