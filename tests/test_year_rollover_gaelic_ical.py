"""Gaelic Alley's iCalendar feed: an all-day event's DTEND is exclusive (RFC 5545), so it ends the day before. Offline."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
from build_gaelicalley import events  # noqa: E402


def ics(*vevents: str) -> str:
    return "BEGIN:VCALENDAR\r\nVERSION:2.0\r\n" + "".join(f"BEGIN:VEVENT\r\n{v}END:VEVENT\r\n" for v in vevents) + "END:VCALENDAR\r\n"


ONE_DAY = "SUMMARY:Christmas Market\r\nDTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221\r\n"
THREE_DAYS = "SUMMARY:Holiday Weekend\r\nDTSTART;VALUE=DATE:20261226\r\nDTEND;VALUE=DATE:20261229\r\n"
SAME_DAY = "SUMMARY:Trivia Night\r\nDTSTART;VALUE=DATE:20261222\r\nDTEND;VALUE=DATE:20261222\r\n"
TIMED = "SUMMARY:Live Music\r\nDTSTART;TZID=America/New_York:20261220T190000\r\nDTEND;TZID=America/New_York:20261220T220000\r\n"


class GaelicIcalTest(unittest.TestCase):
    def test_all_day_end_is_inclusive(self):
        got = {e["name"]: (e["start"], e["end"]) for e in events(ics(ONE_DAY, THREE_DAYS, SAME_DAY, TIMED), "2026-12-16")}
        self.assertEqual(got, {"Christmas Market": ("2026-12-20", "2026-12-20"), "Holiday Weekend": ("2026-12-26", "2026-12-28"),
                               "Trivia Night": ("2026-12-22", "2026-12-22"), "Live Music": ("2026-12-20T19:00", "2026-12-20T22:00")})

    def test_one_day_event_is_gone_the_next_day(self):
        self.assertEqual([e["name"] for e in events(ics(ONE_DAY, THREE_DAYS), "2026-12-21")], ["Holiday Weekend"])
        self.assertEqual([e["name"] for e in events(ics(THREE_DAYS), "2026-12-29")], [])


if __name__ == "__main__":
    unittest.main()
