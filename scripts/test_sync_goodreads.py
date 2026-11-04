"""Regression checks for the on-request Goodreads CSV importer.
Fixtures follow the signed-in export downloaded on November 4, 2026.
Only Read entries and an allowlist of public fields enter the snapshot.
Count, metadata, dates, duplicates, and atomic replacement are checked.
Run python3 -m unittest discover -s scripts -p 'test_*.py'.
The test suite does not contact Goodreads or use account credentials.
"""

import csv
import importlib.util
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("sync_goodreads", Path(__file__).with_name("sync-goodreads.py"))
importer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(importer)


def row(**changes):
    result = {
        "Book Id": "25671861",
        "Title": "Cometh the Hour (The Clifton Chronicles, #6)",
        "Author": "Jeffrey Archer",
        "My Rating": "4.0",
        "Date Read": "2026/07/31",
        "Date Added": "2026/02/27",
        "Exclusive Shelf": "read",
        "My Review": "",
        "Private Notes": "Never publish this",
        "Bookshelves": "personal-tag",
        "Owned Copies": "2",
    }
    result.update(changes)
    return result


def export(rows):
    stream = io.StringIO()
    writer = csv.DictWriter(stream, fieldnames=list(row()))
    writer.writeheader()
    writer.writerows(rows)
    return stream.getvalue()


class ImportTests(unittest.TestCase):
    def parse(self, rows, previous=None, expected_count=1):
        return importer.collect_books(io.StringIO(export(rows)), previous or {}, expected_count)

    def test_live_export_shape_and_private_field_allowlist(self):
        book = self.parse([row()])[0]
        self.assertEqual(book["id"], "25671861")
        self.assertEqual(book["rating"], 4)
        self.assertEqual(book["readAt"], "2026-07-31")
        self.assertEqual(book["addedAt"], "2026-02-27")
        self.assertEqual(book["url"], "https://www.goodreads.com/book/show/25671861")
        self.assertEqual(set(book), {"id", "title", "author", "rating", "readAt", "addedAt", "review", "url", "reviewUrl", "imageUrl"})
        self.assertNotIn("Never publish this", json.dumps(book))
        self.assertNotIn("personal-tag", json.dumps(book))

    def test_only_read_shelf_is_published(self):
        books = self.parse([row(), row(**{"Book Id": "2", "Exclusive Shelf": "to-read"}), row(**{"Book Id": "3", "Exclusive Shelf": "currently-reading"})])
        self.assertEqual(len(books), 1)

    def test_unrated_and_blank_dates_stay_unrecorded(self):
        book = self.parse([row(**{"My Rating": "0", "Date Read": "", "Date Added": ""})])[0]
        self.assertEqual(book["rating"], 0)
        self.assertIsNone(book["readAt"])
        self.assertIsNone(book["addedAt"])

    def test_original_reviews_and_csv_quoting(self):
        book = self.parse([row(**{"Title": 'A, "Book"', "Author": "  Holly   Jackson ", "My Review": "<p>First &amp; second.</p><p>Next<br/>line.</p><script>hidden</script>"})])[0]
        self.assertEqual(book["title"], 'A, "Book"')
        self.assertEqual(book["author"], "Holly Jackson")
        self.assertEqual(book["review"], "First & second.\n\nNext\nline.")

    def test_existing_assets_are_preserved_but_missing_links_are_not_invented(self):
        previous = {"25671861": {"reviewUrl": "https://www.goodreads.com/review/show/8394812959?utm_source=rss", "imageUrl": "https://i.gr-assets.com/images/books/cover.jpg"}}
        book = self.parse([row()], previous)[0]
        self.assertEqual(book["reviewUrl"], "https://www.goodreads.com/review/show/8394812959")
        self.assertEqual(book["imageUrl"], previous["25671861"]["imageUrl"])
        new = self.parse([row()])[0]
        self.assertIsNone(new["reviewUrl"])
        self.assertIsNone(new["imageUrl"])

    def test_invalid_ratings_dates_and_duplicates_fail(self):
        for value in ["", "6", "-1", "4.5", "nan", "three"]:
            with self.subTest(rating=value), self.assertRaises(importer.ExportError):
                self.parse([row(**{"My Rating": value})])
        for change in [{"Date Read": "2026/02/30"}, {"Book Id": "abc"}, {"Author": ""}, {"Title": ""}]:
            with self.subTest(change=change), self.assertRaises(importer.ExportError):
                self.parse([row(**change)])
        with self.assertRaises(importer.ExportError):
            self.parse([row(), row()], expected_count=2)

    def test_count_must_match_independent_goodreads_count(self):
        for expected in [0, 2, 317]:
            with self.subTest(expected=expected), self.assertRaises(importer.ExportError):
                self.parse([row()], expected_count=expected)
        with self.assertRaises(importer.ExportError):
            self.parse([], expected_count=1)

    def test_newest_added_dates_first_with_stable_ties(self):
        books = self.parse([row(**{"Book Id": "1", "Date Added": "2025/01/01"}), row(**{"Book Id": "2"}), row(**{"Book Id": "3"})], expected_count=3)
        self.assertEqual([b["id"] for b in books], ["2", "3", "1"])

    def test_existing_rss_addition_timestamps_preserve_featured_editions(self):
        previous = {
            "17250966": {"addedAt": "2022-06-28T07:31:09Z"},
            "49021976": {"addedAt": "2022-05-24T09:28:31Z"},
        }
        books = self.parse([
            row(**{"Book Id": "49021976", "Date Added": "2022/02/01"}),
            row(**{"Book Id": "17250966", "Date Added": "2021/12/08"}),
        ], previous, expected_count=2)
        self.assertEqual([b["id"] for b in books], ["17250966", "49021976"])
        self.assertEqual(books[0]["addedAt"], previous["17250966"]["addedAt"])

    def test_bad_files_and_truncation_do_not_replace_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "snapshot.json"
            source = Path(directory) / "library.csv"
            original = b'{"books": []}\n'
            for invalid in ["<html>Sign in</html>", "Title,Author\nA,B\n", export([row()]) + "incomplete,row\n", export([]), export([row(**{"Date Read": "yesterday"})])]:
                output.write_bytes(original)
                source.write_text(invalid)
                with self.subTest(invalid=invalid[:30]), self.assertRaises((importer.ExportError, csv.Error)):
                    importer.sync(source, 1, output)
                self.assertEqual(output.read_bytes(), original)
                self.assertEqual(list(Path(directory).glob("*.tmp")), [])

    def test_completed_sync_accepts_bom_and_writes_schema(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "library.csv"
            output = Path(directory) / "data" / "snapshot.json"
            source.write_text(export([row()]), encoding="utf-8-sig")
            result = importer.sync(source, 1, output)
            self.assertEqual(json.loads(output.read_text()), result)
            self.assertEqual(set(result), {"profileUrl", "shelfUrl", "syncedAt", "books"})
            self.assertTrue(result["syncedAt"].endswith("Z"))

    def test_failed_atomic_replace_keeps_old_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "library.csv"
            output = Path(directory) / "snapshot.json"
            source.write_text(export([row()]))
            original = b'{"books": []}\n'
            output.write_bytes(original)
            with patch.object(importer.os, "replace", side_effect=OSError("write failed")), self.assertRaises(OSError):
                importer.sync(source, 1, output)
            self.assertEqual(output.read_bytes(), original)
            self.assertEqual(list(Path(directory).glob("*.tmp")), [])


if __name__ == "__main__":
    unittest.main()
