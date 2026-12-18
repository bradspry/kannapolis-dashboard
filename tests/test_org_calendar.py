"""The org chart consumes City News, including entries whose date isn't readable."""
import datetime as dt
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_news as news
import build_org as org
import common


class OrgRefresh(unittest.TestCase):
    def setUp(self):
        work = tempfile.TemporaryDirectory()
        self.addCleanup(work.cleanup)
        self.path = Path(work.name)
        chart = {
            "source": "https://www.kannapolisnc.gov/Organizational.pdf", "checked": "2026-12-14",
            "people": [{"id": "director", "name": "Current", "title": "Director", "email": "current@example.org",
                        "phone": "office", "email_source": "directory",
                        "successor": {"from": "2026-12-23", "name": "Successor", "source": "City notice"}}],
        }
        (self.path / "org_chart.json").write_text(json.dumps(chart))
        (self.path / "director.jpg").write_bytes(b"")
        self.write, self.log = Mock(), Mock()

    def run_at(self, iso):
        instant = dt.datetime.fromisoformat(iso)

        class ServerDate(dt.date):
            @classmethod
            def today(cls):
                return instant.astimezone(dt.timezone.utc).date()

        class Clock(dt.datetime):
            @classmethod
            def now(cls, tz):
                return instant.astimezone(tz)

        page = io.BytesIO(b'<a href="/Organizational.pdf">Current chart</a>')
        with patch.multiple(org, MANUAL=self.path, OUT=self.path, STAFF_DIR=self.path, log=self.log,
                            write_json=self.write, dt=SimpleNamespace(date=ServerDate)), \
                patch.object(common, "dt", SimpleNamespace(datetime=Clock)), \
                patch.object(org.urllib.request, "urlopen", return_value=page):
            org.main()
        self.write.assert_called_once()
        self.assertEqual(self.write.call_args.args[0], "org.json")
        return self.write.call_args.args[1]["people"][0]

    def test_undated_item_does_not_block_the_chart_or_later_staff_news(self):
        def card(i, date, title):
            return (f'<div class="article"><a href="/news/ID/{i}/item">{title}</a>'
                    f'<div class="articleAuthor">{date}</div></div>')

        def save(name, payload):
            (self.path / name).write_text(json.dumps(payload))

        html = (card(1, "TBA", "New director named") + card(2, "12/14/2026", "Earlier director named")
                + card(3, "12/16/2026", "Director appointed") + card(4, "TBA", "Holiday hours"))
        with patch.multiple(news, fetch=lambda: html, write_json=save, log=Mock()):
            news.main()
        self.assertEqual(self.run_at("2026-12-16T18:00:00+00:00")["name"], "Current")
        notices = [c.args[0] for c in self.log.call_args_list if "needs updating" in c.args[0]]
        self.assertEqual(len(notices), 1)
        self.assertIn("Director appointed", notices[0])

    def test_the_outgoing_staff_member_is_still_current_before_local_midnight(self):
        current = self.run_at("2026-12-23T04:59:59+00:00")
        self.assertEqual(current["name"], "Current")
        self.assertEqual(current["note"], "Successor from Dec. 23")
        self.assertEqual(current["email"], "current@example.org")
        self.assertTrue(current["photo"].endswith("director.jpg"))

    def test_the_announced_change_takes_effect_at_local_midnight(self):
        current = self.run_at("2026-12-23T05:00:00+00:00")
        self.assertEqual(current["name"], "Successor")
        self.assertEqual(current["since"], "2026-12-23")
        self.assertFalse({"email", "email_source", "phone", "photo", "successor"} & current.keys())

    def test_current_personnel_notices_reach_the_watcher_but_never_edit_the_chart(self):
        staff = ["Director announces retirement", "Officers retire from department",
                 "Chief takes oath of office"]
        other = ["Retirement planning workshop", "Oath of office ceremony postponed",
                 "New park opens", "City announces retirement planning workshops"]
        items = [{"title": title, "date": "2026-12-22"} for title in staff + other]
        items.extend([{"title": "Manager announces retirement", "date": "2026-12-14"},
                      {"title": "Manager takes oath of office", "date": None}])
        (self.path / "news.json").write_text(json.dumps({"items": items}))
        self.assertEqual(self.run_at("2026-12-22T18:00:00+00:00")["name"], "Current")
        notices = [c.args[0] for c in self.log.call_args_list if common.PROBLEM_RE.search(c.args[0])]
        self.assertEqual(len(notices), len(staff))
        for title in staff:
            self.assertTrue(any(title in msg for msg in notices))

    def test_bad_news_snapshot_cannot_delay_the_scheduled_handover(self):
        for snapshot in ("{", "null", "[]", "{}", '{"items":null}'):
            with self.subTest(snapshot=snapshot):
                self.log.reset_mock()
                self.write.reset_mock()
                (self.path / "news.json").write_text(snapshot)
                person = self.run_at("2026-12-23T05:00:00+00:00")
                self.assertEqual(person["name"], "Successor")
                self.assertFalse({"email", "email_source", "phone", "photo"} & person.keys())
                self.assertTrue(any(common.PROBLEM_RE.search(c.args[0]) for c in self.log.call_args_list))

    def test_bad_rows_do_not_silence_later_appointments(self):
        items = [None, {"date": 123, "title": "Chief named"}, {"date": "2026-12-20", "title": None},
                 {"date": "2026-12-38", "title": "Director appointed"},
                 {"date": "2026-12-21", "title": "Manager appointed"}]
        (self.path / "news.json").write_text(json.dumps({"items": items}))
        self.run_at("2026-12-21T19:00:00+00:00")
        notices = [c.args[0] for c in self.log.call_args_list if "needs updating" in c.args[0]]
        self.assertEqual(len(notices), 1)
        self.assertIn("Manager appointed", notices[0])
