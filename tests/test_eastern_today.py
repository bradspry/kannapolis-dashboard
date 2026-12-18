"""'Today' is Kannapolis's day, not the runner's UTC day: an evening refresh during a 6 PM meeting keeps that
meeting's agenda and public hearings, and stamps today's date. Offline: CivicClerk answers from memory."""
import contextlib
import datetime as dt
import io
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import common  # noqa: E402
import build_meetings  # noqa: E402
import build_notices  # noqa: E402

NOW = dt.datetime(2026, 12, 15, 0, 30, tzinfo=dt.timezone.utc)  # 7:30 PM Monday Dec. 14 in Kannapolis, mid council meeting


class RunnerDate(dt.date):
    @classmethod
    def today(cls):  # a GitHub runner's local date: UTC
        return NOW.date()


class RunnerDatetime(dt.datetime):
    @classmethod
    def now(cls, tz=None):
        return NOW.astimezone(tz) if tz else NOW.replace(tzinfo=None)


RUNNER_DT = types.SimpleNamespace(**{**{k: getattr(dt, k) for k in dir(dt) if not k.startswith("_")}, "date": RunnerDate, "datetime": RunnerDatetime})

EVENT = {"id": 77, "eventName": "Kannapolis City Council", "categoryName": "City Council", "startDateTime": "2026-12-14T18:00:00Z",
         "publishedFiles": [{"type": "Agenda", "name": "Agenda", "fileId": 9}], "hasAgenda": True}
AGENDA = {"items": [{"agendaObjectItemName": "Speakers from the Floor", "sortOrder": 1, "childItems": []},
                    {"agendaObjectItemName": "Public Hearings", "sortOrder": 2,
                     "childItems": [{"agendaObjectItemName": "Rezoning Z-26-07, 1200 Dale Earnhardt Blvd", "sortOrder": 1}]}]}


def civicclerk(path, params):
    if path == "Events":
        return {"value": [EVENT] if params["$skip"] == 0 else []}
    return {"Events/77": {"agendaId": 5}, "Meetings/5": AGENDA}[path]


class EasternTodayTest(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        self.out = tmp / "data" / "generated"
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        for mod in (common, build_meetings, build_notices):
            stack.enter_context(mock.patch.object(mod, "dt", RUNNER_DT))
        stack.enter_context(mock.patch.object(common, "ROOT", tmp))
        stack.enter_context(mock.patch.object(common, "OUT", self.out))
        stack.enter_context(mock.patch.object(build_meetings, "OUT", self.out, create=True))
        stack.enter_context(mock.patch.object(build_notices, "OUT", self.out))
        stack.enter_context(mock.patch.object(build_meetings, "get", civicclerk))
        stack.enter_context(contextlib.redirect_stderr(io.StringIO()))

    def test_kannapolis_today_is_the_eastern_date(self):
        self.assertEqual(common.kannapolis_today(), dt.date(2026, 12, 14))

    def test_evening_run_keeps_tonights_agenda_and_hearings(self):
        build_meetings.main()
        data = json.loads((self.out / "meetings.json").read_text())
        self.assertEqual(data["generated"], "2026-12-14")
        m = data["meetings"][0]
        self.assertTrue(m.get("agenda_items"), "tonight's agenda was dropped")
        self.assertTrue(m["speakers"])
        self.assertEqual([h["title"] for h in build_notices.hearings()], ["Rezoning Z-26-07, 1200 Dale Earnhardt Blvd"])


if __name__ == "__main__":
    unittest.main()
