"""County calendar refreshes: distinguish an unreadable page from a genuine change of venue."""
import datetime as dt
import io
import json
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_explore as explore
from common import PROBLEM_RE, kannapolis_today

A, B = (f"{explore.SITE}/events/{slug}/" for slug in ("concert", "market"))
DAY = kannapolis_today()
OLD = f"{DAY}T09:00:00+00:00"
NEW = f"{DAY}T08:00:00-04:00"  # noon UTC, not earlier than OLD


def sitemap(*entries):
    urls = "".join(f"<url><loc>{url}</loc><lastmod>{stamp}</lastmod></url>" for url, stamp in entries)
    return f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>'


def page(venue=explore.VENUE, city="Kannapolis", title="Concert"):
    when = DAY + dt.timedelta(days=5)
    return (f"<span>{when:%B %d, %Y}</span><h1>{title}</h1><p>{venue}</p><p>{city}</p>"
            "<p>Admission</p><p>Free</p><p>Time</p><p>7pm - 8pm</p>")


def refresh(previous, primary, secondary, pages):
    reads, logs, files = [], [], {}
    maps = dict(zip(explore.SITEMAPS, [primary, secondary]))

    def get(path):
        if path in maps:
            return maps[path]
        reads.append(path)
        return pages[path]

    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "explore.json").write_text(json.dumps(previous))
        with patch.multiple(explore, OUT=Path(tmp), get=get, log=logs.append, write_json=files.__setitem__), \
                patch.object(explore.time, "sleep") as pause:
            explore.main()
    return files["explore.json"], files["ballpark.json"]["events"], reads, logs, pause.call_count


