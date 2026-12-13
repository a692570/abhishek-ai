#!/usr/bin/env python3
"""Sync personal writing from Abhi's Mixtape Substack RSS into src/data/writing.json.

Preserves handcrafted descriptions in EXISTING_DESCRIPTIONS when a slug matches,
so clean editorial copy is never overwritten by raw Substack subtitles.

Usage:
    python3 scripts/sync-writing.py
"""
from __future__ import annotations

import email.utils
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

FEED_URL = "https://abhismixtape.substack.com/feed"
PUBLICATION_URL = "https://abhismixtape.substack.com"
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_PATH = REPO_ROOT / "src" / "data" / "writing.json"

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


def parse_feed(xml_text: str) -> list[dict]:
    root = ET.fromstring(xml_text)
    channel = root.find("channel")
    if channel is None:
        return []
    posts: list[dict] = []
    for item in channel.findall("item"):
        url = (item.findtext("link") or "").strip()
        if not url:
            continue
        slug = slug_from_url(url)
        raw_title = clean_text(item.findtext("title") or "")
        raw_desc = clean_text(item.findtext("description") or "")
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
                "description": description,
            }
        )
    posts.sort(key=lambda p: p["iso"], reverse=True)
    return posts


def main() -> int:
    req = urllib.request.Request(FEED_URL, headers={"User-Agent": "abhisheksharma.si/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            xml_text = resp.read().decode("utf-8", errors="replace")
    except Exception as exc:
        print(f"sync-writing: fetch failed ({exc}); preserving existing snapshot", file=sys.stderr)
        return 0 if OUT_PATH.exists() else 1

    posts = parse_feed(xml_text)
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
    print(f"sync-writing: wrote {len(posts)} posts to {OUT_PATH.relative_to(REPO_ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
