"""City RSS and county calendar merge contracts. Fixtures never fetch URLs."""
import datetime as dt
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_events as events

LIGHTS = "Celebration of Lights & Winterland Express"


def entry(day, title=LIGHTS, *, canceled=False, kind="Events", duration="120", url=None):
    return dict(title=title, day=day, canceled=canceled, kind=kind, duration=duration,
                url=url or "https://example.org/calendar/" + day)


def rss(items):
    root = ET.Element("rss")
    channel = ET.SubElement(root, "channel")
    for it in items:
        row = ET.SubElement(channel, "item")
        ET.SubElement(row, "title").text = it["title"]
        ET.SubElement(row, "link").text = it["url"]
        for name, value in {"EventTimeBegin": it["day"] + " 17:30:00", "Category": it["kind"],
                            "LocationName": "Village Park", "Cancelled": str(it["canceled"]),
                            "Duration": it["duration"]}.items():
            ET.SubElement(row, "{" + events.NS["e"] + "}" + name).text = value
    return ET.tostring(root)


def county(start, end, title="New Year's Eve", earlier="19:00", later="01:00"):
    return {"title": title, "url": "https://example.org/event", "start": start, "end": end,
            "venue": "Studio", "from": earlier, "to": later}


def build(items, county_events=(), closures=()):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp)
        (path / "parks.json").write_text(json.dumps({"holiday": {"weather_closed": closures}}))
        (path / "explore.json").write_text(json.dumps({"events": county_events}))
        with patch.multiple(events, MANUAL=path, OUT=path, fetch=lambda: rss(items)), \
                patch.object(events, "write_json") as save:
            events.main()
        return save.call_args.args[1]


