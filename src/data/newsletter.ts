import writingData from "./writing.json";

export const NEWSLETTER_TITLE = "Get my next essay by email";
export const NEWSLETTER_TERMS = "Free, and one click to unsubscribe.";

const latest = writingData.posts[0];
// Only lower-case openers that are never names, so "MrBeast’s emails" stays as written.
const opener = /^(Why|How|What|When|Where|Who|On|A|An|The|From|Notes)\b/;
const hook = latest.description.replace(opener, (word) => word.toLowerCase());

/** The newest post, as a reason to want the next one. On that post's own page it would be a repeat. */
export const newsletterHook = (pathname: string) =>
  pathname.includes(`/${latest.slug}`)
    ? "I write about technology, human behavior, ambition, and the strange business of being alive."
    : `The last one: ${hook}`;
