"""CivicClerk agenda identity and cancellation controls; synthetic meetings only."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_meetings as city  # noqa: E402
import build_notices as notices  # noqa: E402

TODAY = dt.date(2026, 12, 16)
HEARING = [{"section": "Public Hearings", "items": ["Example project"], "files": [None]}]


def calendar(old_id, new_id, title="City Council", old_file=9):
    event = {"id": new_id, "eventName": title, "startDateTime": "2026-12-21T18:00:00Z",
             "publishedFiles": [{"type": "Agenda", "fileId": 9}]}
    old = {"id": old_id, "agenda_items": HEARING, "speakers": True}
    if old_file is not None:
        old["agenda_page"] = f"{city.PORTAL}/event/{old_id}/files/agenda/{old_file}"

    def page(path, params):
        assert path == "Events"
        return {"value": [event] if not params["$skip"] else []}

    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        out = root / "meetings.json"
        out.write_text(json.dumps({"meetings": [old]}))

        def save(name, data):
            assert name == out.name
            out.write_text(json.dumps(data))

        with (patch.multiple(city, OUT=root, get=page, kannapolis_today=lambda: TODAY, write_json=save, log=lambda _: None),
              patch.multiple(notices, OUT=root, kannapolis_today=lambda: TODAY),
              patch.object(city, "agenda_items", side_effect=TimeoutError()) as details):
            city.main()
            [meeting] = json.loads(out.read_text())["meetings"]
            return meeting, notices.hearings(), details.call_count


class HearingContinuityTests(unittest.TestCase):
    def test_same_event_and_file_survive_a_change_in_id_representation(self):
        for old, current in [(77, "77"), ("77", 77), (77, 77)]:
            with self.subTest(old=old, current=current):
                entry, hearings, reads = calendar(old, current)
                self.assertEqual(entry["id"], current)
                self.assertEqual([h["title"] for h in hearings], ["Example project"])
                self.assertTrue(entry["speakers"])
                self.assertEqual(reads, 1)

    def test_id_conversion_does_not_reuse_a_different_or_unconfirmed_file(self):
        for old, current, file in [(77, "77", 8), ("77", 77, None), (77, "077", 9), (76, 77, 9)]:
            with self.subTest(old=old, current=current, file=file):
                self.assertEqual(calendar(old, current, old_file=file)[1], [])

    def test_explicit_cancellation_does_not_republish_a_hearing(self):
        for name in ["Cancelled — December 21, 2026, City Council", "CANCELED: City Council",
                     "City Council – Canceled", "City Council (Cancelled)"]:
            with self.subTest(name=name):
                entry, hearings, reads = calendar(77, 77, name)
                self.assertEqual((entry["title"], entry["canceled"]), ("City Council", True))
                self.assertEqual((hearings, reads), ([], 0))

    def test_discussing_canceled_contracts_does_not_cancel_a_meeting(self):
        for name in ["Canceled contracts review", "City Council — canceled projects", "Council on cancellations"]:
            with self.subTest(name=name):
                entry, hearings, reads = calendar(77, 77, name)
                self.assertEqual((entry["title"], entry["canceled"]), (name, False))
                self.assertEqual((len(hearings), reads), (1, 1))
