"""City, county and recording calendars must not publish a truncated CivicClerk window."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_meetings as city  # noqa: E402
import build_rowan as county  # noqa: E402
import build_videos as recordings  # noqa: E402

FIRST = {"id": 17, "eventName": "City Council", "startDateTime": "2026-12-16T18:00:00Z"}
SECOND = dict(FIRST, id=18, startDateTime="2026-12-17T18:00:00Z")


class CivicPagesTest(unittest.TestCase):
    def collect(self, source, pages, incomplete=False):
        calls = []

        def get(path, params):
            self.assertEqual(path, "Events")
            calls.append(params["$skip"])
            return pages[len(calls) - 1]

        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            (directory / "rowan.json").write_text(json.dumps({"portal": "https://example.org"}))
            with (patch.multiple(city, get=get, OUT=directory), patch.object(city, "write_json") as write_city,
                  patch.multiple(county, get=get, OUT=directory, MANUAL=directory, commissioners=lambda: []),
                  patch.object(county, "write_json") as write_county):
                def run():
                    if source == "videos":
                        return recordings.older_council_meetings(["2026-12-16", "2026-12-17"], {})
                    (city if source == "city" else county).main()
                    return (write_city if source == "city" else write_county).call_args.args[1]["meetings"]

                if incomplete:
                    with self.assertRaisesRegex(RuntimeError, "CivicClerk"):
                        run()
                    write_city.assert_not_called()
                    write_county.assert_not_called()
                    return calls
                return calls, run()

    def test_missing_value_cannot_silently_end_a_calendar(self):
        for source in ("city", "county", "videos"):
            with self.subTest(source=source):
                self.collect(source, [{"value": [FIRST]}, {}], incomplete=True)

    def test_overlapping_pages_do_not_duplicate_or_replace_meetings(self):
        for source in ("city", "county", "videos"):
            with self.subTest(source=source):
                pages = [{"value": [FIRST]}, {"value": [FIRST, SECOND]}, {"value": []}]
                self.assertEqual(self.collect(source, pages, incomplete=True), [0, 1])

    def test_inconsistent_total_is_not_a_clean_end(self):
        for source in ("city", "county", "videos"):
            with self.subTest(source=source):
                self.collect(source, [{"value": [FIRST], "@odata.count": 2}, {"value": []}], incomplete=True)

    def test_exact_limit_requires_empty_tail_not_truncation(self):
        def get(path, params):
            return {"value": [FIRST, SECOND][params["$skip"]:params["$skip"] + 1], "@odata.count": "2"}

        self.assertEqual(city.event_pages(get, {}, limit=2), [FIRST, SECOND])
        with self.assertRaisesRegex(RuntimeError, "CivicClerk"):
            city.event_pages(get, {}, limit=1)

    def test_malformed_and_inconsistent_metadata_fail_closed(self):
        for bad in [None, {"value": None}, {"value": [{}]}, {"value": [None]}, {"value": [], "@odata.nextLink": "more"},
                    {"value": [], "@odata.count": False}, {"value": [], "@odata.count": 2}]:
            with self.subTest(payload=bad):
                def get(path, params):
                    return bad if params["$skip"] else {"value": [FIRST], "@odata.count": 1}

                with self.assertRaisesRegex(RuntimeError, "CivicClerk"):
                    city.event_pages(get, {})

    def test_empty_calendar_and_different_events_at_the_same_hour(self):
        self.assertEqual(city.event_pages(lambda *_: {"value": []}, {}), [])
        pair = [FIRST, dict(FIRST, id=19)]
        self.assertEqual(city.event_pages(lambda _, p: {"value": pair[p["$skip"]:]}, {}), pair)

    def test_distinct_pages_require_explicit_empty_tail(self):
        for source in ("city", "county", "videos"):
            with self.subTest(source=source):
                calls, records = self.collect(source, [{"value": [FIRST]}, {"value": [SECOND]}, {"value": []}])
                self.assertEqual(calls, [0, 1, 2])
                self.assertEqual(len(records), 2)

    def test_rowan_keeps_calendar_and_readable_files_beside_incomplete_ones(self):
        files = [None, {"type": 3, "fileId": 8}, {"type": "Agenda", "fileId": "pending"},
                 {"type": "Agenda", "fileId": 71, "sort": "10"},
                 {"type": "Agenda", "fileId": "72", "sort": 2},
                 {"type": "Agenda Packet", "fileId": 81}, {"type": "Minutes", "fileId": "82"},
                 {"type": "Notice", "fileId": 83}]
        pages = [{"value": [dict(FIRST, publishedFiles=files)]}, {"value": [SECOND]}, {"value": []}]
        calls, (one, two) = self.collect("county", pages)
        self.assertEqual(calls, [0, 1, 2])
        self.assertEqual(one["agenda"], "https://example.org/event/17/files/agenda/72")
        self.assertEqual((one["packet"], one["minutes"], one["notice"]),
                         (county.file_url(81), county.file_url(82), county.file_url(83)))
        self.assertEqual(two["page"], "https://example.org/event/18/files")

    def test_rowan_does_not_link_placeholder_numbers_or_assume_a_list(self):
        for files in ({"pending": True}, [{"type": "Agenda", "fileId": True},
                                         {"type": "Agenda Packet", "fileId": -1},
                                         {"type": "Minutes", "fileId": " "},
                                         {"type": "Notice", "fileId": 0}]):
            with self.subTest(files=files):
                _, rows = self.collect("county", [{"value": [dict(FIRST, publishedFiles=files)]}, {"value": []}])
                self.assertEqual(len(rows), 1)
                self.assertTrue(all(rows[0][k] is None for k in ("agenda", "packet", "minutes", "notice")))
