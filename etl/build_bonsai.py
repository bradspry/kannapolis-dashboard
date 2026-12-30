"""Bonsai Kitchen, 930 Floyd St (Dec. 30, 2026): Japanese and Thai, lunch and dinner on weekdays. Hand-kept in
data/manual/bonsai.json from the restaurant's own website (address, email, ways to eat, photos, its two menu pages
transcribed as written) and its posted hours and phone. Nothing is fetched: the website is a single page drawn by
script, with the menu as pictures."""
from __future__ import annotations

import json

from common import MANUAL, write_json


def main() -> None:
    info = json.loads((MANUAL / "bonsai.json").read_text())
    for k in ("name", "address", "phone", "hours", "plate", "rolls"):
        if not info.get(k):
            raise ValueError(f"bonsai.json is missing {k}")
    write_json("bonsai.json", {k: v for k, v in info.items() if not k.startswith("_")})


if __name__ == "__main__":
    main()