class EventTest(unittest.TestCase):
    def test_a_later_season_cannot_extend_this_lights_run_by_almost_a_year(self):
        dates = [f"2026-12-{n}" for n in range(16, 31) if n not in (24, 25)]
        data = build([entry(d) for d in [*dates, "2027-12-04"]])
        self.assertEqual(len(data["events"]), 2)
        current, future = data["events"]
        self.assertEqual(current["dates"], dates)
        self.assertEqual(current["end"], "2026-12-30T17:30")
        self.assertEqual(current["recurrence"], "Nightly, Dec 16 – Dec 30 (not Dec 24–25)")
        self.assertEqual(future["dates"], ["2027-12-04"])

    def test_one_overnight_event_is_not_another_evening_start(self):
        data = build([entry("2026-12-20")], [county("2026-12-31", "2027-01-01")])
        party = data["events"][-1]
        self.assertEqual(party["dates"], ["2026-12-31"])
        self.assertEqual(party["count"], 1)
        self.assertEqual(party["duration_min"], 360)
        self.assertEqual(party["end"], "2027-01-01T01:00")
        self.assertNotIn("recurrence", party)

    def test_a_single_date_with_an_earlier_closing_clock_ends_next_morning(self):
        # The county parser repeats the start date if only one date is listed.
        for first, last in [("2026-12-31", "2027-01-01"), ("2028-02-28", "2028-02-29")]:
            with self.subTest(first=first):
                row = county(first, first, earlier="23:45", later="00:15")
                party = build([entry("2026-12-20")], [row])["events"][-1]
                self.assertEqual((party["dates"], party["count"]), ([first], 1))
                self.assertEqual(party["duration_min"], 30)
                self.assertEqual(party["end"], last + "T00:15")
                self.assertNotIn("recurrence", party)

    def test_a_same_day_time_range_is_not_automatically_an_overnight(self):
        for end, expected in [("21:00", 120), ("19:00", None), (None, None)]:
            row = county("2026-12-31", "2026-12-31", later=end)
            party = build([entry("2026-12-20")], [row])["events"][-1]
            self.assertEqual((party["count"], party["duration_min"]), (1, expected))
            self.assertEqual(party["end"], "2026-12-31T19:00")  # last start for ordinary events

    def test_optional_venue_text_cannot_break_consumer_lookups(self):
        row = county("2026-12-31", "2027-01-01")
        other = {**row, "title": "Choir", "url": "https://example.org/choir", "admission": "Free"}
        data = build([entry("2026-12-20")], [{**row, "venue": {"name": "Hall"}, "admission": ["Free"]}, other])
        kept = {e["title"]: e for e in data["events"]}
        self.assertEqual((data["explore_count"], len(kept)), (2, 3))
        self.assertIsNone(kept[row["title"]]["location"])
        self.assertIsNone(kept[row["title"]]["admission"])
        self.assertEqual((kept["Choir"]["location"], kept["Choir"]["admission"]), ("Studio", "Free"))

    def test_a_true_daytime_series_survives_the_year_boundary(self):
        result = build([entry("2026-12-20")], [county("2026-12-31", "2027-01-01", "Crafts", "10:00", "15:00")])
        self.assertEqual(result["events"][-1]["dates"], ["2026-12-31", "2027-01-01"])
        self.assertEqual(result["events"][-1]["duration_min"], 300)
        winter = build([entry("2026-12-31"), entry("2027-01-01"), entry("2027-01-02")])
        self.assertEqual(winter["events"][0]["count"], 3)

    def test_a_cancellation_is_not_reintroduced_from_the_county(self):
        cancel = entry("2026-12-17", "Craft Night", canceled=True)
        result = build([cancel], [county("2026-12-17", "2026-12-17", "Craft Night")])
        self.assertEqual(result["explore_count"], 0)
        self.assertTrue(result["events"][0]["canceled"])

    def test_weather_closures_recompute_counts_and_recurrence_including_the_last_date(self):
        result = build([entry(f"2026-12-{n}") for n in (17, 18, 19)],
                       closures=[{"date": f"2026-12-{n}", "why": "rain"} for n in (17, 18)])
        last = result["events"][0]
        self.assertEqual(last["dates"], ["2026-12-19"])
        self.assertNotIn("recurrence", last)
        self.assertEqual(last["count"], 1)
        self.assertFalse(last["canceled"])
        day = "2026-12-17"
        closed = build([entry(day)], [county(day, day, "Kannapolis Celebration of Lights")],
                       [{"date": day, "why": "rain"}])
        self.assertEqual(closed["explore_count"], 0)
        self.assertTrue(closed["events"][0]["canceled"])

    def test_canceled_first_occurrence_does_not_supply_the_link_or_duration(self):
        result = build([entry("2026-12-17", canceled=True, duration="30"), entry("2026-12-18"),
                        entry("2026-12-19")])
        event = result["events"][0]
        self.assertEqual(event["start"], "2026-12-18T17:30")
        self.assertTrue(event["url"].endswith("/2026-12-18"))
        self.assertEqual(event["duration_min"], 120)

    def test_distinct_meetings_stay_distinct_but_duplicate_rss_rows_do_not_repeat(self):
        items = [entry(f"2026-12-{n}", "Council", kind="Meetings") for n in (17, 18, 19)]
        data = build([*items, items[-1], entry("2026-12-19", "Council", kind="Meetings", url="https://example.org/other")])
        self.assertEqual(len(data["events"]), 4)
        self.assertTrue(all(e["count"] == 1 for e in data["events"]))

    def test_unusable_dates_do_not_hide_other_valid_rows(self):
        data = build([entry("2026-02-30"), entry("2026-12-17", duration="unknown"), entry("2026-12-18", "")])
        self.assertEqual([e["dates"] for e in data["events"]], [["2026-12-17"]])
        self.assertIsNone(data["events"][0]["duration_min"])
        with self.assertRaisesRegex(RuntimeError, "no items"):
            build([entry("2026-02-30")])

    def test_a_malformed_county_row_does_not_block_a_city_refresh(self):
        broken = [county("2026-12-30", "2026-12-20"), county("2026-12-05", "TBD")]
        data = build([entry("2026-12-21")], [*broken, county("2026-12-31", "2027-01-01")])
        self.assertEqual(data["explore_count"], 1)
        self.assertEqual(len(data["events"]), 2)

    def test_simultaneous_events_have_a_stable_order(self):
        rows = [entry("2026-12-17", "Concert"), entry("2026-12-17", "Book club")]
        self.assertEqual(build(rows), build(rows[::-1]))

    def test_a_canceled_category_neither_splits_nor_labels_an_active_series(self):
        for kind in ("Meetings", "Former category"):
            with self.subTest(kind=kind):
                items = [entry("2026-12-16", "Open studio", canceled=True, kind=kind)]
                items += [entry(f"2026-12-{d}", "Open studio") for d in (17, 18, 19)]
                result = build(items)["events"]
                self.assertEqual(len(result), 1)
                self.assertEqual((result[0]["category"], result[0]["count"]), ("Events", 3))
                self.assertTrue(result[0]["url"].endswith("12-17"))

    def test_a_live_meeting_still_prevents_the_merge_even_if_other_categories_differ(self):
        items = [entry("2026-12-16", "Open studio", kind="Meetings")]
        items += [entry(f"2026-12-{d}", "Open studio") for d in (17, 18, 19)]
        self.assertEqual([e["count"] for e in build(items)["events"]], [1] * 4)

    def test_simultaneous_listings_with_one_city_link_have_a_total_order(self):
        city = [entry("2026-12-17", "Talk", kind="Meetings", duration=d) for d in ("30", "45")]
        self.assertEqual(build(city)["events"], build(city[::-1])["events"])

    def test_tied_county_entries_keep_their_order_when_city_calendar_is_unchanged(self):
        city = [entry("2026-12-17")]
        local = [dict(county("2026-12-30", "2026-12-30"), venue=v) for v in ("East", "West")]
        self.assertEqual(build(city, local)["events"], build(city, local[::-1])["events"])

    def test_preferred_metadata_survives_equal_start_time_reordering(self):
        first = [entry("2026-12-17", "Concert", duration=d) for d in ("80", "60")]
        other = [entry(f"2026-12-{d}", "Concert") for d in (18, 19)]
        self.assertEqual(build(first + other)["events"], build(first[::-1] + other)["events"])

    def test_quarterly_occurrences_are_not_split_at_a_month_or_year_boundary(self):
        dates = ["2026-10-01", "2027-01-01", "2027-04-01"]
        result = build([entry(d, "Art walk") for d in dates])
        self.assertEqual(result["events"][0]["dates"], dates)

    def test_empty_reports_and_partial_mirrors_do_not_replace_city_dates(self):
        result = build([entry("2026-12-17")], [{**county("2026-12-30", "2026-12-31"), "url": None}])
        self.assertEqual(result["explore_count"], 0)
        with self.assertRaisesRegex(RuntimeError, "no items"):
            build([])

    def test_missing_dates_still_group_weekly_and_real_gaps(self):
        base = dt.date(2026, 12, 1)
        self.assertEqual(events.summarize([base + dt.timedelta(days=7*i) for i in range(4)], False),
                         "Every Tuesday, Dec 1 – Dec 22")
        self.assertEqual(events.summarize([base + dt.timedelta(days=n) for n in (0, 11, 23)], True),
                         "3 dates, Dec 1 – Dec 24")


if __name__ == "__main__":
    unittest.main()
