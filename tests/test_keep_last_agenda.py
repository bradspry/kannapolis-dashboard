"""A failed CivicClerk agenda read keeps the agenda items read last time (and so the meeting's public hearings)
instead of dropping them. Offline: CivicClerk and YouTube answer from memory."""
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
import build_videos  # noqa: E402

TODAY = dt.date(2026, 12, 16)


class Today(dt.date):
    @classmethod
    def today(cls):
        return TODAY


ITEMS = [{"section": "Public Hearings", "items": ["Rezoning Z-26-07, 1200 Dale Earnhardt Blvd"], "files": [None]}]
EVENT = {"id": 77, "eventName": "Kannapolis City Council", "categoryName": "City Council", "startDateTime": "2026-12-21T18:00:00Z",
         "publishedFiles": [{"type": "Agenda", "name": "Agenda", "fileId": 9}], "hasAgenda": True}
FEED = b"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
<entry><yt:videoId>abc123</yt:videoId><title>City Council Meeting - December 21, 2026</title><published>2026-12-18T00:00:00Z</published></entry>
</feed>"""


def down(*a, **k):
    raise RuntimeError("CivicClerk request failed: HTTP Error 503")


class KeepLastAgendaTest(unittest.TestCase):
    def setUp(self):
        tmp = Path(tempfile.mkdtemp())
        self.out = tmp / "data" / "generated"
        self.out.mkdir(parents=True)
        self.err = io.StringIO()
        stack = contextlib.ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(mock.patch.object(common, "ROOT", tmp))
        stack.enter_context(mock.patch.object(common, "OUT", self.out))
        stack.enter_context(mock.patch.object(build_meetings, "OUT", self.out, create=True))
        stack.enter_context(mock.patch.object(build_videos, "OUT", self.out))
        stack.enter_context(mock.patch.object(build_meetings, "kannapolis_today", lambda: TODAY))
        stack.enter_context(mock.patch.object(build_videos, "dt", types.SimpleNamespace(date=Today, datetime=dt.datetime)))
        stack.enter_context(contextlib.redirect_stderr(self.err))

    def test_meetings_keep_the_last_agenda_when_a_read_fails(self):
        page = f"{build_meetings.PORTAL}/event/77/files/agenda/9"
        (self.out / "meetings.json").write_text(json.dumps({"meetings": [{"id": 77, "agenda_items": ITEMS, "agenda_page": page, "speakers": False}]}))

        def civicclerk(path, params):
            if path == "Events":
                return {"value": [EVENT] if params["$skip"] == 0 else []}
            down()

        with mock.patch.object(build_meetings, "get", civicclerk):
            build_meetings.main()
        m = json.loads((self.out / "meetings.json").read_text())["meetings"][0]
        self.assertEqual(m.get("agenda_items"), ITEMS)
        self.assertEqual(m.get("agenda_page"), page)
        self.assertIn("couldn't read the agenda", self.err.getvalue())

    def test_videos_keep_the_last_agenda_items_when_a_read_fails(self):
        meeting = build_meetings.meeting(EVENT)
        (self.out / "meetings.json").write_text(json.dumps({"meetings": [meeting]}))
        (self.out / "videos.json").write_text(json.dumps({"videos": [{"id": "abc123", "agenda_items": ITEMS}]}))
        with mock.patch.object(build_videos, "get", lambda url: FEED), mock.patch.object(build_meetings, "agenda_items", down):
            build_videos.main()
        v = json.loads((self.out / "videos.json").read_text())["videos"][0]
        self.assertEqual(v.get("agenda_items"), ITEMS)


if __name__ == "__main__":
    unittest.main()
