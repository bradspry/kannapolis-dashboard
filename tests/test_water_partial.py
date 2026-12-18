"""Synthetic lake tables, gauge outages, and saved water snapshots. No real fetches."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_water as water  # noqa: E402
from common import PROBLEM_RE, kannapolis_today  # noqa: E402

TODAY = kannapolis_today()
YESTERDAY = (TODAY - dt.timedelta(days=1)).isoformat()
SITES = ("concord", "noaa", "cube")
LAKES = ("Fisher", "Concord")
NAMES = ("West", "East")
STATIONS = ("Lower", "Upper")
CFG = {
    "LAKES": {name: {"lat": 0, "lon": 0} for name in LAKES},
    "NOAA_LAKES": {name: {"display": name, "lat": 0, "lon": 0, "full_pool": 50} for name in NAMES},
    "CUBE_LAKES": {name: {"display": name, "lat": 0, "lon": 0} for name in STATIONS},
    "USGS_SITES": {}, "KANNAPOLIS_HUB": [], "SUPPLY_SOURCES": [], "EXISTING_CAPACITY_MGD": 10,
    "OWN_COLOR": "x", "NEIGHBOR_COLOR": "y", "UNVERIFIED_COLOR": "z",
    "LAKE_URL": "https://example.org/lakes", "NOAA_GAUGE_URL": "https://example.org/pool",
    "CUBE_HYDRO_URL": "https://example.org/dams",
}


def previous():
    return {"checked": dict.fromkeys(SITES, YESTERDAY), "history": [],
            "city_lakes": [{"key": x, "name": x, "inches": -2, "level": '2" Below Full', "updated": YESTERDAY} for x in LAKES],
            "reservoirs": [{"id": x, "name": x, "source": src, "elevation_ft": 41, "ft_below_full": 9, "at": YESTERDAY}
                           for src, names in (("NOAA", NAMES), ("Cube Hydro Carolinas", STATIONS)) for x in names]}


def collect(issues=None, old=None):
    issues = issues or {}
    logs, calls = [], []

    def read(url, **kwargs):
        calls.append(url)
        if url == CFG["LAKE_URL"]:
            return "".join(f"<p>{x.upper() if issues.get('upper') else x}</p><p>Full</p>" for x in LAKES if x not in issues)
        if url == CFG["CUBE_HYDRO_URL"]:
            rows = "".join(f"<tr><td>{x}</td><td>{issues.get(x, 48)}</td><td>2</td></tr>"
                           for x in STATIONS if issues.get(x) != "missing")
            return f'<table id="GridView1">{rows}</table>'
        if url.startswith(CFG["NOAA_GAUGE_URL"] + "/"):
            name = url.rsplit("/", 1)[1]
            if issues.get(name) == "offline":
                raise RuntimeError("offline fixture")
            return json.dumps({"status": {"observed": {"primary": issues.get(name, 48), "validTime": TODAY.isoformat()}}})
        raise AssertionError(url)

    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        manual = out / "manual"
        manual.mkdir()
        (manual / "water.json").write_text("{}")
        (out / "water.json").write_text(json.dumps(previous() if old is None else old))
        with (patch.object(water, "write_json") as save,
              patch.multiple(water, OUT=out, MANUAL=manual, repo_constants=lambda *_: CFG, usgs=lambda *_: {},
                             get=read, log=logs.append)):
            water.main()
            return save.call_args.args[1], logs, calls


class PartialLakeTest(unittest.TestCase):
    def test_complete_table_keeps_source_labels_case_insensitive(self):
        result, logs, calls = collect({"upper": True})
        self.assertEqual([r["inches"] for r in result["city_lakes"]], [0, 0])
        self.assertEqual([r["elevation_ft"] for r in result["reservoirs"]], [48] * 4)
        self.assertFalse(any(PROBLEM_RE.search(x) for x in logs), logs)
        self.assertEqual(len(calls), 4)

    def test_only_the_unreadable_lake_uses_the_previous_reading(self):
        result, logs, _ = collect({"Fisher": "missing"})
        saved, fresh = result["city_lakes"]
        self.assertTrue(saved.get("stale"))
        self.assertEqual((saved["inches"], saved["updated"], saved["change_in"]), (-2, YESTERDAY, None))
        self.assertEqual(fresh["inches"], 0)
        self.assertNotIn("lake:Fisher", result["history"][-1])
        self.assertEqual(result["checked"]["concord"], YESTERDAY)
        self.assertTrue(any(PROBLEM_RE.search(x) for x in logs), logs)

    def check_pool(self, source, names, problem):
        result, logs, calls = collect({names[0]: problem})
        by_id = {r["id"]: r for r in result["reservoirs"]}
        saved, fresh = (by_id[x] for x in names)
        self.assertEqual((saved["elevation_ft"], saved.get("stale"), saved["change_ft"]), (41, True, None))
        self.assertEqual((fresh["elevation_ft"], fresh.get("stale", False)), (48, False))
        self.assertNotIn("res:" + names[0], result["history"][-1])
        self.assertEqual(result["history"][-1]["res:" + names[1]], 48)
        self.assertEqual(result["checked"][source], YESTERDAY)
        self.assertTrue(any(PROBLEM_RE.search(x) for x in logs), logs)
        self.assertEqual(len(calls), 4)

    def test_noaa_timeout_keeps_healthy_sibling(self):
        self.check_pool("noaa", NAMES, "offline")

    def test_noaa_missing_reading_is_not_a_success(self):
        self.check_pool("noaa", NAMES, -999)

    def test_partial_table_carries_only_the_absent_dam(self):
        self.check_pool("cube", STATIONS, "missing")

    def test_unreadable_pool_does_not_revert_the_other_dam(self):
        self.check_pool("cube", STATIONS, "N/A")

    def test_outage_does_not_bring_back_removed_stations(self):
        old = previous()
        old["reservoirs"].append({"id": "Removed", "elevation_ft": 7, "source": "NOAA"})
        result, _, _ = collect(dict.fromkeys(NAMES, "offline"), old)
        self.assertEqual([r["id"] for r in result["reservoirs"]], [*NAMES, *STATIONS])

    def test_cold_partial_snapshot_does_not_invent_a_reading(self):
        result, _, _ = collect({"Fisher": "missing", "West": -999, "Lower": "missing"}, old={})
        self.assertEqual(result["history"], [{"date": TODAY.isoformat(), "lake:Concord": 0, "res:East": 48, "res:Upper": 48}])
        self.assertFalse(set(SITES).intersection(result["checked"]))
        self.assertFalse(any(x.get("stale") for x in result["reservoirs"]))

    def test_zero_is_a_new_observation(self):
        result, _, _ = collect({"West": 0, "Lower": 0})
        values = result["history"][-1]
        self.assertEqual((values["res:West"], values["res:Lower"]), (0, 0))
        self.assertTrue(all(result["checked"][src] == TODAY.isoformat() for src in SITES))
