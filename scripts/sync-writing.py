#!/usr/bin/env python3
"""Sync personal writing from Abhi's Mixtape Substack RSS into src/data/writing.json
and sanitized full HTML articles into src/data/writing-content.json.

Preserves handcrafted titles and descriptions so clean editorial copy is never
overwritten by raw Substack subtitles.

Usage:
    python3 scripts/sync-writing.py
"""
from __future__ import annotations

import email.utils
import html
import json
import math
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse

FEED_URL = "https://abhismixtape.substack.com/feed"
PUBLICATION_URL = "https://abhismixtape.substack.com"
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = REPO_ROOT / "src" / "data" / "writing.json"
CONTENT_OUT_PATH = REPO_ROOT / "src" / "data" / "writing-content.json"
CONTENT_NS = "{http://purl.org/rss/1.0/modules/content/}encoded"

CUSTOM_TITLES = {
    "the-secret-to-human-happiness-the": "Mixtape #9: Human Happiness, The Rut Principle",
    "how-to-diagnose-your-job-securityhow": "Mixtape #8: Job Security, LLMs Explained",
    "the-internet-murdered-by-gen-ai-the": "Mixtape #7: Gen AI and the Open Web",
    "how-hollywood-launders-money-get": "Mixtape #6: Hollywood Accounting, Thought Partners",
    "how-instagram-beat-tiktok-give-your": "Mixtape #5: Instagram vs. TikTok",
    "mr-beast-the-beast-of-email-marketing": "Mixtape #4: MrBeast’s Emails, Making Friends",
    "how-to-be-great-time-boxed-startups": "Mixtape #3: Time-Boxed Startups, High Agency",
    "making-decisions-how-to-not-offer": "Mixtape #2: Making Decisions, Rethinking Free Trials",
    "mixtape-1": "Mixtape #1: Reddit IPO, Sound Gen, Mistral",
}

CUSTOM_DESCRIPTIONS = {
    "how-to-stop-time": "Why adult years blur together, and 13 side quests to slow time down.",
    "loneliness-optimized": "On loneliness, forced optimism, and what the feed does with other people’s pain.",
    "calculator-vs-employee": "What changes when we start delegating work to AI instead of copying answers out of it.",
    "introducing-solo": "Mixtape was what I read. Solo is what I think.",
    "mr-beast-the-beast-of-email-marketing": "MrBeast’s emails, making friends, and why we put off the things we want to do.",
    "the-secret-to-human-happiness-the": "The secret to human happiness, the Rut Principle, and why repair beats replacement.",
    "how-to-diagnose-your-job-securityhow": "Diagnosing job security, Ryan Gosling explaining LLMs, and weekly finds.",
    "the-internet-murdered-by-gen-ai-the": "Generative AI and the open web, plus the anatomy of a Super Bowl ad.",
    "how-hollywood-launders-money-get": "How Hollywood accounting works, finding a thought partner, and weekly links.",
    "how-instagram-beat-tiktok-give-your": "How Instagram responded to TikTok and giving friends room to walk away.",
    "how-to-be-great-time-boxed-startups": "Time-boxed startups, high agency, negotiation notes, and weekly links.",
    "making-decisions-how-to-not-offer": "Decision frameworks, rethinking free trials, and living with ambiguity.",
    "mixtape-1": "Reddit’s IPO, ElevenLabs sound effects, Mistral’s $105M Google Doc, and breaking into Silicon Valley.",
}

ALLOWED_TAGS = {
    "p", "h2", "h3", "h4", "ul", "ol", "li", "blockquote", "pre", "code",
    "a", "strong", "b", "em", "i", "br", "hr", "figure", "figcaption", "img",
}
VOID_TAGS = {"br", "hr", "img"}
# Every HTML void element. These never get a closing tag, so they must not change skip depth.
HTML_VOID_TAGS = VOID_TAGS | {"area", "base", "col", "embed", "input", "link", "meta", "source", "track", "wbr"}
SKIP_CLASSES = {
    "subscription-widget-wrap-editor",
    "subscription-widget",
    "image-link-expand",
    "poll-embed",
    "button-wrapper",
    "digest-post-embed",
}
SKIP_TAGS = {"script", "style", "button", "form", "input", "svg", "iframe"}


