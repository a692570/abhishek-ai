# Design: abhisheksharma.si

A talking head is the homepage. He looks at what you point at, the page changes colour, and the headline becomes a line about it. Click his head and it opens, and a belief comes out.
Every other page opens with a full-width colour band and a huge title, then settles into quiet cream for reading.
Copy lives in `src/data/home.ts` and `src/data/beliefs.json`. The head lives in `src/lib/head.ts`, the homepage behaviour in `src/lib/home.ts`.
Homepage styles are in `home.css`. Other pages use `global.css`. Neither loads on the other.

## Colour

Colour says where you are. Do not assign colours per item.

| Colour | Hex | Used for |
|---|---|---|
| Marigold | `#f4b52e` | The intro, thoughts, contact |
| Red | `#ee5a3c` | Essays, one-star books |
| Green | `#7fc492` | Projects |
| Pink | `#f3a9c1` | The newsletter, everywhere it appears |
| Cream | `#fbf1e0` | Beliefs, thought cards, all reading pages |
| Sand | `#e3bd92` | Five-star books |
| Blue | `#93bde0` | Career |
| Ink | `#17120e` | All text, rules, and buttons |

The homepage has one look. Reading pages have light and dark themes.

## Type

Geist Mono for everything. Headlines are weight 800 with tight tracking. Body is 500 on the homepage and 400 on reading pages.
Headings say what the section is. No catchphrases and no labels above headings.

## The head

- `public/head/atlas.webp` holds nine poses in a 3 by 3 grid, 480px each. `still.webp` is the fallback. `peek.webp` is for the popup.
- The portraits are small, so they are printed as ink dots. That keeps them sharp at any size and lets poses blend. Do not show them as plain photos at this scale.
- The full opening plays once per visit. Later clicks skip the coin and take a bit over half a second.
- Close, Escape, his name, or a click on empty space puts the intro back.
- On desktop he shrinks into the corner as you scroll, then reacts to each section: he looks at the email box, opens his head for beliefs, reads along the five-star covers and the jobs, turns away from the one-star books, and looks at the email address. It all follows the scroll position, so scrolling back undoes it. Moving the mouse takes over until the next scroll.
- On phones he belongs to the first screen and scrolls away with it.
- If he can't be drawn for any reason, `still.webp` takes his place.
- It draws only while something moves.
- With reduced motion on, thoughts appear without animation and he does not react to sections.

## Content rules

- A new essay appears on the homepage by itself, using its own description. Add a line to `ESSAY_LINES` to give it something better to say.
- Lines he says should be his own words from the piece they point to.
- Each belief has a link made from its words, so editing a belief changes its link.
- The contact section holds contact details only.

## Newsletter

A Subscribe button on every page, one full section on the homepage, a box after every essay, and a popup.
The headline says what people get. The line under it introduces the newest essay, so it updates with each post. The wording lives in `src/data/newsletter.ts`.
The popup opens once, after 30 seconds or 60% of the way down after at least 8 seconds. Closing it keeps it away for 30 days.

## Avoid

Rounded cards, gradients, soft shadows, small avatars, and invented product images.
