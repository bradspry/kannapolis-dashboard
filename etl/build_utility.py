"""How to pay a City of Kannapolis utility bill (machine-parsed from kannapolisnc.gov/customer-service)."""
from __future__ import annotations

import json
import math

from common import MANUAL, write_json


def main() -> None:
    info = json.loads((MANUAL / "utility_billing.json").read_text())
    t, fee = info["terms"], info["card_fee"]
    # The date calculator adds these to a day number. Strings would
    # concatenate instead, even when the offsets compare in order here.
    days = [t.get(name) for name in ("past_due_day", "late_fee_day", "disconnect_day")]
    if not all(type(day) is int for day in days) or not 0 <= days[0] < days[1] < days[2]:
        raise ValueError("utility_billing.json: invalid payment days")

    # The fee display calls toFixed on the minimum; validate the operands
    # as numbers, not just the percentage used in the calculation.
    fees = [fee.get("minimum"), fee.get("rate"), t.get("late_fee_rate"), t.get("late_fee_max")]
    if (not all(type(v) in (int, float) and math.isfinite(v) and v >= 0 for v in fees)
            or not 0 < fee["rate"] < 0.1):
        raise ValueError("utility_billing.json: invalid card or late fee")
    write_json("utility.json", info)


if __name__ == "__main__":
    main()
