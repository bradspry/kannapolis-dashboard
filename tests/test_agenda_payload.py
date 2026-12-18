"""An incomplete CivicClerk answer isn't a notice that a hearing was withdrawn. Offline."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_meetings as meetings  # noqa: E402
import build_notices as notices  # noqa: E402
import build_videos as videos  # noqa: E402

TODAY = dt.date(2026, 12, 16)
EVENT = {"id": 77, "eventName": "City Council", "startDateTime": "2026-12-21T18:00:00Z",
         "publishedFiles": [{"type": "Agenda", "fileId": 9}], "hasAgenda": True}
ITEMS = [{"section": "Public Hearings", "items": ["Example hearing"], "files": [None]}]
FEED = b"""<feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015">
<entry><yt:videoId>example</yt:videoId><title>City Council - December 21, 2026</title></entry></feed>"""


class AgendaPayloadTest(unittest.TestCase):
    def run_collectors(self, detail, agenda=None, old_file=9):
        requested = []

        def civic(path, params):
            requested.append(path)
            if path == "Events":
                return {"value": [] if params["$skip"] else [EVENT]}
            if path == "Events/77":
                if isinstance(detail, Exception):
                    raise detail
                return detail
            return agenda

        class Day(dt.date):
            @classmethod
            def today(cls):
                return TODAY

        def save(filename, data):
            (folder / filename).write_text(json.dumps(data))

        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            old = meetings.meeting({**EVENT, "publishedFiles": [{"type": "Agenda", "fileId": old_file}]})
            old.update(agenda_items=ITEMS, agenda_page=f"{meetings.PORTAL}/event/77/files/agenda/{old_file}", speakers=True)
            save("meetings.json", {"meetings": [old]})
            save("videos.json", {"videos": [{"id": "example", "agenda": old["agenda"]["url"], "agenda_items": ITEMS}]})
            clock = SimpleNamespace(date=Day, datetime=dt.datetime)
            with (patch.multiple(meetings, OUT=folder, get=civic, kannapolis_today=lambda: TODAY, write_json=save),
                  patch.multiple(notices, OUT=folder, kannapolis_today=lambda: TODAY),
                  patch.multiple(videos, OUT=folder, get=lambda _: FEED, write_json=save, dt=clock)):
                meetings.main()
                videos.main()
                lookups = ["Events/77", "Meetings/5"] if isinstance(detail, dict) and detail.get("agendaId") else ["Events/77"]
                self.assertEqual(requested, ["Events", "Events", *lookups, *lookups])
                entry = json.loads((folder / "meetings.json").read_text())["meetings"][0]
                clip = json.loads((folder / "videos.json").read_text())["videos"][0]
                return entry, clip, [row["title"] for row in notices.hearings()]

    def test_missing_details_or_sections_retain_the_same_agenda(self):
        for detail, agenda in [({}, None), ({"agendaId": 5}, {}), ({"agendaId": 5}, {"items": None}),
                               ({"agendaId": 5}, {"items": [{}]})]:
            with self.subTest(detail=detail, agenda=agenda):
                event, clip, titles = self.run_collectors(detail, agenda)
                self.assertEqual(titles, ["Example hearing"])
                self.assertTrue(event["speakers"])
                self.assertEqual(clip["agenda_items"], ITEMS)

    def test_changed_file_cannot_inherit_the_old_hearing_on_failure(self):
        event, clip, titles = self.run_collectors(TimeoutError(), old_file=8)
        self.assertEqual(titles, [])
        self.assertFalse(event.get("agenda_items"))
        self.assertTrue(event["agenda_page"].endswith("/agenda/9"))
        self.assertFalse(clip.get("agenda_items"))

    def test_an_explicit_empty_or_removed_agenda_clears_the_old_hearing(self):
        for detail, agenda in [({"agendaId": 5}, {"items": []}), ({"agendaId": None}, None), ({"hasAgenda": False}, None)]:
            event, clip, titles = self.run_collectors(detail, agenda)
            self.assertEqual(titles, [])
            self.assertFalse(event.get("agenda_items"))
            self.assertFalse(clip.get("agenda_items"))

    def test_unreadable_attachment_metadata_cannot_republish_a_superseded_hearing(self):
        items = [
            {"agendaObjectItemName": "New hearing", "reportsList": [{}, {"id": "18"}, {"id": 7}]},
            {"agendaObjectItemName": "Second hearing", "reportsList": [None], "attachmentsList": [
                {"id": 1, "isDeleted": True}, {"id": 2, "isPublished": False}, {}, {"id": 19}]},
            {"agendaObjectItemName": "Third hearing", "attachmentsList": [{"id": None}]},
        ]
        expected = [f"{meetings.PORTAL}/event/77/files/report/7", f"{meetings.PORTAL}/event/77/files/attachment/19", None]
        for old in (8, 9):
            with self.subTest(previous_agenda=old):
                event, clip, titles = self.run_collectors({"agendaId": 5}, {"items": [
                    {"agendaObjectItemName": "Public Hearings", "childItems": items}]}, old_file=old)
                self.assertEqual(titles, ["New hearing", "Second hearing", "Third hearing"])
                for row in (event, clip):
                    section = row["agenda_items"][0]
                    self.assertEqual(section["items"], titles)
                    self.assertEqual(section["files"], expected)

    def test_an_unusable_file_row_cannot_abort_a_calendar_with_a_current_agenda(self):
        files = [None, {"fileId": None}, {"fileId": 5, "type": "Minutes", "sort": 1},
                 {"fileId": "9", "type": "Agenda", "sort": "2"}]
        with patch.dict(EVENT, publishedFiles=files):
            event, _, titles = self.run_collectors({"agendaId": 5}, {"items": [
                {"agendaObjectItemName": "Public Hearings", "childItems": [{"agendaObjectItemName": "New item"}]}]})
        self.assertEqual(titles, ["New item"])
        self.assertEqual([f["type"] for f in event["files"]], ["Minutes", "Agenda"])
        self.assertTrue(event["agenda_page"].endswith("/agenda/9"))

    def test_only_positive_portal_file_numbers_can_lead_a_document_list(self):
        # An unusable ID must not hide the valid agenda or report behind it.
        for bad in (-1, "0", "00", "pending", "9A", "7.5", True):
            with self.subTest(file_id=bad):
                event = meetings.meeting(dict(EVENT, publishedFiles=[
                    {"type": "Agenda", "fileId": bad}, {"type": "Agenda", "fileId": "9"}]))
                self.assertEqual([row["url"] for row in event["files"]], [meetings.file_url(9)])
                self.assertEqual(meetings.first_file(77, {"reportsList": [{"id": bad}, {"id": "17"}]}),
                                 f"{meetings.PORTAL}/event/77/files/report/17")
                self.assertEqual(meetings.first_file(77, {"reportsList": [{"id": bad}],
                                                        "attachmentsList": [{"id": bad}, {"id": 5}]}),
                                 f"{meetings.PORTAL}/event/77/files/attachment/5")

    def test_unusable_documents_keep_the_item_without_a_broken_link(self):
        for fields in [
            {"reportsList": [None, {}]},
            {"attachmentsList": [{"id": None}, {"id": ""}, {"id": False}]},
            {"reportsList": None, "attachmentsList": {}},
        ]:
            with self.subTest(fields=fields):
                self.assertIsNone(meetings.first_file(77, fields))
        item = {"reportsList": [{}], "attachmentsList": [
            {"id": 8, "sortOrder": "21"}, {"id": 3, "sortOrder": 9}, {"id": 1, "isDeleted": True}]}
        self.assertEqual(meetings.first_file(77, item), f"{meetings.PORTAL}/event/77/files/attachment/3")

    def test_fresh_hearing_replaces_old_one(self):
        event, clip, titles = self.run_collectors({"agendaId": 5}, {"items": [
            {"agendaObjectItemName": "Public Hearings", "childItems": [{"agendaObjectItemName": "New item"}]}]})
        self.assertEqual(titles, ["New item"])
        self.assertFalse(event["speakers"])
        self.assertEqual(clip["agenda_items"][0]["items"], titles)
