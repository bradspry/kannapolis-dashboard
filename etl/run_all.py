"""Run every ETL step. A failing step is reported but doesn't stop the others, so one slow or
broken upstream source never blocks refreshing the rest. Exits non-zero if anything failed."""
from __future__ import annotations

import sys
import time
import traceback
from collections.abc import Callable
from importlib import import_module

from common import log


def _step(module: str) -> Callable[[], None]:
    """Keep the registry callable, but load each builder inside its own failure boundary."""
    def run() -> None:
        import_module(module).main()

    return run


STEPS = [
    ("budget", _step("build_budget")),
    ("census", _step("build_census")),
    ("council", _step("build_council")),
    ("meetings", _step("build_meetings")),
    ("notices", _step("build_notices")),  # after meetings: public hearings come from its agendas
    ("videos", _step("build_videos")),  # after meetings: videos are matched to meeting agendas
    ("ktown", _step("build_ktown")),
    ("compass", _step("build_compass")),
    ("schools", _step("build_schools")),
    ("boards", _step("build_boards")),
    ("districts", _step("build_school_districts")),
    ("commissioners", _step("build_commissioners")),
    ("rowan", _step("build_rowan")),
    ("legislators", _step("build_legislators")),
    ("legmap", _step("build_legislative_map")),
    ("federal", _step("build_federal")),
    ("sessions", _step("build_sessions")),
    ("alerts", _step("build_alerts")),
    ("explore", _step("build_explore")),  # Explore Cabarrus: Kannapolis events (for events) and the ballpark's (for baseball)
    ("events", _step("build_events")),  # after explore: merges its Kannapolis events
    ("gem", _step("build_gem")),
    ("swanee", _step("build_swanee")),
    ("made", _step("build_made")),
    ("editions", _step("build_editions")),
    ("marlowe", _step("build_marlowe")),  # Kameron Marlowe: Apple's public catalog and his YouTube feed
    ("clinton", _step("build_clinton")),  # George Clinton: Apple's public catalog and his YouTube feed
    ("crossword", _step("build_crossword")),
    ("slide", _step("build_slide")),  # Kannapolis Slide Puzzle: hand-kept photos (data/manual/slide.json), checked and written newest first  # Kannapolis Crossword: hand-kept puzzles (data/manual/crossword.json), the grids laid out here
    ("ncmhof", _step("build_ncmhof")),  # NC Music Hall of Fame: the Hall's own site (its WordPress API and year pages)
    ("romanda", _step("build_romanda")),  # RomanDA Photography: David's portfolio galleries (Zenfolio's public API)
    ("ccm", _step("build_ccm")),  # Cooperative Christian Ministry: pantry closings, pantry needs, Christmas
    ("whataburger", _step("build_whataburger")),
    ("library", _step("build_library")),
    ("train", _step("build_train")),
    ("transit", _step("build_transit")),
    ("flights", _step("build_flights")),  # needs a kannapolis-travel checkout (.kannapolis-travel)
    ("gas", _step("build_gas")),  # needs py-gasbuddy (the "Refresh gas" workflow); without it, last prices are kept
    ("roads", _step("build_roads")),
    ("development", _step("build_development")),  # weekly (the Monday run): the City map server's robots.txt exception (Brad, Dec. 9, 2026)
    ("gaelicalley", _step("build_gaelicalley")),
    ("shops", _step("build_shops")),
    ("eatcakes", _step("build_eatcakes")),  # Eat Cakes Bakery: its Bakesy page, read in a browser (Playwright: the "Refresh jobs" workflow)
    ("provisions", _step("build_provisions")),  # Provisions on Main: events and deli menu  # Shopping tab: Elle's Tique, Sweetest Beginnings
    ("incidents", _step("build_incidents")),  # needs DRIVENC_API_KEY; the Deploy workflow runs it at every build
    ("pickers", _step("build_pickers")),  # needs EBAY_CLIENT_ID/SECRET; the Deploy workflow runs it when its last copy is 30+ minutes old
    ("stocks", _step("build_stocks")),
    ("weather", _step("build_weather")),
    ("news", _step("build_news")),
    ("obits", _step("build_obits")),
    ("inspections", _step("build_inspections")),
    ("unemployment", _step("build_unemployment")),
    ("commute", _step("build_commute")),  # yearly data: reads the files only when a newer year is out
    ("sky", _step("build_sky")),
    ("frontpage", _step("build_frontpage")),  # after compass, alerts and news: it merges them
    ("org", _step("build_org")),
    ("police", _step("build_police")),
    ("fire", _step("build_fire")),
    ("baseball", _step("build_baseball")),
    ("utility", _step("build_utility")),
    ("waste", _step("build_waste")),
    ("drought", _step("build_drought")),
    ("water", _step("build_water")),
    ("watersewer", _step("build_watersewer")),
    ("stormwater", _step("build_stormwater")),
    ("homeless", _step("build_homeless")),
    ("food", _step("build_food")),  # headless Chrome + Node 22 (etl/food_hub.mjs); keeps the last copy without them
    ("parks", _step("build_parks")),
    ("parade", _step("build_parade")),
    ("zoning", _step("build_zoning")),
    ("property", _step("build_property")),  # slowest: ~26k parcels + ~18 yearly snapshots
    ("site", _step("build_site")),  # always last: bundles everything into dist/index.html
]


# Steps with workflows of their own, left out of "everything" (no steps named): gas needs py-gasbuddy (Refresh gas),
# incidents needs DRIVENC_API_KEY (Deploy, every build). Run in Refresh data's Monday "everything" run, they could only
# fail and post a false alarm to the Harvester problems issue (Dec. 14, 2026). Named, they still run.
OWN_WORKFLOW = {"gas", "incidents", "eatcakes"}


def main(only: list[str]) -> int:
    failed = []
    for name, fn in STEPS:
        if (only and name not in only) or (not only and name in OWN_WORKFLOW):
            continue
        t0 = time.time()
        log(f"=== {name}")
        try:
            fn()
            log(f"=== {name} done in {time.time() - t0:.0f}s")
        except (Exception, SystemExit) as e:  # a failed step should not swallow an operator interrupt
            traceback.print_exc()
            log(f"=== {name} FAILED: {e}")
            failed.append(name)
    if failed:
        log(f"failed steps: {', '.join(failed)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
