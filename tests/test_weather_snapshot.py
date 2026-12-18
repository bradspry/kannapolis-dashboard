"""A forecast outage must not suppress a usable saved or newly received warning."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_weather as weather  # noqa: E402

FIRST = {"id": "one", "event": "Example Watch", "status": "Actual", "expires": "2099-06-15T18:00:00-04:00"}
SECOND = dict(FIRST, id="two", event="Example Advisory")
PERIOD = {"temperature": 64, "startTime": "2026-12-16T12:00:00-05:00"}


def feed(*messages):
    return {"features": [{"properties": row} for row in messages]}


def refresh(alerts, *, fail=(), previous=None, periods=None, hourly=None):
    saved = {}
    def fetch(url):
        if "/points/" in url:
            name = "point"
        elif "/alerts/active" in url:
            name = "alerts"
        elif "/observations/latest" in url:
            name = "observation"
        else:
            name = url
        if name in fail:
            raise RuntimeError("simulated outage")
        replies = {
            "point": {"properties": {"forecast": "daily", "forecastHourly": "hourly", "observationStations": "stations",
                                     "gridId": "EX", "gridX": 1, "gridY": 2}},
            "stations": feed({"stationIdentifier": "ABC", "name": "Example"}),
            "daily": {"properties": {"periods": [PERIOD] if periods is None else periods}},
            "hourly": {"properties": {"periods": [PERIOD] if hourly is None else hourly}},
            "observation": {"properties": {}}, "alerts": alerts,
        }
        return replies[name]

    with tempfile.TemporaryDirectory() as d:
        root = Path(d)
        if previous is not None:
            (root / "weather.json").write_text(json.dumps(previous))
        with (patch.object(weather, "OUT", root), patch.object(weather, "get", fetch),
              patch.object(weather, "log"), patch.object(weather, "write_json", saved.__setitem__)):
            weather.main()
    return saved["weather.json"]


class WeatherSnapshotTest(unittest.TestCase):
    def setUp(self):
        self.old = refresh(feed(FIRST))
        self.old["generated"] = "2026-12-14"
        self.old["snapshot"]["forecast"] = [dict(PERIOD, temperature=45)]

    def test_forecast_loss_still_updates_warnings_without_redating_forecast(self):
        for broken in ("point", "stations", "daily", "hourly"):
            with self.subTest(broken=broken):
                result = refresh(feed(SECOND), previous=self.old, fail={broken})
                self.assertEqual(result["snapshot"]["alerts"], [SECOND])
                self.assertEqual(result["snapshot"]["forecast"], self.old["snapshot"]["forecast"])
                self.assertEqual(result["generated"], self.old["generated"])

    def test_unavailable_alerts_are_not_an_empty_all_clear(self):
        for reply, fail in (({}, set()), (None, {"alerts"}), (feed({}), set())):
            with self.subTest(reply=reply):
                snap = refresh(reply, previous=self.old, fail=fail)["snapshot"]
                self.assertEqual(snap["forecast"], [PERIOD])
                self.assertEqual(snap["alerts"], [FIRST])
        self.assertEqual(refresh(feed(), previous=self.old)["snapshot"]["alerts"], [])

    def test_partial_feed_keeps_valid_siblings_and_existing_warning(self):
        snap = refresh(feed(SECOND, {}), previous=self.old)["snapshot"]
        self.assertCountEqual(snap["alerts"], [FIRST, SECOND])

    def test_matching_warning_without_an_id_is_not_doubled_on_partial_replay(self):
        prior = {k: value for k, value in FIRST.items() if k != "id"}
        changed = dict(prior, description="New details")
        snap = refresh(feed(changed, None), previous=refresh(feed(prior)))["snapshot"]
        self.assertEqual(snap["alerts"], [changed])

    def test_complete_cancellation_can_replace_a_saved_alert(self):
        cancel = dict(SECOND, messageType="Cancel", references=[{"identifier": FIRST["id"]}])
        self.assertEqual(refresh(feed(cancel), previous=self.old)["snapshot"]["alerts"], [cancel])

    def test_partial_cancellation_retires_only_the_named_warning(self):
        old = refresh(feed(FIRST, SECOND))
        cancel = dict(SECOND, id="three", messageType="Cancel", references=[{"identifier": FIRST["id"]}])
        actual = refresh(feed({}, cancel), previous=old)["snapshot"]["alerts"]
        self.assertCountEqual(actual, [cancel, SECOND])

    def test_replaying_an_incomplete_update_does_not_duplicate_or_expire_its_siblings(self):
        expired = dict(FIRST, id="old", ends="2020-01-01T14:30:00Z")
        prior = refresh(feed(FIRST, expired))
        edited = dict(SECOND, event="Updated", description=42)
        for _ in range(3):
            prior = refresh(feed(edited), previous=prior)
            self.assertCountEqual(prior["snapshot"]["alerts"], [edited, FIRST])

    def test_non_displayable_but_complete_test_message_is_not_an_outage(self):
        drill = dict(SECOND, status="Test")
        self.assertEqual(refresh(feed(drill), previous=self.old)["snapshot"]["alerts"], [drill])

    def test_incomplete_or_unzoned_time_does_not_replace_a_valid_warning(self):
        for stamp in (None, "0", "2099-05-01T01:00:00", "2099-02-30T01:00:00Z"):
            with self.subTest(stamp=stamp):
                broken = dict(SECOND, expires=stamp)
                self.assertEqual(refresh(feed(broken), previous=self.old)["snapshot"]["alerts"], [FIRST])

    def test_no_forecast_metadata_on_first_run_remains_a_visible_failure(self):
        with self.assertRaises(RuntimeError):
            refresh(feed(SECOND), fail={"point"})

    def test_missing_observation_does_not_block_other_results(self):
        fresh = refresh(feed(SECOND), previous=self.old, fail={"observation"})["snapshot"]
        self.assertEqual(fresh["forecast"], [PERIOD])
        self.assertEqual(fresh["alerts"], [SECOND])
        self.assertIsNone(fresh["observation"])

    def test_unusable_periods_cannot_erase_an_entire_saved_forecast(self):
        cases = [[None], [{"temperature": 55}], [dict(PERIOD, temperature=None)],
                 [dict(PERIOD, temperature=False)], [dict(PERIOD, startTime="unavailable")]]
        for key in ("periods", "hourly"):
            for rows in cases:
                with self.subTest(key=key, rows=rows):
                    result = refresh(feed(SECOND), previous=self.old, **{key: rows})
                    self.assertEqual(result["snapshot"]["alerts"], [SECOND])
                    self.assertEqual(result["snapshot"]["forecast"], self.old["snapshot"]["forecast"])
                    self.assertEqual(result["generated"], self.old["generated"])

    def test_filter_before_the_48_hour_limit_and_preserve_zero_temperature(self):
        freezing = dict(PERIOD, temperature=0)
        first = dt.datetime.fromisoformat(PERIOD["startTime"])
        periods = [{"startTime": (first + dt.timedelta(hours=i)).isoformat(), "temperature": i} for i in range(50)]
        result = refresh(feed(SECOND), previous=self.old, periods=[{}, freezing], hourly=[None, *periods])
        self.assertEqual(result["snapshot"]["forecast"], [freezing])
        self.assertEqual(result["snapshot"]["hourly"], periods[:48])
        self.assertNotIn("generated", result)  # write_json will add a fresh generated date

    def test_empty_forecast_still_updates_alerts_without_discarding_the_saved_periods(self):
        result = refresh(feed(SECOND), previous=self.old, periods=[])
        self.assertEqual(result["snapshot"]["alerts"], [SECOND])
        self.assertEqual(result["snapshot"]["forecast"], self.old["snapshot"]["forecast"])
        self.assertEqual(result["generated"], self.old["generated"])

    def test_zoned_timestamps_keep_offsets_and_both_repeated_fall_hours(self):
        times = ["2026-03-08T01:00:00-05:00", "2026-03-08T03:00:00-04:00",
                 "2026-11-01T01:00:00-04:00", "2026-11-01T01:00:00-05:00",
                 "2026-11-01T07:00:00Z", "2026-11-01T08:00:00.123+00:00"]
        expected = [dict(PERIOD, startTime=t) for t in times]
        result = refresh(feed(SECOND), previous=self.old, periods=expected, hourly=expected)
        self.assertEqual(result["snapshot"]["forecast"], expected)
        self.assertEqual(result["snapshot"]["hourly"], expected)
        self.assertNotIn("generated", result)

    def test_impossible_or_unzoned_forecast_dates_keep_the_old_forecast_and_its_age(self):
        for stamp in ("20260630", "2026-12-16", "2026-12-16T17:00:00", "2026-02-30T14:00:00Z", "2026-11-01T01:00:00-05:60"):
            for key in ("periods", "hourly"):
                with self.subTest(stamp=stamp, key=key):
                    result = refresh(feed(SECOND), previous=self.old, **{key: [dict(PERIOD, startTime=stamp)]})
                    source = "hourly" if key == "hourly" else "forecast"
                    self.assertEqual(result["snapshot"][source], self.old["snapshot"][source])
                    self.assertEqual(result["snapshot"]["alerts"], [SECOND])
                    self.assertEqual(result["generated"], self.old["generated"])
