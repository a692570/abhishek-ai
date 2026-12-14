# Goodreads connection
The site imports Abhishek’s Goodreads Read shelf, user 50942938, on request.
The source is a fresh CSV from the signed-in account’s Export Library tool.
Only Read books and public book fields enter the checked-in snapshot.
An independently checked Read count guards against incomplete exports.
The importer writes atomically and preserves existing covers and review links.
GitHub Pages builds the snapshot without contacting Goodreads or storing a login.

## Refresh on request
In Edge, open https://www.goodreads.com/review/list/50942938?shelf=read and verify the account and current Read count. Open Import and export, generate a fresh Export Library file, and download the new export. Keep the CSV outside the repository.

Run `python3 scripts/sync-goodreads.py --csv /absolute/path/to/library.csv --expected-count 317`, replacing 317 with the count just checked. Run `python3 -m unittest discover -s scripts -p 'test_*.py'`, `npx tsc --noEmit`, and `npm run build`. Review the snapshot diff, commit, push, and verify the live site.

The November 4, 2026 export contained 976 library entries, including 317 Read books and 47 five-star ratings. Counts may change.

## Published data
src/data/goodreads.json contains titles, authors, ratings, dates, and public reviews. Private notes, other shelves, ownership, and other export columns are discarded. Reading dates and new addition dates retain CSV day precision. Previously recorded addition timestamps are preserved. Missing dates stay null. Existing cover and review URLs are preserved; new books use the procedural cover until a real cover is added. Missing review links stay null.

## Featured books and TL;DRs
The featured shelf keeps five-star books, excludes Death Note and One Piece, and collapses duplicate title-author pairs. Full reading history retains every Read entry.
src/data/book-tldr.json maps a Goodreads book id to two to five words in Abhishek's own voice, such as "Fun" or "Dense, but valuable". A book with no entry shows its rating and read date only. Only Abhishek writes these entries. An agent must not invent them.
An actual Goodreads review takes precedence and is labeled "My Goodreads review". A TL;DR is labeled "In a few words".

## Retired RSS path
On November 4, the old RSS endpoint returned HTTP 404 in local requests, GitHub Actions, and signed-in Edge. Abhishek chose refreshes on request. The failing daily schedule and background snapshot job were removed. Push and manual deployments publish the saved snapshot; deployment success does not claim a new Goodreads refresh.
