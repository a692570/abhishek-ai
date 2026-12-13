import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "sync-writing.py"
spec = importlib.util.spec_from_file_location("sync_writing", SCRIPT)
assert spec and spec.loader
sync_writing = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sync_writing)

SAMPLE_RSS = """<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <item>
    <title><![CDATA[Loneliness, optimized]]></title>
    <description><![CDATA[&#128189; Solo #2]]></description>
    <link>https://abhismixtape.substack.com/p/loneliness-optimized</link>
    <pubDate>Sun, 15 Feb 2026 08:19:37 GMT</pubDate>
  </item>
  <item>
    <title><![CDATA[Mr Beast: The Beast Of Email Marketing]]></title>
    <description><![CDATA[&#128252;Mixtape #4]]></description>
    <link>https://abhismixtape.substack.com/p/mr-beast-the-beast-of-email-marketing</link>
    <pubDate>Sun, 17 Mar 2024 14:00:51 GMT</pubDate>
  </item>
</channel></rss>
"""


class TestSyncWriting(unittest.TestCase):
    def test_parse_feed_preserves_custom_copy_and_orders_newest_first(self):
        posts = sync_writing.parse_feed(SAMPLE_RSS)
        self.assertEqual(len(posts), 2)
        self.assertEqual(posts[0]["slug"], "loneliness-optimized")
        self.assertEqual(posts[0]["series"], "Solo")
        self.assertEqual(posts[0]["iso"], "2026-02-15")
        self.assertIn("forced optimism", posts[0]["description"])
        self.assertEqual(posts[1]["title"], "Mixtape #4: MrBeast’s Emails, Making Friends")
        self.assertEqual(posts[1]["series"], "Mixtape")


if __name__ == "__main__":
    unittest.main()
