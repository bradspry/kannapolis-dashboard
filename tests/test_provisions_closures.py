"""Provisions' dated closures should reach the same hours consumed by all widgets."""
import datetime as dt
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import ANY, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_provisions as pom

PAGE = ("EVENTS 12/19/26 Contest 12/24/26 CLOSED 12/25/26 CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY "
        "TRIVIA CONTINUES IN 2027 We hope you'll visit")
MENU = "SANDWICH MENU & SIDES Melt — $8.49 Sandwich. Choose Your Sides Small plates Dip — $4.00 Fresh. The POM Charcuterie"


def refresh(page=PAGE, special=(), previous=(), menu=MENU, stored=None):
    with tempfile.TemporaryDirectory() as tmp:
        manual, out = Path(tmp) / "manual", Path(tmp) / "generated"
        manual.mkdir()
        out.mkdir()
        (manual / "provisions.json").write_text(json.dumps({"special": list(special)}))
        (out / "provisions.json").write_text(json.dumps({"events": list(previous), **(stored or {})}))
        shops = SimpleNamespace(ktown_for=lambda info: [])
        with patch.object(pom, "kannapolis_today", return_value=dt.date(2026, 12, 16)), \
                patch.dict(sys.modules, build_shops=shops), patch.multiple(pom, MANUAL=manual, OUT=out), \
                patch.object(pom, "fetch", side_effect=[page, menu]), patch.object(pom, "log"), \
                patch.object(pom, "write_json") as write:
            pom.main()
        write.assert_called_once_with("provisions.json", ANY)
        return write.call_args.args[1]


class ProvisionsClosuresTest(unittest.TestCase):
    def test_holiday_events_become_dated_exceptions_and_keep_their_titles(self):
        data = refresh()
        self.assertEqual([(x["date"], x["closed"]) for x in data["special"]], [
            ("2026-12-24", True), ("2026-12-25", True), ("2027-01-01", True)])
        self.assertEqual(len(data["events"]), 4)
        self.assertIn("OPEN MIC", data["events"][-1]["title"])

    def test_partial_hours_and_unrelated_titles_do_not_mean_closed_all_day(self):
        data = refresh("EVENTS 1/1/27 CLOSED at 2 pm 1/2/27 Closed Caption Film 1/3/27 CLOSED EARLY "
                       "1/4/27 Staff party 1/5/27 Closed! 1/6/27 CLOSED 3 pm We hope you'll visit")
        self.assertEqual(data["special"], [{"date": "2027-01-05", "closed": True}])

    def test_editor_hours_win_and_duplicate_mentions_do_not_duplicate_exceptions(self):
        late = {"date": "2026-12-24", "open": "10:00", "close": "12:00"}
        data = refresh("EVENTS 12/24/26 CLOSED 12/25/26 Closed 12/25/26 CLOSED", [late])
        self.assertEqual(data["special"], [late, {"date": "2026-12-25", "closed": True}])

    def test_partial_saved_records_cannot_create_closures_or_hide_good_dates(self):
        rows = [None, {"date": "2027-02-29", "title": "Closed"}, {"title": "Closed"},
                {"date": "2027-02-28", "title": None}, {"date": "2027-03-01", "title": "Closed."}]
        self.assertEqual(pom.special_hours([], rows), [{"date": "2027-03-01", "closed": True}])

    def test_saved_closures_survive_an_outage_but_do_not_persist_after_removal(self):
        saved = [{"date": "2026-12-25", "title": "CLOSED 1/1/27 CLOSED OPEN MIC EVERY WEDNESDAY"}]
        self.assertEqual(refresh(OSError("offline"), previous=saved)["special"], [{"date": "2026-12-25", "closed": True}])
        self.assertEqual(refresh("EVENTS 12/25/26 Music", previous=saved)["special"], [])


