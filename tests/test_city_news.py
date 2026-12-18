"""City stories reach the daily front page without extending explicitly dated past events."""
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_news as news
import build_frontpage as frontpage


def article(number, date, opening='<div class="article">'):
    return (f'{opening}<a href="/news/ID/{number}/story">Kannapolis park {number}</a>'
            f'<div class="articleAuthor">{date}</div>'
            '<div class="articleEntry"><p>Open all day...</p></div></div>')


class EventDatesTest(unittest.TestCase):
    def test_a_linked_cancellation_excludes_only_its_own_named_date(self):
        pub = "2026-12-16"
        for lead, event in (("Council set a hearing for Dec. 21", "hearing"),
                            ("The board will meet Dec. 21", "meeting")):
            for ending in (f". The {event} was canceled.", f". The {event} has been called off."):
                with self.subTest(lead=lead, ending=ending):
                    self.assertIsNone(frontpage.event_date(lead + ending, pub))
                    self.assertEqual(frontpage.event_date("Santa arrives Dec. 19. " + lead + ending, pub), "2026-12-19")
            for ending in (". The workshop was canceled.", f". The {event} was not canceled.", ". It was postponed to Jan. 9."):
                with self.subTest(lead=lead, ending=ending):
                    self.assertEqual(frontpage.event_date(lead + ending, pub), "2027-01-09" if "Jan." in ending else "2026-12-21")

    def test_modifiers_and_present_or_active_cancellations(self):
        pub = "2026-12-16"
        for text in ("The Dec. 21 council meeting was canceled.", "The Dec. 21 public budget hearing is canceled.",
                     "The public hearing on Dec. 21 is canceled.", "The city canceled its Dec. 21 public hearing.", "The board cancelled the Dec. 21 special meeting.",
                     "The board called off the meeting scheduled for Dec. 21.", "The city canceled the public hearing on Dec. 21.",
                     "The board approved Dec. 21 for the hearing, but the county commissioners later canceled it.",
                     "The board approved Dec. 21 for a hearing. The planning committee canceled the public hearing."):
            with self.subTest(text=text):
                self.assertIsNone(frontpage.event_date(text, pub))
                self.assertEqual(frontpage.event_date("Santa arrives Dec. 19. " + text, pub), "2026-12-19")
        for text in ("The Dec. 21 meeting is not canceled.", "The board has not canceled its Dec. 21 public hearing.",
                     "The board canceled the workshop. The Dec. 21 meeting will proceed.",
                     "The board approved Dec. 21 for a hearing. The committee canceled another public hearing."):
            self.assertEqual(frontpage.event_date(text, pub), "2026-12-21", text)

    def test_relative_cancellations_and_reinstatements_stay_attached_to_their_event(self):
        pub = "2026-12-16"
        for text in ("Tonight’s meeting is canceled.", "This Saturday's council meeting was canceled.",
                     "The meeting this weekend was canceled.", "The board will meet today. The meeting was called off."):
            self.assertIsNone(frontpage.event_date(text, pub), text)
        self.assertEqual(frontpage.event_date("Tonight's meeting is not canceled.", pub), pub)
        self.assertEqual(frontpage.event_date("This weekend's meeting will proceed.", pub), "2026-12-20")
        beginning = "The Dec. 21 hearing was canceled"
        for ending in (" but has now been reinstated for the same date.", ". It was rescheduled for that day.",
                       ". The hearing has been reinstated for that date."):
            self.assertEqual(frontpage.event_date(beginning + ending, pub), "2026-12-21", ending)
        for ending in (". A meeting was rescheduled for that day.", ". It was reinstated for another date."):
            self.assertIsNone(frontpage.event_date(beginning + ending, pub), ending)

    def test_a_timed_date_does_not_consume_an_independent_weekday_or_inherit_a_past_one(self):
        pub = "2026-12-16"
        self.assertEqual(frontpage.event_date(
            "The board will meet Saturday. Jan. 9 at 6 p.m. The previous meeting was held then.", pub), "2026-12-19")
        self.assertEqual(frontpage.event_date(
            "The library closed Sunday. Jan. 9 at 10 a.m. Council meets to discuss repairs.", pub), "2027-01-09")
        self.assertIsNone(frontpage.event_date("Will close Saturday. May 16 at 6 p.m. Repairs will follow.", pub))

    def test_direct_cancellation_or_last_meeting_is_not_a_future_date(self):
        for text in ("The May 16 meeting was canceled.", "The board held its last meeting on May 16.",
                     "The council held the previous public hearing on May 16."):
            with self.subTest(text=text):
                self.assertIsNone(frontpage.event_date(text, "2026-12-16"))
                self.assertEqual(frontpage.event_date(text + " Join us Friday.", "2026-12-16"), "2026-12-18")
        self.assertEqual(frontpage.event_date("The May 16 hearing was not canceled.", "2026-12-16"), "2027-05-16")

    def test_clear_cancellations_also_apply_to_near_and_explicit_future_dates(self):
        for day in ("Dec. 21", "Dec. 21, 2026", "May 16, 2027"):
            with self.subTest(day=day):
                self.assertIsNone(frontpage.event_date(f"The {day} meeting was canceled.", "2026-12-16"))
                self.assertIsNone(frontpage.event_date(f"The board approved {day} for the next hearing, but the city council later canceled it.", "2026-12-16"))
                self.assertIsNotNone(frontpage.event_date(f"The board approved {day} for the next hearing, but canceled a workshop.", "2026-12-16"))

    def test_identify_which_event_was_canceled_including_active_voice_and_followup_sentences(self):
        lead = "The board approved May 16 for the next hearing"
        for end in (", but the council later canceled it.", ", which the board canceled.",
                    ", but later canceled the hearing.", ". It was later canceled.", ". The hearing was called off."):
            with self.subTest(end=end):
                self.assertIsNone(frontpage.event_date(lead + end, "2026-12-16"))
        for end in (", but later canceled the workshop.", ", but the council canceled another hearing.",
                    ". The workshop was canceled.", ". The meeting was canceled.", ". It was not canceled."):
            with self.subTest(end=end):
                self.assertEqual(frontpage.event_date(lead + end, "2026-12-16"), "2027-05-16")

    def test_only_same_date_reinstatement_restores_the_hearing(self):
        lead = "The board approved May 16 for the next hearing, which was previously canceled"
        for suffix in (" but has now been rescheduled for then.", " but was reinstated for that day."):
            with self.subTest(suffix=suffix):
                self.assertEqual(frontpage.event_date(lead + suffix, "2026-12-16"), "2027-05-16")
        for suffix in (" but was rescheduled for another date.", ". A workshop was reinstated for that day."):
            self.assertIsNone(frontpage.event_date(lead + suffix, "2026-12-16"), suffix)

    def test_committee_decision_or_explicit_followup_can_set_a_future_date(self):
        lead = "The board approved May 16 as the date. "
        for text in ("The planning committee decided May 16 would be the date for a hearing.",
                     lead + "The planning committee will meet then.",
                     lead + "The city council will meet on that day."):
            with self.subTest(text=text):
                self.assertEqual(frontpage.event_date(text, "2026-12-16"), "2027-05-16")
        for text in ("The planning committee decided on May 16 to hold a hearing.",
                     lead + "The planning committee met then.",
                     lead + "The planning committee will meet then. The meeting was canceled.",
                     lead + "The next hearing will be held then. It was later canceled."):
            with self.subTest(text=text):
                self.assertIsNone(frontpage.event_date(text, "2026-12-16"))

    def test_separate_schedule_after_a_complete_timed_fragment_does_not_steal_its_weekday(self):
        subject = "The city parks and recreation advisory board will meet"
        self.assertIsNone(frontpage.event_date("Will close Saturday. May 16 at 6 p.m. " + subject + " next week.", "2026-12-16"))
        self.assertEqual(frontpage.event_date("The board met Saturday. On May 16 at 6 p.m. " + subject + ".", "2026-12-16"),
                         "2027-05-16")

    def test_selected_event_can_have_an_explicit_past_or_cancelled_continuation(self):
        start = "The board approved May 16 for "
        for event in ("a special hearing that was already held.",
                      "its regular public meeting, which had already taken place.",
                      "an upcoming special hearing that was later cancelled.",
                      "a regular session held earlier this year."):
            self.assertIsNone(frontpage.event_date(start + event, "2026-12-16"), event)
            self.assertEqual(frontpage.event_date(start + event + " Join us Friday.", "2026-12-16"),
                             "2026-12-18", event)
        for event in ("a regular meeting to be held downtown.", "the next public hearing held in City Hall.",
                      "a special hearing on a proposal that was later canceled.",
                      "a special hearing. Another meeting was canceled."):
            self.assertEqual(frontpage.event_date(start + event, "2026-12-16"), "2027-05-16", event)

    def test_scheduling_is_local_to_the_event_it_describes(self):
        start = "The board approved May 16 as the date. The next hearing will be held then"
        for ending in (", but it was later canceled.", ", though the hearing was called off.",
                       ", and was subsequently cancelled."):
            self.assertIsNone(frontpage.event_date(start + ending, "2026-12-16"), ending)
        for ending in (". A workshop was canceled.", ", but a workshop was canceled.",
                       ", but it was not canceled."):
            self.assertEqual(frontpage.event_date(start + ending, "2026-12-16"), "2027-05-16", ending)

    def test_prior_and_upcoming_choices_are_distinct_for_committees_too(self):
        for who in ("The board", "The planning committee"):
            for day in ("May 16", "May 16 at 6 p.m."):
                prefix = f"{who} approved {day} for "
                for event in ("a prior meeting", "the previous regular meeting", "its past public hearing"):
                    self.assertIsNone(frontpage.event_date(prefix + event, "2026-12-16"), prefix + event)
                for event in ("the next special hearing", "the upcoming regular public meeting"):
                    self.assertEqual(frontpage.event_date(prefix + event, "2026-12-16"), "2027-05-16", event)
                self.assertIsNone(frontpage.event_date(f"{who} approved on {day} for a meeting.", "2026-12-16"))

    def test_an_explicit_next_schedule_can_be_announced_in_the_past_tense(self):
        start = "The board approved May 16 as the date. "
        for ending in ("The committee will meet on that date.", "The next hearing was scheduled for then.",
                       "The upcoming regular meeting was set for that day."):
            self.assertEqual(frontpage.event_date(start + ending, "2026-12-16"), "2027-05-16", ending)
        for ending in ("The committee met on that date.", "The previous hearing was scheduled for then.",
                       "The next hearing was scheduled for then but later canceled."):
            self.assertIsNone(frontpage.event_date(start + ending, "2026-12-16"), ending)

    def test_a_new_timed_sentence_can_have_a_long_or_capitalized_subject(self):
        start = "The board met Saturday. On May 16 at 6 p.m. "
        for clause in ("The City of Kannapolis Parks Board meets.", "The Special Session begins.",
                       "The annual public budget hearing starts.", "The Parks Committee will convene."):
            self.assertEqual(frontpage.event_date(start + clause, "2026-12-16"), "2027-05-16", clause)
        for clause in ("Repairs will follow.", "Local time.", "At City Hall."):
            self.assertIsNone(frontpage.event_date("Will close Saturday. May 16 at 6 p.m. " + clause,
                                                   "2026-12-16"), clause)

    def test_scheduled_subject_after_a_clock_can_start_with_a_proper_name(self):
        for clause in ("City Council convenes for its next meeting.", "the next hearing takes place.",
                       "The Board will hold a public hearing.", "the library reopens."):
            text = "The board met Saturday. On May 16 at 6 p.m. " + clause
            self.assertEqual(frontpage.event_date(text, "2026-12-16"), "2027-05-16", text)
        self.assertIsNone(frontpage.event_date("Will close Saturday. May 16 at 6 p.m. Repairs will follow.",
                                               "2026-12-16"))

    def test_a_chosen_day_can_be_explicitly_scheduled_in_the_next_sentence(self):
        start = "The board approved May 16 as the date. "
        for ending in ("The next hearing will be held then.", "The meeting is scheduled for then.",
                       "A hearing is scheduled for that date.", "The board will meet on that date."):
            self.assertEqual(frontpage.event_date(start + ending, "2026-12-16"), "2027-05-16", ending)
        for ending in ("The festival will return.", "The hearing is not scheduled for then.",
                       "The board will meet next week.", "The vote ended. A hearing is scheduled for then."):
            self.assertIsNone(frontpage.event_date(start + ending, "2026-12-16"), ending)

    def test_interposed_time_does_not_change_a_choice_of_dates(self):
        for owner in ("The parks committee", "The board"):
            for clock in ("", " at 6 p.m.", " at 6 PM,", " at 18:00"):
                start = owner + " approved May 16" + clock + " as the date"
                for ending in (" for the previous meeting.", ". The previous meeting was held then."):
                    self.assertIsNone(frontpage.event_date(start + ending, "2026-12-16"), start + ending)
                self.assertEqual(frontpage.event_date(start + " for the next hearing.", "2026-12-16"),
                                 "2027-05-16", start)

    def test_a_special_hearing_can_be_scheduled_but_the_vote_can_still_be_past(self):
        for event in ("a special hearing", "its regular meeting", "a special public hearing"):
            self.assertEqual(frontpage.event_date("The board approved May 16 for " + event, "2026-12-16"),
                             "2027-05-16", event)
            self.assertIsNone(frontpage.event_date("The board approved on May 16 for " + event, "2026-12-16"))

    def test_indefinite_article_does_not_make_a_prior_meeting_upcoming(self):
        start = "The board approved May 16 as the date for a "
        for adjective in ("prior", "previous", "past"):
            self.assertIsNone(frontpage.event_date(start + adjective + " meeting", "2026-12-16"), adjective)
        self.assertEqual(frontpage.event_date(start + "special meeting", "2026-12-16"), "2027-05-16")

    def test_a_completed_choice_is_not_automatically_next_years_event(self):
        pub = "2026-12-16"
        for text in ("The board approved May 16 as the date.",
                     "The board approved May 16 as the date of the previous meeting.",
                     "The commission approved May 16 as the date for last spring's festival.",
                     "The council approved May 16 as the date. The previous meeting was held then."):
            self.assertIsNone(frontpage.event_date(text, pub), text)
        self.assertEqual(frontpage.event_date("The board approved May 16 as the date for its next meeting.", pub),
                         "2027-05-16")

    def test_retrospective_followup_is_local_not_a_veto_on_an_independent_date(self):
        pub = "2026-12-16"
        for past in ("May 16. The previous meeting was held then.",
                     "May 16 at 6 p.m. The previous meeting was held then.",
                     "The city approved May 16 as the date. The previous meeting was held then."):
            self.assertEqual(frontpage.event_date(past + " The parade will return Friday.", pub), "2026-12-18", past)
        self.assertEqual(frontpage.event_date("The previous meeting was held then. The next hearing is May 16.", pub),
                         "2027-05-16")

    def test_dates_selected_for_a_hearing_are_not_the_dates_of_completed_votes(self):
        pub = "2026-12-16"
        for text in ("The board approved May 16 for a public hearing.",
                     "The commission approved May 16 for its public hearing on the proposed budget.",
                     "The hearing was approved for May 16."):
            self.assertEqual(frontpage.event_date(text, pub), "2027-05-16", text)
        self.assertIsNone(frontpage.event_date("The board approved on May 16 for the next public hearing.", pub))

    def test_auxiliary_action_must_not_hide_a_separate_scheduled_subject(self):
        pub = "2026-12-16"
        text = "May 16, the commission had already decided, will be the next hearing date."
        self.assertEqual(frontpage.event_date(text, pub), "2027-05-16")
        self.assertIsNone(frontpage.event_date("On May 16, the commission had already decided to extend the permit.", pub))
        self.assertIsNone(frontpage.event_date("On May 16 the commission had already decided. A vote will follow.", pub))

    def test_post_time_sentences_do_not_inherit_an_unrelated_weekday(self):
        pub = "2026-12-16"
        for text in ("The board met Saturday. May 16 at 6 p.m. remains the next hearing date.",
                     "The commission met Saturday. On May 16 at 6 p.m. residents can attend the next hearing.",
                     "The council met Saturday. May 16 at 6 p.m. has been set for the next hearing."):
            self.assertEqual(frontpage.event_date(text, pub), "2027-05-16", text)
        for text in ("The board met Friday. May 16 at 6 p.m. was the previous public hearing.",
                     "The council met Sunday. On May 16 at 6 p.m. the commission held its last meeting."):
            self.assertIsNone(frontpage.event_date(text, pub), text)
        self.assertIsNone(frontpage.event_date("Will close Saturday. May 16 at 6 p.m. Repairs will follow.", pub))

    def test_short_time_modifiers_are_still_date_fragments(self):
        for ending in ("sharp.", "local time.", "at City Hall.", "for repairs.", "through noon."):
            self.assertIsNone(frontpage.event_date("Will close Saturday. May 16, 2026 at 6 p.m. " + ending, "2026-12-16"), ending)

    def test_a_date_approved_for_a_future_event_is_not_the_date_of_the_vote(self):
        pub = "2026-12-16"
        for text in ("The commission approved May 16 as the date for the next public hearing.",
                     "The council approved May 16 for the upcoming parade."):
            self.assertEqual(frontpage.event_date(text, pub), "2027-05-16", text)
        self.assertEqual(frontpage.event_date("The board approved Saturday as the day the parade will return.", pub),
                         "2026-12-19")
        self.assertIsNone(frontpage.event_date("The board approved on May 16 for the upcoming budget year.", pub))
        self.assertIsNone(frontpage.event_date("The board approved May 16, 2026 as the date of the parade.", pub))

    def test_unrelated_weekday_cannot_veto_a_date_in_the_next_sentence(self):
        pub = "2026-12-16"
        for text in ("The commission met Saturday. May 16 at 6 p.m. will be its next meeting.",
                     "The parade will return Saturday. On May 16 at 6 p.m. the city will hold another parade."):
            self.assertEqual(frontpage.event_date(text, pub), "2027-05-16", text)
        self.assertIsNone(frontpage.event_date("Will close Saturday. May 16 at 6 p.m.", pub))
        self.assertIsNone(frontpage.event_date("Will close Saturday. May 16, 2026 at 6 p.m.", pub))
        self.assertIsNone(frontpage.event_date("Will close Saturday. On May 16, 2026 at 6 p.m. Repairs will follow.", pub))

    def test_completed_civic_action_with_auxiliary_does_not_roll_forward(self):
        pub = "2026-12-16"
        for text in ("The commission had already voted on May 16.", "On May 16 the commission had previously voted.",
                     "The board had met on May 16."):
            self.assertIsNone(frontpage.event_date(text, pub), text)
        self.assertEqual(frontpage.event_date("The commission had already voted Saturday. Work will start Friday.", pub),
                         "2026-12-18")
        self.assertEqual(frontpage.event_date("The commission had voted to reopen on May 16.", pub), "2027-05-16")

    def test_explicit_year_beats_rollover(self):
        self.assertIsNone(frontpage.event_date("Restrictions in place May 15, 2026", "2026-10-08"))
        self.assertEqual(frontpage.event_date("Nov. 2, 2026 through January 15, 2027", "2026-10-20"), "2027-01-15")
        self.assertEqual(frontpage.event_date("Ceremony on May 1 2028", "2026-10-08"), "2028-05-01")

    def test_unqualified_date_still_rolls_over(self):
        self.assertEqual(frontpage.event_date("Drop-off on Jan. 3", "2026-12-28"), "2027-01-03")

    def test_leap_day_around_a_year_boundary(self):
        self.assertEqual(frontpage.event_date("Deadline February 29", "2027-12-18"), "2028-02-29")
        self.assertIsNone(frontpage.event_date("Program began February 29", "2024-11-20"))
        self.assertIsNone(frontpage.event_date("After February 29, 2027", "2026-12-20"))

    def test_weekday_on_an_explicit_past_date_is_not_next_week(self):
        self.assertIsNone(frontpage.event_date("Will close Saturday, May 16, 2026", "2026-10-08"))
        self.assertEqual(frontpage.event_date("Will close Saturday", "2026-10-08"), "2026-10-10")

    def test_separated_historic_weekday_is_not_a_future_announcement(self):
        for phrase in ("Saturday — May 16, 2026", "Saturday afternoon, May 16, 2026",
                       "Saturday (May 16, 2026)", "May 16, 2026 (Saturday)",
                       "Saturday at 8 p.m., May 16, 2026"):
            with self.subTest(phrase=phrase):
                self.assertIsNone(frontpage.event_date("Will close " + phrase, "2026-10-08"))
        self.assertEqual(frontpage.event_date("Moved from Saturday, May 16, 2026 to Friday. Will reopen then.",
                                              "2026-10-08"), "2026-10-09")

    def test_bare_date_fragments_are_not_independent_upcoming_weekdays(self):
        for phrase in ("Saturday. May 16, 2026", "Saturday. May 16, 2026.", "Saturday; May 16, 2026"):
            with self.subTest(phrase=phrase):
                self.assertIsNone(frontpage.event_date("Will close " + phrase, "2026-12-16"))
        self.assertIsNone(frontpage.event_date("Will close Saturday at 10 a.m., May 16, 2026", "2026-12-16"))
        self.assertEqual(frontpage.event_date("Will close Friday night, Dec. 18", "2026-12-16"), "2026-12-18")

    def test_a_separate_retrospective_sentence_is_not_next_years_event(self):
        pub = "2026-12-16"
        # The weekday rule still requires a forward cue.
        self.assertIsNone(frontpage.event_date("The parade is Saturday. On May 16 the city voted.", pub))
        for note in ("On May 16 the city voted.", "May 16, 2026 was the original opening.",
                     "On May 16, the council met.", "The board voted on May 16."):
            with self.subTest(note=note):
                self.assertEqual(frontpage.event_date("The parade will return Saturday. " + note, pub), "2026-12-19")
        self.assertEqual(frontpage.event_date("On May 16 the city will vote.", pub), "2027-05-16")
        self.assertEqual(frontpage.event_date("The council voted to meet on May 16.", pub), "2027-05-16")
        self.assertEqual(frontpage.event_date("The city voted on May 16, 2026. It will reopen Saturday.", pub),
                         "2026-12-19")

    def test_expired_fragment_with_time_or_purpose_is_still_attached(self):
        pub = "2026-12-16"
        for tail in (" at 10 a.m.", " from 9 to noon.", ", for maintenance.", ". Repairs follow."):
            with self.subTest(tail=tail):
                self.assertIsNone(frontpage.event_date("Will close Saturday. May 16, 2026" + tail, pub))
        self.assertEqual(frontpage.event_date("Will close Saturday. May 16, 2026 was the original opening.", pub),
                         "2026-12-19")

    def test_reported_votes_with_adverbs_are_not_repeat_events(self):
        pub = "2026-12-16"
        for report in ("On May 16 the commission unanimously voted.", "The commission formally approved on May 16.",
                       "On May 16 the city unanimously voted.", "The commission approved on May 16."):
            with self.subTest(report=report):
                self.assertIsNone(frontpage.event_date(report, pub))
                self.assertEqual(frontpage.event_date("Join the parade Saturday. " + report, pub), "2026-12-19")
        self.assertEqual(frontpage.event_date("On May 16 the commission will vote.", pub), "2027-05-16")

    def test_future_cue_is_not_evidence_of_another_vote(self):
        pub = "2026-12-16"
        self.assertIsNone(frontpage.event_date("Council voted Saturday. The closure will last two days.", pub))
        self.assertEqual(frontpage.event_date("Council voted Saturday. They will reopen Friday.", pub), "2026-12-18")
        self.assertEqual(frontpage.event_date("The council voted to reopen Saturday. Work will start at noon.", pub),
                         "2026-12-19")

    def test_inferred_next_year_must_agree_with_a_paired_weekday(self):
        pub = "2026-12-16"
        for text in ("Saturday. May 16", "Saturday. May 16,", "Will close Saturday. May 16", "Saturday, May 16"):
            with self.subTest(text=text):
                self.assertIsNone(frontpage.event_date(text, pub))
        self.assertEqual(frontpage.event_date("Will close Saturday. Jan 2", pub), "2027-01-02")
        self.assertEqual(frontpage.event_date("Will close Sunday. May 16", pub), "2027-05-16")
        self.assertEqual(frontpage.event_date("Will close Saturday. May 16, 2027", pub), "2027-05-16")


