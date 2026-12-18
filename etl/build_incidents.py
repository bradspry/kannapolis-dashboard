"""Traffic incidents, closures and roadwork in and around Kannapolis, from NCDOT's DriveNC events API
(https://www.drivenc.gov/developers/doc). Needs a free DriveNC developer key: DRIVENC_API_KEY in .env, or a
GitHub Actions secret. The key is a query parameter, so it never goes in a log line or the output.

The feed is statewide; this keeps events inside a box around the city limits (the same box as kannapolis-spider:
I-85 from Kannapolis Pkwy, exit 54, to Old Beatty Ford Rd, exit 65, and the Rowan County side of the city), plus
any that name Kannapolis. Incidents change by the minute: the Deploy workflow runs this step on every build
(about every half hour while timer/refresh_timer.py runs; GitHub's own schedule alone is hours apart).

Also from DriveNC (four more calls a run; the API allows ten a minute), each keeping its last copy if a call fails:
- NCDOT's traffic cameras in the same box.
- The overhead electronic message signs on I-85 from about mile 51 to 70 (a slightly bigger box: the signs a driver
  passes on the way into Kannapolis), with what each says right now.
- Winter road conditions for Cabarrus and Rowan (NCDOT fills these in during snow and ice; "No Report" otherwise).
- The I-85 rest areas at mile 59, both directions: parking, facilities, status (a closure shows here).
Each camera's view URL is its current frame, a JPEG DriveNC refreshes about once a minute; the site shows that
frame straight from DriveNC (nothing copied here) and links to DriveNC's camera page for the live video."""
from __future__ import annotations

import datetime as dt
import json
import os
import urllib.parse
import urllib.request

from common import OUT, USER_AGENT, log, write_json

URL = "https://www.drivenc.gov/api/v2/get/event"
CAMERAS_URL = "https://www.drivenc.gov/api/v2/get/cameras"
SIGNS_URL = "https://www.drivenc.gov/api/v2/get/messagesigns"
CONDITIONS_URL = "https://www.drivenc.gov/api/v2/get/roadconditions"
REST_URL = "https://www.drivenc.gov/api/v2/get/restareas"
SIGN_BOX = (35.39, 35.60, -80.72, -80.50)  # I-85 about mile 51 to 70
COUNTIES = ("Cabarrus", "Rowan")
CAMERAS_PAGE = "https://www.drivenc.gov/cctv"  # DriveNC's camera list, with live video
# Places in NCDOT's camera names ("CCTV09-I85-66S_PINERIDGE"), written out; a new one shows as mile marker only
CAMERA_PLACES = {"OLDBEATTYFORD": "Old Beatty Ford", "PINERIDGE": "Pine Ridge"}
# I-85's exits from Concord Mills to Salisbury: (mile, exit, road), from Wikipedia's exit list for Interstate 85 in
# North Carolina (https://en.wikipedia.org/wiki/Interstate_85_in_North_Carolina#Exit_list), read Dec. 17, 2026.
# Each camera and sign is named for the nearest one.
EXITS = [(49.0, "49", "Bruton Smith Blvd"), (51.8, "52", "Poplar Tent Rd"), (53.6, "54", "Kannapolis Pkwy / George W. Liles Pkwy"),
         (55.0, "55", "NC 73"), (58.0, "58", "US 29 / US 601"), (59.9, "60", "Dale Earnhardt Blvd / Copperfield Blvd"),
         (62.5, "63", "Lane St"), (65.0, "65", "Old Beatty Ford Rd"), (68.0, "68", "NC 152"), (70.4, "70", "Webb Rd"),
         (71.5, "71", "Peeler Rd"), (72.3, "72", "Peach Orchard Rd")]


def nearest_exit(mile: str) -> dict | None:
    """{"exit": "55", "road": "NC 73", "off": 0.15} for a mile marker within 1.5 miles of an exit."""
    try:
        m = float(mile)
    except (TypeError, ValueError):
        return None
    at, n, road = min(EXITS, key=lambda e: abs(e[0] - m))
    return {"exit": n, "road": road, "off": round(abs(at - m), 2)} if abs(at - m) <= 1.5 else None
