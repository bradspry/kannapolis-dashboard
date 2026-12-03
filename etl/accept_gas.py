"""Takes the gas prices Brad's server read (timer/gas_prices.py) into data/generated/gas.json. The "Refresh gas" workflow
runs this when the server starts it, with the server's gas.json in GAS_PRICES. Only the prices are taken from it, and
each value is checked; the notes, notices, history and trends come from this repo. Anything odd fails the run and
changes nothing.
`--have-today` only says (exit 0) whether today's prices are already in, so a backup needn't read them again."""
from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
from zoneinfo import ZoneInfo

from build_gas import FAST, HISTORY_DAYS, NAMES, REPO, week_trend
from common import MANUAL, OUT, log, repo_constants, write_json


def need(ok: bool, what: str) -> None:
    if not ok:
        raise SystemExit(f"gas: not accepted: {what}")


def text(v, what: str, most: int = 80, empty: bool = False) -> str | None:
    if v is None and empty:
        return None
    need(isinstance(v, str) and len(v) <= most and not re.search(r"[<>\x00-\x1f]", v) and (empty or v.strip() != ""), f"{what} {str(v)[:60]!r}")
    return v


def number(v, what: str, low: float, high: float) -> float:
    need(isinstance(v, (int, float)) and not isinstance(v, bool) and low <= v <= high, f"{what} {str(v)[:60]!r}")
    return v


def when(v, now: dt.datetime, hours: float) -> str | None:
    if v is None:
        return None
    need(isinstance(v, str) and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z", v) is not None, f"report time {str(v)[:60]!r}")
    age = (now - dt.datetime.fromisoformat(v.replace("Z", "+00:00"))).total_seconds() / 3600
    need(-0.5 <= age <= hours + 1, f"report time {v}")
    return v


def station(s: dict, cfg: dict, now: dt.datetime) -> dict:
    pins = {p["url"]: p["name"] for p in cfg["PINNED_STATIONS"]}
    url = text(s.get("url"), "station link", 200)
    need(url in pins or re.fullmatch(r"https://www\.gasbuddy\.com/station/\d+", url) is not None, f"station link {url!r}")
    return {"name": text(s.get("name"), "station"), "address": text(s.get("address"), "address", empty=True), "city": text(s.get("city"), "city", empty=True),
            "price": number(s.get("price"), "price", 0.5, 15), "updated": when(s.get("updated"), now, cfg["MAX_PRICE_AGE_HOURS"]),
            "lat": None if s.get("lat") is None else number(s["lat"], "latitude", 34, 37), "lon": None if s.get("lon") is None else number(s["lon"], "longitude", -82, -79),
            "url": url, "source": pins.get(url, "GasBuddy")}


def flight(a: dict, airports: dict) -> dict:
    need(a.get("code") in airports, f"airport {str(a.get('code'))[:20]!r}")
    url = text(a.get("url"), "airport link", 200)
    need(re.fullmatch(r"https://www\.airnav\.com/airport/[A-Z0-9/]+", url) is not None, f"airport link {url!r}")
    return {"airport": text(a.get("airport"), "airport"), "code": a["code"], "fuel": text(a.get("fuel"), "fuel", 40), "service": text(a.get("service"), "service", 40),
            "price": number(a.get("price"), "aviation price", 0.5, 30), "url": url, **airports[a["code"]], **({"stale": True} if a.get("stale") else {})}


def main() -> None:
    now = dt.datetime.now(dt.timezone.utc)
    today = now.astimezone(ZoneInfo("America/New_York")).date().isoformat()
    old = json.loads((OUT / "gas.json").read_text())
    if "--have-today" in sys.argv[1:]:
        sys.exit(0 if all(g["checked"] == today and not g["stale"] for g in old["grades"].values()) else 1)
    raw = os.environ.get("GAS_PRICES", "")
    need(0 < len(raw) < 65_000, f"{len(raw)} characters")
    try:
        new = json.loads(raw)
    except ValueError:
        new = None
    need(isinstance(new, dict) and isinstance(new.get("grades"), dict), "not gas.json")
    info = json.loads((MANUAL / "gas.json").read_text())
    cfg = repo_constants(REPO, "gas_prices.py", NAMES)

    try:
        grades = {}
        for key in ("regular", "diesel"):
            g = new["grades"][key]
            need(g["checked"] == today and g["stale"] is False, f"{key} isn't today's ({str(g['checked'])[:10]})")
            need(1 <= len(g["stations"]) <= cfg["LIMIT"], f"{len(g['stations'])} {key} stations")
            need(g["max_age_hours"] in (FAST["hours"], cfg["MAX_PRICE_AGE_HOURS"]), "max_age_hours")
            stations = sorted((station(s, cfg, now) for s in g["stations"]), key=lambda s: s["price"])
            grades[key] = {"label": cfg["FUEL_GRADES"][key]["label"], "stations": stations, "average": round(sum(s["price"] for s in stations) / len(stations), 3),
                           "checked": today, "stale": False, "max_age_hours": g["max_age_hours"]}
        need(len(new["aviation"]) <= 40, "too many aviation prices")
        aviation = [flight(a, info.get("airports", {})) for a in new["aviation"]]
        need(len(new["area"]) <= 5, "too many areas")
        area = {text(k, "area"): {"average_price": number(a["average_price"], "area average", 0, 15), "lowest_price": number(a["lowest_price"], "area low", 0, 15), "area": k}
                for k, a in new["area"].items()}
    except (KeyError, TypeError, AttributeError) as e:
        raise SystemExit(f"gas: not accepted: {type(e).__name__}: {e}") from None

    cutoff = (dt.date.fromisoformat(today) - dt.timedelta(days=HISTORY_DAYS)).isoformat()
    history = [h for h in old.get("history", []) if cutoff <= h["date"] != today] + [{"date": today, **{k: g["average"] for k, g in grades.items()}}]
    history.sort(key=lambda h: h["date"])
    for k, g in grades.items():
        g["trend"] = week_trend(history, k, today, g["average"])
        log(f"gas: {k}: {len(g['stations'])} stations, cheapest ${g['stations'][0]['price']:.2f} at {g['stations'][0]['name']}, avg ${g['average']:.3f}")
    write_json("gas.json", {**info, "zips": cfg["ZIP_CODES"], "max_age_hours": cfg["MAX_PRICE_AGE_HOURS"], "grades": grades, "aviation": aviation or old.get("aviation", []),
                            "area": area or old.get("area", {}), "history": history, "repo": "https://github.com/bradspry/kannapolis-gas"})


if __name__ == "__main__":
    main()
