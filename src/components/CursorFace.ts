const ATLAS = `${import.meta.env.BASE_URL}profile/abhishek-directions.webp`;
// The cutouts end about 83% down each cell, leaving an empty band that read as
// a bad crop. The atlas is zoomed 1.2x and shifted so that edge sits just below
// the circle. Per cell: x = (1.2 * col + 0.1) / 2.6, y = (1.2 * row - 0.064) / 2.6.
const X = [3.846, 50, 96.154];
const Y = [-2.462, 43.692, 89.846];
const CELLS = [
  [X[2], Y[1]], [X[2], Y[2]], [X[1], Y[2]], [X[0], Y[2]],
  [X[0], Y[1]], [X[0], Y[0]], [X[1], Y[0]], [X[2], Y[0]],
];
const CENTER = [X[1], Y[1]];
const WEDGE = Math.PI / 4;

export function initFace() {
  const portrait = document.getElementById("avatar-wrap");
  if (!portrait) return;

  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const atlas = new Image();
  let loading: Promise<void> | undefined;
  let ready = false;
  let current: number | null = null;

  function show(sector: number | null) {
    current = sector;
    const [x, y] = sector === null ? CENTER : CELLS[sector];
    portrait!.style.backgroundPosition = `${x}% ${y}%`;
  }

  function allowed() {
    return finePointer.matches && !reducedMotion.matches;
  }

  async function updatePreference() {
    show(null);
    if (!allowed()) {
      portrait!.classList.remove("is-tracking");
      return;
    }
    if (!loading) {
      atlas.src = ATLAS;
      loading = atlas.decode();
    }
    try {
      await loading;
      ready = true;
      if (allowed()) {
        portrait!.style.backgroundImage = `url("${ATLAS}")`;
        portrait!.classList.add("is-tracking");
      }
    } catch {
      // The real center portrait remains visible if the atlas cannot load.
      ready = false;
    }
  }

  document.addEventListener("pointermove", (event) => {
    if (!ready || !allowed() || event.pointerType === "touch") return;
    const bounds = portrait.getBoundingClientRect();
    const dx = event.clientX - bounds.left - bounds.width / 2;
    const dy = event.clientY - bounds.top - bounds.height / 2;
    if (Math.hypot(dx, dy) < bounds.width / 2) {
      show(null);
      return;
    }
    const angle = Math.atan2(dy, dx);
    if (current !== null) {
      const distance = Math.abs(Math.atan2(
        Math.sin(angle - current * WEDGE),
        Math.cos(angle - current * WEDGE),
      ));
      // A small overlap keeps the head still near a direction boundary.
      if (distance < WEDGE / 2 + 0.08) return;
    }
    const sector = (Math.round(angle / WEDGE) + 8) % 8;
    if (sector !== current) show(sector);
  });
  document.documentElement.addEventListener("pointerleave", () => show(null));
  window.addEventListener("blur", () => show(null));
  finePointer.addEventListener("change", updatePreference);
  reducedMotion.addEventListener("change", updatePreference);
  void updatePreference();
}
