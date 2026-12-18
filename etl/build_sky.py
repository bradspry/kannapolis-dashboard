"""Tonight's Night Sky over Kannapolis (Entertainment tab; Brad, Dec. 6, 2026). Only what's likely to be seen.

  star chart   stars, constellation lines and names: data/manual/starmap.json (d3-celestial's data, BSD-3; stars from XHIP),
               published as starmap.json; each Space Station pass keeps its path across the sky (every 20 seconds)
  sun & moon   U.S. Naval Observatory astronomy API (aa.usno.navy.mil/api): today's sunset, end of civil twilight, moonrise
               and moonset, the phase and how much is lit, and the next four phases
  planets      Mercury to Saturn, computed here from JPL's "Approximate Positions of the Planets" (Standish's Keplerian
               elements, 1800-2050, ssd.jpl.nasa.gov/planets/approx_pos.html): up 10 degrees or more an hour after dark
               (evening) or an hour before dawn (morning)
  Space Station NASA's public orbit file (the ISS Orbit Ephemeris Message, linked from NASA's Spot the Station page "for
               use by the public"): passes over Kannapolis in the next 10 days, computed here, when the station is in
               sunlight, the sky here is dark (the sun 6 degrees or more below the horizon) and it climbs 30 degrees or
               more (the dashboard's rule for "likely to be seen")
  meteors      American Meteor Society's meteor shower calendar (amsmeteors.org/calendar): a shower's peak night within
               the next 7 days, or tonight
  clouds       National Weather Service forecast grid for Kannapolis (GSP 126,77): sky cover from dark to midnight
  aurora       NOAA Space Weather Prediction Center's 3-day Kp forecast: only a G4 storm or stronger (Kp 8+), which NOAA's
               space weather scales say has been seen as far south as Alabama

The orbit file (about 3 MB, 15 days) and the daily sources are read once a day; clouds and the aurora forecast at every
run (the daily refresh and the half-hourly news refresh).
"""
from __future__ import annotations

import datetime as dt
import html
import json
import math
import re
import urllib.request
from zoneinfo import ZoneInfo

from common import MANUAL, OUT, USER_AGENT, log, write_json

LAT, LON = 35.4874, -80.6217  # Kannapolis
ET = ZoneInfo("America/New_York")
USNO = "https://aa.usno.navy.mil/api"
OEM = "https://nasa-public-data.s3.amazonaws.com/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.xml"
AMS = "https://www.amsmeteors.org/calendar/"
GRID = "https://api.weather.gov/gridpoints/GSP/126,77"
KP = "https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json"
D2R = math.pi / 180


def get(url: str, accept: str = "application/json") -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})
    with urllib.request.urlopen(req, timeout=90) as r:
        return r.read().decode("utf-8", "replace")


def jd(t: dt.datetime) -> float:
    return t.astimezone(dt.timezone.utc).timestamp() / 86400 + 2440587.5


def gmst(t: dt.datetime) -> float:
    """Greenwich mean sidereal time, radians."""
    d = jd(t) - 2451545.0
    return ((280.46061837 + 360.98564736629 * d) % 360) * D2R


# ---------- planets: JPL's approximate Keplerian elements (Standish, Table 1, 1800-2050) ----------
# a (au), e, I, L, long. of perihelion, long. of node (deg), then their rates per century
ELEMENTS = {
    "Mercury": ((0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593),
                (0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081)),
    "Venus": ((0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255),
              (0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418)),
    "Earth": ((1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0),
              (0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0)),
    "Mars": ((1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891),
             (0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343)),
    "Jupiter": ((5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909),
                (-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106)),
    "Saturn": ((9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448),
               (-0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794)),
}
OBLIQ = 23.43928 * D2R


