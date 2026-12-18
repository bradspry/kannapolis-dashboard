"""Bid refreshes and hearing calendars have independent inputs."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_notices as notices  # noqa: E402


OLD = {"title": "Prior item", "board": "Council", "kind": "Hearing",
       "url": "https://example.org/item", "start": "2026-12-14T18:00"}
BIDS = """<table><tr><th>Bid #</th><th>Title</th><th>File</th>
<th>Due</th><th>Addenda</th><th>Status</th></tr>
<tr><td>55</td><td>Park work</td><td></td><td>December 30, 2026 5 pm</td>
<td></td><td>Open</td></tr></table>"""


def refresh(raw, saved=True):
    with tempfile.TemporaryDirectory() as folder:
        root = Path(folder)
        if saved:
            stale = dict(OLD, start="2026-12-13T18:00")
            (root / "notices.json").write_text(json.dumps({"hearings": [stale, OLD]}))
        if raw is not None:
            (root / "meetings.json").write_text(raw)
        with (patch.multiple(notices, OUT=root, fetch=lambda _: BIDS,
                             kannapolis_today=lambda: dt.date(2026, 12, 14)),
              patch.object(notices, "write_json") as save):
            notices.main()
            save.assert_called_once()
            return save.call_args.args[1]


class NoticeCalendarTests(unittest.TestCase):
    def test_unavailable_calendar_keeps_unexpired_hearings_and_refreshes_bids(self):
        for raw in (None, "{}", '{"meetings":null}', "[]", '{"meetings":'):
            with self.subTest(raw=raw):
                result = refresh(raw)
                self.assertEqual(result["hearings"], [OLD])
                self.assertEqual([row["number"] for row in result["bids"]], ["55"])

    def test_complete_empty_or_canceled_calendar_clears_previous_list(self):
        for rows in ([], [{"start": OLD["start"], "canceled": True}], [{"start": OLD["start"]}]):
            with self.subTest(rows=rows):
                self.assertEqual(refresh(json.dumps({"meetings": rows}))["hearings"], [])

    def test_bids_still_refresh_with_no_previous_calendar(self):
        result = refresh(None, saved=False)
        self.assertEqual(result["hearings"], [])
        self.assertEqual([row["number"] for row in result["bids"]], ["55"])