class ProvisionsRefreshTest(unittest.TestCase):
    def test_a_missing_or_unreadable_event_section_is_not_an_explicit_empty_calendar(self):
        saved = [{"date": "2026-12-25", "title": "Closed"}]
        for page in ["Our new home page", "EVENTS 2/31 Bad date", "EVENTS Loading..."]:
            with self.subTest(page=page):
                data = refresh(page, previous=saved)
                self.assertEqual(data["events"], saved)
                self.assertEqual(data["special"], [{"date": "2026-12-25", "closed": True}])
        data = refresh("EVENTS No upcoming events We hope you visit", previous=saved)
        self.assertEqual((data["events"], data["special"]), ([], []))

    def test_fresh_listing_replaces_the_saved_one_even_with_a_bad_neighbor(self):
        data = refresh("Upcoming Events 2/31 Bad row 12/23/26 New show 7 pm", previous=[
            {"date": "2026-12-20", "title": "Old show"}])
        self.assertEqual(data["events"], [{"date": "2026-12-23", "title": "New show", "time": "19:00"}])

    def test_leap_day_inference_cannot_abort_or_hide_neighboring_events(self):
        page = "EVENTS 12/19 Show 2/29 Film 1/4 Meet 7 pm"
        events = lambda y: [(x["date"], x["title"]) for x in pom.parse_events(page, dt.date(y, 12, 16))]
        self.assertEqual(events(2024), [("2024-12-19", "Show"), ("2025-01-04", "Meet")])
        self.assertEqual(events(2027), [("2027-12-19", "Show"), ("2028-02-29", "Film"), ("2028-01-04", "Meet")])
        self.assertEqual(pom.parse_events("EVENTS 2/29/27 Bad date", dt.date(2027, 1, 1)), [])

    def test_invalid_clock_is_not_normalized_into_a_different_time_or_a_closure(self):
        data = refresh("EVENTS 12/24/26 CLOSED 19:75 pm 12/25/26 Show 12:00 am")
        self.assertNotIn("time", data["events"][0])
        self.assertEqual(data["special"], [])
        self.assertEqual(data["events"][1]["time"], "00:00")

    def test_each_parsed_menu_section_can_refresh_independently(self):
        saved = {"sandwiches": [{"name": "Old sandwich"}], "small_plates": [{"name": "Old plate"}]}
        first = refresh(menu=MENU.split("Small plates")[0], stored=saved)
        self.assertEqual(first["small_plates"], saved["small_plates"])
        self.assertEqual(first["sandwiches"][0]["name"], "Melt")
        second = refresh(menu=MENU.split("Choose Your Sides")[1], stored=saved)
        self.assertEqual(second["sandwiches"], saved["sandwiches"])
        self.assertEqual(second["small_plates"][0]["name"], "Dip")
        empty = refresh(menu=MENU.replace("Dip — $4.00 Fresh.", "No small plates available"), stored=saved)
        self.assertEqual(empty["small_plates"], [])

    def test_price_at_end_of_section_does_not_require_a_description(self):
        menu = pom.parse_menu("SANDWICH MENU & SIDES Melt — $8.49 Choose Your Sides Small plates Dip — $4.00 The POM Charcuterie")
        self.assertEqual(menu["sandwiches"], [{"name": "Melt", "price": "$8.49", "desc": ""}])
        self.assertEqual(menu["small_plates"][0]["price"], "$4.00")

    def test_invalid_manual_hours_do_not_abort_or_mask_a_valid_holiday(self):
        morning = {"date": "2026-12-24", "open": "09:30", "close": "11:30", "label": "Holiday"}
        holiday = {"date": "2026-12-25", "closed": True}
        malformed = [None, {}, {"date": []}, {"date": "2027-02-29", "closed": True},
                     {"date": "2026-12-25"}, {"date": "2026-12-25", "closed": "no"},
                     {"date": "2026-12-25", "open": "09:00", "close": "29:00"}]
        data = refresh("EVENTS 12/24/26 CLOSED 12/25/26 CLOSED", special=[*malformed, morning])
        self.assertEqual(data["special"], [morning, holiday])
        self.assertEqual(pom.special_hours(None, [{"date": "2026-12-25", "title": "Closed"}]), [holiday])

    def test_only_explicit_full_day_qualifiers_are_treated_as_closures(self):
        def parsed(title):
            return refresh("EVENTS 12/25/26 " + title + " We hope you visit")["special"]

        for title in ["CLOSED ALL DAY", "Closed for Christmas!", "CLOSED FOR THE HOLIDAY",
                      "Closed for Christmas Day", "Closed for New Year’s Day."]:
            with self.subTest(title=title):
                self.assertEqual(parsed(title), [{"date": "2026-12-25", "closed": True}])
        for title in ["Closed all day except 2 pm", "CLOSED FOR LUNCH", "Closed for a midday break", "Closed for Christmas at noon",
                      "Closed to the public at 4 pm", "CLOSED FOR THE HOLIDAY OPEN 4 PM", "CLOSED EARLY"]:
            with self.subTest(title=title):
                self.assertEqual(parsed(title), [])


