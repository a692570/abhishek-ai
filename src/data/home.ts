// What the head says on the homepage.
// Essays come from writing.json, newest first. A post without a line here
// falls back to its own description, so new posts work without edits.
export const INTRO = {
  line: "I bring voice AI to market at Telnyx. Outside work, I build software I wish existed.",
  cta: "Previously at Vapi and Microsoft",
  href: "#career",
};

export const ESSAY_LINES: Record<string, string> = {
  "how-to-stop-time": "I want stories that make people go, “No frickin’ way you actually did that.”",
  "loneliness-optimized": "There are two types of people who talk about loneliness. The first group is being honest.",
  "calculator-vs-employee": "A calculator never changed the trajectory of anyone’s career.",
};

// `label` says what the project is. `line` is what he says about it.
export const PROJECTS = [
  { name: "Bolo", label: "Voice dictation app for Mac", line: "I wanted my own voice dictation app. So I built one.", cta: "Get Bolo", href: "https://a692570.github.io/bolo/" },
  { name: "Whodoku", label: "Murder mystery logic puzzles", line: "I love Sudoku and a good classic whodunit, so I made a game that has both. Anyone can play it.", cta: "Play Whodoku", href: "https://abhisheksharma.si/whodoku/" },
  { name: "LLM Price Chart", label: "Flagship API prices since 2025", line: "Tracking what intelligence costs over time.", cta: "Open LLM Price Chart", href: "https://a692570.github.io/llm-price-chart/" },
  { name: "Awesome Product Marketing", label: "Resource list for marketers", line: "A curated, opinionated list of AI-era resources for product marketers.", cta: "Open Awesome Product Marketing", href: "https://a692570.github.io/awesome-product-marketing/", wide: true },
  { name: "Deckmason", label: "Slide decks for coding agents", line: "Teaching coding agents to make presentations.", cta: "See Deckmason on GitHub", href: "https://github.com/a692570/deckmason" },
];

export const JOBS = [
  { when: "2025 to now", where: "Telnyx", what: "Senior technical PMM for voice AI: speech-to-text, text-to-speech, inference, and real-time communications." },
  { when: "2025", where: "Vapi", what: "Founding technical PMM at one of the first developer platforms for building voice agents." },
  { when: "2025", where: "Jobright.ai", what: "Contract PMM for a new AI matching product for recruiters. Beat the first-quarter beta goals by 80%." },
  { when: "2024", where: "RAFA AI", what: "Grew the app from 0 to $180k ARR in 9 months. The Product Hunt launch got 1,600+ upvotes." },
  { when: "2023", where: "Microsoft", what: "Redefined positioning for the Microsoft Account across 13 product teams." },
  { when: "2021 to 2022", where: "Egen", what: "Repositioned Egen for Fortune 500 clients. ABM campaigns brought in $455k in revenue." },
  { when: "2020 to 2021", where: "My own agency", what: "Marketing and growth from Dubai for Volkswagen Dubai and 10+ startups. SandDollar made $138k in 3 months. Carasti got 31,900 app installs in 60 days." },
  { when: "2020 to 2021", where: "Shortlist Professionals", what: "Performance marketing for an HR tech startup in Mumbai. Campaigns brought in 562 qualified leads in six months." },
  { when: "2018 to 2019", where: "Mojoreads", what: "My first job after engineering school. Growth marketing for a social ecommerce platform, which went from 15,000 users to 24,500." },
];