BBOX = (35.415, 35.570, -80.720, -80.540)  # lat_min, lat_max, lon_min, lon_max (kannapolis-spider's)
EASTERN = dt.timezone(dt.timedelta(hours=-5))  # labels only; the site shows times in the viewer's zone


def decode_polyline(enc: str, most: int = 200) -> list:
    """DriveNC's EncodedPolyline / DetourPolyline (Google's encoding, 5 decimals) as [[lon, lat], ...]: the stretch of
    road an event covers. Long ones are thinned to about `most` points, keeping both ends; one point isn't a line."""
    pts, i, lat, lon = [], 0, 0, 0
    try:
        while i < len(enc):
            for which in (0, 1):
                shift = result = 0
                while True:
                    b = ord(enc[i]) - 63
                    i += 1
                    result |= (b & 0x1F) << shift
                    shift += 5
                    if b < 0x20:
                        break
                delta = ~(result >> 1) if result & 1 else result >> 1
                if which == 0:
                    lat += delta
                else:
                    lon += delta
            pts.append([round(lon / 1e5, 5), round(lat / 1e5, 5)])
    except IndexError:  # a cut-off string: what decoded so far
        pass
    if len(pts) > most:
        step = -(-len(pts) // most)
        pts = pts[::step] + ([pts[-1]] if (len(pts) - 1) % step else [])
    return pts if len(pts) > 1 else []


def in_area(ev: dict) -> bool:
    lat, lon = ev.get("Latitude"), ev.get("Longitude")
    if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
        if BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lon <= BBOX[3]:
            return True
    return "kannapolis" in (ev.get("Description") or "").lower()


def iso(ts) -> str | None:
    try:
        return dt.datetime.fromtimestamp(int(ts), tz=dt.timezone.utc).isoformat(timespec="minutes") if ts else None
    except (TypeError, ValueError, OSError):
        return None


def kind(ev: dict) -> str:
    """incident / closure / roadwork: a closure caused by a crash counts as an incident."""
    t, orig = ev.get("EventType") or "", ev.get("OriginalEventType") or ""
    if t == "accidentsAndIncidents" or orig == "accidentsAndIncidents":
        return "incident"
    return "closure" if t == "closures" else "roadwork"


def fetch(key: str, url: str = URL) -> list:
    url = f"{url}?{urllib.parse.urlencode({'key': key, 'format': 'json'})}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = json.loads(r.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:  # the message never includes the URL (and so the key)
        raise RuntimeError(f"DriveNC answered HTTP {e.code}") from None
    except Exception as e:
        raise RuntimeError(f"DriveNC request failed ({type(e).__name__})") from None
    if isinstance(data, dict):
        raise RuntimeError(f"DriveNC error: {str(data.get('Message') or data)[:120]}")
    if not isinstance(data, list):
        raise RuntimeError("DriveNC: unexpected response")
    return data


def camera_label(location: str) -> tuple[str, str]:
    """"CCTV09-I85-65N_OLDBEATTYFORD" → ("65", "Old Beatty Ford"); ("", "") if it doesn't parse."""
    import re
    m = re.search(r"-(\d+(?:\.\d+)?)[NSEWIOM]?(?:_([A-Z0-9]+))?$", location or "")
    return (m.group(1), CAMERA_PLACES.get(m.group(2) or "", "")) if m else ("", "")


def last(field: str, empty):
    """The previous run's copy of one part of incidents.json (when a DriveNC call fails)."""
    try:
        return json.loads((OUT / "incidents.json").read_text()).get(field, empty)
    except (OSError, ValueError):
        return empty


def get_or_last(key: str, url: str, field: str, what: str, empty):
    try:
        return fetch(key, url), None
    except RuntimeError as e:
        log(f"incidents: couldn't read DriveNC {what} ({e}); keeping the last copy")
        return None, last(field, empty)


def inside(box, lat, lon) -> bool:
    return isinstance(lat, (int, float)) and isinstance(lon, (int, float)) and box[0] <= lat <= box[1] and box[2] <= lon <= box[3]


def cameras(key: str) -> list:
    """Working DriveNC cameras inside BBOX, north to south along I-85."""
    data, kept = get_or_last(key, CAMERAS_URL, "cameras", "cameras", [])
    if data is None:
        return kept
    out = []
    for c in data:
        lat, lon = c.get("Latitude"), c.get("Longitude")
        if not inside(BBOX, lat, lon):
            continue
        for v in c.get("Views") or []:
            img = v.get("Url") or ""
            if v.get("Status") != "Enabled" or not img.startswith("https://www.drivenc.gov/"):
                continue
            mile, near = camera_label(c.get("Location") or "")
            out.append({"id": v.get("Id"), "road": (c.get("Roadway") or "").strip(), "direction": (c.get("Direction") or "").strip(),
                        "mile": mile, "near": near, "exit": nearest_exit(mile), "lat": lat, "lon": lon, "img": img})
    out.sort(key=lambda c: -float(c["mile"] or 0))  # north to south: camera 1 is the northernmost (Brad, Dec. 17, 2026)
    return out


def signs(key: str) -> list:
    """Overhead message signs on I-85 around Kannapolis, south to north, with what each shows now: a list of phases
    (a sign flips between them), each a list of lines. A blank sign has no phases."""
    data, kept = get_or_last(key, SIGNS_URL, "signs", "message signs", [])
    if data is None:
        return kept
    out = []
    for m in data:
        lat, lon = m.get("Latitude"), m.get("Longitude")
        if not inside(SIGN_BOX, lat, lon) or (m.get("Roadway") or "").strip() != "I-85":
            continue
        mile, _ = camera_label(m.get("Name") or "")
        phases = [[ln.strip() for ln in str(x).split("\n")] for x in (m.get("Messages") or []) if x and x != "NO_MESSAGE"]
        name = m.get("Name") or ""
        direction = (m.get("DirectionOfTravel") or "").strip()
        if direction in ("", "Unknown"):  # the name says it: "DMS10-I85-54.7S"
            direction = {"N": "Northbound", "S": "Southbound"}.get(name[-1:], "")
        out.append({"id": m.get("Id"), "road": "I-85", "direction": direction, "mile": mile, "exit": nearest_exit(mile), "lat": lat, "lon": lon,
                    "phases": [[ln for ln in ph if ln] for ph in phases if any(ph)], "updated": iso(m.get("LastUpdated"))})
    out.sort(key=lambda m: float(m["mile"] or 0))
    return out


def conditions(key: str) -> list:
    """NCDOT's winter road conditions for Cabarrus and Rowan."""
    data, kept = get_or_last(key, CONDITIONS_URL, "conditions", "road conditions", [])
    if data is None:
        return kept
    out = []
    for c in data:
        if (c.get("County") or c.get("AreaName")) in COUNTIES:
            out.append({"county": c.get("County") or c.get("AreaName"), "overall": c.get("Overall for Public Display") or "",
                        "interstates": c.get("Interstates") or "", "routes": c.get("US/NC Routes") or "",
                        "secondary": c.get("Secondary Roads") or "", "updated": iso(c.get("LastUpdated"))})
    out.sort(key=lambda c: COUNTIES.index(c["county"]))
    return out


def rest_areas(key: str) -> list:
    """The I-85 rest areas inside BBOX (mile 59, both directions)."""
    data, kept = get_or_last(key, REST_URL, "rest_areas", "rest areas", [])
    if data is None:
        return kept
    out = []
    for r in data:
        if not inside(BBOX, r.get("Latitude"), r.get("Longitude")):
            continue
        num = lambda k: int(r[k]) if str(r.get(k) or "").isdigit() else None
        out.append({"id": r.get("Id"), "name": (r.get("Name") or "").strip(), "where": (r.get("Description") or "").strip(),
                    "status": (r.get("Status") or "").strip(), "phone": (r.get("Phone") or "").strip(),
                    "cars": num("CarParking"), "trailers": num("CarTrailerParking"), "trucks": num("TruckParking"),
                    "amenities": [a.strip() for a in (r.get("Accommodations") or "").split(",") if a.strip()],
                    "info": (r.get("Information") or "").strip(), "more": (r.get("AdditionalInformation") or "").strip(),
                    "img": (r.get("Image") or "").replace(" ", "%20"), "lat": r.get("Latitude"), "lon": r.get("Longitude")})
    out.sort(key=lambda r: r["name"])
    return out


def main() -> None:
    key = os.environ.get("DRIVENC_API_KEY", "").strip()
    if not key:
        log("incidents: DRIVENC_API_KEY not set; keeping the last incidents.json")
        return
    try:
        events = fetch(key)
    except RuntimeError as e:  # an outage or a bad key: the widget marks a copy more than 2 hours old as stale
        log(f"incidents: couldn't read DriveNC ({e}); keeping the last incidents.json")
        return
    rank = {"incident": 0, "closure": 1, "roadwork": 2}
    out = []
    for ev in filter(in_area, events):
        out.append({
            "id": ev.get("ID"),
            "kind": kind(ev),
            "subtype": (ev.get("EventSubType") or "").strip(),
            "road": (ev.get("RoadwayName") or "").strip(),
            "direction": (ev.get("DirectionOfTravel") or "").strip(),
            "description": " ".join((ev.get("Description") or "").split()),
            "lanes": (ev.get("LanesAffected") or "").strip(),
            "full_closure": bool(ev.get("IsFullClosure")),
            "severity": (ev.get("Severity") or "").strip(),
            "county": (ev.get("County") or "").strip(),
            "start": iso(ev.get("StartDate")),
            "end": iso(ev.get("PlannedEndDate")),
            "updated": iso(ev.get("LastUpdated")),
            "lat": ev.get("Latitude"), "lon": ev.get("Longitude"),
            "line": decode_polyline(ev.get("EncodedPolyline") or ""),   # the stretch it covers, lit on the map
            "detour": decode_polyline(ev.get("DetourPolyline") or ""),
            "detour_how": [" ".join(str(x).split()) for x in (ev.get("DetourInstructions") or []) if str(x).strip()][:12]
                          if isinstance(ev.get("DetourInstructions"), list) else [],
            "url": f"https://www.drivenc.gov/Event/Incidents/{ev.get('ID')}?lang=en" if ev.get("ID") else "https://www.drivenc.gov/",
        })
    out.sort(key=lambda e: (rank[e["kind"]], not e["full_closure"], -(dt.datetime.fromisoformat(e["start"]).timestamp() if e["start"] else 0)))
    counts = {k: sum(e["kind"] == k for e in out) for k in rank}
    log(f"incidents: {len(out)} of {len(events)} statewide events near Kannapolis ({counts})")
    cams = cameras(key)
    sgn, cond, rest = signs(key), conditions(key), rest_areas(key)
    log(f"incidents: {len(cams)} cameras, {len(sgn)} message signs ({sum(bool(m['phases']) for m in sgn)} showing a message), "
        f"road conditions {[(c['county'], c['overall']) for c in cond]}, {len(rest)} rest areas")
    write_json("incidents.json", {
        "fetched": dt.datetime.now(dt.timezone.utc).isoformat(timespec="minutes"),
        "bbox": BBOX,
        "source": "https://www.drivenc.gov/",
        "logo": "photos/local/ncdot-logo.svg",  # public domain (Wikimedia Commons); embedded by the site build
        "events": out,
        "cameras": cams,
        "cameras_page": CAMERAS_PAGE,
        "signs": sgn,
        "conditions": cond,
        "rest_areas": rest,
    })


if __name__ == "__main__":
    main()