class SubstackCleaner(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=False)
        self.out: list[str] = []
        self.skip_depth = 0
        self.open_stack: list[str] = []

    def _should_skip_attrs(self, tag: str, attrs: dict[str, str]) -> bool:
        if tag in SKIP_TAGS:
            return True
        cls = set((attrs.get("class") or "").split())
        if cls & SKIP_CLASSES:
            return True
        if attrs.get("data-component-name") in {"SubscribeWidgetToDOM", "PollToDOM"}:
            return True
        return False

    def handle_starttag(self, tag: str, attrs_list: list[tuple[str, str | None]]) -> None:
        attrs = {k: (v or "") for k, v in attrs_list}
        if self.skip_depth > 0:
            if tag not in HTML_VOID_TAGS:
                self.skip_depth += 1
            return
        if self._should_skip_attrs(tag, attrs):
            if tag not in HTML_VOID_TAGS:
                self.skip_depth = 1
            return
        if tag == "h1":
            tag = "h2"
        if tag not in ALLOWED_TAGS:
            return
        clean_attrs: list[str] = []
        if tag == "a":
            href = attrs.get("href", "").strip()
            if not href or href.startswith("javascript:") or "substackcdn.com/image/fetch" in href:
                return
            clean_attrs.append(f'href="{html.escape(href, quote=True)}"')
            clean_attrs.append('target="_blank"')
            clean_attrs.append('rel="noopener"')
        elif tag == "img":
            src = attrs.get("src", "").strip()
            if not src or not src.startswith(("http://", "https://")):
                return
            alt = html.escape(attrs.get("alt", ""), quote=True)
            clean_attrs.append(f'src="{html.escape(src, quote=True)}"')
            clean_attrs.append(f'alt="{alt}"')
            clean_attrs.append('loading="lazy"')
            clean_attrs.append('decoding="async"')
        attr_str = (" " + " ".join(clean_attrs)) if clean_attrs else ""
        if tag in VOID_TAGS:
            self.out.append(f"<{tag}{attr_str} />")
        else:
            self.out.append(f"<{tag}{attr_str}>")
            self.open_stack.append(tag)

    def handle_endtag(self, tag: str) -> None:
        if self.skip_depth > 0:
            if tag not in HTML_VOID_TAGS:
                self.skip_depth -= 1
            return
        if tag == "h1":
            tag = "h2"
        if tag in ALLOWED_TAGS and tag not in VOID_TAGS:
            if self.open_stack and self.open_stack[-1] == tag:
                self.open_stack.pop()
                self.out.append(f"</{tag}>")

    def handle_data(self, data: str) -> None:
        if self.skip_depth > 0:
            return
        # Replace em dashes in syndicated HTML with clean spacing/colons or commas? Keep author prose intact except strip zero-width chars
        cleaned = data.replace("\u200b", "").replace("\ufeff", "")
        self.out.append(html.escape(cleaned))

    def handle_entityref(self, name: str) -> None:
        if self.skip_depth > 0:
            return
        self.out.append(f"&{name};")

    def handle_charref(self, name: str) -> None:
        if self.skip_depth > 0:
            return
        self.out.append(f"&#{name};")

    def result(self) -> str:
        while self.open_stack:
            self.out.append(f"</{self.open_stack.pop()}>")
        raw = "".join(self.out)
        # Drop empty paragraphs and "Rate this week's edition" poll headings
        raw = re.sub(r"<h2[^>]*>\s*(?:<strong>)?Rate this week[^<]*(?:</strong>)?\s*</h2>", "", raw, flags=re.I)
        raw = re.sub(r"<p>\s*(?:<br\s*/>|\s|&nbsp;)*</p>", "", raw)
        # Clean stray em dashes inside Substack HTML entities/text to en-dash or comma? Keep authentic Substack prose, only remove redundant trailing <hr />
        raw = re.sub(r"(?:<hr\s*/>\s*)+$", "", raw.strip())
        return raw.strip()


def clean_text(raw: str) -> str:
    text = html.unescape(raw or "")
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"[\U00010000-\U0010ffff]", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def slug_from_url(url: str) -> str:
    path = urlparse(url).path.rstrip("/")
    return path.rsplit("/", 1)[-1]


def detect_series(slug: str, raw_title: str, raw_desc: str) -> str:
    combined = f"{slug} {raw_title} {raw_desc}".lower()
    if "solo" in combined:
        return "Solo"
    if "mixtape" in combined:
        return "Mixtape"
    return "Essay"


def sanitize_article_html(raw_html: str) -> tuple[str, int]:
    cleaner = SubstackCleaner()
    cleaner.feed(raw_html or "")
    cleaned_html = cleaner.result()
    plain = clean_text(cleaned_html)
    words = len(plain.split())
    minutes = max(1, math.ceil(words / 220))
    return cleaned_html, minutes


def parse_feed(xml_text: str) -> tuple[list[dict], dict[str, str]]:
    root = ET.fromstring(xml_text)
    channel = root.find("channel")
    if channel is None:
        return [], {}
    posts: list[dict] = []
    bodies: dict[str, str] = {}
    for item in channel.findall("item"):
        url = (item.findtext("link") or "").strip()
        if not url:
            continue
        slug = slug_from_url(url)
        raw_title = clean_text(item.findtext("title") or "")
        raw_desc = clean_text(item.findtext("description") or "")
        raw_body = item.findtext(CONTENT_NS) or ""
        body_html, reading_minutes = sanitize_article_html(raw_body)
        pub_raw = (item.findtext("pubDate") or "").strip()
        try:
            dt = email.utils.parsedate_to_datetime(pub_raw).astimezone(timezone.utc)
            iso = dt.strftime("%Y-%m-%d")
            date_label = dt.strftime("%b %-d, %Y")
        except Exception:
            iso = ""
            date_label = ""
        title = CUSTOM_TITLES.get(slug, raw_title)
        description = CUSTOM_DESCRIPTIONS.get(slug, raw_desc)
        series = detect_series(slug, raw_title, raw_desc)
        posts.append(
            {
                "slug": slug,
                "title": title,
                "date": date_label,
                "iso": iso,
                "url": url,
                "series": series,
                "readingMinutes": reading_minutes,
                "description": description,
            }
        )
        if body_html:
            bodies[slug] = body_html
    posts.sort(key=lambda p: p["iso"], reverse=True)
    return posts, bodies


def main() -> int:
    req = urllib.request.Request(FEED_URL, headers={"User-Agent": "abhisheksharma.si/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            xml_text = resp.read().decode("utf-8", errors="replace")
    except Exception as exc:
        print(f"sync-writing: fetch failed ({exc}); preserving existing snapshot", file=sys.stderr)
        return 0 if OUT_PATH.exists() else 1

    posts, bodies = parse_feed(xml_text)
    if not posts:
        print("sync-writing: empty feed; preserving existing snapshot", file=sys.stderr)
        return 0 if OUT_PATH.exists() else 1

    payload = {
        "publication": "Abhi’s Mixtape",
        "publicationUrl": PUBLICATION_URL,
        "feedUrl": FEED_URL,
        "syncedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "posts": posts,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    CONTENT_OUT_PATH.write_text(json.dumps(bodies, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"sync-writing: wrote {len(posts)} posts and {len(bodies)} full bodies")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
