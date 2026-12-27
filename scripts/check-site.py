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
    "writing/loneliness-optimized/index.html",
    "writing/calculator-vs-employee/index.html",
    "sites/index.html",
    "now/index.html",
    "whodoku/index.html",
    "reading/index.html",
    "rss.xml",
    "llms.txt",
    "og-card.png",
    "bolo-icon.webp",
    "data/reading-history.json",
    "data/search-index.json",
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
    if len(index_html.encode("utf-8")) > 95_000:
        errors.append(f"dist/index.html is unexpectedly large ({len(index_html.encode('utf-8'))} bytes > 95 KB)")

    for html_file in sorted(DIST.rglob("*.html")):
        text = html_file.read_text(encoding="utf-8")
        rel = str(html_file.relative_to(DIST))
        for bad in FORBIDDEN_SUBSTRINGS:
            if bad in text:
                errors.append(f"Forbidden substring '{bad}' found in dist/{rel}")
        # Check for em dashes in site-authored pages (skip third-party Goodreads titles & syndicated Substack bodies)
        if rel not in {"reading/index.html"} and not rel.startswith("writing/"):
            body_match = re.search(r"<body[^>]*>(.*)</body>", text, re.S)
            if body_match:
                body = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", body_match.group(1), flags=re.S)
                if "—" in body:
                    errors.append(f"Em dash found in rendered HTML body of dist/{rel}")

    for css_file in sorted((DIST / "_astro").glob("*.css")):
        css = css_file.read_text(encoding="utf-8")
        if "%%" in css:
            errors.append(f"Double-percent CSS artifact found in dist/_astro/{css_file.name}")

    # Confirm neither React runtime nor Three.js shipped
    total_js = 0
    for js_file in sorted((DIST / "_astro").glob("*.js")):
        sz = js_file.stat().st_size
        total_js += sz
        if js_file.name.startswith("client."):
            errors.append(f"Unexpected React client runtime chunk shipped: {js_file.name}")
        if sz > 60_000:
            errors.append(f"Unexpected oversized JS chunk shipped: {js_file.name} ({sz} bytes)")

    rh = DIST / "data" / "reading-history.json"
    if rh.exists():
        data = json.loads(rh.read_text(encoding="utf-8"))
        if len(data.get("books", [])) < 300:
            errors.append(f"reading-history.json has too few books: {len(data.get('books', []))}")

    si = DIST / "data" / "search-index.json"
    if si.exists():
        items = json.loads(si.read_text(encoding="utf-8"))
        if len(items) < 60:
            errors.append(f"search-index.json has too few entries: {len(items)}")

    if errors:
        print("Site check FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(f"Site check PASSED: {len(REQUIRED_FILES)} artifacts verified, index.html={len(index_html.encode('utf-8'))}B, total_js={total_js}B, 0 regressions.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