class CityNewsTest(unittest.TestCase):
    def test_extra_classes_and_attributes_and_a_cut_short_teaser(self):
        raw = (article(1, "12/03/2026").split("<p>")[0] + "<p>continues" +
               article(2, "12/02/2026", '<div id="story" class="featured article archive" data-day="Wednesday">') +
               article(3, "12/01/2026", "<div class='article' data-day='Tuesday'>"))
        expected = ["Kannapolis park 1", "Kannapolis park 2", "Kannapolis park 3"]
        self.assertEqual([a["title"] for a in news.parse(raw)], expected)

    def test_an_undated_city_release_does_not_block_other_stories(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def write(name, data):
                (root / name).write_text(json.dumps(data))
            raw = article(1, "12/03/2026") + article(2, "Not dated")
            with patch.object(news, "fetch", return_value=raw), patch.object(news, "write_json", write):
                news.main()
            with patch.multiple(frontpage, OUT=root, MANUAL=root, write_json=write):
                frontpage.main()
            self.assertEqual(len(json.loads((root / "news.json").read_text())["items"]), 2)
            stories = json.loads((root / "frontpage.json").read_text())["stories"]
            self.assertEqual([s["title"] for s in stories], ["Kannapolis park 1"])


if __name__ == "__main__":
    unittest.main()
