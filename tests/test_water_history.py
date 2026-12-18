"""Daily water history, from local fixture values and isolated simulated upstream failures."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_water as water  # noqa: E402
import common  # noqa: E402

DAY = dt.date(2026, 12, 31)
TODAY = DAY.isoformat()
YESTERDAY = (DAY - dt.timedelta(days=1)).isoformat()
CFG = {"LAKES": {"Sample": {"lat": 0, "lon": 0}}, "SUPPLY_SOURCES": [], "KANNAPOLIS_HUB": [],
       "EXISTING_CAPACITY_MGD": 10, "OWN_COLOR": "x", "NEIGHBOR_COLOR": "y", "UNVERIFIED_COLOR": "z",
       "LAKE_URL": "https://example.org/lakes", "CUBE_HYDRO_URL": "https://example.org/reservoirs"}
KEYS = ("lake:Sample", "usgs:17", "res:Pool", "res:Dam")


def collect(previous, failed=(), hour=18):
    now = dt.datetime.combine(DAY, dt.time(hour), dt.timezone.utc)
    if hour < 5:  # after midnight on the UTC runner, not yet in NC
        now += dt.timedelta(days=1)

    class Date(dt.date):
        @classmethod
        def today(cls):
            return now.date()

    class DateTime(dt.datetime):
        @classmethod
        def now(cls, tz=None):
            return now.astimezone(tz) if tz else now.replace(tzinfo=None)

    def source(name, value):
        def read(*_):
            if name in failed:
                raise RuntimeError("unavailable")
            return value
        return read

    def pool(label, source_name):
        return {"id": label, "source": source_name, "elevation_ft": 50.0}

    clock = SimpleNamespace(date=Date, datetime=DateTime, timedelta=dt.timedelta)
    with tempfile.TemporaryDirectory() as tmp:
        folder = Path(tmp)
        manual = folder / "manual"
        manual.mkdir()
        (manual / "water.json").write_text("{}")
        (folder / "water.json").write_text(json.dumps(previous))
        with (patch.object(common, "dt", clock), patch.object(water, "write_json") as save,
              patch.multiple(water, dt=clock, OUT=folder, MANUAL=manual, repo_constants=lambda *_: CFG,
                             city_lakes=source("concord", ({"Sample": "Full"}, TODAY)),
                             usgs=source("usgs", {"Gauge": {"name": "Gauge", "site_no": "17", "flow_cfs": 50.0}}),
                             noaa=source("noaa", {"Pool": pool("Pool", "NOAA")}),
                             cube=source("cube", ({"Dam": pool("Dam", "Cube Hydro Carolinas")}, TODAY)))):
            water.main()
            return save.call_args.args[1]


class WaterHistoryTest(unittest.TestCase):
    def test_same_day_retry_keeps_successful_readings_without_refreshing_stale_ones(self):
        previous = collect({"history": [{"date": YESTERDAY, "usgs:17": 23.0}]})
        previous["history"][-1]["lake:Sample"] = -4.0
        result = collect(previous, failed={"usgs", "noaa", "cube"})
        self.assertEqual(result["history"][-1], {"date": TODAY, **dict.fromkeys(KEYS, 50.0), "lake:Sample": 0.0})
        self.assertTrue(result["streams"][0]["stale"])
        self.assertIsNone(result["streams"][0]["change_cfs"])

    def test_complete_outage_keeps_only_existing_days(self):
        previous = collect({})
        result = collect(previous, failed={"concord", "usgs", "noaa", "cube"})
        self.assertEqual(result["history"], previous["history"])
        prior_only = {"history": [{"date": YESTERDAY, "res:Dam": 8.0}]}
        self.assertEqual(collect(prior_only, failed={"concord", "usgs", "noaa", "cube"})["history"], prior_only["history"])

    def test_local_day_owns_the_history_and_check_markers(self):
        result = collect({}, hour=1)
        self.assertEqual([h["date"] for h in result["history"]], [TODAY])
        self.assertEqual(set(result["checked"].values()), {TODAY})

    def test_most_recent_earlier_day_wins_even_after_replay(self):
        rows = [{"date": YESTERDAY, "usgs:17": 43.0}, {"date": "2026-12-29", "usgs:17": 5.0}]
        result = collect({"history": rows})
        self.assertEqual(result["streams"][0]["change_cfs"], 7.0)

    def test_stream_median_uses_same_calendar_day_as_history(self):
        cfg = {"USGS_SITES": {"Gauge": {"site_no": "17", "lat": 0, "lon": 0}}, "USGS_IV_URL": "https://example.org"}
        daily = ("agency_cd\tsite_no\tparameter_cd\tmonth_nu\tday_nu\tp50_va\n"
                 "USGS\t17\t00060\t12\t31\t17\nUSGS\t17\t00060\t1\t1\t19\n")
        with patch.object(water, "get", side_effect=['{"value":{"timeSeries":[]}}', daily]):
            self.assertEqual(water.usgs(cfg, DAY)["Gauge"]["median_cfs"], 17)