class ProvisionsSectionTest(unittest.TestCase):
    saved = [{"date": "2026-12-25", "title": "CLOSED"}]

    def test_a_date_without_a_title_is_not_a_bridge_into_reservations(self):
        for label in ("<h2>Events</h2>", "<p>Events:</p>"):
            for divider in ("Reservations", "Reservations:", "Contact Us", "Private parties"):
                with self.subTest(label=label, divider=divider):
                    page = (label + "<p>12/19 Quartet</p><p>12/24</p>"
                            f"<p><strong>{divider}</strong></p><p>12/30 CLOSED</p>")
                    got = refresh(page, previous=self.saved)
                    self.assertEqual(got["events"], [{"date": "2026-12-19", "title": "Quartet"}])
                    self.assertEqual(got["special"], [])

    def test_date_only_heading_without_a_title_keeps_the_previous_calendar(self):
        for row in ("<h3>12/24</h3>", "<p>12/24</p>", "<p>12/24<br></p>"):
            with self.subTest(row=row):
                page = "<h2>Events</h2>" + row + "<p>Reservations</p><p>12/30 CLOSED</p>"
                self.assertEqual(refresh(page, previous=self.saved)["events"], self.saved)

    def test_separately_wrapped_closure_and_time_belong_to_the_previous_date(self):
        def row(value):
            return f"<div><p>{value}</p></div>"

        for label in ("<h2>Events</h2>", "<div><h2>Events</h2></div>"):
            with self.subTest(label=label):
                page = label + "".join(map(row, ["12/19 Quartet", "7 pm", "12/24", "CLOSED", "Reservations", "12/30 CLOSED"]))
                got = refresh(page, previous=self.saved)
                self.assertEqual(got["events"], [{"date": "2026-12-19", "title": "Quartet", "time": "19:00"},
                                                 {"date": "2026-12-24", "title": "CLOSED"}])
                self.assertEqual(got["special"], [{"date": "2026-12-24", "closed": True}])

    def test_visual_row_attributes_do_not_end_the_schedule_but_a_different_section_does(self):
        for first, next_row in (("<div>", "<DIV data-index='2'>"),
                                ("<div class='row odd'>", "<div style='color: green' class='even ROW'>"),
                                ("<div id='event-1' class='list'>", '<DIV CLASS="list" id="event-2">')):
            with self.subTest(first=first, second=next_row):
                markup = ("<h2>Events</h2>" + first + "<p>12/19 Choir</p></div>" + next_row
                          + "<p>12/24 CLOSED</p></div><div class='reservations'><p>12/30 CLOSED</p></div>")
                result = refresh(markup, previous=self.saved)
                self.assertEqual([x["title"] for x in result["events"]], ["Choir", "CLOSED"])
                self.assertEqual(result["special"], [{"date": "2026-12-24", "closed": True}])

    def test_wrapped_date_title_time_and_short_description_form_a_single_listing(self):
        for label in ("<h2>Events</h2>", "<div><h2>Events</h2></div>"):
            parts = ["12/19", "Quartet", "7 pm", "Local musicians", "12/24", "CLOSED"]
            body = "".join(f"<div data-row='{i}'><p>{value}</p></div>" for i, value in enumerate(parts))
            with self.subTest(label=label):
                got = refresh(label + body)
                self.assertEqual(got["events"], [{"date": "2026-12-19", "title": "Quartet Local musicians", "time": "19:00"},
                                                 {"date": "2026-12-24", "title": "CLOSED"}])

    def test_an_explicit_wrapper_boundary_survives_row_normalization(self):
        for marker in ("id='reservations'", "data-section='reservations'", "aria-label='Reservations'", "role='navigation'"):
            with self.subTest(marker=marker):
                page = ("<h2>Events</h2><div><p>12/19 Choir</p></div>"
                        f"<div {marker}><p>12/30 CLOSED</p></div>")
                got = refresh(page)
                self.assertEqual(got["events"], [{"date": "2026-12-19", "title": "Choir"}])
                self.assertEqual(got["special"], [])

    def test_a_neighboring_paragraph_section_is_not_another_holiday(self):
        for heading in ["<h2>Events</h2>", "<p>Events:</p>"]:
            for divider in ["<p>Private parties</p>", "<p><strong>OUR HISTORY</strong></p>"]:
                with self.subTest(heading=heading, divider=divider):
                    page = heading + "<p>12/24 CLOSED</p>" + divider + "<p>12/29 CLOSED</p>"
                    got = refresh(page, previous=self.saved)
                    self.assertEqual(got["events"], [{"date": "2026-12-24", "title": "CLOSED"}])
                    self.assertEqual(got["special"], [{"date": "2026-12-24", "closed": True}])

    def test_an_event_can_use_separate_date_and_description_lines(self):
        for label in ["<h2>Events</h2>", "<p>EVENTS</p>"]:
            with self.subTest(label=label):
                page = label + "<p>12/19 Quartet</p><p>7 pm</p><p>12/24</p><p>CLOSED</p>"
                got = refresh(page, previous=self.saved)
                self.assertEqual(got["events"], [
                    {"date": "2026-12-19", "title": "Quartet", "time": "19:00"},
                    {"date": "2026-12-24", "title": "CLOSED"},
                ])

    def test_consecutive_individually_wrapped_rows_belong_to_the_calendar(self):
        for heading in ["<h2>EVENTS</h2>", "<div><h2>EVENTS</h2></div>"]:
            with self.subTest(heading=heading):
                source = (heading + "<div><p>12/19 Contest</p></div><div><p>12/24 CLOSED</p></div>"
                          "<div><p>Reservations</p></div><div><p>12/30 CLOSED</p></div>")
                got = refresh(source, previous=self.saved)
                self.assertEqual(got["events"], [{"date": "2026-12-19", "title": "Contest"},
                                                  {"date": "2026-12-24", "title": "CLOSED"}])
                self.assertEqual(got["special"], [{"date": "2026-12-24", "closed": True}])

    def test_nested_heading_only_wrappers_can_label_structured_rows(self):
        head = "<div><div><h5><span>EVENTS</span></h5></div></div>"
        body = "<div><div><p>12/19 Contest<br>12/24 CLOSED</p></div></div>"
        got = refresh(head + body, previous=self.saved)
        self.assertEqual([event["date"] for event in got["events"]], ["2026-12-19", "2026-12-24"])
        self.assertEqual(got["special"], [{"date": "2026-12-24", "closed": True}])
        for unrelated in [head + "<div>12/31 CLOSED</div>", head + "<section>" + body + "</section>",
                          "<div><p>Elsewhere</p>" + head[5:] + body]:
            with self.subTest(unrelated=unrelated):
                self.assertEqual(refresh(unrelated, previous=self.saved)["events"], self.saved)

    def test_a_calendar_in_one_paragraph_cannot_absorb_a_dated_neighbor(self):
        for first in ["<p>12/19 Choir<br>12/20 Combo</p>", "<p>12/19 Choir</p><p>12/20 Combo</p>"]:
            with self.subTest(first=first):
                got = refresh("<h2>Events</h2><div>" + first + "</div><div><p>12/29 CLOSED</p></div>")
                self.assertEqual([row["title"] for row in got["events"]], ["Choir", "Combo"])
                self.assertEqual(got["special"], [])
        source = ("<h2>Events</h2><div class='calendar'><p>12/19 Choir</p></div>"
                  "<div class='reservations'><p>12/29 CLOSED</p></div>")
        self.assertEqual(refresh(source)["special"], [])

    def test_a_date_heading_may_introduce_a_title_that_looks_like_a_section(self):
        page = "<h2>Events</h2><h3>12/19</h3><p>History</p><p>12/24 CLOSED</p>"
        self.assertEqual([x["title"] for x in refresh(page)["events"]], ["History", "CLOSED"])
        page = "<p>Events</p><p>12/19</p><p>History</p><p>12/24 CLOSED</p>"
        self.assertEqual([x["title"] for x in refresh(page)["events"]], ["History", "CLOSED"])

    def test_an_empty_notice_stops_at_an_unrelated_paragraph_section(self):
        for heading in ["<h2>Events</h2>", "<p>Upcoming Events</p>"]:
            with self.subTest(heading=heading):
                page = heading + "<p>No events scheduled.</p><p>Reservations:</p><p>12/30 CLOSED</p>"
                got = refresh(page, previous=self.saved)
                self.assertEqual((got["events"], got["special"]), ([], []))

    def test_heading_in_its_own_wrapper_can_label_the_next_body(self):
        source = ("<div><h5><span><span>EVENTS</span></span></h5></div><!--/$--><!--$-->"
                  "<div><p><span><span>12/11 Andy Vaught Live Music<br>"
                  "12/12 Grinch &amp; Santa Photos</span></span></p></div>")
        result = refresh(source, previous=self.saved)
        self.assertEqual(result["events"], [
            {"date": "2026-12-11", "title": "Andy Vaught Live Music"},
            {"date": "2026-12-12", "title": "Grinch & Santa Photos"},
        ])
        self.assertEqual(result["special"], [])

    def test_one_adjacent_body_can_hold_multiple_wrapped_rows(self):
        source = ("<div class='title'><h2>EVENTS</h2></div> <div>"
                  "<div><p>12/19 Contest</p></div><div><p>12/24 CLOSED</p></div></div>")
        for tail in ["", "<div><p>12/30 CLOSED</p></div>", "<section>12/30 CLOSED</section>"]:
            with self.subTest(tail=tail):
                result = refresh(source + tail, previous=self.saved)
                self.assertEqual(result["events"], [{"date": "2026-12-19", "title": "Contest"},
                                                    {"date": "2026-12-24", "title": "CLOSED"}])
                self.assertEqual(result["special"], [{"date": "2026-12-24", "closed": True}])

    def test_subordinate_date_headings_belong_to_the_calendar(self):
        source = "<h2>Events</h2><h3>12/24</h3><p>CLOSED</p>"
        for tail in ["", "<h3>Private parties</h3><p>12/30 CLOSED</p>", "<h2>12/30</h2><p>CLOSED</p>"]:
            with self.subTest(tail=tail):
                result = refresh(source + tail, previous=self.saved)
                self.assertEqual(result["events"], [{"date": "2026-12-24", "title": "CLOSED"}])
        result = refresh(source + "<h3><span>12/26/26</span></h3><p>Art Fair</p>", previous=self.saved)
        self.assertEqual([e["title"] for e in result["events"]], ["CLOSED", "Art Fair"])

    def test_an_unrelated_wrapper_cannot_claim_a_date(self):
        for source in [
            "<div><h2>EVENTS</h2></div><div>12/30 CLOSED</div>",
            "<div><h2>EVENTS</h2></div><div>No events scheduled</div>",
            "<div><p>Other dates</p><h2>EVENTS</h2></div><div>12/30 CLOSED</div>",
            "<div><h2>EVENTS</h2></div><div>Loading</div><div>12/30 CLOSED</div>",
            "<div><h2>EVENTS</h2></div><div><h3>Reservations</h3>12/30 CLOSED</div>",
            "<div><h2>EVENTS</h2></div><section>12/30 CLOSED</section>",
            "<div><h2>EVENTS</h2></div><p>Loading</p><div>12/30 CLOSED</div>",
        ]:
            with self.subTest(source=source):
                self.assertEqual(refresh(source, previous=self.saved)["events"], self.saved)

    def test_only_dates_owned_by_the_events_section_apply(self):
        listed = [{"date": "2026-12-19", "title": "Quartet"}]
        for page in [
            "<h2>Events</h2><p>12/19/26 Quartet</p><h3>Private parties</h3><p>12/27/26 CLOSED</p>",
            "<section><h2>Events</h2><p>12/19/26 Quartet</p></section><section>12/27/26 CLOSED</section>",
            "<div><p>EVENTS:</p><p>12/19/26 Quartet</p></div><div>12/27/26 CLOSED</div>",
        ]:
            with self.subTest(page=page):
                result = refresh(page, previous=self.saved)
                self.assertEqual(result["events"], listed)
                self.assertEqual(result["special"], [])

    def test_a_separate_dated_block_is_not_an_events_listing(self):
        for page in ["<div><p>EVENTS:</p></div><div><p>12/27/26 CLOSED</p></div>",
                     "<section><h2>Events</h2></section><section>12/27/26 CLOSED</section>",
                     "<div><p>EVENTS:</p></div><div>No events scheduled</div>"]:
            with self.subTest(page=page):
                self.assertEqual(refresh(page, previous=self.saved)["events"], self.saved)

    def test_paragraph_label_can_follow_an_unrelated_heading(self):
        for label in ["<p>EVENTS:</p><p>12/19/26 Quartet</p>", "<p>EVENTS: 12/19/26 Quartet</p>",
                      "<p><b>Upcoming Events:</b> 12/19/26 Quartet</p>"]:
            with self.subTest(label=label):
                result = refresh("<h3>Visit Us</h3>" + label, previous=self.saved)
                self.assertEqual(result["events"], [{"date": "2026-12-19", "title": "Quartet"}])

    def test_nested_events_and_inline_label_markup_are_still_readable(self):
        for page in ["<h2>Events</h2><div><p>12/19/26 Quartet</p><p>12/20/26 Art</p></div>",
                     "<div><b>EVENTS</b></div><p>12/19/26 Quartet</p><p>12/20/26 Art</p>",
                     "<article><h4>Visit</h4><div><p>Events</p><p>12/19/26 Quartet</p><p>12/20/26 Art</p></div></article>"]:
            with self.subTest(page=page):
                got = refresh(page, previous=self.saved)["events"]
                self.assertEqual([e["title"] for e in got], ["Quartet", "Art"])

    def test_keep_every_row_inside_one_wrapped_calendar(self):
        details = ("<h3>Events</h3><div class='schedule'><div>12/19/26 Quartet</div>"
                   "<div>12/25/26 CLOSED</div></div><div>12/31/26 CLOSED</div>")
        for lead in ["", "<nav><h4>Events</h4><a>Find out more</a></nav>"]:
            with self.subTest(lead=lead):
                got = refresh(lead + details)
                self.assertEqual([e["date"] for e in got["events"]], ["2026-12-19", "2026-12-25"])
                self.assertEqual(got["special"], [{"date": "2026-12-25", "closed": True}])

    def test_exact_empty_calendar_sentence_not_adjacent_or_qualified_copy(self):
        for page in ["No events scheduled at this time.", "EVENTS: No events scheduled at this time!",
                     "<h2>Events</h2><p>No upcoming events scheduled at this time.</p>"]:
            with self.subTest(page=page):
                self.assertEqual(refresh(page, previous=self.saved)["events"], [])
        for page in ["No events scheduled at this time for private parties",
                     "<h2>Events</h2><p>Loading</p><h3>Reservations</h3><p>No events scheduled at this time</p>"]:
            with self.subTest(page=page):
                self.assertEqual(refresh(page, previous=self.saved)["events"], self.saved)

    def test_incidental_empty_phrases_cannot_clear_a_saved_calendar(self):
        for home in [
            "No upcoming events for private groups. Check the store calendar below.",
            "Private events: none. EVENTS Loading...",
            "EVENTS Loading... We hope you visit. No events at the bakery.",
            "EVENTS 2/31 Invalid We hope you visit. Private events: Nothing scheduled",
            "<p>No events in the tasting room.</p><h2>Events</h2><p>Loading...</p>",
            "<h2>Events</h2><p>Loading...</p><h2>Private parties</h2><p>No upcoming events</p>",
        ]:
            with self.subTest(home=home):
                self.assertEqual(refresh(home, previous=self.saved)["events"], self.saved)

    def test_a_reliable_empty_notice_still_retires_previous_events(self):
        for home in [
            "EVENTS: None.", "Events: Nothing scheduled", "No events at this time",
            "Upcoming Events No upcoming events We hope you visit",
            "<h2>Events</h2><p>No upcoming events.</p><h2>Contact us</h2>",
        ]:
            with self.subTest(home=home):
                self.assertEqual(refresh(home, previous=self.saved)["events"], [])

    def test_only_calendar_dates_are_events(self):
        before = "<p>Private events 12/04/26 Deposit deadline</p>"
        after = "<h2>Our History</h2><p>12/29/26 Anniversary</p>"
        for body in ["<h2>Upcoming Events</h2><p>12/19/26 Singalong</p>",
                     "<h2><span>EVENTS</span></h2><p>12/19/26 Singalong</p>"]:
            self.assertEqual(refresh(before + body + after)["events"], [{"date": "2026-12-19", "title": "Singalong"}])
        menu = "<p>Events for private groups are available on request</p>"
        listing = "<p>EVENTS:</p><p>12/19/26 Singalong</p>"
        self.assertEqual(refresh(menu + listing + after)["events"], [{"date": "2026-12-19", "title": "Singalong"}])
        for home in [before + after, "We host events 12/04/26 is a deposit deadline.", "Private events available 12/24/26 Closed"]:
            self.assertEqual(refresh(home, previous=self.saved)["events"], self.saved)

    def test_thanksgiving_must_be_a_full_day_and_impossible_hours_cannot_hide_it(self):
        holiday = {"date": "2027-11-25", "closed": True}
        for title in ["Closed for Thanksgiving", "CLOSED FOR THANKSGIVING DAY."]:
            self.assertEqual(refresh("EVENTS 11/25/27 " + title)["special"], [holiday])
            for a, b in [("11:00", "11:00"), ("15:00", "10:00"), ("13:00", "9:00")]:
                bad = {"date": "2027-11-25", "open": a, "close": b}
                with self.subTest(title=title, hours=bad):
                    self.assertEqual(refresh("EVENTS 11/25/27 " + title, special=[bad])["special"], [holiday])
        good = {"date": "2027-11-25", "open": "9:00", "close": "11:00"}
        self.assertEqual(refresh("EVENTS 11/25/27 CLOSED", special=[good])["special"], [good])
        for title in ["Closed for Thanksgiving lunch", "Closed for Thanksgiving at 2 pm", "Closed for Thanksgiving Day until noon"]:
            self.assertEqual(refresh("EVENTS 11/25/27 " + title)["special"], [])


if __name__ == "__main__":
    unittest.main()
