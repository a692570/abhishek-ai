import { Head, POSE, isSmall } from "./head";

const REST_COLOR = "#f4b52e";
const THOUGHT = "thought";
type Current = number | typeof THOUGHT | null; // index of a link, a thought, or the intro

const get = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const slug = (text: string) => `thought-${text.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, "-").replace(/-$/, "")}`;

export function initHome() {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hovers = window.matchMedia("(hover: hover)").matches;
  const stage = get(".stage");
  const talk = get(".talk");
  const say = get("#say");
  const go = get<HTMLAnchorElement>("#go");
  const live = get("#live");
  const hint = get("#hint");
  const note = get("#note");
  const head = new Head(get("#head"), get<HTMLCanvasElement>("#cv"));

  const intro = { line: say.dataset.line ?? "", cta: say.dataset.cta ?? "", href: say.dataset.href ?? "" };
  const links = [...document.querySelectorAll<HTMLAnchorElement>(".things a[data-line]")];
  const sections = [...document.querySelectorAll<HTMLElement>(".sec")];
  const thoughts = [...document.querySelectorAll("[data-belief]")].map((item) => ({
    statement: item.querySelector("b")?.textContent ?? "",
    detail: item.querySelector("span")?.textContent ?? "",
  }));

  let current: Current = null;

  /* Page colour */
  const paint = (color: string) => document.documentElement.style.setProperty("--bg", color);
  const stageColor = () => (typeof current === "number" ? links[current].dataset.color ?? REST_COLOR : REST_COLOR);
  const colorForScroll = () => {
    const section = sections.filter((item) => item.getBoundingClientRect().top < window.innerHeight * 0.36).pop();
    paint(section?.dataset.color ?? stageColor());
    if (!section) note.classList.remove("on");
  };
  window.addEventListener("scroll", colorForScroll, { passive: true });
  window.addEventListener("resize", colorForScroll);

  /* The headline: he says a line, one word at a time */
  let words: number[] = [];
  const speak = (line: string, cta: string, href: string) => {
    words.forEach(clearTimeout);
    words = [];
    say.classList.toggle("long", line.length > 100);
    live.textContent = line;
    let delay = 0;
    say.replaceChildren(...line.split(" ").flatMap((word) => {
      const span = document.createElement("span");
      span.textContent = word;
      if (still) span.className = "on";
      else {
        words.push(window.setTimeout(() => { span.className = "on"; head.nod(); }, delay));
        delay += 45 + word.length * 9 + (/[.,]$/.test(word) ? 110 : 0);
      }
      return [span, " "];
    }));
    go.textContent = cta;
    go.href = href;
  };

  const mark = () => links.forEach((link, index) => link.classList.toggle("on", index === current));
  const pick = (index: number | null) => {
    if (current === index || head.isLocked()) return;
    clearThought();
    current = index;
    mark();
    paint(stageColor());
    if (index === null) speak(intro.line, intro.cta, intro.href);
    else speak(links[index].dataset.line ?? "", links[index].dataset.cta ?? "", links[index].href);
  };

  // A short dwell stops the page flashing as the pointer crosses the list.
  let dwell = 0;
  let back = 0;
  links.forEach((link, index) => {
    link.addEventListener("pointerenter", (event) => {
      if (event.pointerType !== "mouse") return;
      clearTimeout(dwell);
      dwell = window.setTimeout(() => pick(index), typeof current === "number" ? 110 : 40);
    });
    link.addEventListener("focus", () => { if (link.matches(":focus-visible")) { pick(index); head.lookAt(link); } });
    link.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse") { head.lookAt(link); paint(link.dataset.color ?? REST_COLOR); }
    });
  });
  document.querySelectorAll(".group, .talk").forEach((area) => {
    area.addEventListener("pointerenter", () => clearTimeout(back));
    area.addEventListener("pointerleave", () => {
      clearTimeout(dwell);
      clearTimeout(back);
      back = window.setTimeout(() => {
        if (typeof current === "number" && !document.activeElement?.closest(".things")) pick(null);
      }, 1600);
    });
  });

  /* Thoughts: click the head and one comes out.
     The first click gets the full show. Later ones are shorter.
     Close, Escape, his name, or a click on the empty page brings the intro back. */
  const idea = get("#idea");
  const coin = get("#coin");
  const brain = get<SVGElement>("#brain");
  const copy = get("#copy");
  const statement = idea.querySelector("b")!;
  const detail = idea.querySelector("p")!;
  let scene: number[] = [];
  let thought = -1;
  let seen = false;
  const at = (ms: number, run: () => void) => scene.push(window.setTimeout(run, ms));

  function clearThought() {
    scene.forEach(clearTimeout);
    scene = [];
    idea.classList.remove("on");
    stage.classList.remove("thinking");
    brain.classList.remove("on");
    coin.style.visibility = "hidden";
    coin.getAnimations().forEach((animation) => animation.cancel());
    head.setLid(0);
  }

  function think(index = (thought + 1) % thoughts.length) {
    clearThought();
    words.forEach(clearTimeout);
    thought = index;
    current = THOUGHT;
    mark();
    paint(REST_COLOR);
    window.dispatchEvent(new Event("head:played"));

    const small = isSmall();
    const count = `${index + 1} of ${thoughts.length}`;
    (small ? talk : stage).append(idea);
    get("#nth").textContent = count;
    statement.textContent = thoughts[index].statement;
    detail.textContent = thoughts[index].detail;
    detail.hidden = !thoughts[index].detail;
    copy.textContent = "Copy link";
    live.textContent = `Something I believe, ${count}. ${thoughts[index].statement} ${thoughts[index].detail}`;
    stage.classList.add("thinking");

    if (still || !head.ready) {
      idea.classList.add("on");
      hint.textContent = "Another thought?";
      return;
    }
    head.look(POSE.center);
    if (seen) {
      // The same joke, told faster: no coin, the card jumps straight out of the brain.
      head.lock(750);
      head.bonk(0.8);
      head.setLid(small ? 0.9 : 1.15);
      brain.classList.add("on");
      at(230, () => {
        const from = brain.getBoundingClientRect();
        const to = idea.getBoundingClientRect();
        const drop = from.top + from.height / 2 - (to.top + to.height / 2);
        const shift = from.left + from.width / 2 - (to.left + to.width / 2);
        idea.classList.add("on");
        idea.animate([{ transform: `translate(${shift}px,${drop}px) scale(.12)` }, { transform: "scale(1.04)", offset: 0.7 }, { transform: "none" }], { duration: 340, easing: "cubic-bezier(.2,.8,.3,1)" });
      });
      at(560, () => head.setLid(0));
      at(700, () => { brain.classList.remove("on"); head.bonk(0.35); head.look(POSE.up); });
      return;
    }
    seen = true;
    head.lock(1800);
    head.bonk(1);
    hint.classList.add("off");
    at(90, () => { head.setLid(small ? 1 : 1.35); brain.classList.add("on"); });
    at(210, () => {
      const from = coin.getBoundingClientRect();
      const to = idea.getBoundingClientRect();
      const rise = to.top + to.height / 2 - (from.top + from.height / 2);
      const shift = from.left + from.width / 2 - (to.left + to.width / 2);
      coin.style.visibility = "visible";
      coin.animate([{ transform: "translateY(60%) rotateY(0)" }, { transform: `translateY(${rise}px) rotateY(1080deg)` }], { duration: 520, easing: "cubic-bezier(.15,.75,.35,1)", fill: "forwards" });
      at(500, () => {
        coin.style.visibility = "hidden";
        idea.classList.add("on");
        idea.animate([{ transform: `translateX(${shift}px) scale(.07,.2)` }, { transform: "scale(1.05)", offset: 0.6 }, { transform: "scale(.985)", offset: 0.8 }, { transform: "none" }], { duration: 360, easing: "ease-out" });
      });
    });
    at(1300, () => head.setLid(0));
    at(1450, () => { brain.classList.remove("on"); head.bonk(0.45); head.look(POSE.up); });
    at(1750, () => { hint.textContent = "Another thought?"; hint.classList.remove("off"); });
  }

  /* Past the first screen he reacts to the section being read.
     Everything here follows from the scroll position, so scrolling back undoes it.
     Moving the mouse takes his attention until the next scroll. */
  const READING_LINE = 0.42;
  const watched: Record<string, Element[]> = {
    newsletter: [get("#nl-home-email")],
    books: [...document.querySelectorAll(".wall li")],
    career: [...document.querySelectorAll(".jobs div")],
    email: [get(".mail")],
  };
  const ramp = (from: number, to: number, value: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
  let reacting = false;
  let brainTimer = 0;
  const openMind = (amount: number) => {
    head.setLid(amount * 0.7); // any wider and the lid leaves the screen
    clearTimeout(brainTimer);
    if (amount > 0.2) brain.classList.add("on");
    else brainTimer = window.setTimeout(() => brain.classList.remove("on"), 140); // once the lid is down
  };
  const react = () => {
    if (still || !head.ready || head.isLocked()) return;
    const height = window.innerHeight;
    const section = head.dock > 0.6 ? sections.filter((item) => item.getBoundingClientRect().top < height * 0.6).pop() : undefined;
    if (!section) {
      if (reacting) { openMind(0); head.look(POSE.center); }
      reacting = false;
      return;
    }
    reacting = true;

    // Beliefs: his head opens as they arrive and shuts once you are into the list
    const top = section.getBoundingClientRect().top / height;
    openMind(section.id === "beliefs" ? Math.min(ramp(0.5, 0.3, top), ramp(-0.4, -0.25, top)) : 0);
    if (section.id === "beliefs") return head.look(POSE.center);
    // One-star books: he can't look
    if (section.id === "one-star") return head.look(POSE.right);

    // Everywhere else he reads along: down the list, and across each row of covers
    const items = watched[section.id];
    const start = items[0].getBoundingClientRect().top;
    const end = items[items.length - 1].getBoundingClientRect().bottom;
    head.lookAt(items[Math.min(items.length - 1, Math.floor(ramp(start, end, height * READING_LINE) * items.length))]);
  };
  // The tag belongs to the big head, so it goes when he leaves for the corner
  const tag = () => hint.classList.toggle("away", head.dock > 0.08);
  window.addEventListener("scroll", () => { tag(); react(); }, { passive: true });
  window.addEventListener("resize", () => { tag(); react(); });

  hint.textContent = `${hovers ? "Click" : "Tap"} my head for a thought`;
  hint.hidden = false;
  hint.addEventListener("click", () => think());
  get("#poke").addEventListener("click", () => { if (head.dock > 0.5) window.scrollTo({ top: 0 }); else think(); });
  copy.addEventListener("click", async () => {
    const hash = slug(thoughts[thought].statement);
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${hash}`);
      copy.textContent = "Copied";
    } catch {
      location.hash = hash;
      copy.textContent = "Link is in the address bar";
    }
  });
  const goBack = () => {
    head.lock(0);
    hint.classList.remove("off");
    pick(null);
  };
  get("#back").addEventListener("click", () => { goBack(); hint.focus({ preventScroll: true }); });
  get("#home").addEventListener("click", goBack);
  stage.addEventListener("click", (event) => {
    if (current === THOUGHT && !head.isLocked() && !(event.target as Element).closest("a, button, #idea")) goBack();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || current !== THOUGHT) return;
    if (document.querySelector("dialog[open]") || !document.getElementById("cmd-palette")?.hidden) return;
    goBack();
  });

  /* Books: name the cover under the pointer */
  const covers = [...document.querySelectorAll<HTMLAnchorElement>("[data-book]")];
  const showNote = (cover: HTMLAnchorElement) => { note.textContent = cover.dataset.note ?? ""; note.classList.add("on"); };
  covers.forEach((cover) => {
    cover.addEventListener("pointerenter", () => showNote(cover));
    cover.addEventListener("pointerleave", () => note.classList.remove("on"));
    cover.addEventListener("focus", () => { showNote(cover); head.lookAt(cover); });
    cover.addEventListener("blur", () => note.classList.remove("on"));
  });
  const visit = (cover?: HTMLAnchorElement) => {
    if (!cover) return;
    cover.scrollIntoView({ block: "center", behavior: "instant" });
    cover.focus({ preventScroll: true });
  };
  window.addEventListener("shelf:random", () => visit(covers[Math.floor(Math.random() * covers.length)]));

  /* Links that open on one thought or one book */
  const openHash = () => {
    const hash = decodeURIComponent(location.hash.slice(1));
    if (hash.startsWith("book=")) return visit(covers.find((cover) => cover.dataset.book === hash.slice(5)));
    const index = thoughts.findIndex((item) => slug(item.statement) === hash);
    if (index >= 0) { window.scrollTo({ top: 0, behavior: "instant" }); think(index); }
  };
  window.addEventListener("hashchange", openHash);

  colorForScroll();
  tag();
  head.load().finally(() => {
    openHash();
    react();
    if (current === null) speak(intro.line, intro.cta, intro.href);
  });
}
