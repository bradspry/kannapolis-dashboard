"""Schema.org product images should take the same route as the existing URL array."""
import json
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "etl"))
import build_shops as shop  # noqa: E402


SITE = "https://example.org"
URL = SITE + "/item"
PHOTO = SITE + "/item.jpg"


def product(image, stock="Item is in stock"):
    item = {"@type": "Product", "sku": "002123", "name": "Falls Jewelers Sample Ring",
            "image": image, "offers": {"price": "125.00"}}
    graph = json.dumps({"@graph": [item]})
    return f'{stock}<script type="application/ld+json" id="page-schema-graph">{graph}</script>'


class ProductImages(unittest.TestCase):
    def test_manual_picks_preserve_the_first_image_in_each_representation(self):
        obj = {"@type": "ImageObject", "url": SITE + "/about", "contentUrl": PHOTO}
        for value in (PHOTO, [PHOTO], obj, [obj], {"url": PHOTO}, [None, " ", PHOTO, "other"]):
            with self.subTest(value=value), patch.object(shop, "fetch", return_value=product(value)), \
                    patch.object(shop.FALLS_THUMBS, "get") as copy:
                row = shop.falls_piece(SITE, URL, check_picture=False)
                self.assertEqual(row["image"], PHOTO)
                self.assertEqual((row["store"], row["price"]), ("Kannapolis", "$125"))
                copy.assert_not_called()

    def test_automated_selection_still_checks_the_local_thumbnail(self):
        with patch.object(shop, "fetch", return_value=product({"contentUrl": PHOTO})), \
                patch.object(shop.FALLS_THUMBS, "get", return_value="thumbs/item.jpg") as copy, \
                patch.object(shop, "good_picture", return_value=False) as check, patch.object(shop, "log"):
            self.assertIsNone(shop.falls_piece(SITE, URL))
            copy.assert_called_once_with(PHOTO)
            check.assert_called_once_with("thumbs/item.jpg")

    def test_unavailable_picture_does_not_discard_the_item(self):
        for value in ([], None, {}, ["  "], [{"url": None}]):
            with patch.object(shop, "fetch", return_value=product(value)):
                self.assertIsNone(shop.falls_piece(SITE, URL, check_picture=False)["image"])

    def test_an_unavailable_item_never_enters_the_picture_pipeline(self):
        with patch.object(shop, "fetch", return_value=product(PHOTO, "This item is no longer in stock")), \
                patch.object(shop.FALLS_THUMBS, "get") as copy:
            self.assertIsNone(shop.falls_piece(SITE, URL))
            copy.assert_not_called()
