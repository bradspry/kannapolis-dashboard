"""Annual commute refresh, using in-memory compressed tables only."""
import gzip
import io
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_commute as commute  # noqa: E402


def table(header, rows):
    return gzip.compress((header + "\n" + "".join(row + "\n" for row in rows)).encode())


def block(i):
    return f"37{i:013d}"


def flow(work, home, n=1):
    return f"{work},{home},{n}," + ",".join(str(n if k.endswith("1") else 0) for k in commute.COLS)


def files(year=2025, places=2):
    crosswalk = ["tabblk2020,stplc,ctyname,stplcname,blklondd,blklatdd",
                 [f"{block(0)},{commute.KANNAPOLIS},County,City,0,0"]
                 + [f"{block(i)},{3700000+i},County,Area {i:02} town,1,1" for i in range(1, places + 1)]]
    return {
        "nc/nc_xwalk.csv.gz": crosswalk,
        f"nc/od/nc_od_main_JT01_{year}.csv.gz": [
            OD, [flow(block(0), block(0), 3), flow(block(0), block(1), 2)]
            + [flow(block(i), block(0)) for i in range(1, places + 1)]],
        f"nc/od/nc_od_aux_JT01_{year}.csv.gz": [OD, [flow(block(0), OTHER, 4)]],
        f"sc/od/sc_od_aux_JT01_{year}.csv.gz": [OD, [flow(OTHER, block(0), 5)]],
    }


OTHER = "45" + "0" * 13
OD = "w_geocode,h_geocode,S000," + ",".join(commute.COLS)


def collect(year=2025, *, prev=None, tables=None, rejected=False):
    tables = files(year) if tables is None else tables
    reads = []

    def source(req, **kwargs):
        key = req.full_url.removeprefix(commute.BASE + "/")
        if key == "nc/od/":
            return io.BytesIO(f"nc_od_main_JT01_{year}.csv.gz".encode())
        reads.append(key)
        return io.BytesIO(table(*tables[key]))

    store = Mock()
    store.__truediv__ = Mock(return_value=Mock(read_text=lambda: json.dumps(prev if prev is not None else {})))
    with (patch.object(commute.urllib.request, "urlopen", source),
          patch.multiple(commute, OUT=store, log=lambda msg: None),
          patch.object(commute, "write_json") as save):
        if rejected:
            try:
                commute.main()
            except RuntimeError:
                pass
            save.assert_not_called()
            return None, reads
        commute.main()
        save.assert_called_once()
        assert save.call_args.args[0] == "commute.json"
        return save.call_args.args[1], reads


class CommuterRefresh(unittest.TestCase):
    def test_complete_current_year_reads_directory_only(self):
        saved, reads = collect()
        self.assertEqual(len(reads), 4)
        self.assertEqual(saved["totals"], {"live_and_work": 3, "commute_out": 7, "commute_in": 6,
                                           "residents_working": 10, "jobs_here": 9})
        self.assertEqual(collect(prev=saved, rejected=True)[1], [])

    def test_stale_directory_listing_cannot_roll_back_the_year(self):
        saved, _ = collect()
        self.assertEqual(collect(2024, prev=saved, rejected=True)[1], [])

    def test_header_only_table_never_commits_a_new_year(self):
        saved, _ = collect(2024)
        for name in list(files())[1:]:
            with self.subTest(source=name):
                tables = files()
                tables[name][1].clear()
                collect(prev=saved, tables=tables, rejected=True)

    def test_city_absent_from_main_table_is_not_a_completed_refresh(self):
        tables = files()
        tables["nc/od/nc_od_main_JT01_2025.csv.gz"][1] = [flow(block(1), block(2))]
        collect(tables=tables, rejected=True)

    def test_populated_interstate_tables_need_not_have_local_commuters(self):
        tables = files()
        tables["nc/od/nc_od_aux_JT01_2025.csv.gz"][1] = [flow(block(1), OTHER)]
        tables["sc/od/sc_od_aux_JT01_2025.csv.gz"][1] = [flow(OTHER, block(1))]
        saved, _ = collect(tables=tables)
        self.assertEqual(saved["out_to_sc"], 0)
        self.assertEqual(saved["in_from_states"], [])

    def test_same_year_with_incomplete_counts_is_retried(self):
        saved, _ = collect()
        for invalid in ({"year": 2025}, {**saved, "out": []}, {**saved, "bands": {}}):
            with self.subTest(fields=list(invalid)):
                result, reads = collect(prev=invalid)
                self.assertEqual(result, saved)
                self.assertEqual(len(reads), 4)

    def test_count_disagreement_must_not_publish_or_block_a_retry(self):
        tables = files()
        header, rows = tables["nc/od/nc_od_main_JT01_2025.csv.gz"]
        fields = rows[0].split(",")
        fields[header.split(",").index("SA01")] = "0"  # three workers, but no age counts
        rows[0] = ",".join(fields)
        previous, _ = collect(2024)
        collect(prev=previous, tables=tables, rejected=True)
        corrected, _ = collect(prev=previous)
        self.assertEqual(corrected["year"], 2025)
        self.assertEqual(corrected["totals"]["live_and_work"], 3)

    def test_ties_at_the_cut_are_independent_of_csv_order(self):
        tables = files(places=27)
        first, _ = collect(tables=tables)
        for _, rows in tables.values():
            rows.reverse()
        reverse, _ = collect(tables=tables)
        self.assertEqual(reverse, first)
        self.assertEqual(len(first["out"]), 25)
        self.assertEqual(first["out_other"], 2)
        self.assertEqual(first["totals"]["commute_out"], 32)
