"""Waste collection (Garbage, Recycling & Yard Waste): services, set-out rules, holiday delays, the
loose-leaf season and how to report a missed pickup. Machine-parsed from the City's Garbage page and
"What's My Day?" page into data/manual/waste.json. Pickup days themselves come from the City's
CARTology lookup and app (ReCollect), which the widget links to."""
from __future__ import annotations

import datetime as dt
import json

from common import MANUAL, SITE, log, write_json


def calendar_date(value: str) -> dt.date:
    day = dt.date.fromisoformat(value)
    if day.isoformat() != value:
        raise ValueError(f"waste.json: expected YYYY-MM-DD, got {value}")
    return day


def main() -> None:
    info = json.loads((MANUAL / "waste.json").read_text())
    # The two lists are maintained separately. Refreshing one must not silence the
    # reminder for the other or reorder its holiday spans.
    expiring = []
    for key in ("delay_holidays", "yard_holidays"):
        holidays = {}
        for item in info[key]:
            day = calendar_date(item["date"])
            if day in holidays and holidays[day] != item:
                raise ValueError(f"waste.json: conflicting entries in {key} for {day}")
            holidays[day] = item
        if not holidays:
            raise ValueError(f"waste.json: no dates in {key}")
        info[key] = [holidays[day] for day in sorted(holidays)]
        last = max(holidays)
        if last < dt.date.today() + dt.timedelta(days=45):
            expiring.append(f"{key} ends {last}")
    if expiring:
        log(f"waste: {', '.join(expiring)}; data/manual/waste.json needs updating with next year's holidays from the City's Garbage page")
    ls = info["leaf_season"]
    if calendar_date(ls["start"]) >= calendar_date(ls["end"]):
        raise ValueError("waste.json: leaf season ends before it starts")
    if "@" not in info["missed"]["email"] or not info["missed"]["phone"]:
        raise ValueError("waste.json: missed-pickup contact is incomplete")
    photo = info.get("director", {}).get("photo")
    if photo and not (SITE / photo).exists():
        raise ValueError(f"waste.json: missing photo site/{photo}")
    write_json("waste.json", info)


if __name__ == "__main__":
    main()
