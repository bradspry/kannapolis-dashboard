"""Run every ETL step. A failing step is reported but doesn't stop the others, so one slow or
broken upstream source never blocks refreshing the rest. Exits non-zero if anything failed."""
from __future__ import annotations

import sys
import time
import traceback

import build_baseball
import build_budget
import build_census
import build_council
import build_drought
import build_editions
import build_ccm
import build_romanda
import build_marlowe
import build_clinton
import build_ncmhof
import build_crossword
import build_slide
import build_events
import build_explore
import build_fire
import build_gem
import build_made
import build_meetings
import build_news
import build_obits
import build_inspections
import build_unemployment
import build_commute
import build_sky
import build_org
import build_parade
import build_incidents
import build_pickers
import build_gaelicalley
import build_shops
import build_provisions
import build_parks
import build_police
import build_property
import build_site
import build_swanee
import build_stormwater
import build_watersewer
import build_utility
import build_waste
import build_videos
import build_whataburger
import build_library
import build_train
import build_transit
import build_ktown
import build_commissioners
import build_rowan
import build_legislators
import build_legislative_map
import build_federal
import build_sessions
import build_compass
import build_schools
import build_boards
import build_school_districts
import build_alerts
import build_frontpage
import build_notices
import build_flights
import build_food
import build_gas
import build_homeless
import build_roads
import build_development
import build_eatcakes
import build_stocks
import build_water
import build_weather
import build_zoning
from common import log

STEPS = [
    ("budget", build_budget.main),
    ("census", build_census.main),
    ("council", build_council.main),
    ("meetings", build_meetings.main),
    ("notices", build_notices.main),  # after meetings: public hearings come from its agendas
    ("videos", build_videos.main),  # after meetings: videos are matched to meeting agendas
    ("ktown", build_ktown.main),
    ("compass", build_compass.main),
    ("schools", build_schools.main),
    ("boards", build_boards.main),
    ("districts", build_school_districts.main),
    ("commissioners", build_commissioners.main),
    ("rowan", build_rowan.main),
    ("legislators", build_legislators.main),
    ("legmap", build_legislative_map.main),
    ("federal", build_federal.main),
    ("sessions", build_sessions.main),
    ("alerts", build_alerts.main),
    ("explore", build_explore.main),  # Explore Cabarrus: Kannapolis events (for events) and the ballpark's (for baseball)
    ("events", build_events.main),  # after explore: merges its Kannapolis events
    ("gem", build_gem.main),
    ("swanee", build_swanee.main),
    ("made", build_made.main),
    ("editions", build_editions.main),
    ("marlowe", build_marlowe.main),  # Kameron Marlowe: Apple's public catalog and his YouTube feed
    ("clinton", build_clinton.main),  # George Clinton: Apple's public catalog and his YouTube feed
    ("crossword", build_crossword.main),
    ("slide", build_slide.main),  # Kannapolis Slide Puzzle: hand-kept photos (data/manual/slide.json), checked and written newest first  # Kannapolis Crossword: hand-kept puzzles (data/manual/crossword.json), the grids laid out here
    ("ncmhof", build_ncmhof.main),  # NC Music Hall of Fame: the Hall's own site (its WordPress API and year pages)
    ("romanda", build_romanda.main),  # RomanDA Photography: David's portfolio galleries (Zenfolio's public API)
    ("ccm", build_ccm.main),  # Cooperative Christian Ministry: pantry closings, pantry needs, Christmas
    ("whataburger", build_whataburger.main),
    ("library", build_library.main),
    ("train", build_train.main),
    ("transit", build_transit.main),
    ("flights", build_flights.main),  # needs a kannapolis-travel checkout (.kannapolis-travel)
    ("gas", build_gas.main),  # needs py-gasbuddy (the "Refresh gas" workflow); without it, last prices are kept
    ("roads", build_roads.main),
    ("development", build_development.main),  # weekly (the Monday run): the City map server's robots.txt exception (Brad, Dec. 9, 2026)
    ("gaelicalley", build_gaelicalley.main),
    ("shops", build_shops.main),
    ("eatcakes", build_eatcakes.main),  # Eat Cakes Bakery: its Bakesy page, read in a browser (Playwright: the "Refresh jobs" workflow)
    ("provisions", build_provisions.main),  # Provisions on Main: events and deli menu  # Shopping tab: Elle's Tique, Sweetest Beginnings
    ("incidents", build_incidents.main),  # needs DRIVENC_API_KEY; the Deploy workflow runs it at every build
    ("pickers", build_pickers.main),  # needs EBAY_CLIENT_ID/SECRET; the Deploy workflow runs it when its last copy is 30+ minutes old
    ("stocks", build_stocks.main),
    ("weather", build_weather.main),
    ("news", build_news.main),
    ("obits", build_obits.main),
    ("inspections", build_inspections.main),
    ("unemployment", build_unemployment.main),
    ("commute", build_commute.main),  # yearly data: reads the files only when a newer year is out
    ("sky", build_sky.main),
    ("frontpage", build_frontpage.main),  # after compass, alerts and news: it merges them
    ("org", build_org.main),
    ("police", build_police.main),
    ("fire", build_fire.main),
    ("baseball", build_baseball.main),
    ("utility", build_utility.main),
    ("waste", build_waste.main),
    ("drought", build_drought.main),
    ("water", build_water.main),
    ("watersewer", build_watersewer.main),
    ("stormwater", build_stormwater.main),
    ("homeless", build_homeless.main),
    ("food", build_food.main),  # headless Chrome + Node 22 (etl/food_hub.mjs); keeps the last copy without them
    ("parks", build_parks.main),
    ("parade", build_parade.main),
    ("zoning", build_zoning.main),
    ("property", build_property.main),  # slowest: ~26k parcels + ~18 yearly snapshots
    ("site", build_site.main),  # always last: bundles everything into dist/index.html
]


# Steps with workflows of their own, left out of "everything" (no steps named): gas needs py-gasbuddy (Refresh gas),
# incidents needs DRIVENC_API_KEY (Deploy, every build). Run in Refresh data's Monday "everything" run, they could only
# fail and post a false alarm to the Harvester problems issue (Dec. 14, 2026). Named, they still run.
OWN_WORKFLOW = {"gas", "incidents", "eatcakes"}


def main(only: list[str]) -> int:
    failed = [name for name in only if name not in dict(STEPS)]  # a misspelled step would otherwise run nothing and pass
    for name in failed:
        log(f"=== {name} FAILED: no such step")
    for name, fn in STEPS:
        if (only and name not in only) or (not only and name in OWN_WORKFLOW):
            continue
        t0 = time.time()
        log(f"=== {name}")
        try:
            fn()
            log(f"=== {name} done in {time.time() - t0:.0f}s")
        except BaseException as e:  # noqa: BLE001 - keep going; SystemExit from a step counts as failure
            traceback.print_exc()
            log(f"=== {name} FAILED: {e}")
            failed.append(name)
    if failed:
        log(f"failed steps: {', '.join(failed)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
