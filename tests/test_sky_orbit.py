"""Tonight's Sky: the Space Station's orbit file is read once a day, also on days with no visible passes. Offline."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_sky  # noqa: E402


def run(old: dict, asked: list, *, response=None) -> dict:
    """build_sky.main() over a previous sky.json, only an optional local station file (each URL asked for is noted); returns its sky.json."""
    wrote, saved = {}, (build_sky.OUT, build_sky.get, build_sky.write_json, build_sky.log)
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "sky.json").write_text(json.dumps(old))

        def down(url, accept="application/json"):
            asked.append(url)
            if url == build_sky.OEM and response is not None:
                return response
            raise OSError("503 Service Unavailable")
        build_sky.OUT, build_sky.get, build_sky.log = Path(d), down, lambda *a: None
        build_sky.write_json = lambda name, data: wrote.__setitem__(name, data)
        try:
            build_sky.main()
        finally:
            build_sky.OUT, build_sky.get, build_sky.write_json, build_sky.log = saved
    return wrote["sky.json"]


class OrbitOnceADayTest(unittest.TestCase):
    def test_no_passes_keeps_the_days_read(self):
        read = dt.datetime.now(build_sky.ET).isoformat(timespec="minutes")
        asked = []
        sky = run({"passes": [], "orbit_read": read}, asked)
        self.assertEqual(sky["orbit_read"], read)
        run(sky, asked)  # the next half-hourly run
        self.assertNotIn(build_sky.OEM, asked)

    def test_passes_from_before_tracks_are_read_again(self):
        later = (dt.datetime.now(build_sky.ET) + dt.timedelta(hours=5)).isoformat(timespec="seconds")
        sky = run({"passes": [{"start": later, "max": 40}], "orbit_read": dt.datetime.now(build_sky.ET).isoformat(timespec="minutes")}, [])
        self.assertEqual(sky["orbit_read"], "")

    def test_empty_data_keeps_the_prior_future_notice_and_retries(self):
        now = dt.datetime.now(build_sky.ET)
        read = (now - dt.timedelta(days=1)).isoformat(timespec="minutes")
        expired = {"start": (now - dt.timedelta(hours=4)).isoformat(timespec="seconds"), "track": []}
        future = {"start": (now + dt.timedelta(hours=5)).isoformat(timespec="seconds"), "track": []}
        asked = []
        sky = run({"passes": [expired, future], "orbit_read": read}, asked, response="<oem/>")
        self.assertEqual(sky["passes"], [future])
        self.assertEqual(sky["orbit_read"], read)
        run(sky, asked)
        self.assertEqual(asked.count(build_sky.OEM), 2)

    def test_no_sample_interval_in_the_next_ten_days_is_not_a_forecast(self):
        now = dt.datetime.now(build_sky.ET).timestamp()
        for offsets in [(0,), (-120, -30), (11 * 86400, 12 * 86400), (60, 60)]:
            samples = [(now + offset, (), ()) for offset in offsets]
            with (self.subTest(offsets=offsets), patch.object(build_sky, "oem_states", return_value=samples),
                  patch.object(build_sky, "station_passes", return_value=[]) as predict):
                asked = []
                first = run({}, asked, response="mock")
                self.assertFalse(first.get("orbit_read"))
                run(first, asked)
                self.assertEqual(asked.count(build_sky.OEM), 2)
                predict.assert_not_called()

    def test_a_current_file_with_no_visible_passes_is_cached(self):
        now = dt.datetime.now(build_sky.ET)
        samples = [(now.timestamp() + offset, (), ()) for offset in (-30, 600)]
        with (patch.object(build_sky, "oem_states", return_value=samples),
              patch.object(build_sky, "station_passes", return_value=[]) as predict):
            asked = []
            first = run({}, asked, response="mock")
            self.assertEqual(first["passes"], [])
            self.assertEqual(first["orbit_read"][:10], now.date().isoformat())
            run(first, asked)
            self.assertEqual(asked.count(build_sky.OEM), 1)
            predict.assert_called_once_with(samples)


if __name__ == "__main__":
    unittest.main()