class CountyRefreshTest(unittest.TestCase):
    def setUp(self):
        self.old = {"events": [explore.event(A, page())], "checked": {A: [OLD, True]}}

    def test_only_complete_maps_can_retire_an_unlisted_upcoming_event(self):
        archive = sitemap((explore.SITE + "/events/", OLD))
        current = sitemap((B, NEW))
        result, park, reads, _, _ = refresh(self.old, current, archive, {B: page("Hall")})
        self.assertEqual(reads, [B])
        self.assertEqual([e["url"] for e in result["events"]], [B])
        self.assertNotIn(A, result["checked"])
        self.assertEqual(park, [])
        for missing in ("<html>Unavailable</html>", sitemap(), sitemap((A, "unknown"))):
            with self.subTest(missing=missing):
                retained, park, _, _, _ = refresh(self.old, current, missing, {B: page("Hall")})
                self.assertEqual(park, self.old["events"])
                self.assertIn(A, retained["checked"])

    def test_a_gone_detail_is_not_the_same_as_a_temporary_read_failure(self):
        for status, expected_tries in ((410, 1), (404, 1), (503, 3)):
            reads = []

            def open_fixture(request, timeout):
                if request.full_url == A:
                    reads.append(request.full_url)
                    raise urllib.error.HTTPError(A, status, "Unavailable", {}, None)
                return io.BytesIO(sitemap((A, NEW)).encode())

            files = {}
            with self.subTest(status=status), tempfile.TemporaryDirectory() as tmp:
                (Path(tmp) / "explore.json").write_text(json.dumps(self.old))
                with patch.multiple(explore, OUT=Path(tmp), log=lambda _: None, write_json=files.__setitem__), \
                        patch.object(explore.urllib.request, "urlopen", open_fixture), patch.object(explore.time, "sleep"):
                    explore.main()
                self.assertEqual(reads, [A] * expected_tries)
                expected = [] if status == 410 else self.old["events"]
                self.assertEqual(files["explore.json"]["events"], expected)
                self.assertEqual(files["ballpark.json"]["events"], expected)

    def test_street_and_venue_names_do_not_override_a_concord_address(self):
        street = "100 Kannapolis Highway, Concord, NC 28025"
        for where, address in (("Hall", street), ("Kannapolis Highway Hall", street),
                               ("Hall", "100 <span>Kannapolis</span> Highway, Concord, NC 28025")):
            with self.subTest(where=where, address=address):
                self.assertFalse(explore.event(A, page(where, address))["kannapolis"])
        for address in ("100 Main Street Kannapolis, North Carolina 28081",
                        "100 Main Street <span>Kannapolis</span>, <span>NC</span> 28081", "Kannapolis"):
            self.assertTrue(explore.event(A, page("Hall", address))["kannapolis"])

    def test_a_missing_address_and_details_cannot_prove_the_event_moved(self):
        for fragment in ("", "<p>More information will follow</p>", "<p>Visit Website</p>"):
            with self.subTest(fragment=fragment):
                truncated = page("Kannapolis Arts Center", "Concord").split("<p>Concord")[0] + fragment
                saved, park, _, logs, _ = refresh(self.old, sitemap((A, NEW)), sitemap((B, OLD)),
                                                 {A: truncated, B: page("Hall", "Concord")})
                self.assertEqual(park, self.old["events"])
                self.assertEqual(saved["checked"][A], self.old["checked"][A])
                self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_a_truncated_map_keeps_complete_rows_without_pruning_or_claiming_an_open_row(self):
        first = sitemap((B, NEW)).split("</urlset>")[0] + f"<url><loc>{A}</loc><lastmod>{NEW}</lastmod>"
        second = sitemap((explore.SITE + "/events/", OLD))
        saved, park, reads, logs, _ = refresh(self.old, first, second, {B: page("Market")})
        self.assertEqual(reads, [B])
        self.assertEqual(saved["checked"], {A: [OLD, True], B: [NEW, True]})
        self.assertEqual(park, self.old["events"])
        self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_optional_missing_map_is_not_evidence_a_specific_listing_is_gone(self):
        def get(url):
            if url == explore.SITEMAPS[0]:
                return sitemap((B, NEW))
            if url == explore.SITEMAPS[1]:
                raise urllib.error.HTTPError(url, 404, "Not found", {}, None)
            self.assertEqual(url, B)
            return page("New hall", "Concord")

        files = {}
        with tempfile.TemporaryDirectory() as tmp:
            (Path(tmp) / "explore.json").write_text(json.dumps(self.old))
            with patch.multiple(explore, OUT=Path(tmp), get=get, log=lambda _: None, write_json=files.__setitem__):
                explore.main()
        self.assertEqual(files["ballpark.json"]["events"], self.old["events"])
        self.assertEqual(files["explore.json"]["events"], self.old["events"])

    def test_the_title_can_also_be_a_venue_or_a_later_description(self):
        same = page("Market", title="Market")
        for markup in (same, same + "<p>Market</p>"):
            with self.subTest(markup=markup):
                event = explore.event(A, markup)
                self.assertEqual((event["title"], event["venue"], event["address"]), ("Market", "Market", "Kannapolis"))
                self.assertTrue(event["kannapolis"])

    def test_changed_unreadable_page_is_not_a_change_of_city_and_can_recover(self):
        first, second = sitemap((A, NEW)), sitemap((B, OLD))
        for broken in ("<h1>Calendar unavailable</h1>", page("", "")):
            with self.subTest(broken=broken):
                saved, park, _, logs, _ = refresh(self.old, first, second, {A: broken, B: page("Market", title="Market")})
                self.assertEqual(park, self.old["events"])
                self.assertEqual(saved["checked"], {A: [OLD, True], B: [OLD, True]})
                self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))
                _, park, reads, _, _ = refresh(saved, first, second, {A: page(title="Concert returns")})
                self.assertEqual(reads, [A])
                self.assertEqual([e["title"] for e in park], ["Concert returns"])

    def test_event_confirmed_elsewhere_still_leaves_both_calendars(self):
        result, park, _, _, _ = refresh(self.old, sitemap((A, NEW)), sitemap((B, OLD)),
                                        {A: page("Concord Hall", "Concord"), B: page("Hall", "Concord")})
        self.assertEqual(result["events"], [])
        self.assertEqual(park, [])
        self.assertEqual(result["checked"][A], [NEW, False])

    def test_county_address_can_be_one_line_without_matching_kannapolis_highway(self):
        result, _, _, _, _ = refresh({}, sitemap((A, NEW)), sitemap((B, OLD)), {
            A: page("Hall", "100 Main Street, Kannapolis, NC 28081"),
            B: page("Market", "100 Kannapolis Highway, Concord, NC 28025")})
        self.assertEqual([e["url"] for e in result["events"]], [A])

    def test_invalid_map_is_reported_without_losing_other_pages_or_prior_checks(self):
        saved, _, reads, logs, _ = refresh(self.old, "<html>Try later</html>", sitemap((B, NEW)), {B: page("Hall")})
        self.assertEqual(reads, [B])
        self.assertEqual(saved["checked"], {A: [OLD, True], B: [NEW, True]})
        self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_overlapping_maps_read_once_at_latest_revision_in_either_order(self):
        left, right = sitemap((A, NEW)), sitemap((A, OLD), (B, NEW))
        for pair in ((left, right), (right, left)):
            with self.subTest(pair=pair):
                saved, _, reads, _, pauses = refresh({}, *pair, {A: page(), B: page("Market")})
                self.assertCountEqual(reads, [A, B])
                self.assertEqual(pauses, 1)
                self.assertEqual(saved["checked"][A], [NEW, True])
                self.assertEqual([e["url"] for e in saved["events"]], [A, B])
                self.assertEqual(refresh(saved, *pair, {})[2], [])

    def test_archive_and_stale_revisions_do_not_trigger_a_read_or_roll_back_the_marker(self):
        current = {**self.old, "checked": {A: [NEW, True]}}
        result, park, reads, logs, _ = refresh(current, sitemap((A, OLD)), sitemap((explore.SITE + "/events/", NEW)), {})
        self.assertFalse(reads)
        self.assertFalse(any(PROBLEM_RE.search(msg) for msg in logs))
        self.assertEqual(result["checked"], current["checked"])
        self.assertEqual(park, current["events"])

    def test_malformed_row_cannot_discard_valid_siblings_or_previous_markers(self):
        first = sitemap((A, "unknown"), (B, NEW)).replace("<lastmod>", "<priority>1</priority><lastmod>")
        saved, _, reads, logs, _ = refresh(self.old, first, sitemap((B, OLD)), {B: page("Hall")})
        self.assertEqual(reads, [B])
        self.assertEqual(saved["checked"], {A: [OLD, True], B: [NEW, True]})
        self.assertTrue(any(PROBLEM_RE.search(msg) for msg in logs))

    def test_local_yesterday_cutoff_still_retires_expired_events_when_a_page_fails(self):
        end = dt.date.fromisoformat(self.old["events"][0]["end"])
        for offset in (1, 2):
            with patch.object(explore, "kannapolis_today", return_value=end + dt.timedelta(days=offset)):
                saved, park, _, _, _ = refresh(self.old, sitemap((A, NEW)), sitemap((A, NEW)), {A: "<h1>Unavailable</h1>"})
                self.assertEqual(park, self.old["events"] if offset == 1 else [])
                self.assertEqual(saved["events"], park)


if __name__ == "__main__":
    unittest.main()
