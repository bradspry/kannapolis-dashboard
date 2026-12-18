"""Missing roster data is not evidence of a vacancy. All names, IDs and XML here are synthetic."""
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_federal as federal  # noqa: E402


def representative(code="NC08", bio="X0001", name="Sample Member", attrs=""):
    return (f"<member{attrs}><member-info><statedistrict>{code}</statedistrict>"
            f"<lastname>{name}</lastname><official-name>{name}</official-name><bioguideID>{bio}</bioguideID>"
            "<sworn-date date='20260108'/></member-info><committee-assignments>"
            "<committee comcode='FA'/></committee-assignments></member>")


def clerk(rows):
    return (f"<MemberData><congress-num>{federal.CONGRESS}</congress-num><members>{rows}</members>"
            '<committees><committee comcode="FA"><committee-fullname>First &amp; Second</committee-fullname>'
            "</committee></committees></MemberData>")


def senator(bio, state="NC", attrs=""):
    return (f"<member{attrs}><state>{state}</state><bioguide_id>{bio}</bioguide_id>"
            f"<first_name>Sample</first_name><last_name>{bio}</last_name></member>")


HOUSE = clerk(representative())
SENATE = "<roster>" + senator("X0002") + senator("X0003") + "</roster>"


def collect(house=HOUSE, senate=SENATE, *, incomplete=False):
    pages = {federal.CLERK: house, federal.SENATE: senate}
    thumbs = Mock()
    with tempfile.TemporaryDirectory() as temp:
        manual = Path(temp)
        (manual / "federal.json").write_text(json.dumps({"state": "NC", "place_geoid": "example", "senator_photos": {}}))
        with (patch.multiple(federal, MANUAL=manual, get=pages.__getitem__, log=lambda _: None,
                             districts=lambda _: [{"district": 8, "share": 1}], house_sites=lambda _: {},
                             headshot=lambda *_: None, Thumbs=lambda *_args, **_kwargs: thumbs),
              patch.object(federal, "write_json") as write):
            if incomplete:
                try:
                    federal.main()
                except RuntimeError:
                    pass
                else:
                    raise AssertionError("unsupported publication")
                write.assert_not_called()
                thumbs.prune.assert_not_called()
                return None
            federal.main()
            write.assert_called_once()
            thumbs.prune.assert_called_once()
            return write.call_args.args[1]


class FederalRosterTest(unittest.TestCase):
    def test_empty_maintenance_response_is_not_a_house_vacancy(self):
        collect(house="<html><body>Updating</body></html>", incomplete=True)

    def test_a_missing_district_row_is_not_an_explicit_vacancy(self):
        collect(house=clerk(representative(code="NC07")), incomplete=True)

    def test_district_row_with_no_member_still_reports_a_vacancy(self):
        reps = collect(house=clerk(representative(bio="", name="")))["representatives"]
        self.assertEqual(reps, [{"id": "NC08", "chamber": "House", "district": 8, "share": 1, "vacant": True}])

    def test_partial_name_loss_does_not_report_a_vacancy(self):
        collect(house=clerk(representative(name="")), incomplete=True)

    def test_a_truncated_roster_is_not_a_success_even_after_local_rows(self):
        collect(house=HOUSE.split("</members>")[0], incomplete=True)
        collect(senate=SENATE.split("</roster>")[0], incomplete=True)

    def test_missing_state_or_duplicate_senator_defers_refresh(self):
        for rows in (senator("Other", "VA"), senator("X0002") * 2, ""):
            with self.subTest(rows=rows):
                collect(senate="<roster>" + rows + "</roster>", incomplete=True)

    def test_one_real_senate_row_can_still_be_displayed(self):
        result = collect(senate="<roster>" + senator("X0002") + "</roster>")
        self.assertEqual([v["id"] for v in result["senators"]], ["X0002"])

    def test_xml_attributes_spacing_and_quoted_assignment_are_read(self):
        result = collect(house=clerk(representative(" NC08 ", attrs=' order="1"')),
                         senate="<roster>" + senator("X0002", attrs=' order="1"') + senator("X0003") + "</roster>")
        row = result["representatives"][0]
        self.assertEqual((row["id"], row["name"], row["sworn"]), ("X0001", "Sample Member", "20260108"))
        self.assertEqual(row["committees"], ["First & Second"])
        self.assertEqual([v["id"] for v in result["senators"]], ["X0002", "X0003"])

    def test_only_district_metadata_does_not_confirm_a_vacancy(self):
        collect(house=clerk("<member><member-info><statedistrict>NC08</statedistrict></member-info></member>"), incomplete=True)

    def test_duplicate_district_rows_cannot_pick_a_name_by_input_order(self):
        first, second = representative(), representative(bio="X0004", name="Other Member")
        for rows in (first + second, second + first):
            collect(house=clerk(rows), incomplete=True)

    def test_a_missing_congress_number_is_not_an_identified_release(self):
        collect(house=HOUSE.replace(f"<congress-num>{federal.CONGRESS}</congress-num>", ""), incomplete=True)

    def test_explicit_vacant_seat_is_not_linked_to_a_bioguide_page(self):
        row = collect(house=clerk(representative(bio="", name="Vacant")))["representatives"][0]
        self.assertTrue(row["vacant"])
        self.assertNotIn("page", row)
