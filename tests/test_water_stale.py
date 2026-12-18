"""Cube Hydro's Yadkin lake levels: an old 'Data for hour' fails the source instead of passing as today's reading. Offline."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_water as bw  # noqa: E402
from common import PROBLEM_RE, kannapolis_today  # noqa: E402

CUBE_URL = "https://ww4.cubecarolinas.com/lake/levels?orgID=3"
CFG = {"LAKES": {}, "USGS_SITES": {}, "NOAA_LAKES": {}, "SUPPLY_SOURCES": [], "KANNAPOLIS_HUB": [35.49, -80.62], "EXISTING_CAPACITY_MGD": 24,
       "OWN_COLOR": "#1", "NEIGHBOR_COLOR": "#2", "UNVERIFIED_COLOR": "#3", "LAKE_URL": "https://example.test/concord",
       "CUBE_HYDRO_URL": CUBE_URL, "NOAA_GAUGE_URL": "https://example.test/noaa", "USGS_IV_URL": "https://example.test/usgs",
       "CUBE_LAKES": {"High Rock": {"display": "High Rock Lake", "lat": 35.668, "lon": -80.308},
                      "Tuckertown": {"display": "Tuckertown Reservoir", "lat": 35.542, "lon": -80.198}}}


def page(hour: str) -> str:
    """The shape of Cube Hydro's lake-levels page (GridView1 table, FormView1 timestamp)."""
    rows = "".join(f'<tr bgcolor="White"><td><font color="#333333">{n}</font></td><td><font color="#333333">{e}</font></td>'
                   f'<td><font color="#333333">{b}</font></td><td><img src="fluctuate_S.gif" /></td></tr>'
                   for n, e, b in (("High Rock", "647.58", "7.42"), ("Tuckertown", "594.48", "1.52"), ("Falls", "360.53", "3.47")))
    return (f'<table cellspacing="0" cellpadding="4" id="GridView1"><tr><th scope="col">Lake</th></tr>{rows}</table>'
            f'<table id="FormView1"><tr><td><em>Data for hour</em>: <span id="FormView1_timestmpLabel">{hour}</span></td></tr></table>')


class CubeFreshnessTest(unittest.TestCase):
    def setUp(self):
        self._get = bw.get

    def tearDown(self):
        bw.get = self._get

    def test_frozen_hour_fails(self):
        bw.get = lambda url, **kw: page("2/16/2026 4:00 PM")
        with self.assertRaisesRegex(RuntimeError, "2/16/2026 4:00 PM"):
            bw.cube(CFG)

    def test_current_hour_reads(self):
        hour = (dt.datetime.now() - dt.timedelta(hours=3)).strftime("%m/%d/%Y %I:%M %p").lstrip("0").replace("/0", "/")
        bw.get = lambda url, **kw: page(hour)
        got, at = bw.cube(CFG)
        self.assertEqual(at, hour)
        self.assertEqual(sorted(got), ["High Rock", "Tuckertown"])
        self.assertEqual(got["High Rock"]["ft_below_full"], 7.42)

    def test_unreadable_hour_still_reads(self):
        bw.get = lambda url, **kw: page("")
        got, _ = bw.cube(CFG)
        self.assertEqual(len(got), 2)


class WaterMainFrozenCubeTest(unittest.TestCase):
    """main() keeps the last Yadkin reading marked stale, adds no history for it, and reports the problem."""

    def test_frozen_page_is_stale_and_reported(self):
        today = kannapolis_today()
        yesterday = (today - dt.timedelta(days=1)).isoformat()
        with tempfile.TemporaryDirectory() as d:
            out, manual = Path(d) / "out", Path(d) / "manual"
            out.mkdir(), manual.mkdir()
            (manual / "water.json").write_text("{}")
            res = [{"id": "High Rock", "name": "High Rock Lake", "elevation_ft": 647.58, "ft_below_full": 7.42, "source": "Cube Hydro Carolinas", "url": CUBE_URL}]
            (out / "water.json").write_text(json.dumps({"reservoirs": res, "cube_updated": "2/16/2026 4:00 PM", "checked": {"cube": yesterday},
                                                        "history": [{"date": yesterday, "res:High Rock": 647.58}]}))
            written, logged = {}, []

            def fake_get(url, **kw):
                if url == CUBE_URL:
                    return page("2/16/2026 4:00 PM")
                raise RuntimeError("offline")

            saved = {k: getattr(bw, k) for k in ("get", "repo_constants", "OUT", "MANUAL", "write_json", "log")}
            bw.get, bw.repo_constants, bw.OUT, bw.MANUAL = fake_get, lambda *a, **kw: CFG, out, manual
            bw.write_json, bw.log = (lambda name, data: written.update({name: data})), logged.append
            try:
                bw.main()
            finally:
                for k, v in saved.items():
                    setattr(bw, k, v)
        w = written["water.json"]
        (hr,) = w["reservoirs"]
        self.assertTrue(hr["stale"])
        self.assertEqual(w["checked"]["cube"], yesterday)
        self.assertFalse(any("res:High Rock" in h for h in w["history"] if h["date"] == today.isoformat()))
        self.assertTrue(any(m.startswith("water: cube failed") and PROBLEM_RE.search(m) for m in logged), logged)

    def test_stale_reading_has_no_change(self):
        """A kept reading isn't 'steady' since yesterday; it has no day-over-day change at all."""
        today = kannapolis_today()
        days = [(today - dt.timedelta(days=n)).isoformat() for n in (3, 2)]
        with tempfile.TemporaryDirectory() as d:
            out, manual = Path(d) / "out", Path(d) / "manual"
            out.mkdir(), manual.mkdir()
            (manual / "water.json").write_text("{}")
            res = [{"id": "High Rock", "name": "High Rock Lake", "elevation_ft": 647.58, "ft_below_full": 7.42, "source": "Cube Hydro Carolinas", "url": CUBE_URL, "change_ft": -0.4}]
            (out / "water.json").write_text(json.dumps({"reservoirs": res, "checked": {"cube": days[1]},
                                                        "history": [{"date": days[0], "res:High Rock": 647.98}, {"date": days[1], "res:High Rock": 647.58}]}))
            written = {}

            def offline(url, **kw):
                raise RuntimeError("offline")

            saved = {k: getattr(bw, k) for k in ("get", "repo_constants", "OUT", "MANUAL", "write_json", "log")}
            bw.get, bw.repo_constants, bw.OUT, bw.MANUAL = offline, lambda *a, **kw: CFG, out, manual
            bw.write_json, bw.log = (lambda name, data: written.update({name: data})), lambda msg: None
            try:
                bw.main()
            finally:
                for k, v in saved.items():
                    setattr(bw, k, v)
        (hr,) = written["water.json"]["reservoirs"]
        self.assertTrue(hr["stale"])
        self.assertIsNone(hr["change_ft"])


if __name__ == "__main__":
    unittest.main()
