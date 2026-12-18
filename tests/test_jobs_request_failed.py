"""A scraper that reports a failed request has not read the employer's openings. No source requests."""

import contextlib
import datetime as dt
import io
import json
from pathlib import Path
import re
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_jobs as jobs  # noqa: E402


def job(title, url):
    return types.SimpleNamespace(title=title, location="Kannapolis, NC", url=url)


# What kannapolis-jobs' Chick-fil-A Supply scraper printed on Dec. 17, 2026, when the careers site didn't answer.
TIMEOUT = (
    "  Request failed: HTTPSConnectionPool(host='careers.chick-fil-a.com', port=443): Max retries exceeded "
    "with url: /api/jobs?location=Kannapolis%2C+NC"
)


def scrapers(**fetches):
    """A stand-in for kannapolis-jobs' scrapers package: one module per slug, each with a Sample scraper."""

    def module(name):
        fetch = fetches[name.split(".", 1)[1]]
        return types.SimpleNamespace(Sample=lambda: types.SimpleNamespace(fetch=fetch))

    return patch.object(jobs.importlib, "import_module", module)


def timed_out(_keyword):
    print("  Fetching Chick-fil-A Supply job listings...")
    print(TIMEOUT)
    print("  Found 0 job(s).")
    return []


def second_page_failed(_keyword):
    print("  Fetching Atrium Health job listings...")
    print("  Nurse  |  Kannapolis, NC")
    print("  Request failed on page 2: Read timed out.")
    return [job("Nurse", "https://example.org/nurse")]


def answered(_keyword):
    print("  Fetching Food Lion job listings...")
    print("  Cashier  |  Kannapolis, NC")
    return [job("Cashier", "https://example.org/cashier")]


def quiet(out):
    return contextlib.redirect_stdout(out)


class HarvestTests(unittest.TestCase):
    def test_a_reported_failed_request_with_nothing_read_is_a_failure_not_zero_openings(
        self,
    ):
        with (
            scrapers(cfa=timed_out),
            quiet(io.StringIO()),
            self.assertRaisesRegex(RuntimeError, "Request failed"),
        ):
            jobs.harvest("cfa.Sample")

    def test_a_list_cut_short_by_a_failed_page_is_a_failure_too(self):
        with (
            scrapers(atrium=second_page_failed),
            quiet(io.StringIO()),
            self.assertRaisesRegex(RuntimeError, "page 2"),
        ):
            jobs.harvest("atrium.Sample")

    def test_a_good_read_is_unchanged_and_the_scraper_output_still_reaches_the_log(
        self,
    ):
        out = io.StringIO()
        with scrapers(foodlion=answered), quiet(out):
            got = jobs.harvest("foodlion.Sample")
        self.assertEqual(
            [(j["title"], j["url"]) for j in got],
            [("Cashier", "https://example.org/cashier")],
        )
        self.assertIn("Cashier  |  Kannapolis, NC", out.getvalue())

    def test_a_scraper_that_hands_back_an_iterator_is_read_inside_the_check(self):
        def lazy(_keyword):
            yield job("Driver", "https://example.org/driver")
            print("  Request failed on page 2: Read timed out.")

        with scrapers(lazy=lazy), quiet(io.StringIO()), self.assertRaises(RuntimeError):
            jobs.harvest("lazy.Sample")


TODAY = dt.date(2026, 12, 17)


class _Today(dt.date):
    @classmethod
    def today(cls):
        return TODAY


def on_the_day():
    """Run on TODAY, however build_jobs reads the date: Kannapolis's day where it has kannapolis_today, else date.today()."""
    if hasattr(jobs, "kannapolis_today"):
        return patch.object(jobs, "kannapolis_today", lambda: TODAY)
    return patch.object(jobs, "dt", types.SimpleNamespace(date=_Today, datetime=dt.datetime, timedelta=dt.timedelta))
KEPT = [
    {
        "title": "CDL A Delivery Driver",
        "location": "Kannapolis",
        "url": "https://example.org/cdl",
        "part_time": False,
        "evening": False,
        "first_seen": "2026-12-16",
    },
    {
        "title": "Warehouse Team Member",
        "location": "Kannapolis",
        "url": "https://example.org/wh",
        "part_time": False,
        "evening": False,
        "first_seen": None,
    },
]


def refresh(**fetches):
    employers = [
        {"name": "Chick-fil-A Supply", "slug": "cfa", "scraper": "cfa.Sample"},
        {"name": "Food Lion", "slug": "foodlion", "scraper": "foodlion.Sample"},
    ]
    old = {
        "tracking_since": "2026-12-01",
        "employers": [{"slug": "cfa", "fetched": "2026-12-16", "jobs": KEPT}],
    }
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        (root / "scrapers").mkdir()
        (root / "scrapers/base.py").touch()
        manual = root / "manual"
        manual.mkdir()
        (manual / "jobs.json").write_text(
            json.dumps({"repo": "fixture", "sectors": {}, "employers": employers})
        )
        (root / "jobs.json").write_text(json.dumps(old))
        rules = (["cfa"], re.compile("Driver"), re.compile("Mechanic"))
        with (
            patch.object(sys, "path", list(sys.path)),
            patch.object(jobs.time, "sleep") as pause,
            patch.multiple(
                jobs,
                KJ=root,
                MANUAL=manual,
                OUT=root,
                log=lambda _: None,
                school_bus_rules=lambda: rules,
            ),
            on_the_day(),
            patch.object(jobs, "write_json") as save,
            scrapers(**fetches),
            quiet(io.StringIO()),
        ):
            jobs.main()
            save.assert_called_once()
            return {
                e["slug"]: e for e in save.call_args.args[1]["employers"]
            }, pause.call_count


class RefreshTests(unittest.TestCase):
    def test_an_employer_whose_site_timed_out_keeps_its_last_openings_marked_with_their_date(
        self,
    ):
        got, pauses = refresh(cfa=timed_out, foodlion=answered)
        cfa = got["cfa"]
        self.assertEqual(
            cfa["jobs"], KEPT
        )  # first_seen kept too, so they aren't "new" again on the next good read
        self.assertEqual(cfa["fetched"], "2026-12-16")
        self.assertIn("Request failed", cfa["error"])
        self.assertEqual(pauses, 1)  # tried once more first, as for any failed read
        self.assertEqual([j["title"] for j in got["foodlion"]["jobs"]], ["Cashier"])

    def test_a_retry_that_answers_is_used(self):
        tries = iter(
            [
                timed_out,
                lambda k: [job("CDL A Delivery Driver", "https://example.org/cdl")],
            ]
        )
        got, pauses = refresh(cfa=lambda k: next(tries)(k), foodlion=answered)
        self.assertEqual(pauses, 1)
        self.assertNotIn("error", got["cfa"])
        self.assertEqual(
            [(j["title"], j["first_seen"]) for j in got["cfa"]["jobs"]],
            [("CDL A Delivery Driver", "2026-12-16")],
        )
        self.assertEqual(got["cfa"]["fetched"], "2026-12-17")


if __name__ == "__main__":
    unittest.main()
