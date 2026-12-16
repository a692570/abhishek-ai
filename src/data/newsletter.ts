import writingData from "./writing.json";

export const NEWSLETTER_TITLE = "Get my next essay by email";
export const NEWSLETTER_TERMS = "Free, and one click to unsubscribe.";

// What the newest essay is about, in plain sentences. A post without a line here
// is introduced by its title and description, so new posts work without edits.
const ABOUT: Record<string, string> = {
  "how-to-stop-time": "My latest essay is about why adult years blur together. It has 13 side quests to slow time down.",
};

const latest = writingData.posts[0];
const introduction = ABOUT[latest.slug] ?? `My latest essay is called “${latest.title}.” ${latest.description}`;

/** The newest post, as a reason to want the next one. On that post's own page it would be a repeat. */
export const newsletterHook = (pathname: string) =>
  pathname.includes(`/${latest.slug}`)
    ? "I write about technology, human behavior, ambition, and the strange business of being alive."
    : introduction;