def helio(name: str, t: dt.datetime) -> tuple[float, float, float]:
    """Heliocentric ecliptic J2000 position, au."""
    T = (jd(t) - 2451545.0) / 36525
    (a, e, I, L, wbar, node), rate = ELEMENTS[name]
    a, e, I, L, wbar, node = (v + r * T for v, r in zip((a, e, I, L, wbar, node), rate))
    w, M = (wbar - node) * D2R, ((L - wbar + 180) % 360 - 180) * D2R
    I, node = I * D2R, node * D2R
    E = M + e * math.sin(M)
    for _ in range(8):
        E -= (E - e * math.sin(E) - M) / (1 - e * math.cos(E))
    xp, yp = a * (math.cos(E) - e), a * math.sqrt(1 - e * e) * math.sin(E)
    cw, sw, cn, sn, ci, si = math.cos(w), math.sin(w), math.cos(node), math.sin(node), math.cos(I), math.sin(I)
    return ((cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
            (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
            (sw * si) * xp + (cw * si) * yp)


def ecl_to_eq(x: float, y: float, z: float) -> tuple[float, float, float]:
    return x, y * math.cos(OBLIQ) - z * math.sin(OBLIQ), y * math.sin(OBLIQ) + z * math.cos(OBLIQ)


def altaz(vec: tuple[float, float, float], t: dt.datetime) -> tuple[float, float]:
    """Altitude and azimuth (degrees) of a direction in equatorial J2000 coordinates, seen from Kannapolis."""
    x, y, z = vec
    ra, dec = math.atan2(y, x), math.atan2(z, math.hypot(x, y))
    ha = gmst(t) + LON * D2R - ra
    la = LAT * D2R
    alt = math.asin(math.sin(la) * math.sin(dec) + math.cos(la) * math.cos(dec) * math.cos(ha))
    az = math.atan2(-math.cos(dec) * math.sin(ha), math.sin(dec) * math.cos(la) - math.cos(dec) * math.sin(la) * math.cos(ha))
    return alt / D2R, (az / D2R) % 360


def sun_vec(t: dt.datetime) -> tuple[float, float, float]:
    ex, ey, ez = helio("Earth", t)
    return ecl_to_eq(-ex, -ey, -ez)


def compass(az: float) -> str:
    return ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"][round(az / 22.5) % 16]


WORDS = {"N": "north", "NNE": "north-northeast", "NE": "northeast", "ENE": "east-northeast", "E": "east", "ESE": "east-southeast",
         "SE": "southeast", "SSE": "south-southeast", "S": "south", "SSW": "south-southwest", "SW": "southwest", "WSW": "west-southwest",
         "W": "west", "WNW": "west-northwest", "NW": "northwest", "NNW": "north-northwest"}


def planets(at: dt.datetime) -> list[dict]:
    earth = helio("Earth", at)
    out = []
    for name in ("Mercury", "Venus", "Mars", "Jupiter", "Saturn"):
        p = helio(name, at)
        alt, az = altaz(ecl_to_eq(*(p[i] - earth[i] for i in range(3))), at)
        if alt >= 10:
            out.append({"name": name, "alt": round(alt), "dir": WORDS[compass(az)]})
    return out


# ---------- the Space Station: NASA's orbit file ----------

def oem_states(xml: str) -> list[tuple[float, tuple, tuple]]:
    out = []
    for m in re.finditer(r"<EPOCH>(\d{4})-(\d{3})T([\d:.]+)Z</EPOCH>\s*<X[^>]*>([-\d.eE]+)</X>\s*<Y[^>]*>([-\d.eE]+)</Y>\s*<Z[^>]*>([-\d.eE]+)</Z>"
                         r"\s*<X_DOT[^>]*>([-\d.eE]+)</X_DOT>\s*<Y_DOT[^>]*>([-\d.eE]+)</Y_DOT>\s*<Z_DOT[^>]*>([-\d.eE]+)</Z_DOT>", xml):
        y, doy, hms = int(m.group(1)), int(m.group(2)), m.group(3)
        h, mi, s = hms.split(":")
        t = dt.datetime(y, 1, 1, tzinfo=dt.timezone.utc) + dt.timedelta(days=doy - 1, hours=int(h), minutes=int(mi), seconds=float(s))
        out.append((t.timestamp(), tuple(float(m.group(i)) for i in (4, 5, 6)), tuple(float(m.group(i)) for i in (7, 8, 9))))
    return out


def hermite(states, k: int, ts: float) -> tuple[float, float, float]:
    (t0, p0, v0), (t1, p1, v1) = states[k], states[k + 1]
    h = t1 - t0
    s = (ts - t0) / h
    h00, h10, h01, h11 = 2 * s**3 - 3 * s**2 + 1, s**3 - 2 * s**2 + s, -2 * s**3 + 3 * s**2, s**3 - s**2
    return tuple(h00 * p0[i] + h10 * h * v0[i] + h01 * p1[i] + h11 * h * v1[i] for i in range(3))


def observer_eci(t: dt.datetime) -> tuple[float, float, float]:
    a, f = 6378.137, 1 / 298.257223563
    la = LAT * D2R
    e2 = f * (2 - f)
    n = a / math.sqrt(1 - e2 * math.sin(la) ** 2)
    th = gmst(t) + LON * D2R  # Earth-fixed to inertial by sidereal time (precession and nutation left out: a fraction of a degree)
    r = n * math.cos(la)
    return r * math.cos(th), r * math.sin(th), n * (1 - e2) * math.sin(la)


def station_passes(states, days: int = 10) -> list[dict]:
    if len(states) < 2:
        return []
    now = dt.datetime.now(dt.timezone.utc)
    start, end = max(states[0][0], now.timestamp()), min(states[-1][0], (now + dt.timedelta(days=days)).timestamp())
    passes, cur, k, ts = [], None, 0, start
    la, lo = LAT * D2R, LON * D2R
    while ts < end:
        while k < len(states) - 2 and states[k + 1][0] <= ts:
            k += 1
        t = dt.datetime.fromtimestamp(ts, dt.timezone.utc)
        if sun_altitude(t) > -6:  # light here: skip ahead
            if cur:
                passes.append(cur)
                cur = None
            ts += 120
            continue
        r = hermite(states, k, ts)
        o = observer_eci(t)
        d = [r[i] - o[i] for i in range(3)]
        th = gmst(t) + lo
        # local east, north, up at the observer (inertial frame)
        up = (math.cos(la) * math.cos(th), math.cos(la) * math.sin(th), math.sin(la))
        east = (-math.sin(th), math.cos(th), 0.0)
        north = (-math.sin(la) * math.cos(th), -math.sin(la) * math.sin(th), math.cos(la))
        dist = math.sqrt(sum(c * c for c in d))
        alt = math.asin(sum(d[i] * up[i] for i in range(3)) / dist) / D2R
        az = (math.atan2(sum(d[i] * east[i] for i in range(3)), sum(d[i] * north[i] for i in range(3))) / D2R) % 360
        s = sun_vec(t)
        sn = math.sqrt(sum(c * c for c in s))
        s = tuple(c / sn for c in s)
        along = sum(r[i] * s[i] for i in range(3))
        perp = math.sqrt(max(0.0, sum(c * c for c in r) - along * along))
        lit = along > 0 or perp > 6371.0  # outside Earth's shadow (a cylinder)
        if alt >= 10 and lit:
            if not cur:
                cur = {"start": t, "start_dir": compass(az), "max": alt, "max_dir": compass(az), "end": t, "end_dir": compass(az), "track": []}
            if (t - cur["start"]).total_seconds() % 20 < 10:  # the path across the sky, every 20 seconds, for the star chart
                cur["track"].append([round(alt, 1), round(az, 1)])
            cur["end"], cur["end_dir"] = t, compass(az)
            if alt > cur["max"]:
                cur["max"], cur["max_dir"] = alt, compass(az)
            ts += 10
        else:
            if cur:
                passes.append(cur)
                cur = None
            ts += 10 if alt > -5 else 60
    out = []
    for p in passes:
        secs = (p["end"] - p["start"]).total_seconds()
        if p["max"] >= 30 and secs >= 60:
            out.append({"start": p["start"].astimezone(ET).isoformat(timespec="seconds"), "minutes": max(1, round(secs / 60)),
                        "max": round(p["max"]), "from": WORDS[p["start_dir"]], "to": WORDS[p["end_dir"]], "high": WORDS[p["max_dir"]], "track": p["track"]})
    return out


def sun_altitude(t: dt.datetime) -> float:
    s = sun_vec(t)
    return altaz(s, t)[0]


# ---------- meteor showers: the AMS calendar ----------

def showers(page: str, today: dt.date) -> list[dict]:
    t = re.sub(r"<(script|style)\b.*?</\1>", " ", page, flags=re.S | re.I)
    L = [x.strip() for x in html.unescape(re.sub(r"<[^>]+>", "\n", t)).split("\n") if x.strip()]
    out = []
    for k, line in enumerate(L):
        if line != "PEAK NIGHT":
            continue
        peak = L[k + 1]
        name = next((x for x in L[k + 2:k + 4] if x != "Currently Active"), None)
        m = re.match(r"([A-Z][a-z]{2}) (\d{1,2})[–-](?:([A-Z][a-z]{2}) )?(\d{1,2})", peak)
        if not name or not m:
            continue
        block = L[k:k + 40]
        yr = next((int(y) for x in block for y in re.findall(r"\b(20\d\d)\b", x)), today.year)
        try:
            first = dt.datetime.strptime(f"{m.group(1)} {m.group(2)} {yr}", "%b %d %Y").date()
        except ValueError:
            continue
        # The calendar runs a year ahead from today, but a shower's block can carry another year's date in its text
        # (the Quadrantids, read in December, came out as Jan. 3 of the year now ending and so dropped off the
        # widget): a peak more than two months gone is next year's.
        if (today - first).days > 60:
            first = first.replace(year=first.year + 1)
        illum = next((block[i + 1] for i, x in enumerate(block) if x == "The Moon will be"), None)
        note = next((x for x in block if re.search(r"lunar conditions|moonlight|Moon is above", x, re.I) and len(x) < 200), None)
        out.append({"name": name, "peak": first.isoformat(), "peak_label": peak, "moon": f"{illum}%" if illum and illum.isdigit() else None, "moon_note": note})
    rad = radiants(page, [s["name"] for s in out])
    for s in out:
        if s["name"] in rad:
            s["radiant"] = rad[s["name"]]
    return out


def radiants(page: str, names: list[str]) -> dict[str, list[float]]:
    """Each shower's radiant (right ascension and declination, degrees), from the data the AMS calendar page carries for
    its own shower details ("07h 28m", "+33°"): each one belongs to the shower named last before it. The sky map points
    there (Brad, Dec. 11, 2026)."""
    raw = page.replace('\\"', '"')
    at = sorted((m.start(), n) for n in names for m in re.finditer(re.escape(f'"{n}"'), raw))
    out = {}
    for m in re.finditer(r'"(\d{1,2})h (\d{1,2})m",(?:"dec",)?"([+\u2212-]?\d{1,2}(?:\.\d+)?)°"', raw):
        owner = [n for pos, n in at if pos < m.start()]
        if not owner or owner[-1] in out:
            continue
        ra = (int(m.group(1)) + int(m.group(2)) / 60) * 15
        dec = float(m.group(3).replace("\u2212", "-"))
        if 0 <= ra < 360 and -90 <= dec <= 90:
            out[owner[-1]] = [round(ra, 2), dec]
    return out


# ---------- clouds and the aurora ----------

def clouds_tonight(dusk: dt.datetime) -> dict | None:
    d = json.loads(get(GRID, "application/geo+json"))
    vals = d.get("properties", {}).get("skyCover", {}).get("values", [])
    # Equal hours are merged by NWS: weight the time inside tonight, not the
    # number of rows. https://weather-gov.github.io/api/gridpoints
    tomorrow = dusk.astimezone(ET).date() + dt.timedelta(days=1)
    midnight = dt.datetime.combine(tomorrow, dt.time(), ET)
    weighted = seconds = 0
    for v in vals:
        value = v["value"]
        if value is None:  # the grid has no data for this interval
            continue
        st, dur = v["validTime"].split("/")
        t0 = dt.datetime.fromisoformat(st)
        m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", dur)
        if not m:
            raise ValueError("unknown sky cover duration")
        days, hours, minutes, secs = map(int, m.groups("0"))
        t1 = t0 + dt.timedelta(days=days, hours=hours, minutes=minutes, seconds=secs)
        overlap = (min(t1, midnight) - max(t0, dusk)).total_seconds()
        if overlap > 0:
            weighted += value * overlap
            seconds += overlap
    if not seconds:
        return None
    pct = round(weighted / seconds)
    return {"percent": pct, "label": "Clear" if pct <= 25 else "Mostly clear" if pct <= 45 else "Partly cloudy" if pct <= 70 else "Cloudy"}


def aurora() -> dict | None:
    rows = json.loads(get(KP))
    ahead = [r for r in rows if isinstance(r, dict) and r.get("observed") in ("predicted", "estimated") and r.get("kp") is not None]
    if not ahead:
        return None
    top = max(ahead, key=lambda r: float(r["kp"]))
    return {"kp": float(top["kp"]), "at": top["time_tag"], "scale": top.get("noaa_scale")} if float(top["kp"]) >= 8 else None


def phase_et(p: dict) -> dict:
    """USNO's phase list is in universal time: to Eastern ("New Moon Dec 9 00:52 UT" is Dec 8, 7:52 PM here)."""
    t = dt.datetime(p["year"], p["month"], p["day"], *map(int, p["time"].split(":")), tzinfo=dt.timezone.utc).astimezone(ET)
    return {"phase": p["phase"], "date": t.date().isoformat(), "time": t.strftime("%H:%M")}


def clock(value) -> bool:
    return isinstance(value, str) and bool(re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value))


def usable_almanac(entry: dict) -> bool:
    """Reuse complete daily USNO data only; a moonrise or moonset can legitimately be absent."""
    try:
        moon, phases = entry["moon"], entry["phases"]
        return (all(clock(entry[k]) for k in ("sunset", "dark", "dawn"))
                and all(isinstance(moon[k], str) and moon[k] for k in ("phase", "lit"))
                and all(moon[k] is None or clock(moon[k]) for k in ("rise", "set"))
                and isinstance(phases, list) and len(phases) == 4
                and all(p["phase"] and clock(p["time"]) and dt.date.fromisoformat(p["date"]).isoformat() == p["date"] for p in phases))
    except (KeyError, TypeError, ValueError):
        return False


def almanac(now: dt.datetime, old: dict) -> dict:
    today = now.date()
    offset = now.strftime("%z")[:3] + ":" + now.strftime("%z")[3:]
    previous = {k: old[k] for k in ("date", "tz", "sunset", "dark", "dawn", "moon", "phases") if k in old}
    if previous.get("date") == today.isoformat() and previous.get("tz") == offset and usable_almanac(previous):
        return previous
    try:
        off = now.utcoffset().total_seconds() / 3600  # -5, or -4 in daylight saving time
        d = json.loads(get(f"{USNO}/rstt/oneday?date={today}&coords={LAT},{LON}&tz={off:g}"))["properties"]["data"]
        ph = json.loads(get(f"{USNO}/moon/phases/date?date={today}&nump=4"))
        for report in (d, ph):
            fields = ("year", "month", "day")
            if any(k in report for k in fields) and dt.date(*(int(report[k]) for k in fields)) != today:
                raise ValueError("wrong almanac day")
        ev = {x["phen"]: x["time"] for x in d["sundata"]}
        moon = {x["phen"]: x["time"] for x in d["moondata"]}
        current = {
            "tz": offset, "date": today.isoformat(), "sunset": ev.get("Set"),
            "dark": ev.get("End Civil Twilight"), "dawn": ev.get("Begin Civil Twilight"),
            "moon": {"phase": d["curphase"], "lit": d["fracillum"], "rise": moon.get("Rise"), "set": moon.get("Set")},
            "phases": [phase_et(p) for p in ph.get("phasedata", [])],
        }
        if not usable_almanac(current):
            raise ValueError("incomplete daily sun or moon data")
        return current
    except Exception as e:
        log(f"sky: couldn't read the Naval Observatory ({e})")
        return {k: v for k, v in previous.items() if k not in ("sunset", "dark", "dawn") or clock(v)}


def main() -> None:
    now = dt.datetime.now(ET)
    today = now.date()
    prev = OUT / "sky.json"
    old = json.loads(prev.read_text()) if prev.exists() else {}
    out = {k: old[k] for k in ("passes", "orbit_read", "showers", "showers_read", "clouds_read") if k in old}
    out.update(almanac(now, old))
    dark = dt.datetime.combine(today, dt.time.fromisoformat(out.get("dark") or "17:40"), ET)
    dawn = dt.datetime.combine(today + dt.timedelta(days=1), dt.time.fromisoformat(out.get("dawn") or "06:50"), ET)
    out["evening_planets"] = planets(dark + dt.timedelta(hours=1))
    out["morning_planets"] = planets(dawn - dt.timedelta(hours=1))
    if out.get("orbit_read", "")[:10] != today.isoformat():  # the orbit file: once a day
        try:
            states = oem_states(get(OEM, "application/xml"))
            # A valid day with no sightings is cacheable. An unreadable file
            # or one entirely outside the ten-day window is not that forecast.
            start = now.timestamp()
            end = start + dt.timedelta(days=10).total_seconds()
            if len(states) < 2 or max(start, states[0][0]) >= min(end, states[-1][0]):
                raise ValueError("no station data covering the forecast window")
            out["passes"], out["orbit_read"] = station_passes(states), now.isoformat(timespec="minutes")
            log(f"sky: {len(states)} station positions read, {len(out['passes'])} passes likely visible in the next 10 days")
        except Exception as e:
            log(f"sky: couldn't read the station's orbit file ({e}); keeping the last passes")
    out["passes"] = [p for p in out.get("passes", []) if p["start"] >= (now - dt.timedelta(minutes=10)).isoformat(timespec="seconds")]
    if not out.get("showers") or old.get("showers_read") != today.isoformat() or not any("radiant" in s for s in out["showers"]):  # radiants added Dec. 11, 2026
        try:
            fresh = showers(get(AMS, "text/html"), today)
            if not fresh:
                raise ValueError("no meteor showers found")
            out["showers"] = fresh
            out["showers_read"] = today.isoformat()
        except Exception as e:
            log(f"sky: couldn't read the AMS calendar ({e})")
    for name, fn in (("clouds", lambda: clouds_tonight(dark)), ("aurora", aurora)):
        try:
            out[name] = fn()
            if name == "clouds":
                if out[name] is None:
                    raise ValueError("no forecast coverage for tonight")
                out["clouds_read"] = today.isoformat()
        except Exception as e:
            log(f"sky: couldn't read {name} ({e})")
            # The last reading only while it still holds: tonight's clouds (read today), a storm still ahead (SWPC's times are UTC)
            last = old.get(name)
            if (name == "clouds" and old.get("clouds_read") != today.isoformat()) or (name == "aurora" and last and dt.datetime.fromisoformat(last["at"]).replace(tzinfo=dt.timezone.utc) < now):
                last = None
            out[name] = last
    near = [s for s in out.get("showers", []) if 0 <= (dt.date.fromisoformat(s["peak"]) - today).days <= 7 or s["peak"] == (today - dt.timedelta(days=1)).isoformat()]
    out["meteors"] = near[:1]
    log(f"sky: evening {[p['name'] for p in out['evening_planets']]}, morning {[p['name'] for p in out['morning_planets']]}, "
        f"meteors {[s['name'] for s in near]}, clouds {out.get('clouds')}, aurora {out.get('aurora')}")
    write_json("starmap.json", json.loads((MANUAL / "starmap.json").read_text()))  # the star chart's stars and lines (static)
    if out.get("passes") and "track" not in out["passes"][0]:  # passes from before tracks: read again (no passes: still once a day)
        out["orbit_read"] = ""
    write_json("sky.json", {**out, "sources": {"usno": "https://aa.usno.navy.mil/data/api", "jpl": "https://ssd.jpl.nasa.gov/planets/approx_pos.html",
                                               "orbit": "https://www.nasa.gov/spot-the-station/", "ams": AMS, "nws": "https://forecast.weather.gov/MapClick.php?lat=35.4874&lon=-80.6217",
                                               "swpc": "https://www.swpc.noaa.gov/noaa-scales-explanation"}})


if __name__ == "__main__":
    main()
