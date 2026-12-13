#!/usr/bin/env python3
"""Import Goodreads' signed-in library CSV into the website snapshot on request.
Only Read entries are published; other shelves and private fields are discarded.
Publish only book metadata, ratings, reading dates, and the user's public reviews.
Validate the Read count against Goodreads before replacing the JSON atomically.
The local website build uses the checked-in snapshot without network access.
Existing covers, review links, and separately stored website notes are preserved.
"""

import argparse
import csv
from datetime import datetime, timezone
from html import unescape
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import sys
import tempfile
from urllib.parse import urlsplit


USER_ID = "50942938"
PROFILE_URL = f"https://www.goodreads.com/user/show/{USER_ID}-abhishek-sharma"
SHELF_URL = f"https://www.goodreads.com/review/list/{USER_ID}?shelf=read"
OUTPUT = Path(__file__).resolve().parents[1] / "src/data/goodreads.json"
REQUIRED_COLUMNS = {"Book Id", "Title", "Author", "My Rating", "Date Read", "Date Added", "Exclusive Shelf", "My Review"}


class ExportError(ValueError):
    pass


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style"}:
            self.hidden += 1
        elif tag in {"br", "p", "div", "li", "blockquote"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in {"script", "style"}:
            self.hidden = max(0, self.hidden - 1)
        elif tag in {"p", "div", "li", "blockquote"}:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def plain_text(value, paragraphs=False):
    parser = PlainText()
    parser.feed(unescape(value or ""))
    text = "".join(parser.parts).replace("\xa0", " ")
    if paragraphs:
        text = "\n".join(re.sub(r"[^\S\n]+", " ", line).strip() for line in text.splitlines())
        return re.sub(r"\n{3,}", "\n\n", text).strip()
    return re.sub(r"\s+", " ", text).strip()


def date_value(value):
    if not value or not value.strip():
        return None
    try:
        # CSV dates have day precision. Do not invent times or convert time zones.
        return datetime.strptime(value.strip(), "%Y/%m/%d").date().isoformat()
    except (TypeError, ValueError, OverflowError) as error:
        raise ExportError("Invalid Goodreads date") from error


def review_url(value):
    parsed = urlsplit(value or "")
    if parsed.scheme != "https" or parsed.hostname != "www.goodreads.com" or not re.fullmatch(r"/review/show/\d+", parsed.path):
        return None
    return f"https://www.goodreads.com{parsed.path}"


def image_url(value):
    parsed = urlsplit(value or "")
    host = parsed.hostname or ""
    if parsed.scheme == "https" and host.endswith(".gr-assets.com") and not parsed.username and not parsed.password:
        return value
    return None


def collect_books(stream, previous, expected_count):
    # Export schema verified at https://www.goodreads.com/review/import on 2026-11-04.
    # The actual signed-in export includes Book Id and Exclusive Shelf, unlike the old sample CSV.
    reader = csv.DictReader(stream, strict=True)
    if not reader.fieldnames or not REQUIRED_COLUMNS.issubset(reader.fieldnames):
        raise ExportError("Expected a complete Goodreads library CSV export")
    if len(reader.fieldnames) != len(set(reader.fieldnames)):
        raise ExportError("Duplicate CSV column names")
    if expected_count < 1:
        raise ExportError("Expected Read count must be positive")
    books = []
    seen = set()
    for row in reader:
        if None in row or any(row.get(key) is None for key in REQUIRED_COLUMNS):
            raise ExportError("Malformed Goodreads CSV row")
        if row["Exclusive Shelf"].strip() != "read":
            continue
        book_id = row["Book Id"].strip()
        title = plain_text(row["Title"])
        author = plain_text(row["Author"])
        rating = row["My Rating"].strip()
        if not re.fullmatch(r"\d+", book_id) or not title or not author or not re.fullmatch(r"[0-5](?:\.0+)?", rating):
            raise ExportError("A Read entry has missing or invalid book metadata")
        if book_id in seen:
            raise ExportError("Duplicate book in Read export")
        seen.add(book_id)
        old = previous.get(book_id, {})
        books.append({
            "id": book_id,
            "title": title,
            "author": author,
            "rating": int(float(rating)),
            "readAt": date_value(row["Date Read"]),
            # RSS and CSV expose different addition dates for existing entries.
            # Keep the recorded RSS timestamp and shelf order; new entries use
            # the export's calendar date. Always validate the CSV field.
            "addedAt": date_value(row["Date Added"]),
            "review": plain_text(row["My Review"], paragraphs=True),
            "url": f"https://www.goodreads.com/book/show/{book_id}",
            "reviewUrl": review_url(old.get("reviewUrl")),
            "imageUrl": image_url(old.get("imageUrl")),
        })
        if old.get("addedAt"):
            books[-1]["addedAt"] = old["addedAt"]
    if len(books) != expected_count:
        raise ExportError(f"Export has {len(books)} Read books; Goodreads shows {expected_count}. Refusing an incomplete import")
    # CSV drops time-of-day precision. Keep prior order within a day so duplicate
    # editions do not swap out the featured edition and its personal note.
    previous_order = {book_id: index for index, book_id in enumerate(previous)}
    books.sort(key=lambda book: (book["addedAt"] or "", -previous_order.get(book["id"], -1)), reverse=True)
    return books


def sync(csv_path, expected_count, output=OUTPUT):
    previous = json.loads(output.read_text(encoding="utf-8")) if output.exists() else {"books": []}
    with Path(csv_path).open(encoding="utf-8-sig", newline="") as stream:
        books = collect_books(stream, {book["id"]: book for book in previous["books"]}, expected_count)
    snapshot = {
        "profileUrl": PROFILE_URL,
        "shelfUrl": SHELF_URL,
        "syncedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "books": books,
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=output.parent, suffix=".tmp", delete=False) as stream:
            temporary = Path(stream.name)
            json.dump(snapshot, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
        os.replace(temporary, output)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()
    if output == OUTPUT:
        public_history = OUTPUT.parent.parent.parent / "public" / "data" / "reading-history.json"
        public_history.parent.mkdir(parents=True, exist_ok=True)
        slim = {
            "profileUrl": snapshot["profileUrl"],
            "shelfUrl": snapshot["shelfUrl"],
            "syncedAt": snapshot["syncedAt"],
            "books": [
                {
                    "id": b["id"],
                    "title": b["title"],
                    "author": b["author"],
                    "rating": b.get("rating", 0),
                    "readAt": b.get("readAt"),
                    "url": b["url"],
                    "review": b.get("review") or None,
                    "reviewUrl": b.get("reviewUrl") or None,
                }
                for b in snapshot["books"]
            ],
        }
        public_history.write_text(json.dumps(slim, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return snapshot


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Import a fresh Goodreads library export on request")
    parser.add_argument("--csv", required=True, type=Path, help="Full library CSV downloaded from the signed-in Goodreads account")
    parser.add_argument("--expected-count", required=True, type=int, help="Current Read shelf count independently checked in Goodreads")
    args = parser.parse_args()
    try:
        data = sync(args.csv, args.expected_count)
    except Exception as error:
        print(f"Goodreads sync failed: {error}. Existing snapshot was not changed.", file=sys.stderr)
        sys.exit(1)
    print(f"Synced {len(data['books'])} Read shelf entries from Goodreads.")
