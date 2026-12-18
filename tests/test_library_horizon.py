"""Saved occurrences guide the query; only the fresh calendar decides whether they still apply."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_library as lib  # noqa: E402
import common  # noqa: E402


TODAY = dt.date(2026, 12, 26)


def program(n):
    return {"id": n, "status": "publish", "title": "Story time (KAN)", "url": f"https://example.org/event/{n}",
            "start_date": "2026-12-29 11:00:00", "end_date": "2026-12-29 12:00:00"}


class LibraryHorizon(unittest.TestCase):
    def collect(self, saved, reply, *, snapshot=None):
        self.log, self.writer = Mock(), Mock()
        with tempfile.TemporaryDirectory() as tmp:
            dest = Path(tmp)
            (dest / "library.json").write_text(json.dumps({"events": saved}) if snapshot is None else snapshot)
            with patch.object(common, "OUT", dest), patch.multiple(
                lib, time=Mock(), get=reply, kannapolis_today=lambda: TODAY, write_json=self.writer, log=self.log
            ):
                lib.main()
        self.writer.assert_called_once()
        return self.writer.call_args.args[1]["events"]

    def test_a_revised_withdrawal_can_move_the_old_notice_before_it_disappears(self):
        active = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
                  "end_date": "2027-01-02 12:00:00", "modified_utc": "2026-12-25 10:00:00"}
        saved = self.collect([], Mock(return_value={"events": [active]}))
        for change in ({"status": "draft"}, {"hide_from_listings": True}):
            for version, count in (("2026-12-26 07:30:00", 0), ("2026-12-24 10:00:00", 1), (None, 1)):
                withdrawn = {**active, **change, "start_date": "2026-11-25 12:00:00", "modified_utc": version}
                feed = Mock(side_effect=[{"events": [program(1), active]}, {"events": [withdrawn]}])
                with self.subTest(change=change, version=version):
                    rows = self.collect(saved, feed)
                    self.assertEqual(sum(r["closure"] for r in rows), count)

    def test_a_series_id_and_title_do_not_authorize_another_entire_interval(self):
        first = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
                 "end_date": "2027-01-02 12:00:00"}
        saved = self.collect([], Mock(return_value={"events": [first]}))
        other = {**first, "start_date": "2026-12-01 12:00:00", "end_date": "2027-01-09 12:00:00"}
        for old in ([other], [other, first], [first, other]):
            with self.subTest(old=old):
                feed = Mock(side_effect=[{"events": [program(1)]}, {"events": old}])
                rows = self.collect(saved, feed)
                self.assertEqual([r["start"] for r in rows if r["closure"]],
                                 ["2026-11-24T12:00"] if first in old else [])

    def test_a_legacy_shared_url_cannot_substitute_another_notice_for_an_exact_withdrawal(self):
        saved = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True,
                 "url": program(2)["url"]}
        other = {**program(2), "title": "AFT CLOSED", "start_date": "2026-11-25 12:00:00",
                 "end_date": "2027-01-01 12:00:00"}
        withdrawn = {**other, "id": 3, "status": "draft", "start_date": "2026-11-24 12:00:00"}
        for old in ([withdrawn, other], [other, withdrawn]):
            with self.subTest(order=old[0]["status"]):
                feed = Mock(side_effect=[{"events": [program(1)]}, {"events": old}])
                self.assertEqual([r["title"] for r in self.collect([saved], feed)], ["Story time"])

    def test_the_current_query_already_has_the_moved_closure(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00", "modified_utc": "2026-12-25 10:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        for version, start in (("2026-12-26 07:30:00", "2026-11-25T11:30"),
                               ("2026-12-24 10:00:00", "2026-11-24T12:00"),
                               (None, "2026-11-25T11:30")):
            moved = {**old, "start_date": "2026-11-25 11:30:00", "modified_utc": version}
            feed = Mock(side_effect=[{"events": [program(1), moved]}, {"events": [old]}])
            with self.subTest(version=version):
                self.assertEqual([r["start"] for r in self.collect(saved, feed) if r["closure"]], [start])

    def test_a_partial_historical_sibling_does_not_hide_a_verified_notice(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        for start in (None, "", "not posted"):
            partial = {**program(3), "start_date": start}
            with self.subTest(start=start):
                feed = Mock(side_effect=[{"events": [program(1)]}, {"events": [partial, old]}])
                self.assertEqual([r["title"] for r in self.collect(saved, feed)], ["KAN CLOSED", "Story time"])
                self.assertTrue(any("couldn't read" in call.args[0] for call in self.log.call_args_list))

    def test_an_incomplete_only_copy_of_the_saved_notice_cannot_confirm_withdrawal(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        for missing in ("start_date", "end_date"):
            incomplete = {k: v for k, v in old.items() if k != missing}
            feed = Mock(side_effect=[{"events": [program(1)]}, {"events": [incomplete]}])
            with self.subTest(missing=missing), self.assertRaisesRegex(RuntimeError, "historical notice"):
                self.collect(saved, feed)
            self.writer.assert_not_called()

    def test_an_ambiguous_interval_cannot_duplicate_a_current_notice_or_mask_an_unrelated_branch(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00", "modified_utc": "2026-12-25 10:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        newer = {**old, "start_date": "2026-11-25 12:00:00", "end_date": "2027-01-03 12:00:00",
                 "modified_utc": "2026-12-26 07:00:00"}
        for current, expected in ((newer, ["KAN CLOSED"]), ({**newer, "title": "AFT CLOSED"}, ["KAN CLOSED", "AFT CLOSED"])):
            with self.subTest(current=current["title"]):
                feed = Mock(side_effect=[{"events": [program(1), current]}, {"events": [old]}])
                rows = self.collect(saved, feed)
                self.assertEqual([r["title"] for r in rows if r["closure"]], expected)
                self.assertEqual(rows[-2]["start"], "2026-11-25T12:00")

    def test_an_incomplete_second_copy_does_not_suppress_the_normal_result(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        feed = Mock(side_effect=[{"events": [program(1), old]}, {"events": [{**old, "start_date": None}]}])
        self.assertEqual([r for r in self.collect(saved, feed) if r["closure"]], saved)

    def test_shared_archive_permalink_does_not_supply_an_unrelated_performance(self):
        source = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
                  "end_date": "2027-01-01 12:00:00"}
        current = self.collect([], Mock(return_value={"events": [source]}))[0]
        unrelated = {**source, "id": 3, "title": "CON CLOSED", "start_date": "2026-11-25 12:00:00"}
        later = {**source, "id": 4, "title": "AFT CLOSED", "start_date": "2026-11-24 15:00:00"}
        for old in ([unrelated, source, later], [source, later, unrelated], [unrelated, later]):
            with self.subTest(rows=len(old)):
                feed = Mock(side_effect=[{"events": [program(1)]}, {"events": old}])
                rows = self.collect([current], feed)
                self.assertEqual([e["title"] for e in rows if e["closure"]], ["KAN CLOSED"] if source in old else [])
                self.assertEqual(feed.call_count, 2)

    def test_same_calendar_day_cannot_match_a_different_saved_link(self):
        before = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True,
                  "url": program(2)["url"]}
        other = {**program(3), "title": "CON CLOSED", "start_date": "2026-11-24 12:00:00",
                 "end_date": "2027-01-01 12:00:00"}
        feed = Mock(side_effect=[{"events": [program(1)]}, {"events": [other]}])
        self.assertEqual([e["title"] for e in self.collect([before], feed)], ["Story time"])

    def test_only_a_newer_copy_can_supersede_the_normal_lookup(self):
        before = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True,
                  "url": program(2)["url"]}
        normal = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
                  "end_date": "2027-01-02 12:00:00", "modified_utc": "2026-12-25 15:00:00"}
        new = {**normal, "end_date": "2026-12-29 12:00:00", "modified_utc": "2026-12-25 16:30:00"}
        for old, ends in ((new, ["2026-12-29T12:00"]), ({**new, "status": "draft"}, []),
                          ({**new, "end_date": "2026-12-22 12:00:00"}, []),
                          ({**new, "modified_utc": "2026-12-25 14:30:00"}, ["2027-01-02T12:00"]),
                          ({**new, "modified_utc": None}, ["2027-01-02T12:00"])):
            with self.subTest(old=old):
                feed = Mock(side_effect=[{"events": [program(1), normal]}, {"events": [old]}])
                rows = self.collect([before], feed)
                self.assertEqual([e["end"] for e in rows if e["closure"]], ends)

    def test_a_real_move_of_one_notice_does_not_pull_in_its_shared_link_neighbor(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        moved = {**old, "start_date": "2026-11-25 11:30:00"}
        other = {**old, "id": 3, "title": "CON CLOSED", "start_date": "2026-11-25 12:00:00"}
        feed = Mock(side_effect=[{"events": [program(1)]}, {"events": [other, moved]}])
        rows = self.collect(saved, feed)
        self.assertEqual([(e["title"], e["start"]) for e in rows if e["closure"]], [("KAN CLOSED", "2026-11-25T11:30")])

    def test_a_verified_time_change_replaces_the_original_instead_of_duplicating_it(self):
        old = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
               "end_date": "2027-01-02 12:00:00", "modified_utc": "2026-12-25 12:00:00"}
        saved = self.collect([], Mock(return_value={"events": [old]}))
        for version, expected in (("2026-12-26 07:30:00", "2026-11-25T11:30"), (None, "2026-11-24T12:00")):
            moved = {**old, "start_date": "2026-11-25 11:30:00", "modified_utc": version}
            feed = Mock(side_effect=[{"events": [program(1), old]}, {"events": [moved]}])
            with self.subTest(version=version):
                self.assertEqual([e["start"] for e in self.collect(saved, feed) if e["closure"]], [expected])

    def test_shared_url_and_time_on_a_different_notice_does_not_override_a_legacy_hint(self):
        before = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True,
                  "url": program(2)["url"], "title": "KAN CLOSED"}
        different = {**program(2), "title": "CON CLOSED", "start_date": "2026-11-25 12:00:00",
                     "end_date": "2027-01-01 12:00:00"}
        for saved in (before, {**before, "source_id": 2}):
            feed = Mock(side_effect=[{"events": [program(1)]}, {"events": [different]}])
            with self.subTest(saved=saved):
                self.assertEqual([e["title"] for e in self.collect([saved], feed)], ["Story time"])

    def test_a_date_and_time_without_a_link_do_not_override_a_known_notice_title(self):
        before = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True, "title": "KAN CLOSED"}
        different = {**program(3), "title": "CON CLOSED", "start_date": "2026-11-24 12:00:00",
                     "end_date": "2027-01-01 12:00:00"}
        feed = Mock(side_effect=[{"events": [program(1)]}, {"events": [different]}])
        self.assertEqual([e["title"] for e in self.collect([before], feed)], ["Story time"])

    def test_a_hidden_record_without_dates_does_not_block_visible_programs(self):
        feed = Mock(return_value={"events": [program(1), {"id": 99, "status": "draft"}]})
        self.assertEqual([e["title"] for e in self.collect([], feed)], ["Story time"])

    def test_historical_lookup_only_supplies_open_closure_notices(self):
        saved = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True}
        notice = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-24 12:00:00",
                  "end_date": "2027-01-01 12:00:00"}
        old = [notice, {**notice, "id": 3, "title": "Art show", "url": program(3)["url"]},
               {**notice, "id": 4, "title": "CON CLOSED", "end_date": "2026-12-01 12:00:00"},
               {**notice, "id": 5, "title": "Closed exhibit", "categories": [{"name": "Kids"}]}]
        reply = Mock(side_effect=[{"events": [program(1)]}, {"events": old}])
        rows = self.collect([saved], reply)
        self.assertEqual([r["title"] for r in rows], ["KAN CLOSED", "Story time"])
        self.assertEqual(reply.call_count, 2)
        self.assertEqual(parse_qs(urlsplit(reply.call_args.args[0]).query)["start_date"], ["2026-11-24"])

    def test_moved_older_closure_requires_the_same_link_and_a_fresh_record(self):
        saved = {"start": "2026-11-24T12:00", "end": "2027-01-02T12:00", "closure": True,
                 "url": program(2)["url"]}
        moved = {**program(2), "title": "KAN CLOSED", "start_date": "2026-11-25 12:00:00",
                 "end_date": "2027-01-01 12:00:00"}
        unrelated = {**moved, "id": 3, "url": program(3)["url"], "title": "CON CLOSED"}
        for changes, expected in [({}, ["2026-11-25T12:00"]), ({"status": "draft"}, []),
                                  ({"hide_from_listings": True}, []), ({"title": "Book club"}, []),
                                  ({"end_date": "2026-12-01 12:00:00"}, [])]:
            with self.subTest(changes=changes):
                reply = Mock(side_effect=[{"events": [program(1)]}, {"events": [{**moved, **changes}, unrelated]}])
                rows = self.collect([saved], reply)
                self.assertEqual([r["start"] for r in rows if r["closure"]], expected)
                self.assertEqual([r["title"] for r in rows if not r["closure"]], ["Story time"])

    def test_planned_notices_stay_local_but_branch_lists_remain_unscoped(self):
        titles = ["Kannapolis will close at 5 PM", "Kannapolis Library will be closed",
                  "Afton Ridge will be closing early at 4 PM", "All libraries will be closed",
                  "Kannapolis Library and Midland Library will be closed", "Kannapolis will close at 5 PM (AFT)",
                  "Kannapolis Library will be closed captioning the show"]
        rows = [{**program(i), "title": title} for i, title in enumerate(titles)]
        result = self.collect([], lambda _: {"events": rows})
        self.assertEqual({r["url"]: (r["branch"], r["closure"]) for r in result}, {
            row["url"]: (code, i != 6) for i, (row, code) in enumerate(
                zip(rows, ["KAN", "KAN", "AFT", None, None, "AFT", None]))})

    def test_unreadable_old_calendar_is_reported_without_guessing_a_closure(self):
        for snapshot in ["{", "[]", '{"events": null}']:
            with self.subTest(snapshot=snapshot):
                reply = Mock(return_value={"events": [program(1)]})
                self.assertEqual([r["title"] for r in self.collect([], reply, snapshot=snapshot)], ["Story time"])
                self.assertEqual(reply.call_count, 1)
                self.assertTrue(any("cannot recheck older closures" in c.args[0] for c in self.log.call_args_list))

    def test_running_closure_is_queried_at_the_source_even_after_seven_days(self):
        before = {"start": "2026-12-04T12:00", "end": "2027-01-02T12:00", "closure": True}
        current = {**program(2), "title": "KAN CLOSED", "start_date": "2026-12-04 12:00:00",
                   "end_date": "2026-12-31 15:00:00"}
        for withdrawn in (False, True):
            def feed(url):
                first = parse_qs(urlsplit(url).query)["start_date"][0]
                rows = [program(1)]
                if not withdrawn and first <= current["start_date"][:10]:
                    rows.append(current)
                return {"events": rows}

            rows = self.collect([before], feed)
            self.assertEqual([r["end"] for r in rows if r["closure"]],
                             [] if withdrawn else ["2026-12-31T15:00"])

    def test_completed_programs_and_incomplete_records_do_not_expand_the_query(self):
        rows = [None, {"closure": True}, {"start": "2026-12-01", "end": "2026-12-10", "closure": True},
                {"start": "2026-12-01", "end": "2026-12-30", "closure": False}]
        feed = Mock(return_value={"events": [program(1)]})
        self.collect(rows, feed)
        self.assertEqual(parse_qs(urlsplit(feed.call_args.args[0]).query)["start_date"], ["2026-12-19"])

    def test_old_closure_does_not_fetch_a_year_of_unrelated_programs(self):
        saved = {"start": "2025-09-04T12:00", "end": "2027-01-02T12:00", "closure": True}
        current = {**program(2), "title": "Kannapolis closing early at 5 PM",
                   "start_date": "2025-09-04 12:00:00", "end_date": "2026-12-31 15:00:00"}
        for withdrawn in (False, True):
            requests = []

            def feed(url):
                query = parse_qs(urlsplit(url).query)
                start, end = [dt.date.fromisoformat(query[k][0]) for k in ("start_date", "end_date")]
                requests.append((start, end))
                if (end - start).days > 60:  # a busy year: too many pages, even at 50 per page
                    n = len(requests)
                    return {"total_pages": 30, "total": 1500, "next_rest_url": url + "&next=1",
                            "events": [program(i) for i in range(50*n, 50*n+50)]}
                if start <= dt.date(2025, 9, 4) <= end:
                    return {"events": [], "total": 0} if withdrawn else {"events": [current]}
                return {"events": [program(1)]}

            rows = self.collect([saved, saved], feed)
            self.assertEqual([r["end"] for r in rows if r["closure"]], [] if withdrawn else ["2026-12-31T15:00"])
            self.assertEqual([r["title"] for r in rows if not r["closure"]], ["Story time"])
            self.assertEqual(len(requests), 2)
            self.assertTrue(all((end - start).days <= lib.DAYS + 7 for start, end in requests))

    def test_named_branch_closures_do_not_apply_to_the_entire_county(self):
        notices = ["Kannapolis closing early at 5 PM", "Kannapolis Library closed",
                   "Afton Ridge closes at 5 PM", "CONCORD LIBRARY CLOSED", "All libraries closed",
                   "Kannapolis reading group", "Kannapolis Library and Midland Library closed",
                   "Kannapolis closing early at 5 PM (AFT)"]
        rows = [{**program(i), "title": name} for i, name in enumerate(notices)]
        got = self.collect([], lambda _: {"events": rows})
        self.assertEqual({r["url"]: r["branch"] for r in got},
                         {r["url"]: branch for r, branch in zip(rows, ["KAN", "KAN", "AFT", "CON", None, None, None, "AFT"])})

    def test_historical_window_does_not_duplicate_or_replace_current_results(self):
        before = {"start": "2025-12-04T12:00", "end": "2027-01-02T12:00", "closure": True}
        notice = {**program(2), "title": "KAN CLOSED", "start_date": "2025-12-04 12:00:00",
                  "end_date": "2026-12-31 15:00:00"}
        reply = Mock(side_effect=[{"events": [program(1), notice]}, {"events": [notice, program(1)]}])
        self.assertEqual([r["title"] for r in self.collect([before], reply)], ["KAN CLOSED", "Story time"])

    def test_missing_historical_page_is_not_a_confirmed_withdrawal(self):
        before = {"start": "2025-12-04T12:00", "end": "2027-01-02T12:00", "closure": True}
        for partial in [{}, {"events": []}, {"events": [], "total": 1},
                        {"events": [], "total": 0, "next_rest_url": "more"}]:
            with self.subTest(partial=partial):
                reply = Mock(side_effect=[{"events": [program(1)]}, partial])
                with self.assertRaises(RuntimeError):
                    self.collect([before], reply)
                self.writer.assert_not_called()

    def test_one_shared_budget_across_current_and_old_dates(self):
        before = {"start": "2025-12-04T12:00", "end": "2027-01-02T12:00", "closure": True}
        reply = Mock(side_effect=[{"events": [program(1)]}, {"events": [program(2)], "next_rest_url": "more"}])
        with patch.object(lib, "MAX_PAGES", 2), self.assertRaisesRegex(RuntimeError, "page limit"):
            self.collect([before], reply)
        self.assertEqual(reply.call_count, 2)
        self.writer.assert_not_called()

    def test_unknown_page_count_has_a_budget_and_never_writes_a_truncated_calendar(self):
        def replies(limit):
            page = 0

            def feed(_):
                nonlocal page
                page += 1
                self.assertLessEqual(page, limit)
                out = {"events": [program(page)]}
                if page < limit:
                    out["next_rest_url"] = f"page{page + 1}"
                return out

            return Mock(side_effect=feed)

        # A genuine two-page calendar without totals is still readable.
        self.assertEqual(len(self.collect([], replies(2))), 2)
        with patch.object(lib, "MAX_PAGES", 2):
            changing = replies(3)
            with self.assertRaisesRegex(RuntimeError, "library:"):
                self.collect([], changing)
            self.assertEqual(changing.call_count, 2)
            self.writer.assert_not_called()
