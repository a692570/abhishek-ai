import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "sync-writing.py"
spec = importlib.util.spec_from_file_location("sync_writing", SCRIPT)
assert spec and spec.loader
sync_writing = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync_writing)

SAMPLE_RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel>
  <item>
    <title><![CDATA[Loneliness, optimized]]></title>
    <description><![CDATA[&#128189; Solo #2]]></description>
    <link>https://abhismixtape.substack.com/p/loneliness-optimized</link>
    <pubDate>Sun, 15 Feb 2026 08:19:37 GMT</pubDate>
    <content:encoded><![CDATA[<p>First paragraph of real prose.</p><div class="subscription-widget-wrap-editor"><form><input type="email" /></form></div>]]></content:encoded>
  </item>
  <item>
    <title><![CDATA[Mr Beast: The Beast Of Email Marketing]]></title>
    <description><![CDATA[&#128252;Mixtape #4]]></description>
    <link>https://abhismixtape.substack.com/p/mr-beast-the-beast-of-email-marketing</link>
    <pubDate>Sun, 17 Mar 2024 14:00:51 GMT</pubDate>
    <content:encoded><![CDATA[<p>Second essay body.</p>]]></content:encoded>
  </item>
</channel></rss>
"""


class TestSyncWriting(unittest.TestCase):
    def test_parse_feed_preserves_custom_copy_and_strips_subscribe_widget(self):
        posts, bodies = sync_writing.parse_feed(SAMPLE_RSS)
        self.assertEqual(len(posts), 2)
        self.assertEqual(posts[0]["slug"], "loneliness-optimized")
        self.assertEqual(posts[0]["series"], "Solo")
        self.assertEqual(posts[0]["iso"], "2026-02-15")
        self.assertGreaterEqual(posts[0]["readingMinutes"], 1)
        self.assertIn("forced optimism", posts[0]["description"])
        self.assertEqual(posts[1]["title"], "Mixtape #4: MrBeast’s Emails, Making Friends")
        self.assertIn("First paragraph of real prose.", bodies["loneliness-optimized"])
        self.assertNotIn("subscription-widget", bodies["loneliness-optimized"])

    def test_unclosed_input_in_subscribe_widget_keeps_the_rest_of_the_essay(self):
        raw = (
            '<p>Before.</p>'
            '<div class="subscription-widget-wrap-editor"><div class="subscription-widget">'
            '<form><input type="email" name="email"><input type="submit" value="Subscribe">'
            '<div class="fake-input"></div></form></div></div>'
            '<p>After the widget.</p><h2>A later heading</h2><p>Last paragraph.</p>'
        )
        cleaned, _ = sync_writing.sanitize_article_html(raw)
        self.assertIn("Before.", cleaned)
        self.assertIn("After the widget.", cleaned)
        self.assertIn("A later heading", cleaned)
        self.assertIn("Last paragraph.", cleaned)
        self.assertNotIn("Subscribe", cleaned)


if __name__ == "__main__":
    unittest.main()
