"""Keep the roster's contact details with the representative they came from."""
from pathlib import Path
import sys
import unittest
from unittest.mock import Mock, patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_legislators as roster  # noqa: E402


def card(ch, n, *, link='href="{}"', contact=True, note="", district=None):
    reference = link.format(f"/Members/Biography/{ch}/{n}")
    phone = f"<b>Phone</b>: 704-555-01{n:02d}" if contact else ""
    return (f'<div><a {reference}>Member {n}</a><span>(U)</span>{note}'
            f'<b>District {district or n}</b><i>Rowan</i><b>Office</b>: Room {n}<br>{phone}</div>')


def page(*cards):
    return "<h1>2025-2026 Session</h1>" + "".join(cards)


class StateRoster(unittest.TestCase):
    def parse(self, *cards):
        with patch.object(roster, "get", return_value=page(*cards)):
            members, session = roster.members("H")
        self.assertEqual(session, "2025-2026")
        return [(m["id"], m["name"], m["district"], m["phone"]) for m in members]

    def test_equivalent_profile_links_are_each_a_record_boundary(self):
        for variant in ("href='{}'", 'href = "{}"', 'href="https://www.ncleg.gov{}"',
                        'href="{}?view=profile"', 'HREF="{}"', 'href={}'):
            with self.subTest(variant=variant):
                self.assertEqual(self.parse(card("H", 1), card("H", 2, link=variant), card("H", 3)),
                                 [(f"H{n}", f"Member {n}", n, f"704-555-01{n:02d}") for n in (1, 2, 3)])

    def test_a_member_missing_a_phone_cannot_borrow_the_next_members_number(self):
        self.assertEqual(self.parse(card("H", 1, contact=False), card("H", 2, link="href='{}'")),
                         [("H2", "Member 2", 2, "704-555-0102")])
        result = self.refresh(card("H", 1, contact=False), card("H", 2, link="href='{}'"))
        self.assertEqual(result["members"]["H2"]["phone"], "704-555-0102")
        self.assertTrue(result["members"]["H2"]["contact"].endswith("/H/2"))

    def test_a_repeated_profile_can_supply_the_complete_copy(self):
        copy = card("H", 1)
        self.assertEqual(self.parse(card("H", 1, contact=False), copy, copy),
                         [("H1", "Member 1", 1, "704-555-0101")])

    def refresh(self, *house):
        pages = {"H": page(*house), "S": page(card("S", 3))}
        output, media = Mock(), Mock()
        media.return_value.get.return_value = None
        with patch.multiple(roster, get=lambda path: pages[path[-1]], Thumbs=media, bio=Mock(),
                            kannapolis_districts=lambda kind: {1: 0.5, 2: 0.5} if kind == "sldl" else {3: 1.0},
                            write_json=output, log=Mock()):
            roster.main()
        output.assert_called_once()
        self.assertEqual(output.call_args.args[0], "legislators.json")
        return output.call_args.args[1]

    def test_an_explicit_departure_does_not_restore_old_contacts(self):
        result = self.refresh(card("H", 1, note="Resigned"), card("H", 2, link="href='{}'"))
        self.assertEqual(result["counties"]["Rowan"], ["H2", "S3"])
        self.assertEqual(result["members"]["H2"]["phone"], "704-555-0102")
        self.assertNotIn("H1", result["members"])
