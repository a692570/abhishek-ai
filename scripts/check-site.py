#!/usr/bin/env python3
"""Post-build integrity checks for abhisheksharma.si dist/."""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

FORBIDDEN_SUBSTRINGS = [
    "github.com/a692570/mitti",
    "github.com/a692570/customer-zero",
    "github.com/a692570/token-maxx",
    "https://egen.com",
    "x.com/clawdtalk",
    "@clawdtalk",
    "thisweekinvoiceai",
    "abhisheksharma@telnyx.com",
]

REQUIRED_FILES = [
    "index.html",
    "writing/index.html",
    "sites/index.html",
    "now/index.html",
    "reading/index.html",
    "rss.xml",
    "llms.txt",
    "og-card.png",
    "bolo-icon.webp",
    "data/reading-history.json",
    "fonts/GeistMono-Core.ttf",
]


def main() -> int:
    errors: list[str] = []

    if not DIST.exists():
        print("FAIL: dist/ does not exist. Run npm run build first.")
        return 1

    for rel in REQUIRED_FILES:
        if not (DIST / rel).exists():
            errors.append(f"Missing required build artifact: dist/{rel}")

    index_html = (DIST / "index.html").read_text(encoding="utf-8") if (DIST / "index.html").exists() else ""
    if len(index_html.encode("utf-8")) > 55_000:
        errors.append(f"dist/index.html is unexpectedly large ({len(index_html.encode('utf-8'))} bytes > 55 KB)")

    for html_file in sorted(DIST.rglob("*.html")):
        text = html_file.read_text(encoding="utf-8")
        rel = html_file.relative_to(DIST)
        for bad in FORBIDDEN_SUBSTRINGS:
            if bad in text:
                errors.append(f"Forbidden substring '{bad}' found in dist/{rel}")
        # Check for em dashes in authored prose (skip Goodreads third-party book titles on reading/)
        if str(rel) != "reading/index.html":
            body_match = re.search(r"<body[^>]*>(.*)</body>", text, re.S)
            if body_match:
                body = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", body_match.group(1), flags=re.S)
                if "—" in body:
                    errors.append(f"Em dash found in rendered HTML body of dist/{rel}")

    for css_file in sorted((DIST / "_astro").glob("*.css")):
        css = css_file.read_text(encoding="utf-8")
        if "%%" in css:
            errors.append(f"Double-percent CSS artifact found in dist/_astro/{css_file.name}")

    # Confirm no React runtime chunk shipped
    for js_file in sorted((DIST / "_astro").glob("*.js")):
        if js_file.name.startswith("client."):
            errors.append(f"Unexpected React client runtime chunk shipped: {js_file.name}")

    # Validate reading-history.json is valid JSON with expected count
    rh = DIST / "data" / "reading-history.json"
    if rh.exists():
        data = json.loads(rh.read_text(encoding="utf-8"))
        if len(data.get("books", [])) < 300:
            errors.append(f"reading-history.json has too few books: {len(data.get('books', []))}")

    if errors:
        print("Site check FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(f"Site check PASSED: {len(REQUIRED_FILES)} artifacts verified, index.html={len(index_html.encode('utf-8'))}B, 0 regressions.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
